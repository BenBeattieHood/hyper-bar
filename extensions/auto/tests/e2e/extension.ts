import { chromium, expect, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// `pnpm run build:e2e` builds here, so a test run never replaces the build a developer's browser loads.
const extensionPath = resolve(process.env.AUTO_EXTENSION_PATH ?? 'output/chrome-mv3-e2e');

export const SITE = 'https://auto.test';

/** An extension that replaces the New Tab page, as many users have. */
export const CUSTOM_NEW_TAB_EXTENSION = resolve(import.meta.dirname, 'custom-new-tab');

/** A small form whose state shows what an automation did. */
const FORM_PAGE = `<!doctype html>
<html><head><title>Todo fixture</title></head>
<body>
  <label>New todo <input id="todo"></label>
  <button id="add">Add todo</button>
  <ul id="list"></ul>
  <p id="count">0 todos</p>
  <script>
    const input = document.querySelector('#todo');
    const list = document.querySelector('#list');
    document.querySelector('#add').addEventListener('click', () => {
      const item = document.createElement('li');
      item.textContent = input.value;
      list.append(item);
      input.value = '';
      document.querySelector('#count').textContent = list.children.length + ' todos';
    });
  </script>
</body></html>`;

export interface AutoFixtures {
  /** Extensions to load beside Auto. */
  otherExtensions: string[];
  context: BrowserContext;
  worker: Worker;
  extensionOrigin: string;
  /** The page automations record and play on. It is the active tab. */
  site: Page;
  /** The sidebar, in a background tab of the same window so the site stays active. */
  sidebar: Page;
}

export const test = base.extend<AutoFixtures>({
  otherExtensions: [[], { option: true }],
  context: async ({ colorScheme, otherExtensions }, use) => {
    const extensions = [extensionPath, ...otherExtensions].join(',');
    const userDataDir = await mkdtemp(join(tmpdir(), 'auto-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      // Lets a run use an already installed Chromium when Playwright's own cannot be downloaded.
      ...(process.env.AUTO_E2E_EXECUTABLE ? { executablePath: process.env.AUTO_E2E_EXECUTABLE } : {}),
      headless: true,
      colorScheme: colorScheme ?? 'light',
      viewport: { width: 1100, height: 760 },
      args: [`--disable-extensions-except=${extensions}`, `--load-extension=${extensions}`],
    });
    if (process.env.AUTO_E2E_CONSOLE) {
      context.on('console', (message) => console.log(`[${message.type()}] ${message.text()}`));
      context.on('weberror', (error) => console.log(`[pageerror] ${error.error().message}`));
    }
    await context.route(`${SITE}/**`, (route) => route.fulfill({ contentType: 'text/html', body: FORM_PAGE }));
    try {
      await use(context);
    } finally {
      await context.close();
      await rm(userDataDir, { recursive: true, force: true });
    }
  },
  worker: async ({ context }, use) => {
    const isAuto = (worker: Worker) => worker.url().endsWith('/background.js');
    await use(context.serviceWorkers().find(isAuto) ?? await context.waitForEvent('serviceworker', { predicate: isAuto }));
  },
  extensionOrigin: async ({ worker }, use) => {
    await use(`chrome-extension://${new URL(worker.url()).host}`);
  },
  sidebar: async ({ context, extensionOrigin }, use) => {
    const sidebar = context.pages()[0] ?? await context.newPage();
    await sidebar.setViewportSize({ width: 380, height: 760 });
    await sidebar.goto(`${extensionOrigin}/sidepanel.html`);
    await use(sidebar);
  },
  site: [async ({ context, sidebar }, use) => {
    const site = await context.newPage();
    await site.goto(`${SITE}/todo`);
    await site.bringToFront();
    // The sidebar must share the site's window, as a real side panel does.
    const sameWindow = await sidebar.evaluate(async () => {
      const { chrome } = globalThis as unknown as {
        chrome: { tabs: { query(query: object): Promise<Array<{ url?: string }>> } };
      };
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      return active?.url;
    });
    expect(sameWindow).toBe(`${SITE}/todo`);
    await use(site);
  }, { auto: true }],
});

export { expect };

/** The edit view's toggle that starts and stops recording. */
export function recordButton(sidebar: Page) {
  return sidebar.getByRole('button', { name: 'Record', exact: true });
}

/** Creates an automation, which starts in Record. */
export async function startRecording(sidebar: Page): Promise<void> {
  await sidebar.getByRole('button', { name: 'New automation' }).click();
  await expect(recordButton(sidebar)).toHaveAttribute('aria-pressed', 'true');
}

/** Stops recording, leaving the draft open to edit. */
export async function stopRecording(sidebar: Page): Promise<void> {
  await recordButton(sidebar).click();
  await expect(recordButton(sidebar)).toHaveAttribute('aria-pressed', 'false');
}

/** Answers the file chooser a click opens with a CSV. */
export async function chooseCsv(page: Page, click: () => Promise<void>, name: string, text: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await click();
  await (await chooser).setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
}

/**
 * The code the sidebar's editor shows, as Monaco renders it.
 * Word wrap splits long lines into several view lines; only the first carries a line number.
 */
export async function editorText(sidebar: Page): Promise<string> {
  return sidebar.locator('.editor-host').evaluate((host) => {
    const numberedTops = new Set(Array.from(host.querySelectorAll<HTMLElement>('.margin-view-overlays > div'))
      .filter((row) => row.querySelector('.line-numbers')?.textContent?.trim())
      .map((row) => parseFloat(row.style.top)));
    const rows = Array.from(host.querySelectorAll<HTMLElement>('.view-line'))
      .map((row) => ({ top: parseFloat(row.style.top), text: (row.textContent ?? '').replace(/\u00a0/g, ' ') }))
      .sort((a, b) => a.top - b.top);
    const lines: string[] = [];
    for (const row of rows) {
      if (lines.length === 0 || numberedTops.has(row.top)) lines.push(row.text);
      else lines[lines.length - 1] += row.text.trimStart();
    }
    return lines.join('\n');
  });
}

/**
 * Pastes code at the editor's cursor, as a user pasting it would.
 * `keyboard.insertText` can reach Monaco a line at a time, which auto-closes a `{` and auto-indents each line.
 */
export async function pasteCode(sidebar: Page, code: string): Promise<void> {
  await sidebar.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, code);
}

/**
 * Shows the code, then puts the cursor on a new line after the last line of code, or on the only line when there is none.
 * Navigates with the keyboard because word wrap can move rows while the editor settles, which makes clicking a row unreliable.
 */
export async function openLineAtEnd(sidebar: Page): Promise<void> {
  const codeView = sidebar.getByRole('radio', { name: 'Code' });
  if (await codeView.getAttribute('aria-checked') !== 'true') await codeView.click();
  const editor = sidebar.locator('.editor-host');
  // Clicking the empty space under the code puts the cursor at the end of the document.
  const box = await editor.boundingBox();
  if (!box) throw new Error('The editor is not visible');
  await editor.click({ position: { x: box.width / 2, y: box.height - 16 } });
  await expect(editor.locator('.monaco-editor.focused')).toBeVisible();
  await sidebar.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
  await sidebar.keyboard.press('End');
  if ((await editorText(sidebar)).trim() !== '') await sidebar.keyboard.press('Enter');
}
