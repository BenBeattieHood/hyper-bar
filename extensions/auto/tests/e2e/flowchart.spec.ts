import type { Locator, Page } from '@playwright/test';
import { editorText, expect, openLineAtEnd, pasteCode, startRecording, stopRecording, test } from './extension';

const FILL = `await page.getByLabel('New todo').fill('Milk');`;
const CLICK = `await page.getByRole('button', { name: 'Add todo' }).click();`;
const CHECK = `await expect(page.locator('#count')).toHaveText('1');`;

/** Types code into the editor, then shows it as a flowchart. */
async function chartOf(sidebar: Page, lines: string[]): Promise<void> {
  await openLineAtEnd(sidebar);
  await pasteCode(sidebar, lines.join('\n'));
  await expect.poll(() => editorText(sidebar)).toBe(lines.join('\n'));
  await sidebar.getByRole('radio', { name: 'Flowchart' }).click();
  await expect(sidebar.locator('.flowchart [data-step]')).toHaveCount(lines.length);
}

/** Creates an automation and stops it recording, where it starts, so the chart adds steps. */
async function newInEdit(sidebar: Page): Promise<void> {
  await startRecording(sidebar);
  await stopRecording(sidebar);
  await expect(sidebar.locator('.recorder-status')).toHaveCount(0);
}

const card = (sidebar: Page, stepId: string): Locator => sidebar.locator(`.flowchart [data-step="${stepId}"]`);

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not visible');
  return box;
}

/** Drags the chart's empty pane, left of the cards, far to the left and by `dy`. */
async function dragPane(sidebar: Page, dy: number): Promise<void> {
  const view = await boxOf(sidebar.locator('.flowchart'));
  const from = { x: view.x + 8, y: view.y + view.height / 2 };
  await sidebar.mouse.move(from.x, from.y);
  await sidebar.mouse.down();
  await sidebar.mouse.move(from.x - 600, from.y + dy, { steps: 8 });
  await sidebar.mouse.up();
}

test('edits a step in place, and refuses a value that would not run', async ({ sidebar }) => {
  const SET = `const todo = 'Milk';`;
  await newInEdit(sidebar);
  await chartOf(sidebar, [SET, FILL]);
  await expect(card(sidebar, 'root/1')).toContainText('Fill');
  await expect(card(sidebar, 'root/1')).toContainText('label "New todo"');

  await card(sidebar, 'root/1').click();
  const label = card(sidebar, 'root/1').getByRole('textbox', { name: 'Label' });
  await label.fill('Todo');
  await label.press('Enter');
  const edited = [SET, `await page.getByLabel('Todo').fill('Milk');`].join('\n');
  await expect.poll(() => editorText(sidebar)).toBe(edited);

  await card(sidebar, 'root/0').click();
  const value = card(sidebar, 'root/0').getByRole('textbox', { name: 'Value' });
  await value.fill(`'Milk' +`);
  await value.press('Enter');
  await expect(value).toHaveAttribute('aria-invalid', 'true');
  await value.press('Escape');
  await expect(value).toHaveValue(`'Milk'`);
  await expect(value).toHaveAttribute('aria-invalid', 'false');
  await expect.poll(() => editorText(sidebar)).toBe(edited);

  // The chart and the code share one undo history.
  await sidebar.getByRole('radio', { name: 'Code' }).click();
  await expect(sidebar.locator('.editor-host .monaco-editor.focused')).toBeVisible();
  await sidebar.keyboard.press('ControlOrMeta+Z');
  await expect.poll(() => editorText(sidebar)).toBe([SET, FILL].join('\n'));
});

test('adds, deletes and wraps steps, with undo', async ({ sidebar }) => {
  await newInEdit(sidebar);
  await chartOf(sidebar, [FILL, CLICK]);

  await sidebar.getByRole('button', { name: 'Add a step here' }).last().click();
  await sidebar.getByRole('region', { name: 'Check' }).getByRole('button', { name: 'Expect text' }).click();
  await expect.poll(() => editorText(sidebar)).toBe([FILL, CLICK, `await expect(page.locator('h1')).toHaveText('Title');`].join('\n'));
  // The new step opens, ready to fill in.
  await expect(card(sidebar, 'root/2').getByRole('textbox', { name: 'Selector' })).toBeVisible();

  await card(sidebar, 'root/2').locator('.flow-card-head').click();
  await sidebar.keyboard.press('Delete');
  await expect.poll(() => editorText(sidebar)).toBe([FILL, CLICK].join('\n'));
  await sidebar.keyboard.press('ControlOrMeta+Z');
  await expect.poll(() => editorText(sidebar)).toContain('toHaveText');
  await sidebar.keyboard.press('ControlOrMeta+Shift+Z');
  await expect.poll(() => editorText(sidebar)).toBe([FILL, CLICK].join('\n'));

  await card(sidebar, 'root/0').locator('.flow-card-head').click();
  await card(sidebar, 'root/1').locator('.flow-card-head').click({ modifiers: ['Shift'] });
  await expect(sidebar.locator('.flowchart-toolbar')).toContainText('2 steps');
  await sidebar.getByRole('button', { name: 'Loop' }).click();
  await expect.poll(() => editorText(sidebar)).toBe([
    'for (let i = 0; i < 3; i++) {',
    `  ${FILL}`,
    `  ${CLICK}`,
    '}',
  ].join('\n'));
  await expect(sidebar.locator('.flow-frame')).toContainText('Repeat');
});

test('drags a step to move its code', async ({ sidebar }) => {
  await newInEdit(sidebar);
  await chartOf(sidebar, [FILL, CLICK, CHECK]);

  const from = await card(sidebar, 'root/2').locator('.flow-card-head').boundingBox();
  const to = await card(sidebar, 'root/0').boundingBox();
  if (!from || !to) throw new Error('The cards are not visible');
  await sidebar.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await sidebar.mouse.down();
  await sidebar.mouse.move(to.x + to.width / 2, to.y - 20, { steps: 12 });
  await expect(sidebar.locator('.flow-slot.is-target')).toHaveCount(1);
  await sidebar.mouse.up();
  await expect.poll(() => editorText(sidebar)).toBe([CHECK, FILL, CLICK].join('\n'));
});

test('a chart that fits stays put, however far it is scrolled or dragged', async ({ sidebar }) => {
  const start = sidebar.locator('.flow-terminal', { hasText: 'Start' });
  await newInEdit(sidebar);
  await chartOf(sidebar, [FILL, CLICK]);
  const view = await boxOf(sidebar.locator('.flowchart'));
  const home = await boxOf(start);
  expect(home.y - view.y).toBeCloseTo(16, 0);
  expect(home.x + home.width / 2).toBeCloseTo(view.x + view.width / 2, 0);
  await sidebar.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await sidebar.mouse.wheel(0, 5000);
  await dragPane(sidebar, -2000);
  await dragPane(sidebar, 2000);
  await expect.poll(() => boxOf(start)).toEqual(home);
});

test('a long chart scrolls like a page, from Start at the top to End above the toolbar', async ({ sidebar }) => {
  const start = sidebar.locator('.flow-terminal', { hasText: 'Start' });
  const end = sidebar.locator('.flow-terminal', { hasText: 'End' });
  await newInEdit(sidebar);
  // Monaco renders only the lines in view, so the chart's step count shows the code arrived.
  await openLineAtEnd(sidebar);
  await pasteCode(sidebar, Array.from({ length: 24 }, (_, index) => (index % 2 ? CLICK : FILL)).join('\n'));
  await sidebar.getByRole('radio', { name: 'Flowchart' }).click();
  await expect(sidebar.locator('.flowchart [data-step]')).toHaveCount(24);
  const view = await boxOf(sidebar.locator('.flowchart'));
  const endGap = async () => {
    const box = await boxOf(end);
    return Math.round(view.y + view.height - box.y - box.height);
  };
  const startGap = async () => Math.round((await boxOf(start)).y - view.y);

  await sidebar.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await sidebar.mouse.wheel(0, 50000);
  await expect.poll(endGap).toBe(56);
  await dragPane(sidebar, -2000);
  await expect.poll(endGap).toBe(56);
  const endBox = await boxOf(end);
  expect(endBox.x + endBox.width / 2).toBeCloseTo(view.x + view.width / 2, 0);

  await sidebar.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await sidebar.mouse.wheel(0, -50000);
  await expect.poll(startGap).toBe(16);
  await dragPane(sidebar, 2000);
  await expect.poll(startGap).toBe(16);
});

test('a slot moves the record point while recording', async ({ sidebar }) => {
  await startRecording(sidebar);
  await chartOf(sidebar, [FILL, CLICK]);
  // Recording continues after the code typed last.
  await expect(sidebar.locator('.flow-slot.is-record')).toHaveCount(1);
  const slots = sidebar.getByRole('button', { name: 'Record here' });
  await expect(slots).toHaveCount(3);
  await expect(slots.last()).toHaveAttribute('aria-pressed', 'true');

  await slots.nth(1).click();
  await expect(slots.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(slots.last()).toHaveAttribute('aria-pressed', 'false');
  await sidebar.getByRole('radio', { name: 'Code' }).click();
  // The marker sits in a gap under line 1.
  await expect(sidebar.locator('.editor-host .record-point.is-after')).toHaveCount(1);
});

test('code that does not parse shows where to fix it', async ({ sidebar }) => {
  await newInEdit(sidebar);
  await openLineAtEnd(sidebar);
  await sidebar.keyboard.insertText(`${FILL}\nawait page.click(`);
  await sidebar.getByRole('radio', { name: 'Flowchart' }).click();
  await expect(sidebar.locator('.flowchart')).toContainText('Line 2 does not parse');
  await sidebar.getByRole('button', { name: 'Show code' }).click();
  await expect(sidebar.getByRole('radio', { name: 'Code' })).toBeChecked();
  await expect(sidebar.locator('.editor-host .monaco-editor.focused')).toBeVisible();
});

test('saves what a click finds as a variable, and puts it in later text', async ({ sidebar }) => {
  const SAVE = `const addTodo = await page.getByRole('button', { name: 'Add todo' }).innerText();`;
  await newInEdit(sidebar);
  await chartOf(sidebar, [CLICK, FILL]);

  await card(sidebar, 'root/0').locator('.flow-card-head').click();
  await card(sidebar, 'root/0').getByRole('radio', { name: 'Save variable' }).click();
  await expect.poll(() => editorText(sidebar)).toBe([SAVE, FILL].join('\n'));
  const name = card(sidebar, 'root/0').getByRole('textbox', { name: 'Variable' });
  await name.fill('label');
  await name.press('Enter');
  await expect.poll(() => editorText(sidebar)).toBe([SAVE.replace('addTodo', 'label'), FILL].join('\n'));

  await card(sidebar, 'root/1').locator('.flow-card-head').click();
  const text = card(sidebar, 'root/1').getByRole('textbox', { name: 'Text' });
  await text.click();
  await sidebar.keyboard.press('End');
  await sidebar.keyboard.type(' {la');
  await expect(sidebar.getByRole('listbox', { name: 'Variables' }).getByRole('option')).toHaveText(['labelText of button "Add todo"']);
  await sidebar.keyboard.press('Enter');
  await expect(text.locator('.flow-token')).toHaveText('label');
  await sidebar.keyboard.type('!');
  await sidebar.keyboard.press('Enter');
  const used = [SAVE.replace('addTodo', 'label'), 'await page.getByLabel(\'New todo\').fill(`Milk ${label}!`);'].join('\n');
  await expect.poll(() => editorText(sidebar)).toBe(used);

  // A variable in use keeps its save until the lines that use it change.
  await card(sidebar, 'root/0').locator('.flow-card-head').click();
  await card(sidebar, 'root/0').getByRole('radio', { name: 'Click' }).click();
  await expect(sidebar.getByRole('alert').filter({ hasText: 'label is used on line 2.' })).toBeVisible();
  await expect.poll(() => editorText(sidebar)).toBe(used);
});
