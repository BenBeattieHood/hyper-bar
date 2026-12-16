import type { Page } from '@playwright/test';
import { editorText, expect, openLineAtEnd, pasteCode, recordButton, startRecording, stopRecording, test } from './extension';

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

/** Keeps a picture of the sidebar beside the test's results, for checking how it looks. */
async function snap(sidebar: Page, name: string): Promise<void> {
  // Views fade in and switches slide; spinners spin forever.
  await sidebar.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map((animation) => animation.finished)));
  await sidebar.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

/** Clicks the code editor's glyph margin beside a line, where breakpoints go. */
async function clickGutter(sidebar: Page, line: number): Promise<void> {
  const host = await sidebar.locator('.editor-host').boundingBox();
  const number = await sidebar.locator('.editor-host .line-numbers', { hasText: new RegExp(`^${line}$`) }).boundingBox();
  if (!host || !number) throw new Error(`Line ${line} is not visible`);
  await sidebar.mouse.click(host.x + 9, number.y + number.height / 2);
}

const WAITS = `await page.getByLabel('New todo').fill('Waiting');
await page.getByRole('button', { name: 'Never there' }).click();`;

test('the spinner of a running automation stops it', async ({ sidebar, site }) => {
  const row = await saveAutomation(sidebar, 'Waits', WAITS);
  await row.getByRole('button', { name: 'Run Waits' }).click();
  const stop = row.getByRole('button', { name: 'Stop Waits' });
  await expect(stop).toBeVisible();
  await expect(stop.locator('.stop-ring')).toBeVisible();
  await expect(site.getByLabel('New todo')).toHaveValue('Waiting');
  await snap(sidebar, 'library-running');

  // The click waits for a button that never appears; stopping ends it at once rather than at the action's timeout.
  await stop.click();
  await expect(row.locator('.play-button')).not.toHaveClass(/is-(running|failed|passed)/, { timeout: 3_000 });
  await expect(row.getByRole('button', { name: 'Run Waits' })).toBeVisible();
  await expect(row.locator('.run-error')).toHaveCount(0);
});

test('a running automation opens read-only, showing the line and step it is on', async ({ sidebar }) => {
  const row = await saveAutomation(sidebar, 'Waits', WAITS);
  await row.getByRole('button', { name: 'Run Waits' }).click();
  await row.locator('.automation-open').click();

  const bar = sidebar.getByRole('toolbar', { name: 'Run' });
  await expect(bar).toContainText('Running at line 2');
  await expect(sidebar.getByRole('textbox', { name: 'Automation title' })).toHaveAttribute('readonly', '');
  await expect(recordButton(sidebar)).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Input file' })).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Save' })).toHaveCount(0);

  await expect(sidebar.locator('.flow-card.is-run-running')).toHaveCount(1);
  await expect(sidebar.locator('.flow-card.is-run-running')).toContainText('Never there');
  await expect(sidebar.locator('.flow-slot:not(.is-hidden)')).toHaveCount(0);
  await snap(sidebar, 'flowchart-running');

  await sidebar.getByRole('radio', { name: 'Code' }).click();
  // A wrapped line is highlighted on each of its rows.
  await expect(sidebar.locator('.editor-host .run-line.is-running').first()).toBeVisible();
  await expect(sidebar.locator('.editor-host .line-numbers.run-line-number.is-running').first()).toHaveText('2');
  await sidebar.locator('.editor-host .view-line').first().click();
  await sidebar.keyboard.type('typed');
  await expect.poll(() => editorText(sidebar)).toBe(WAITS);
  await snap(sidebar, 'code-running');

  await bar.getByRole('button', { name: 'Stop' }).click();
  await expect(bar).toHaveCount(0);
  await expect(recordButton(sidebar)).toBeVisible();
  await expect(sidebar.locator('.editor-host .run-line')).toHaveCount(0);
});

const ADDS = `let todo = 'Buy milk';
await page.getByLabel('New todo').fill(todo);
await page.getByRole('button', { name: 'Add todo' }).click();`;

test('breakpoints pause a run, whose variables can be read and changed', async ({ sidebar, site }) => {
  const row = await saveAutomation(sidebar, 'Adds', ADDS);
  await row.locator('.automation-open').click();
  await sidebar.getByRole('radio', { name: 'Code' }).click();
  await clickGutter(sidebar, 2);
  const glyphs = sidebar.locator('.editor-host .breakpoint-glyph:not(.is-hint)');
  await expect(glyphs).toHaveCount(1);
  // F9 toggles a breakpoint on the cursor's line.
  await sidebar.locator('.editor-host .view-line').first().click();
  await sidebar.keyboard.press('F9');
  await expect(glyphs).toHaveCount(2);
  await sidebar.keyboard.press('F9');
  await expect(glyphs).toHaveCount(1);
  await snap(sidebar, 'code-breakpoint');
  await sidebar.getByRole('radio', { name: 'Flowchart' }).click();
  await expect(sidebar.getByRole('button', { name: 'Breakpoint on line 2' })).toHaveAttribute('aria-pressed', 'true');
  const third = sidebar.getByRole('button', { name: 'Breakpoint on line 3' });
  await expect(third).toHaveAttribute('aria-pressed', 'false');
  await sidebar.locator('.flow-card', { hasText: 'Add todo' }).hover();
  await third.click();
  await expect(third).toHaveAttribute('aria-pressed', 'true');
  await snap(sidebar, 'flowchart-breakpoints');
  await sidebar.getByRole('button', { name: 'Save' }).click();

  await row.getByRole('button', { name: 'Run Adds' }).click();
  await expect(row.locator('.run-paused')).toContainText('Paused at line 2');
  await expect(row.locator('.play-button')).toHaveClass(/is-paused/);
  await expect(site.getByLabel('New todo')).toHaveValue('');
  await snap(sidebar, 'library-paused');

  await row.locator('.automation-open').click();
  const bar = sidebar.getByRole('toolbar', { name: 'Run' });
  await expect(bar).toContainText('Paused at line 2');
  await expect(sidebar.locator('.flow-card.is-run-paused')).toContainText('New todo');
  await snap(sidebar, 'flowchart-paused');
  const variables = sidebar.getByRole('region', { name: 'Variables' });
  await variables.getByRole('button', { name: "todo is 'Buy milk'. Change it" }).click();
  const value = variables.getByRole('textbox', { name: 'Value of todo' });
  await value.fill('Buy eggs');
  await value.press('Enter');
  await expect(variables.getByRole('alert')).toHaveText("That is not a value. Put text in quotes, such as 'Buy eggs'.");
  await snap(sidebar, 'variable-problem');
  // Leaving the field sets the value, as Enter does.
  await value.fill("'Buy eggs'");
  await value.blur();
  await expect(variables.getByRole('button', { name: "todo is 'Buy eggs'. Change it" })).toBeVisible();
  await sidebar.getByRole('radio', { name: 'Code' }).click();
  await expect(sidebar.locator('.editor-host .line-numbers.run-line-number.is-paused').first()).toHaveText('2');
  await expect(sidebar.locator('.editor-host .breakpoint-glyph:not(.is-hint)')).toHaveCount(2);
  await snap(sidebar, 'code-paused');

  await bar.getByRole('button', { name: 'Step' }).click();
  await expect(bar).toContainText('Paused at line 3');
  await expect(site.getByLabel('New todo')).toHaveValue('Buy eggs');
  await expect(site.locator('#list li')).toHaveCount(0);

  await sidebar.getByRole('button', { name: 'Close' }).click();
  await expect(row.locator('.run-paused')).toContainText('Paused at line 3');
  await row.locator('.run-paused').getByRole('button', { name: 'Continue' }).click();
  await expect(site.locator('#list li')).toHaveText(['Buy eggs']);
  await expect(row.locator('.play-button')).toHaveClass(/is-passed/);
});
