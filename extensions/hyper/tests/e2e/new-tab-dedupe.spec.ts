import { expect, test, type Page, type Worker } from '@playwright/test';
import { callChrome } from './helpers/chrome';
import { extensionBaseUrl, withHyper } from './helpers/extension';
import { answerNotice } from './helpers/sidebar';
import { activateTab, createTab, navigationState, openTabIds, queryTabs, tabOwnershipSummary } from './helpers/tabs';

const PAGE = 'https://space-race.test/one';

/** Opens a new tab page the way Ctrl/Cmd+T does: an active tab with no address. */
async function openNewTabPage(worker: Worker): Promise<number> {
  const tab = await callChrome<{ id: number }>(worker, 'tabs.create', { active: true });
  return tab.id;
}

/** Chromium reports Hyper's new tab page by the `chrome://newtab/` address it overrides. */
const isNewTabPage = (worker: Worker, url: string | undefined) =>
  url === 'chrome://newtab/' || url === `${extensionBaseUrl(worker)}/newtab.html`;

/** The window's new tab pages, once each has joined the space. */
async function ownedNewTabPages(worker: Worker): Promise<number[]> {
  const tabIds = (await queryTabs(worker, { currentWindow: true }))
    .filter((tab) => isNewTabPage(worker, tab.pendingUrl ?? tab.url))
    .map((tab) => tab.id as number);
  return (await tabOwnershipSummary(worker, tabIds)).allOwned ? tabIds : [];
}

/** A space shown in the window, with a page open and a new tab page opened from it. */
async function withPageAndNewTab(
  name: string,
  run: (hyper: { existing: number; page: number; sidebar: Page; worker: Worker }) => Promise<void>,
) {
  await withHyper(name, async ({ page: sidebar, worker }) => {
    const page = await createTab(worker, PAGE);
    await expect.poll(() => tabOwnershipSummary(worker, [page])).toEqual({ allOwned: true, spaceCount: 1 });
    const existing = await openNewTabPage(worker);
    // With no new tab page in the space yet, one opened from a page is kept.
    await expect.poll(() => ownedNewTabPages(worker)).toEqual([existing]);
    await run({ existing, page, sidebar, worker });
  }, { closeInitialPage: true });
}

test('a new tab opened from a new tab page is kept beside it', async () => {
  await withPageAndNewTab('new-tab-from-new-tab', async ({ existing, worker }) => {
    const opened = await openNewTabPage(worker);

    await expect.poll(() => ownedNewTabPages(worker)).toEqual([existing, opened]);
    // Long enough for any dedupe to have closed it.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(await openTabIds(worker, [existing, opened])).toEqual([existing, opened]);
    expect((await navigationState(worker, [existing, opened])).activeTabId).toBe(opened);
  });
});

test('a new tab opened from a page switches to the new tab page the space already has, and the cross keeps it', async () => {
  await withPageAndNewTab('new-tab-from-page', async ({ existing, page, sidebar, worker }) => {
    await activateTab(worker, page);
    await expect.poll(async () => (await navigationState(worker, [page])).activeTabId).toBe(page);

    const opened = await openNewTabPage(worker);

    await expect.poll(() => openTabIds(worker, [existing, page, opened])).toEqual([existing, page]);
    await expect.poll(async () => (await navigationState(worker, [existing])).activeTabId).toBe(existing);
    await answerNotice(sidebar, 'Deduplicated tab', 'No, cancel it', 'lucide-x');

    await expect.poll(async () => (await ownedNewTabPages(worker)).length).toBe(2);
    const reopened = (await ownedNewTabPages(worker)).find((tabId) => tabId !== existing);
    expect((await navigationState(worker, [existing])).activeTabId).toBe(reopened);
  });
});
