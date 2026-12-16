import type { Locator } from '@playwright/test';
import { CUSTOM_NEW_TAB_EXTENSION, SITE, editorText, expect, openLineAtEnd, pasteCode, recordButton, startRecording, stopRecording, test } from './extension';

test('records clicks on the current tab, saves them, and plays them back', async ({ sidebar, site }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await expect(sidebar.getByRole('textbox', { name: 'Automation title' })).toBeFocused();
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks on Todo fixture');

  await site.getByLabel('New todo').click();
  await site.getByLabel('New todo').fill('Buy milk');
  await site.getByRole('button', { name: 'Add todo' }).click();
  await expect(site.locator('#count')).toHaveText('1 todos');

  await expect.poll(() => editorText(sidebar)).toContain(`await page.getByRole('button', { name: 'Add todo' }).click();`);
  const recorded = await editorText(sidebar);
  // Recording starts on a page that is already open, so the automation runs on whatever page is current.
  expect(recorded).not.toContain('page.goto');
  // The editor shows only the test's body, so recorded lines start at the left edge.
  expect(recorded).not.toContain('@playwright/test');
  expect(recorded).not.toContain('});');
  expect(recorded).toMatch(/^await page\./);
  expect(recorded).toContain(`.fill('Buy milk');`);

  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill('Add milk');
  await sidebar.getByRole('button', { name: 'Save' }).click();
  await expect(sidebar.getByRole('heading', { name: 'Automations' })).toBeVisible();
  const row = sidebar.locator('.automation-row', { hasText: 'Add milk' });
  await expect(row).toBeVisible();
  // Saving ends recording, which removes Playwright's overlay from the page.
  await expect(site.locator('x-pw-glass')).toHaveCount(0);

  await site.reload();
  await expect(site.locator('#count')).toHaveText('0 todos');
  await row.getByRole('button', { name: 'Run Add milk' }).click();
  await expect(site.locator('#list li')).toHaveText(['Buy milk']);
  await expect(row.locator('.play-button')).toHaveClass(/is-passed/);
  await expect(row.locator('.play-button')).not.toHaveClass(/is-passed/, { timeout: 5_000 });
});

test('keeps code the user typed when the recorder adds more', async ({ sidebar, site }) => {
  await startRecording(sidebar);
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks');
  await site.getByRole('button', { name: 'Add todo' }).click();
  await expect.poll(() => editorText(sidebar)).toContain(`name: 'Add todo' }).click();`);

  await openLineAtEnd(sidebar);
  await sidebar.keyboard.type(`await expect(page.locator('#count')).toHaveText('1 todos');`, { delay: 5 });
  await sidebar.keyboard.press('Escape');

  await site.getByLabel('New todo').click();
  await expect.poll(() => editorText(sidebar)).toMatch(/toHaveText\('1 todos'\);\nawait page\.getByRole\('textbox', \{ name: 'New todo' \}\)\.click\(\);/);
});

test('a new automation records in the flowchart, and a saved one opens in Edit', async ({ sidebar, site }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  const record = recordButton(sidebar);
  const viewSwitch = sidebar.getByRole('radiogroup', { name: 'Editor view' });
  const views = viewSwitch.getByRole('radio');
  await expect(record).toHaveAttribute('aria-pressed', 'true');
  await expect(views).toHaveText(['Flowchart', 'Code']);
  // Record, the view switch and Input file share one row, with the switch centred between them.
  const box = async (locator: Locator) => (await locator.boundingBox())!;
  const recordBox = await box(record);
  const switchBox = await box(viewSwitch);
  const fileBox = await box(sidebar.getByRole('button', { name: 'Input file' }));
  const frameBox = await box(sidebar.locator('.editor-frame'));
  const middle = ({ y, height }: { y: number; height: number }) => y + height / 2;
  expect(Math.abs(middle(recordBox) - middle(switchBox))).toBeLessThan(1);
  expect(Math.abs(middle(fileBox) - middle(switchBox))).toBeLessThan(1);
  expect(Math.abs(switchBox.x + switchBox.width / 2 - (frameBox.x + frameBox.width / 2))).toBeLessThan(1);
  await expect(sidebar.getByRole('radio', { name: 'Flowchart' })).toBeChecked();
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks on Todo fixture');

  const addClick = `await page.getByRole('button', { name: 'Add todo' }).click();`;
  await site.getByRole('button', { name: 'Add todo' }).click();
  await expect.poll(() => editorText(sidebar)).toBe(addClick);
  await expect(sidebar.locator('.flowchart [data-step]')).toHaveCount(1);

  // Record toggles from the keyboard, and clicks on the page are not recorded while it is off.
  await record.focus();
  await sidebar.keyboard.press('Space');
  await expect(record).toHaveAttribute('aria-pressed', 'false');
  await expect(record).toBeFocused();
  await expect(sidebar.locator('.recorder-status')).toHaveCount(0);
  await expect(site.locator('x-pw-glass')).toHaveCount(0);
  await site.getByLabel('New todo').click();
  await sidebar.waitForTimeout(500);
  expect(await editorText(sidebar)).toBe(addClick);

  await sidebar.keyboard.press('Space');
  await expect(record).toHaveAttribute('aria-pressed', 'true');
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks on Todo fixture');
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill('Add one');
  await sidebar.getByRole('button', { name: 'Save' }).click();

  await sidebar.locator('.automation-row', { hasText: 'Add one' }).locator('.automation-open').click();
  await expect(record).toHaveAttribute('aria-pressed', 'false');
  await expect(sidebar.getByRole('radio', { name: 'Flowchart' })).toBeChecked();
  await expect(sidebar.locator('.flowchart [data-step]')).toHaveCount(1);
  await expect(sidebar.locator('.recorder-status')).toHaveCount(0);
  await site.getByRole('button', { name: 'Add todo' }).click();
  await sidebar.waitForTimeout(500);
  expect(await editorText(sidebar)).toBe(addClick);
});

test('shows why it cannot record on a browser page', async ({ sidebar, site }) => {
  await site.goto('about:blank');
  await startRecording(sidebar);
  await expect(sidebar.locator('.recorder-status')).toContainText(/web page/i);
  await site.goto(`${SITE}/todo`);
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks on Todo fixture');
  await sidebar.getByRole('button', { name: 'Cancel' }).click();
  await expect(sidebar.getByText('No automations yet')).toBeVisible();
});

test('truncates a long recorder status to one line and shows it in full as a tooltip', async ({ sidebar, site }) => {
  const title = 'A very long page title that will not fit in the narrow side panel at all';
  await site.evaluate((value) => { document.title = value; }, title);
  await startRecording(sidebar);
  const text = sidebar.locator('.recorder-status .recorder-text');
  await expect(text).toHaveText(`Recording clicks on ${title}`);
  await expect(text).toHaveAttribute('title', `Recording clicks on ${title}`);
  await expect(text).toHaveCSS('text-overflow', 'ellipsis');

  const widths = await text.evaluate((element) => ({
    text: element.scrollWidth,
    visible: element.clientWidth,
    header: element.closest('.edit-header')!.scrollWidth,
    panel: document.documentElement.clientWidth,
  }));
  expect(widths.text).toBeGreaterThan(widths.visible);
  expect(widths.header).toBeLessThanOrEqual(widths.panel);
});

test('records new steps at the cursor', async ({ sidebar, site }) => {
  await startRecording(sidebar);
  await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks');
  // A new automation records in the flowchart; the cursor is the code editor's.
  await sidebar.getByRole('radio', { name: 'Code' }).click();
  const addClick = `await page.getByRole('button', { name: 'Add todo' }).click();`;
  const inputClick = `await page.getByRole('textbox', { name: 'New todo' }).click();`;
  await site.getByRole('button', { name: 'Add todo' }).click();
  // The page recorder drops a click when another follows within 200ms, as it waits to see whether it is a double click.
  await expect.poll(() => editorText(sidebar)).toBe(addClick);
  await site.getByLabel('New todo').click();
  await expect.poll(() => editorText(sidebar)).toBe(`${addClick}\n${inputClick}`);
  const marker = sidebar.locator('.editor-host .record-point');
  await expect(marker).toHaveClass(/is-after/);

  const editor = sidebar.locator('.editor-host');
  const box = await editor.boundingBox();
  if (!box) throw new Error('The editor is not visible');
  await editor.click({ position: { x: box.width / 2, y: box.height - 16 } });
  await sidebar.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home');
  await sidebar.keyboard.press('Escape');

  await site.getByRole('button', { name: 'Add todo' }).click();
  await expect.poll(() => editorText(sidebar)).toBe(`${addClick}\n${addClick}\n${inputClick}`);
  // Recording carries on from the step it just added. A fill, as two quick clicks on one button make a double click.
  await site.getByLabel('New todo').fill('Milk');
  const fill = `await page.getByRole('textbox', { name: 'New todo' }).fill('Milk');`;
  await expect.poll(() => editorText(sidebar)).toBe(`${addClick}\n${addClick}\n${fill}\n${inputClick}`);
});

test.describe('on a New Tab page another extension set', () => {
  test.use({ otherExtensions: [CUSTOM_NEW_TAB_EXTENSION] });

  const goto = `await page.goto('${SITE}/todo');`;
  const addClick = `await page.getByRole('button', { name: 'Add todo' }).click();`;

  test('says why it cannot record there, and records after going to a web page', async ({ sidebar, site }) => {
    await site.goto('chrome://newtab/');
    await expect(site).toHaveTitle('Custom New Tab');
    await startRecording(sidebar);
    await expect(sidebar.locator('.recorder-status')).toHaveText(/Browsers do not let extensions record on the New Tab page\./);

    const address = sidebar.getByRole('textbox', { name: 'Go to web address' });
    await address.fill('chrome://settings');
    await address.press('Enter');
    await expect(sidebar.locator('.edit-error')).toHaveText('Browsers do not let extensions record on browser pages.');

    await address.fill(`${SITE}/todo`);
    await address.press('Enter');
    await expect(address).toHaveValue('');
    await expect(sidebar.locator('.edit-error')).toHaveText('');
    await expect(site).toHaveURL(`${SITE}/todo`);
    await expect(sidebar.locator('.recorder-status')).toContainText('Recording clicks on Todo fixture');
    await site.getByRole('button', { name: 'Add todo' }).click();
    await sidebar.getByRole('radio', { name: 'Code' }).click();
    await expect.poll(() => editorText(sidebar)).toBe([goto, addClick].join('\n'));
  });

  test('runs an automation that starts by going to a page, and says what to add to one that does not', async ({ sidebar, site }) => {
    for (const [title, code] of [['Starts there', `${goto}\n${addClick}`], ['Stays', addClick]] as const) {
      await startRecording(sidebar);
      await stopRecording(sidebar);
      await openLineAtEnd(sidebar);
      await pasteCode(sidebar, code);
      await expect.poll(() => editorText(sidebar)).toBe(code);
      await sidebar.getByRole('textbox', { name: 'Automation title' }).fill(title);
      await sidebar.getByRole('button', { name: 'Save' }).click();
      await expect(sidebar.locator('.automation-row', { hasText: title })).toBeVisible();
    }

    await site.goto('chrome://newtab/');
    await expect(site).toHaveTitle('Custom New Tab');
    await sidebar.getByRole('button', { name: 'Run Stays' }).click();
    await expect(sidebar.locator('.run-error-text')).toHaveText(
      'Browsers do not let extensions run on the New Tab page. Start the automation with a Go to step to run it from here.',
    );

    await sidebar.getByRole('button', { name: 'Run Starts there' }).click();
    await expect(site).toHaveURL(`${SITE}/todo`);
    await expect(site.locator('#count')).toHaveText('1 todos');
    await expect(sidebar.locator('.automation-row', { hasText: 'Starts there' }).locator('.play-button')).toHaveClass(/is-passed/);
  });
});
