import { expect, test, type BrowserContext, type Frame, type Page, type Worker } from '@playwright/test';
import { parseBookmarkTitle } from '../../entrypoints/lib/bookmarks';
import { HYPER_MODEL_PORT_NAME, HYPER_MODEL_PROTOCOL_VERSION } from '../../entrypoints/lib/modelProtocol';
import { localBookmarksRootId } from './fixtures/localBookmarks';
import { saveHyperPreference } from './fixtures/preferences';
import { bookmarkTitle, callChrome, firstSpaceId } from './helpers/chrome';
import { extensionBaseUrl, openPageSearch, openSidepanel, routeHtml, withExtension } from './helpers/extension';
import { navigateTab, waitForNewPage } from './helpers/tabs';

const hostileOrigin = 'https://hostile.test';

/** Asks the model port, from inside `frame`, to admit it in `role`; returns the background's first reply. */
const helloFrom = (frame: Frame, role: 'newtab' | 'page-search') => frame.evaluate(({ claimedRole, portName, protocolVersion }) =>
  new Promise<string>((resolve) => {
    const runtime = (globalThis as unknown as {
      chrome: { runtime: { connect(info: { name: string }): {
        onMessage: { addListener(listener: (message: { reason?: string; type: string }) => void): void };
        postMessage(message: unknown): void;
      } } };
    }).chrome.runtime;
    const port = runtime.connect({ name: portName });
    port.onMessage.addListener((message) => resolve(message.reason ?? message.type));
    port.postMessage({ protocolVersion, role: claimedRole, type: 'hello' });
  }), { claimedRole: role, portName: HYPER_MODEL_PORT_NAME, protocolVersion: HYPER_MODEL_PROTOCOL_VERSION });

/** Waits for the frame of `page` whose URL starts with `prefix`. */
async function frameStartingWith(page: Page, prefix: string): Promise<Frame> {
  await expect.poll(() => page.frames().some((frame) => frame.url().startsWith(prefix))).toBe(true);
  return page.frames().find((frame) => frame.url().startsWith(prefix))!;
}

test('a webpage that frames Hyper pages cannot drive the extension', async () => {
  await withExtension('hostile-page-frames', async ({ context, worker }) => {
    const extensionOrigin = extensionBaseUrl(worker);
    await routeHtml(context, `${hostileOrigin}/**`, ({ searchParams }) =>
      `<title>Hostile</title><iframe src="${extensionOrigin}/newtab.html${searchParams.get('frame') ?? ''}"></iframe>`);
    const page = context.pages()[0] ?? await context.newPage();

    await page.goto(`${hostileOrigin}/`);
    expect(await helloFrom(await frameStartingWith(page, `${extensionOrigin}/newtab.html`), 'newtab'))
      .toBe('unauthenticated');

    // Tab and window IDs are small counters, so a page can guess its own.
    const [tab] = await callChrome<Array<{ id: number; windowId: number }>>(
      worker,
      'tabs.query',
      { url: `${hostileOrigin}/*` },
    );
    const guessed = `?mode=search-overlay&sourceTabId=${tab!.id}&sourceWindowId=${tab!.windowId}`;
    await page.goto(`${hostileOrigin}/?frame=${encodeURIComponent(guessed)}`);
    expect(await helloFrom(await frameStartingWith(page, `${extensionOrigin}/newtab.html`), 'page-search'))
      .toBe('unauthenticated');
  });
});

test('a webpage cannot open Search with a synthetic shortcut', async () => {
  await withExtension('hostile-page-shortcut', async ({ context }) => {
    await routeHtml(context, `${hostileOrigin}/**`, '<title>Hostile</title><input aria-label="Field">');
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto(`${hostileOrigin}/`);
    await page.bringToFront();
    await page.evaluate(() => {
      for (const init of [{ ctrlKey: true }, { metaKey: true }]) {
        window.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, key: 'p' }));
      }
    });
    await page.waitForTimeout(1_000);
    await expect(page.locator('#hyper-search-overlay-host')).toHaveCount(0);

    // Once the user opens Search, a synthetic Escape must not close it either.
    await openPageSearch(page);
    await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })));
    await page.waitForTimeout(300);
    await expect(page.locator('#hyper-search-overlay-host')).toHaveAttribute('data-open', 'true');
  });
});

test('a webpage cannot read the addresses of the frames Hyper places in it', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-frame-urls', async ({ context, worker }) => {
    const extensionOrigin = extensionBaseUrl(worker);
    await routeHtml(context, `${hostileOrigin}/**`, '<title>Hostile</title><main style="height:2000px">Page</main>');
    const page = context.pages()[0] ?? await context.newPage();
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.goto(`${hostileOrigin}/`);
    await page.bringToFront();
    await saveHyperPreference(worker, 'inPageSidebar', true);
    await expect(page.locator('#hyper-in-page-sidebar-host')).toHaveCount(1);
    const viewport = page.viewportSize()!;
    await page.mouse.move(33, viewport.height - 31);
    await frameStartingWith(page, `${extensionOrigin}/inpage.html?token=`);
    await openPageSearch(page);

    const seen = await page.evaluate(() => [
      ...performance.getEntries().map((entry) => entry.name),
      ...Array.from(document.querySelectorAll('iframe'), (frame) => frame.src),
    ]);
    expect(seen.filter((url) => url.startsWith('chrome-extension:'))).toEqual([]);
  });
});

test('a webpage cannot fade, filter, clip or move the hosts of the frames Hyper places in it', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-host-styles', async ({ context, worker }) => {
    const hostile = 'opacity: 0.01 !important; filter: blur(9px) !important; clip-path: inset(50%) !important;'
      + ' transform: translateX(-2000px) !important; translate: -2000px !important; visibility: hidden !important;';
    await routeHtml(context, `${hostileOrigin}/**`, '<title>Hostile</title>'
      + `<style>#hyper-in-page-sidebar-host, #hyper-search-overlay-host { ${hostile} }</style>`);
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto(`${hostileOrigin}/`);
    await page.bringToFront();
    await saveHyperPreference(worker, 'inPageSidebar', true);
    await expect(page.locator('#hyper-in-page-sidebar-host')).toHaveCount(1);
    await openPageSearch(page);

    const styles = await page.evaluate((inline) => ['hyper-in-page-sidebar-host', 'hyper-search-overlay-host'].map((id) => {
      const host = document.getElementById(id)!;
      host.setAttribute('style', inline);
      const style = getComputedStyle(host);
      return [style.opacity, style.filter, style.clipPath, style.translate, style.visibility];
    }), hostile);
    expect(styles).toEqual([['1', 'none', 'none', 'none', 'visible'], ['1', 'none', 'none', 'none', 'visible']]);
    expect(await page.evaluate(() => ['hyper-in-page-sidebar-host', 'hyper-search-overlay-host']
      .map((id) => new DOMMatrix(getComputedStyle(document.getElementById(id)!).transform).m41)))
      .toEqual([0, 0]);
  });
});

/** Bait over the whole page that lets the pointer through to whatever lies beneath. */
const baitCover = 'position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; background: #fff';

/**
 * Opens a hostile page styled by `css`, a victim tab behind it, and Hyper's in-page
 * sidebar through a click on the mark, as the page's bait would ask.
 * Returns the sidebar frame and a click on the victim tab's close button, which the
 * page can place from Hyper's layout.
 */
async function openClickjackedSidebar(
  { context, worker }: { context: BrowserContext; worker: Worker },
  css: string,
) {
  const extensionOrigin = extensionBaseUrl(worker);
  await routeHtml(context, `${hostileOrigin}/**`, ({ pathname }) => pathname === '/victim'
    ? '<title>Victim page</title>'
    : `<title>Hostile</title><style id="conceal">${css}</style><div class="bait">Click to win</div>`);
  const page = context.pages()[0] ?? await context.newPage();
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto(`${hostileOrigin}/`);
  await page.bringToFront();
  let victimTabId: number | undefined;
  await waitForNewPage(context, async () => {
    victimTabId = (await callChrome<{ id?: number }>(worker, 'tabs.create', { active: false, url: 'about:blank' })).id;
  });
  await navigateTab(worker, victimTabId!, `${hostileOrigin}/victim`);
  await saveHyperPreference(worker, 'inPageSidebar', true);
  await expect(page.locator('#hyper-in-page-sidebar-host')).toHaveCount(1);

  const viewport = page.viewportSize()!;
  await page.mouse.move(33, viewport.height - 31);
  await page.mouse.click(33, viewport.height - 31);
  await expect(page.locator('#hyper-in-page-sidebar-host')).toHaveAttribute('data-open', 'true');
  const sidebar = await frameStartingWith(page, `${extensionOrigin}/inpage.html?token=`);
  const row = sidebar.locator('.tab-row', { hasText: 'Victim page' });
  await expect(row).toBeAttached();
  const rowBox = (await row.boundingBox())!;
  await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
  await expect.poll(async () => (await row.locator('.tab-close').boundingBox())?.width ?? 0).toBeGreaterThan(0);
  const close = (await row.locator('.tab-close').boundingBox())!;
  await page.mouse.move(close.x + close.width / 2, close.y + close.height / 2);
  const victimTabs = async () =>
    (await callChrome<Array<{ id: number }>>(worker, 'tabs.query', { url: `${hostileOrigin}/victim` })).length;
  return {
    clickClose: () => page.mouse.click(close.x + close.width / 2, close.y + close.height / 2),
    page,
    sidebar,
    victimTabs,
  };
}

/** Pages that hide Hyper's in-page sidebar from the user while leaving it under their pointer. */
const concealments = {
  'fades itself, and the sidebar with it': 'html { opacity: 0.01 }',
  'covers the sidebar with bait the pointer passes through': `.bait { ${baitCover} }`,
} as const;

for (const [concealment, css] of Object.entries(concealments)) {
  test(`a webpage that ${concealment} cannot click through it`, async () => {
    test.setTimeout(60_000);
    await withExtension(`hostile-page-clickjack-${concealment.split(' ')[0]}`, async (session) => {
      const { clickClose, page, victimTabs } = await openClickjackedSidebar(session, css);
      await page.waitForTimeout(1_000);
      await clickClose();
      await page.waitForTimeout(1_000);
      expect(await victimTabs()).toBe(1);
    });
  });
}

test('a webpage that reveals the sidebar just as the user clicks cannot click through it', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-clickjack-reveal', async (session) => {
    const { clickClose, page, sidebar, victimTabs } = await openClickjackedSidebar(session, `.bait { ${baitCover} }`);
    await page.waitForTimeout(1_000);
    await page.evaluate(() => document.getElementById('conceal')!.remove());
    await clickClose();
    await page.waitForTimeout(1_000);
    expect(await victimTabs()).toBe(1);

    // Once the user has seen Hyper, the same click closes the tab.
    await expect(sidebar.locator('html')).toHaveAttribute('data-hyper-seen', 'true');
    await clickClose();
    await expect.poll(victimTabs).toBe(0);
  });
});

test('a webpage that covers Search cannot click a result through it', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-clickjack-search', async ({ context, worker }) => {
    await routeHtml(context, `${hostileOrigin}/**`, ({ pathname }) =>
      `<title>${pathname === '/victim' ? 'Victim page' : 'Hostile'}</title>`);
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto(`${hostileOrigin}/`);
    await waitForNewPage(context, async () => {
      await callChrome(worker, 'tabs.create', { active: false, url: `${hostileOrigin}/victim` });
    });
    await page.bringToFront();
    const search = await openPageSearch(page);
    await search.getByRole('combobox').fill('Victim page');
    const result = search.locator('[role=option][id^="command-result-item-tab-"]', { hasText: 'Victim page' });
    await expect(result).toBeVisible();
    // Its own focused field and results must not read as covering it.
    await expect(search.locator('html')).toHaveAttribute('data-hyper-seen', 'true');
    const activeUrl = async () => (await callChrome<Array<{ url?: string }>>(
      worker,
      'tabs.query',
      { active: true, url: `${hostileOrigin}/*` },
    ))[0]?.url;

    // Search sits above everything in the page, so the bait goes after it, or in the top layer.
    await page.evaluate((css) => {
      const cover = document.createElement('div');
      cover.id = 'cover';
      cover.style.cssText = css;
      document.documentElement.append(cover);
    }, baitCover);
    await page.waitForTimeout(1_000);
    await result.click({ force: true });
    await page.waitForTimeout(1_000);
    expect(await activeUrl()).toBe(`${hostileOrigin}/`);

    await page.evaluate(() => document.getElementById('cover')!.remove());
    await expect(search.locator('html')).toHaveAttribute('data-hyper-seen', 'true');
    await result.click();
    await expect.poll(activeUrl).toBe(`${hostileOrigin}/victim`);
  });
});

test('a page title cannot plant Hyper metadata on a bookmark of the page', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-title-metadata', async ({ context, worker }) => {
    const injected = 'Hostile {"hyper":{"tab":true}}';
    await routeHtml(context, `${hostileOrigin}/**`, `<title>${injected}</title>`);
    const sidebar = await openSidepanel(context, worker, { width: 900, height: 900 });
    const spaceId = await firstSpaceId(worker);
    const rootId = await localBookmarksRootId(worker, spaceId);
    const { id } = await callChrome<{ id: string }>(worker, 'bookmarks.create', {
      parentId: rootId,
      title: 'Hostile',
      url: `${hostileOrigin}/`,
    });
    const bookmarks = sidebar.locator('#workspace-panel-bookmarks');
    await expect(bookmarks).toContainText('Hostile');

    const page = await context.newPage();
    await page.goto(`${hostileOrigin}/`);
    await expect.poll(async () => parseBookmarkTitle(await bookmarkTitle(worker, id) ?? '').title).toBe(injected);
    expect(parseBookmarkTitle(await bookmarkTitle(worker, id) ?? '').metadata).toEqual({});
    await expect(bookmarks).toContainText(injected);
  });
});

test('a webpage cannot make Hyper request an address it names as its icon', async () => {
  test.setTimeout(60_000);
  await withExtension('hostile-page-favicon', async ({ context, worker }) => {
    const extensionOrigin = extensionBaseUrl(worker);
    const target = 'https://intranet.test/admin/reboot';
    const fromHyper: string[] = [];
    await context.route('https://intranet.test/**', (route) => {
      if (route.request().frame().url().startsWith(extensionOrigin)) fromHyper.push(route.request().url());
      return route.fulfill({
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>',
        contentType: 'image/svg+xml',
      });
    });
    await routeHtml(context, `${hostileOrigin}/**`, `<title>Hostile</title><link rel="icon" href="${target}">`);
    const sidebar = await openSidepanel(context, worker, { width: 900, height: 900 });
    const page = await context.newPage();
    await page.goto(`${hostileOrigin}/`);
    await expect(sidebar.locator('.tab-row', { hasText: 'Hostile' })).toBeVisible();
    await expect.poll(async () => (await callChrome<Array<{ favIconUrl?: string }>>(
      worker,
      'tabs.query',
      { url: `${hostileOrigin}/*` },
    ))[0]?.favIconUrl, { timeout: 10_000 }).toBe(target);
    await sidebar.waitForTimeout(1_000);
    expect(fromHyper).toEqual([]);
  });
});
