import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { callChrome } from './helpers/chrome';
import { routeLinkPage, withHyper } from './helpers/extension';
import { saveHyperPreference } from './fixtures/preferences';
import { answerNotice, backedTabOrder } from './helpers/sidebar';
import { createTab, navigationState, pageAtUrl, tabOwnershipSummary, tabsUnder } from './helpers/tabs';

const ORIGINAL = 'https://dedupe.test/one';
const LINK_PAGE = 'https://dedupe.test/two';

async function activate(worker: Worker, tabId: number) {
  const tab = await callChrome<{ windowId: number }>(worker, 'tabs.get', tabId);
  await callChrome(worker, 'tabs.update', tabId, { active: true });
  await callChrome(worker, 'windows.update', tab.windowId, { focused: true });
}

/** Opens the original page and a page linking to it, with the link page active. */
async function withDuplicateLink(
  run: (hyper: { context: BrowserContext; original: number; page: Page; source: Page; sourceTab: number; worker: Worker }) => Promise<void>,
) {
  await withHyper('dedupe-cancel', async ({ context, page, worker }) => {
    await routeLinkPage(context, /^https:\/\/dedupe\.test\//, 'Dedupe page', ORIGINAL);
    await page.setViewportSize({ width: 720, height: 900 });
    await expect(page.locator('.space-pagination-dot')).toHaveCount(1);
    const original = await createTab(worker, ORIGINAL);
    const sourceTab = await createTab(worker, LINK_PAGE);
    await expect.poll(() => tabOwnershipSummary(worker, [original, sourceTab]))
      .toEqual({ allOwned: true, spaceCount: 1 });
    await activate(worker, sourceTab);
    await expect.poll(async () => (await navigationState(worker, [original, sourceTab])).activeTabId).toBe(sourceTab);
    const source = await pageAtUrl(context, LINK_PAGE);
    await run({ context, original, page, source, sourceTab, worker });
  }, { closeInitialPage: true });
}

const cancelDedupe = (page: Page) => answerNotice(page, 'Deduplicated tab', 'No, cancel it', 'lucide-x');

const allTabUrls = (worker: Worker) => tabsUnder(worker, 'https://dedupe.test/');

test('following a link to a page already open dedupes, and the cross lets the link open after all', async () => {
  await withDuplicateLink(async ({ original, page, source, sourceTab, worker }) => {
    await source.click('#same');

    await expect.poll(() => navigationState(worker, [original, sourceTab])).toMatchObject({
      activeTabId: original,
      urlsByTabId: { [original]: ORIGINAL, [sourceTab]: LINK_PAGE },
    });
    await cancelDedupe(page);

    await expect.poll(() => navigationState(worker, [original, sourceTab])).toMatchObject({
      activeTabId: sourceTab,
      urlsByTabId: { [original]: ORIGINAL, [sourceTab]: ORIGINAL },
    });
    // The kept duplicate is the user's choice, so it is neither deduped again nor offered dedupe.
    await page.waitForTimeout(1_500);
    expect((await navigationState(worker, [original, sourceTab])).urlsByTabId[sourceTab]).toBe(ORIGINAL);
    await expect(page.locator('.topbar .countdown-notice')).toHaveCount(0);
  });
});

test('a page opening a tab already open closes it, and the cross reopens it', async () => {
  await withDuplicateLink(async ({ original, page, source, sourceTab, worker }) => {
    await source.click('#new');

    await expect.poll(() => navigationState(worker, [original, sourceTab])).toMatchObject({ activeTabId: original });
    await expect.poll(async () => (await allTabUrls(worker)).length).toBe(2);
    await cancelDedupe(page);

    await expect.poll(async () => (await allTabUrls(worker)).filter((tab) => tab.url === ORIGINAL))
      .toEqual([
        { active: false, id: original, url: ORIGINAL },
        expect.objectContaining({ active: true, url: ORIGINAL }),
      ]);
    await page.waitForTimeout(1_500);
    expect((await allTabUrls(worker)).length).toBe(3);
    await expect(page.locator('.topbar .countdown-notice')).toHaveCount(0);
  });
});

test('once a dedupe can no longer be cancelled, the kept tab takes the closed one\'s place', async () => {
  await withDuplicateLink(async ({ original, page, source, sourceTab, worker }) => {
    await saveHyperPreference(worker, 'timedMessageSeconds', 3);
    await expect.poll(() => backedTabOrder(page, [original, sourceTab])).toEqual([original, sourceTab]);

    // The new tab opens just after the page linking to it, so that is where the original goes.
    await source.click('#new');
    await expect(page.locator('.topbar .countdown-notice').getByRole('status')).toHaveText('Deduplicated tab');
    await expect(page.locator('.topbar .countdown-notice')).toHaveCount(0, { timeout: 6_000 });

    await expect.poll(() => backedTabOrder(page, [original, sourceTab])).toEqual([sourceTab, original]);
  });
});

test('a link from another app to a page already open is deduped, and Undo opens it after all', async () => {
  await withDuplicateLink(async ({ original, page, sourceTab, worker }) => {
    // A tab opened through the API arrives like a link from outside the browser.
    await createTab(worker, ORIGINAL);

    await expect.poll(() => navigationState(worker, [original, sourceTab])).toMatchObject({ activeTabId: original });
    await expect.poll(async () => (await allTabUrls(worker)).length).toBe(2);
    await answerNotice(page, 'Deduplicated tab', 'Undo', 'lucide-undo-2');

    await expect.poll(async () => (await allTabUrls(worker)).filter((tab) => tab.url === ORIGINAL))
      .toEqual([
        { active: false, id: original, url: ORIGINAL },
        expect.objectContaining({ active: true, url: ORIGINAL }),
      ]);
    await page.waitForTimeout(1_500);
    expect((await allTabUrls(worker)).length).toBe(3);
    await expect(page.locator('.topbar .countdown-notice')).toHaveCount(0);
  });
});

test('at Max a link opened in the background is prevented, and Undo opens it after all, still behind', async () => {
  await withDuplicateLink(async ({ original, page, source, sourceTab, worker }) => {
    await saveHyperPreference(worker, 'deduplication', 'max');
    await source.click('#same', { modifiers: ['ControlOrMeta'] });

    await expect.poll(() => navigationState(worker, [original, sourceTab])).toMatchObject({ activeTabId: original });
    await expect.poll(async () => (await allTabUrls(worker)).length).toBe(2);
    await answerNotice(page, 'Duplicate prevented', 'Undo', 'lucide-undo-2');

    await expect.poll(async () => (await allTabUrls(worker)).filter((tab) => tab.url === ORIGINAL))
      .toEqual([
        { active: false, id: original, url: ORIGINAL },
        expect.objectContaining({ active: false, url: ORIGINAL }),
      ]);
    await expect.poll(async () => (await navigationState(worker, [sourceTab])).activeTabId).toBe(sourceTab);
  });
});

test('at None a page opening a tab already open keeps both, offering nothing', async () => {
  await withDuplicateLink(async ({ page, source, worker }) => {
    await saveHyperPreference(worker, 'deduplication', 'none');
    await source.click('#new');

    await expect.poll(async () => (await allTabUrls(worker)).length).toBe(3);
    await page.waitForTimeout(1_500);
    expect((await allTabUrls(worker)).length).toBe(3);
    await expect(page.locator('.topbar .countdown-notice')).toHaveCount(0);
  });
});
