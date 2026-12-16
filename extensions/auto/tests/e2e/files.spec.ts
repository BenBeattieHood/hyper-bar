import type { Page } from '@playwright/test';
import { chooseCsv, editorText, expect, openLineAtEnd, pasteCode, startRecording, test } from './extension';

/** Adds an example CSV as an input file, keeping the read function the prompt suggests. */
async function addInputFile(sidebar: Page, name: string, text: string): Promise<void> {
  await chooseCsv(sidebar, () => sidebar.getByRole('button', { name: 'Input file' }).click(), name, text);
  await sidebar.getByRole('textbox', { name: 'Function name' }).press('Enter');
  await expect(sidebar.locator('.input-file-prompt')).toHaveCount(0);
}

const readTodosInLoop = 'const todos = await readTodosInputFile();\nfor (const row of todos.rows) {\n}';

test('adding an input file loops over its rows around the steps, and recording continues in the loop', async ({ sidebar, site }) => {
  await startRecording(sidebar);
  const addClick = `await page.getByRole('button', { name: 'Add todo' }).click();`;
  await site.getByRole('button', { name: 'Add todo' }).click();
  await expect.poll(() => editorText(sidebar)).toBe(addClick);

  await addInputFile(sidebar, 'todos.csv', 'Title\nBuy milk\n');
  await expect.poll(() => editorText(sidebar)).toBe(['const todos = await readTodosInputFile();', 'for (const row of todos.rows) {', `  ${addClick}`, '}'].join('\n'));
  await expect(sidebar.locator('.flow-frame')).toContainText('For each');
  await expect(sidebar.locator('.flow-slot.is-record')).toHaveCount(1);
  await sidebar.screenshot({ path: test.info().outputPath('input-file-loop.png'), animations: 'disabled' });

  await site.getByLabel('New todo').click();
  await expect.poll(() => editorText(sidebar)).toBe([
    'const todos = await readTodosInputFile();',
    'for (const row of todos.rows) {',
    `  ${addClick}`,
    `  await page.getByRole('textbox', { name: 'New todo' }).click();`,
    '}',
  ].join('\n'));
});

test('reads an input file each run and saves an output file', async ({ sidebar, site, worker }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill('Add todos');
  await addInputFile(sidebar, 'todos.csv', 'Title,Priority\nBuy milk,high\n');
  // The flowchart opens with a banner naming the file, its read function and its columns.
  const banner = sidebar.locator('.flowchart-host').getByRole('region', { name: 'Input files' });
  await expect(banner.locator('.input-file')).toContainText(['todos.csv']);
  await expect(banner).toContainText('readTodosInputFile()');
  await expect(banner.getByRole('list', { name: 'Columns of todos.csv' }).getByRole('listitem')).toHaveText(['Title', 'Priority']);
  await sidebar.screenshot({ path: test.info().outputPath('input-files-banner.png') });
  await expect.poll(() => editorText(sidebar)).toBe(readTodosInLoop);

  await openLineAtEnd(sidebar);
  await sidebar.keyboard.press('ControlOrMeta+A');
  await pasteCode(sidebar, [
    'const todos = await readTodosInputFile();',
    'for (const { title } of todos.rows) {',
    `  await page.getByLabel('New todo').fill(title);`,
    `  await page.getByRole('button', { name: 'Add todo' }).click();`,
    '}',
    `await writeOutputFile('added', todos.rows.map(({ title, priority }) => ({ title, priority, added: true })));`,
  ].join('\n'));
  const editor = sidebar.locator('.editor-host');
  await expect.poll(() => editorText(sidebar)).toContain(`await writeOutputFile('added'`);
  // The read function and its rows are typed from the example, so the code type-checks and a column it lacks does not.
  await expect(editor.locator('.squiggly-error')).toHaveCount(0, { timeout: 15_000 });
  await pasteCode(sidebar, '\ntodos.rows[0].due;');
  await expect(editor.locator('.squiggly-error')).not.toHaveCount(0, { timeout: 15_000 });
  await sidebar.keyboard.press('ControlOrMeta+Z');
  await expect.poll(() => editorText(sidebar)).not.toContain('.due');
  await expect(editor.locator('.squiggly-error')).toHaveCount(0, { timeout: 15_000 });

  await sidebar.getByRole('button', { name: 'Save' }).click();
  // Playwright saves downloads under generated names, so note the name the extension asks for.
  await worker.evaluate(() => {
    const scope = globalThis as unknown as {
      chrome: { downloads: { download(options: object): Promise<number> } };
      requestedDownloads: object[];
    };
    const download = scope.chrome.downloads.download.bind(scope.chrome.downloads);
    scope.requestedDownloads = [];
    scope.chrome.downloads.download = (options) => {
      scope.requestedDownloads.push(options);
      return download(options);
    };
  });
  const row = sidebar.locator('.automation-item', { hasText: 'Add todos' });
  await row.getByRole('button', { name: 'Run Add todos' }).click();
  const prompt = row.locator('.run-input');
  await expect(prompt).toContainText('Choose the current todos.csv');

  // A file without the example's columns is refused, and the run asks again.
  await chooseCsv(sidebar, () => prompt.getByRole('button', { name: 'Choose file' }).click(), 'other.csv', 'Name\nx\n');
  await expect(prompt).toContainText('The file has no "Title", "Priority" columns, which todos.csv has.');
  await expect(site.locator('#list li')).toHaveCount(0);

  // Columns are matched by name, so their order may differ from the example's.
  await chooseCsv(sidebar, () => prompt.getByRole('button', { name: 'Choose file' }).click(), 'todos (2).csv', 'Priority,Title\nhigh,Buy bread\nlow,Call mum\n');
  await expect(site.locator('#list li')).toHaveText(['Buy bread', 'Call mum']);
  await expect(row.locator('.play-button')).toHaveClass(/is-passed/);
  await expect(prompt).toHaveCount(0);

  const requested = await worker.evaluate(() => (globalThis as unknown as { requestedDownloads: Array<{ filename: string; url: string }> }).requestedDownloads);
  expect(requested).toHaveLength(1);
  expect(requested[0]!.filename).toBe('added.csv');
  await expect.poll(() => worker.evaluate(async () => {
    const { chrome } = globalThis as unknown as { chrome: { downloads: { search(query: object): Promise<Array<{ state: string }>> } } };
    return (await chrome.downloads.search({})).map((item) => item.state);
  })).toEqual(['complete']);
  const csv = Buffer.from(requested[0]!.url.replace(/^data:[^,]*;base64,/, ''), 'base64').toString('utf8');
  expect(csv).toBe('\uFEFFtitle,priority,added\r\nBuy bread,high,true\r\nCall mum,low,true\r\n');
});

test('stopping at the file prompt ends the run', async ({ sidebar, site }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill('Read todos');
  await addInputFile(sidebar, 'todos.csv', 'Title\nBuy milk\n');
  await expect.poll(() => editorText(sidebar)).toBe(readTodosInLoop);
  await sidebar.getByRole('button', { name: 'Save' }).click();

  const row = sidebar.locator('.automation-item', { hasText: 'Read todos' });
  await row.getByRole('button', { name: 'Run Read todos' }).click();
  const prompt = row.locator('.run-input');
  await expect(prompt).toContainText('Choose the current todos.csv');
  await prompt.getByRole('button', { name: 'Stop' }).click();
  await expect(prompt).toHaveCount(0);
  await expect(row.locator('.play-button')).not.toHaveClass(/is-(running|failed|passed)/);
  await expect(row.locator('.run-error')).toHaveCount(0);
  await expect(site.locator('#list li')).toHaveCount(0);
});

test('names the read function of an input file once the file is parsed', async ({ sidebar }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await chooseCsv(sidebar, () => sidebar.getByRole('button', { name: 'Input file' }).click(), 'todo list.csv', 'Title,Priority\n');
  const prompt = sidebar.getByRole('form', { name: 'Name the function that reads todo list.csv' });
  const name = prompt.getByRole('textbox', { name: 'Function name' });
  // The suggested name is selected, so typing replaces it.
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('readTodoListInputFile');
  await expect(prompt).toContainText('Columns: Title, Priority');
  await sidebar.screenshot({ path: test.info().outputPath('input-file-prompt.png') });

  await sidebar.keyboard.type('load todos');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(prompt).toContainText('Use only letters, digits, _ and $');
  await expect(prompt.getByRole('button', { name: 'Add' })).toBeDisabled();
  await name.press('Enter');
  await expect(prompt).toBeVisible();

  await name.fill('loadTodos');
  await expect(name).toHaveAttribute('aria-invalid', 'false');
  await prompt.getByRole('button', { name: 'Add' }).click();
  await expect(prompt).toHaveCount(0);
  await expect(sidebar.locator('.input-file', { hasText: 'todo list.csv' })).toContainText('loadTodos()');
  await expect.poll(() => editorText(sidebar)).toBe('const loadTodosFile = await loadTodos();\nfor (const row of loadTodosFile.rows) {\n}');
  await expect(sidebar.locator('.flowchart [data-step]')).toContainText(['Read input file']);
  await expect(sidebar.locator('.flow-frame')).toContainText('For each');

  // Choosing a file then cancelling adds nothing.
  await chooseCsv(sidebar, () => sidebar.getByRole('button', { name: 'Input file' }).click(), 'other.csv', 'Name\n');
  await sidebar.getByRole('textbox', { name: 'Function name' }).press('Escape');
  await expect(sidebar.locator('.input-file-prompt')).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Input file' })).toBeFocused();
  await expect(sidebar.locator('.input-file')).toHaveCount(1);
});
