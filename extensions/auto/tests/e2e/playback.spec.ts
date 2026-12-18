import type { Page } from '@playwright/test';
import { SITE, editorText, expect, openLineAtEnd, pasteCode, startRecording, stopRecording, test } from './extension';

/** A page whose controls behave the way the cases below need, each showing what was done to it. */
const PLAYBACK_PAGE = `<!doctype html>
<html><head><title>Playback fixture</title></head>
<body>
  <p id="loads"></p>
  <button aria-label="Save   draft" id="save">S</button>
  <p id="saved"></p>
  <ul><li>One <button>Pick</button></li><li>Two <button>Pick</button></li></ul>
  <p id="picked"></p>
  <form id="form"><label>Name <input id="name"></label></form>
  <p id="submitted"></p>
  <label>Quantity <input id="quantity" type="number"></label>
  <button id="delete" title="Remove the item">Delete</button>
  <p id="deleted"></p>
  <input type="checkbox" id="opt:1">
  <button id="later">Later</button>
  <p id="late" hidden>Ready</p>
  <script>
    const byId = (id) => document.getElementById(id);
    const loads = Number(sessionStorage.getItem('loads') || 0) + 1;
    sessionStorage.setItem('loads', String(loads));
    byId('loads').textContent = loads + ' loads';
    byId('save').addEventListener('click', () => { byId('saved').textContent = 'Saved'; });
    for (const button of document.querySelectorAll('li button')) {
      button.addEventListener('click', () => { byId('picked').textContent = button.parentElement.firstChild.textContent.trim(); });
    }
    byId('form').addEventListener('submit', (event) => {
      event.preventDefault();
      byId('submitted').textContent = 'Submitted ' + byId('name').value;
    });
    byId('delete').addEventListener('click', () => { byId('deleted').textContent = 'Deleted'; });
    byId('later').addEventListener('click', () => setTimeout(() => { byId('late').hidden = false; }, 600));
  </script>
</body></html>`;

/** A page that has loaded its document but not the image it is still waiting on. */
const SLOW_PAGE = '<!doctype html><html><head><title>Slow fixture</title></head><body><img src="/never.png"></body></html>';

test.beforeEach(async ({ context, site }) => {
  // Each page takes a moment to arrive, so an action that returns before its navigation reads the old page.
  await context.route(`${SITE}/playback**`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill({ contentType: 'text/html', body: PLAYBACK_PAGE }).catch(() => undefined);
  });
  await context.route(`${SITE}/slow`, (route) => route.fulfill({ contentType: 'text/html', body: SLOW_PAGE }));
  await context.route(`${SITE}/never.png`, () => undefined);
  await site.goto(`${SITE}/playback`);
});

/** Saves an automation with this code and returns its library row. */
async function saveAutomation(sidebar: Page, title: string, code: string) {
  await startRecording(sidebar);
  await stopRecording(sidebar);
  await openLineAtEnd(sidebar);
  await pasteCode(sidebar, code);
  await expect.poll(() => editorText(sidebar)).toBe(code);
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill(title);
  await sidebar.getByRole('button', { name: 'Save' }).click();
  const row = sidebar.locator('.automation-item', { hasText: title });
  await expect(row).toBeVisible();
  return row;
}

/** Saves and runs an automation, and resolves to the message it failed with, or undefined once it passes. */
async function play(sidebar: Page, title: string, code: string): Promise<string | undefined> {
  const row = await saveAutomation(sidebar, title, code);
  await row.getByRole('button', { name: `Run ${title}` }).click();
  const button = row.locator('.play-button');
  await expect(button).toHaveClass(/is-(passed|failed)/, { timeout: 15_000 });
  if (/is-passed/.test(await button.getAttribute('class') ?? '')) return undefined;
  return await row.locator('.run-error-text').innerText();
}

test('finds elements the way Playwright does', async ({ sidebar, site }) => {
  expect(await play(sidebar, 'Locate', [
    `await page.getByRole('button', { name: 'Save draft', exact: true }).click();`,
    `await page.locator('li').nth(1).getByRole('button').click();`,
    `await expect(page.locator('#picked')).toHaveText('Two');`,
    `await page.locator('li').filter({ hasText: 'One' }).getByRole('button', { name: 'Pick' }).click();`,
    `await page.getByRole('button', { name: 'Delete', exact: true }).click();`,
  ].join('\n'))).toBeUndefined();
  await expect(site.locator('#saved')).toHaveText('Saved');
  await expect(site.locator('#picked')).toHaveText('One');
  await expect(site.locator('#deleted')).toHaveText('Deleted');
});

test('fails an action the element cannot take', async ({ sidebar }) => {
  expect(await play(sidebar, 'Check text', `await page.locator('#picked').check();`))
    .toContain('not a checkbox or radio button');
});

test('presses keys as typing them would', async ({ sidebar, site }) => {
  expect(await play(sidebar, 'Keys', [
    `await page.getByLabel('Name').fill('Ada');`,
    `await page.getByLabel('Name').press('Enter');`,
    `await page.getByLabel('Quantity').press('7');`,
  ].join('\n'))).toBeUndefined();
  await expect(site.locator('#submitted')).toHaveText('Submitted Ada');
  await expect(site.getByLabel('Quantity')).toHaveValue('7');
});

test('expectations wait for the page to catch up', async ({ sidebar }) => {
  expect(await play(sidebar, 'Later', [
    `await page.getByRole('button', { name: 'Later' }).click();`,
    `await expect(page.locator('#late')).toBeVisible();`,
    `await expect(page.locator('#late')).toHaveText('Ready');`,
  ].join('\n'))).toBeUndefined();
});

test('evaluates a function in the page', async ({ sidebar }) => {
  expect(await play(sidebar, 'Evaluate', [
    `const title = await page.evaluate(() => document.title);`,
    `const next = await page.evaluate((n: number) => n + 1, 41);`,
    `if (title !== 'Playback fixture' || next !== 42) throw new Error(\`Read \${title} and \${next}\`);`,
  ].join('\n'))).toBeUndefined();
  expect(await play(sidebar, 'Evaluate by name', [
    `const readTitle = () => document.title;`,
    `if (await page.evaluate(readTitle) !== 'Playback fixture') throw new Error('Read the wrong title');`,
  ].join('\n'))).toBeUndefined();
  // A declared function has no expression to send.
  expect(await play(sidebar, 'Evaluate declared', [
    `function readTitle() { return document.title; }`,
    `await page.evaluate(readTitle);`,
  ].join('\n'))).toContain('page.evaluate(() =>');
});

test('stopping a run that waits for a page to load ends it at once', async ({ sidebar }) => {
  const row = await saveAutomation(sidebar, 'Slow', `await page.goto('${SITE}/slow');`);
  await row.getByRole('button', { name: 'Run Slow' }).click();
  const stop = row.getByRole('button', { name: 'Stop Slow' });
  await expect(stop).toBeVisible();
  // Give the run time to get past navigating and into waiting for the load.
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  await stop.click();
  await expect(row.locator('.play-button')).not.toHaveClass(/is-(running|failed|passed)/, { timeout: 3_000 });
  await expect(row.getByRole('button', { name: 'Run Slow' })).toBeVisible();
});

test('records typing before the click that follows it, as locators that play back', async ({ sidebar, site }) => {
  await startRecording(sidebar);
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks');
  // Typing and then clicking at once, as a quick user does.
  await site.getByLabel('Quantity').fill('3');
  await site.getByRole('button', { name: 'Delete' }).click();
  await site.locator('[id="opt:1"]').click();
  await expect.poll(() => editorText(sidebar)).toBe([
    `await page.getByRole('spinbutton', { name: 'Quantity' }).fill('3');`,
    `await page.getByRole('button', { name: 'Delete' }).click();`,
    `await page.locator('[id="opt:1"]').click();`,
  ].join('\n'));
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill('Recorded');
  await sidebar.getByRole('button', { name: 'Save' }).click();
  const row = sidebar.locator('.automation-item', { hasText: 'Recorded' });

  await site.reload();
  await row.getByRole('button', { name: 'Run Recorded' }).click();
  await expect(row.locator('.play-button')).toHaveClass(/is-passed/, { timeout: 15_000 });
  await expect(site.getByLabel('Quantity')).toHaveValue('3');
  await expect(site.locator('#deleted')).toHaveText('Deleted');
  await expect(site.locator('[id="opt:1"]')).toBeChecked();
});
