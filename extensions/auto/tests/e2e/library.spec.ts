import { editorText, expect, openLineAtEnd, startRecording, test } from './extension';
import type { Page } from '@playwright/test';

async function createAutomation(sidebar: Page, title: string) {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await sidebar.getByRole('textbox', { name: 'Automation title' }).fill(title);
  await sidebar.getByRole('button', { name: 'Save' }).click();
  await expect(sidebar.locator('.automation-row', { hasText: title })).toBeVisible();
}

test('search expands from its button and filters automations', async ({ sidebar }) => {
  await createAutomation(sidebar, 'Pay invoice');
  await createAutomation(sidebar, 'Log in');

  const search = sidebar.getByRole('searchbox', { name: 'Search automations' });
  await expect(search).toHaveCSS('opacity', '0');
  await sidebar.getByRole('button', { name: 'Search' }).click();
  await expect(search).toBeFocused();
  await expect(sidebar.locator('.search-shell')).toHaveClass(/is-open/);
  await expect(sidebar.locator('.topbar-actions')).toHaveCSS('opacity', '0');
  await expect(sidebar.locator('.topbar-actions')).toHaveAttribute('inert');

  await search.fill('INVO');
  await expect(sidebar.locator('.automation-title')).toHaveText(['Pay invoice']);
  await search.fill('nothing here');
  await expect(sidebar.getByText('No matches')).toBeVisible();

  await search.press('Escape');
  await expect(sidebar.locator('.search-shell')).not.toHaveClass(/is-open/);
  await expect(sidebar.getByRole('button', { name: 'New automation' })).toBeVisible();
  await expect(sidebar.locator('.automation-title')).toHaveText(['Pay invoice', 'Log in']);
});

test('folders are created, renamed, collapsed, and receive dragged automations', async ({ sidebar }) => {
  await createAutomation(sidebar, 'Pay invoice');
  await sidebar.getByRole('button', { name: 'New folder' }).click();
  const name = sidebar.getByRole('textbox', { name: 'Folder name' });
  await expect(name).toBeFocused();
  await name.fill('Billing');
  await name.press('Enter');
  const folder = sidebar.locator('.folder-row', { hasText: 'Billing' });
  await expect(folder).toContainText('0');

  await sidebar.locator('.automation-row', { hasText: 'Pay invoice' }).dragTo(folder);
  await expect(folder).toContainText('1');
  await expect(sidebar.locator('.folder-children .automation-title')).toHaveText(['Pay invoice']);

  await folder.locator('.folder-toggle').click();
  await expect(sidebar.locator('.folder-children')).toHaveCount(0);

  // Searching shows matches inside collapsed folders.
  await sidebar.getByRole('button', { name: 'Search' }).click();
  await sidebar.getByRole('searchbox', { name: 'Search automations' }).fill('pay');
  await expect(sidebar.locator('.folder-children .automation-title')).toHaveText(['Pay invoice']);
});

test('delete removes at once and offers a short-lived undo', async ({ sidebar }) => {
  await createAutomation(sidebar, 'Pay invoice');
  await createAutomation(sidebar, 'Log in');
  const titles = sidebar.locator('.automation-title');
  const undo = sidebar.getByRole('button', { name: 'Undo' });

  await sidebar.locator('.automation-row', { hasText: 'Pay invoice' }).hover();
  await sidebar.getByRole('button', { name: 'Delete Pay invoice' }).click();
  await expect(titles).toHaveText(['Log in']);
  await expect(sidebar.getByRole('status')).toHaveText('Deleted Pay invoice');
  await expect(sidebar.getByRole('status')).toHaveAttribute('title', 'Deleted Pay invoice');
  await undo.click();
  await expect(titles).toHaveText(['Pay invoice', 'Log in']);
  await expect(undo).toHaveCount(0);

  // A deleted folder comes back holding its automations.
  await sidebar.getByRole('button', { name: 'New folder' }).click();
  await sidebar.getByRole('textbox', { name: 'Folder name' }).fill('Billing');
  await sidebar.getByRole('textbox', { name: 'Folder name' }).press('Enter');
  const folder = sidebar.locator('.folder-row', { hasText: 'Billing' });
  await sidebar.locator('.automation-row', { hasText: 'Pay invoice' }).dragTo(folder);
  await expect(sidebar.locator('.folder-children .automation-title')).toHaveText(['Pay invoice']);
  await folder.hover();
  await sidebar.getByRole('button', { name: 'Delete folder Billing' }).click();
  await expect(folder).toHaveCount(0);
  await expect(sidebar.getByRole('status')).toHaveText('Deleted folder Billing');
  await undo.click();
  await expect(sidebar.locator('.folder-children .automation-title')).toHaveText(['Pay invoice']);

  // The message hides early from its x, or a middle-click, and the deletion stays.
  const hide = sidebar.getByRole('button', { name: 'Hide message' });
  await folder.hover();
  await sidebar.getByRole('button', { name: 'Delete folder Billing' }).click();
  await hide.click();
  await expect(undo).toHaveCount(0);
  await expect(sidebar.getByRole('heading', { name: 'Automations' })).toBeVisible();
  await expect(folder).toHaveCount(0);
  await sidebar.locator('.automation-row', { hasText: 'Pay invoice' }).hover();
  await sidebar.getByRole('button', { name: 'Delete Pay invoice' }).click();
  await sidebar.getByRole('status').click({ button: 'middle' });
  await expect(undo).toHaveCount(0);
  await expect(titles).toHaveText(['Log in']);

  // Left alone, the offer goes and the deletion stays.
  await sidebar.locator('.automation-row', { hasText: 'Log in' }).hover();
  await sidebar.getByRole('button', { name: 'Delete Log in' }).click();
  await expect(undo).toBeVisible();
  await expect(undo).toHaveCount(0, { timeout: 10_000 });
  await expect(sidebar.getByRole('heading', { name: 'Automations' })).toBeVisible();
  await expect(titles).toHaveCount(0);
});

test('the editor offers Playwright completions and type errors', async ({ sidebar }) => {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  const editor = sidebar.locator('.editor-host');
  await openLineAtEnd(sidebar);
  // Enough of the name to put getByRole first, ahead of Playwright's getByRef.
  await sidebar.keyboard.type('await page.getByRo', { delay: 20 });
  const suggestions = sidebar.locator('.suggest-widget .monaco-list-row');
  await expect(suggestions.filter({ hasText: 'getByRole' }).first()).toBeVisible();
  await sidebar.keyboard.press('Enter');

  await sidebar.keyboard.type(`('button').clik();`, { delay: 10 });
  // Only the test's body is shown, so the line has no indent and no boilerplate around it.
  await expect.poll(() => editorText(sidebar)).toBe(`await page.getByRole('button').clik();`);
  // TypeScript diagnostics arrive after a debounce, so re-hover until the hover includes them.
  await expect(async () => {
    await sidebar.mouse.move(0, 0);
    await editor.locator('.view-lines span', { hasText: /^clik$/ }).last().hover();
    await expect(sidebar.locator('.monaco-hover:not(.hidden)')).toContainText(`Property 'clik' does not exist on type 'Locator'`, { timeout: 1500 });
  }).toPass({ timeout: 15_000 });

  // With the typo fixed, top-level await on page is valid TypeScript and Playwright can run it.
  await sidebar.mouse.move(0, 0);
  await editor.locator('.view-lines span', { hasText: /^clik$/ }).last().dblclick();
  await sidebar.keyboard.type('click');
  await expect.poll(() => editorText(sidebar)).toBe(`await page.getByRole('button').click();`);
  await expect(editor.locator('.squiggly-error')).toHaveCount(0, { timeout: 10_000 });
});

test('the editor offers browser, and explains that a run cannot use it', async ({ sidebar }) => {
  await startRecording(sidebar);
  const editor = sidebar.locator('.editor-host');
  await openLineAtEnd(sidebar);
  await sidebar.keyboard.type('const page1 = await browser.newP', { delay: 20 });
  await expect(sidebar.locator('.suggest-widget .monaco-list-row').filter({ hasText: 'newPage' }).first()).toBeVisible();
  await sidebar.keyboard.press('Enter');
  await sidebar.keyboard.type('();', { delay: 10 });
  await sidebar.keyboard.press('Escape');
  await expect(sidebar.getByText('Line 1 cannot run: Runs cannot use browser.newPage(); use context.newPage() to open another page (1:20)')).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => editorText(sidebar)).toBe(`const page1 = await browser.newPage();`);

  await sidebar.keyboard.press('ControlOrMeta+A');
  await sidebar.keyboard.type('const page1 = await context.newPage();', { delay: 10 });
  await sidebar.keyboard.press('Escape');
  await expect.poll(() => editorText(sidebar)).toBe(`const page1 = await context.newPage();`);
  await expect(sidebar.getByText(/cannot run/)).toHaveCount(0, { timeout: 10_000 });
  await expect(editor.locator('.squiggly-error')).toHaveCount(0, { timeout: 10_000 });
});
