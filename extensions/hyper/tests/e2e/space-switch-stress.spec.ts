import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { readActiveSpaceId } from './fixtures/activeSpace';
import { waitForActivationQuiescence } from './fixtures/activation';
import { localBookmarksRootId } from './fixtures/localBookmarks';
import { allBookmarks, bookmarkParentId, callChrome, seedBookmarks, visibleTitle } from './helpers/chrome';
import type { ExtensionGlobal } from './helpers/extensionGlobal';
import { extensionBaseUrl, sidepanelUrl, withProfile } from './helpers/extension';
import { pressAndPull, selectSpace, spaceDot, spaceDotById } from './helpers/sidebar';
import { spaceIdByTitle } from './helpers/spaces';
import { createTab, queryTabs, tabOwnership } from './helpers/tabs';
import { tabUrl } from '../../entrypoints/lib/urlIdentity';

const url = (name: string) => `https://space-race.test/${name}`;

interface TabEvent {
  at: number;
  id: number;
  kind: 'activated' | 'attached' | 'created' | 'detached' | 'removed';
  url?: string;
  windowId?: number;
}

async function observerWorker(context: BrowserContext): Promise<Worker> {
  return context.serviceWorkers().find((candidate) => candidate.url().endsWith('/observer.js')) ??
    context.waitForEvent('serviceworker', { predicate: (candidate) => candidate.url().endsWith('/observer.js') });
}

const startRecording = (observer: Worker) => observer.evaluate(() => {
  const scope = globalThis as unknown as ExtensionGlobal & { stressEvents?: unknown[]; stressInstalled?: boolean };
  scope.stressEvents = [];
  if (scope.stressInstalled) return;
  scope.stressInstalled = true;
  const push = (event: Record<string, unknown>) => scope.stressEvents?.push({ at: Date.now(), ...event });
  const { tabs } = scope.chrome;
  tabs.onCreated.addListener((tab) => push({ id: tab.id, kind: 'created', url: tab.pendingUrl ?? tab.url, windowId: tab.windowId }));
  tabs.onRemoved.addListener((id, info) => push({ id, kind: 'removed', windowId: info.windowId }));
  tabs.onAttached.addListener((id, info) => push({ id, kind: 'attached', windowId: info.newWindowId }));
  tabs.onDetached.addListener((id, info) => push({ id, kind: 'detached', windowId: info.oldWindowId }));
  tabs.onActivated.addListener((info) => push({ id: info.tabId, kind: 'activated', windowId: info.windowId }));
});

const takeEvents = (observer: Worker) => observer.evaluate(() => {
  const scope = globalThis as unknown as { stressEvents?: TabEvent[] };
  const events = scope.stressEvents ?? [];
  scope.stressEvents = [];
  return events;
}) as Promise<TabEvent[]>;

interface HyperTabCall {
  args: string;
  id?: number;
  kind: 'create' | 'remove';
  stack: string;
}

/** Wraps Hyper's own tabs.create and tabs.remove so each unexpected tab names its caller. */
const traceHyperTabCalls = (worker: Worker) => worker.evaluate(() => {
  const scope = globalThis as unknown as ExtensionGlobal & { hyperTabCalls?: HyperTabCall[] };
  if (scope.hyperTabCalls) return;
  scope.hyperTabCalls = [];
  const tabs = scope.chrome.tabs as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const create = tabs.create!.bind(tabs);
  const remove = tabs.remove!.bind(tabs);
  tabs.create = async (...args: unknown[]) => {
    const stack = new Error().stack ?? '';
    const tab = await create(...args) as { id?: number };
    scope.hyperTabCalls?.push({ args: JSON.stringify(args), id: tab?.id, kind: 'create', stack });
    return tab;
  };
  tabs.remove = (...args: unknown[]) => {
    scope.hyperTabCalls?.push({ args: JSON.stringify(args), kind: 'remove', stack: new Error().stack ?? '' });
    return remove(...args);
  };
});

const takeHyperTabCalls = (worker: Worker) => worker.evaluate(() => {
  const scope = globalThis as unknown as { hyperTabCalls?: HyperTabCall[] };
  const calls = scope.hyperTabCalls ?? [];
  scope.hyperTabCalls = [];
  return calls;
}) as Promise<HyperTabCall[]>;

test('switching spaces, moving tabs between windows and moving folders never opens or closes unrelated tabs', () => withProfile('space-switch-stress', async (profile) => {
  test.setTimeout(480_000);
  const { context, page, worker } = await profile.launchHyper({
    closeInitialPage: true,
    extraExtensionPaths: [resolve('tests/e2e/fixtures/tab-observer')],
  });
  page.setDefaultTimeout(10_000);
  const observer = await observerWorker(context);
  const progress = (message: string) => console.log(`[stress] ${message}`);
  const firstWindowId = (await queryTabs(worker, { url: `${extensionBaseUrl(worker)}/sidepanel.html` }))[0]!.windowId;

  // Three spaces with three tabs each in the first window.
  const space1 = (await spaceIdByTitle(worker, 'Space 1'))!;
  const spacesFolderId = (await allBookmarks(worker)).find((node) =>
    visibleTitle(node.title) === 'spaces')!.id;
  const { space2, space3 } = await seedBookmarks<'space2' | 'space3'>(worker, [
    { key: 'space2', title: 'Space 2' },
    { key: 'space3', title: 'Space 3' },
  ], spacesFolderId);
  await expect(page.locator('.space-pagination-dot')).toHaveCount(3);
  const titles: Record<string, string> = { [space1]: 'Space 1', [space2]: 'Space 2', [space3]: 'Space 3' };
  const testTabIds = new Set<number>();
  const open = async (name: string, windowId = firstWindowId) => {
    const id = await createTab(worker, url(name), { windowId });
    testTabIds.add(id);
    return id;
  };
  const tabsBySpace: Record<string, number[]> = {};
  for (const [spaceId, prefix] of [[space1, 'a'], [space2, 'b'], [space3, 'c']] as const) {
    await selectSpace(page, titles[spaceId]!);
    tabsBySpace[spaceId] = [];
    for (let index = 1; index <= 3; index += 1) tabsBySpace[spaceId]!.push(await open(`${prefix}${index}`));
    await expect.poll(async () => (await tabOwnership(worker, tabsBySpace[spaceId]!))
      .every((ownership) => ownership?.spaceId === spaceId), { timeout: 15_000 }).toBe(true);
  }

  // A bookmark folder in Space 1 whose first bookmark is open, linked, in Space 1.
  await selectSpace(page, 'Space 1');
  const space1Bookmarks = await localBookmarksRootId(worker, space1);
  const space2Bookmarks = await localBookmarksRootId(worker, space2);
  const { folder } = await seedBookmarks<'folder'>(worker, [{
    key: 'folder',
    title: 'Reading',
    children: [
      { title: 'Reading 1', url: url('r1') },
      { title: 'Reading 2', url: url('r2') },
    ],
  }], space1Bookmarks);
  await page.getByRole('tab', { name: 'Bookmarks' }).click().catch(() => undefined);
  const folderRow = page.locator(`[data-bookmark-node-id="${folder}"]`);
  await expect(folderRow).toBeVisible();
  await folderRow.locator('.folder-item').click();
  progress('opening Reading 1');
  await page.getByRole('button', { name: 'Reading 1', exact: true }).click();
  await expect.poll(async () => (await queryTabs(worker)).filter((tab) => tabUrl(tab) === url('r1')).length).toBe(1);
  const readingTabId = (await queryTabs(worker)).find((tab) => tabUrl(tab) === url('r1'))!.id!;
  testTabIds.add(readingTabId);
  tabsBySpace[space1]!.push(readingTabId);
  await page.getByRole('tab', { name: 'Tabs' }).click().catch(() => undefined);

  // A second window with its own sidebar and a tab in each space.
  progress('opening window 2');
  const [secondPage] = await Promise.all([
    context.waitForEvent('page'),
    callChrome(worker, 'windows.create', { focused: false, url: sidepanelUrl(worker) }),
  ]);
  secondPage.setDefaultTimeout(10_000);
  await secondPage.waitForLoadState('domcontentloaded');
  const secondSidebarTab = (await queryTabs(worker, { url: sidepanelUrl(worker) }))
    .find((tab) => tab.windowId !== firstWindowId)!;
  const secondWindowId = secondSidebarTab.windowId!;
  await callChrome(worker, 'tabs.update', secondSidebarTab.id, { pinned: true });
  const w2StartId = await createTab(worker, url('w2-start'), { windowId: secondWindowId });
  await expect(secondPage.locator('.space-pagination-dot')).toHaveCount(3);
  testTabIds.add(w2StartId);
  const secondTabsBySpace: Record<string, number[]> = {};
  for (const [spaceId, name] of [[space1, 'w2a'], [space2, 'w2b'], [space3, 'w2c']] as const) {
    await selectSpace(secondPage, titles[spaceId]!);
    secondTabsBySpace[spaceId] = [await open(name, secondWindowId)];
    await expect.poll(async () => (await tabOwnership(worker, secondTabsBySpace[spaceId]!))
      .every((ownership) => ownership?.spaceId === spaceId), { timeout: 15_000 }).toBe(true);
  }
  await waitForActivationQuiescence(worker);
  progress('setup done');

  const anomalies: string[] = [];
  const removedByTest = new Set<number>();
  // An empty space's provisional blank tab opens and closes by design; it is noted, not failed.
  const blankTabIds = new Set<number>();
  const settle = async () => {
    await waitForActivationQuiescence(page);
    await waitForActivationQuiescence(secondPage);
    await page.waitForTimeout(2_500);
  };
  const check = async (step: string) => {
    await settle();
    const events = await takeEvents(observer);
    for (const event of events) {
      if (event.kind === 'created' && event.url === 'chrome://newtab/') blankTabIds.add(event.id);
    }
    const blanks = events.filter((event) => blankTabIds.has(event.id) && (event.kind === 'created' || event.kind === 'removed'));
    if (blanks.length > 0) progress(`${step}: blank tabs ${blanks.map((event) => `${event.kind} ${event.id} w${event.windowId}`).join('; ')}`);
    const created = events.filter((event) => event.kind === 'created' && !blankTabIds.has(event.id));
    const removed = events.filter((event) => event.kind === 'removed' && !removedByTest.has(event.id) && !blankTabIds.has(event.id));
    const describe = (event: TabEvent) => `${event.kind} ${event.id} ${event.url ?? ''} w${event.windowId}`;
    const calls = await takeHyperTabCalls(worker);
    if (created.length > 0 || removed.length > 0) {
      const ids = new Set([...created, ...removed].map((event) => event.id));
      for (const call of calls) {
        if ((call.id !== undefined && ids.has(call.id)) || [...ids].some((id) => call.args.includes(String(id)))) {
          console.log(`[stress] ${step}: hyper ${call.kind} ${call.id ?? ''} ${call.args}\n${call.stack}`);
        }
      }
      anomalies.push(`${step}: ${[...created, ...removed].map(describe).join('; ')}`);
    }
    const tabs = await queryTabs(worker);
    const urls = tabs.map((tab) => tabUrl(tab) ?? '');
    const duplicates = urls.filter((value, index) => value.startsWith('https://') && urls.indexOf(value) !== index);
    if (duplicates.length > 0) anomalies.push(`${step}: duplicate tabs ${duplicates.join(', ')}`);
    for (const windowId of [firstWindowId, secondWindowId]) {
      const activeSpace = await readActiveSpaceId(worker, windowId);
      const windowTabs = tabs.filter((tab) => tab.windowId === windowId && !tab.pinned);
      const ownerships = await tabOwnership(worker, windowTabs.map((tab) => tab.id!));
      const active = windowTabs.find((tab) => tab.active);
      const activeOwner = active ? ownerships[windowTabs.indexOf(active)]?.spaceId : undefined;
      if (active && activeOwner !== activeSpace) {
        anomalies.push(`${step}: w${windowId} shows ${titles[activeSpace ?? ''] ?? activeSpace} but its active tab ${tabUrl(active)} is in ${titles[activeOwner ?? ''] ?? activeOwner}`);
      }
      const groups = await callChrome<Array<{ collapsed: boolean; id: number }>>(worker, 'tabGroups.query', { windowId });
      windowTabs.forEach((tab, index) => {
        const owner = ownerships[index]?.spaceId;
        const group = groups.find((candidate) => candidate.id === tab.groupId);
        if (owner === undefined) anomalies.push(`${step}: w${windowId} tab ${tabUrl(tab)} has no space`);
        else if (owner !== activeSpace && group && !group.collapsed) {
          anomalies.push(`${step}: w${windowId} shows ${titles[activeSpace ?? '']} but ${tabUrl(tab)} of ${titles[owner]} is expanded`);
        }
      });
    }
    console.log(`[stress] ${step}: ${events.length} events, anomalies so far ${anomalies.length}`);
  };
  const clickDot = (target: Page, title: string) => spaceDot(target, title).click({ noWaitAfter: true });
  const rapid = async (target: Page, sequence: string[], gapMs: number) => {
    for (const title of sequence) {
      await clickDot(target, title);
      if (gapMs > 0) await target.waitForTimeout(gapMs);
    }
  };
  const moveTab = (tabId: number, windowId: number) =>
    callChrome(worker, 'tabs.move', tabId, { index: -1, windowId });

  {
    const tabs = await queryTabs(worker);
    for (const tab of tabs) if (tabUrl(tab) === 'chrome://newtab/') blankTabIds.add(tab.id!);
    const owners = await tabOwnership(worker, tabs.map((tab) => tab.id!));
    tabs.forEach((tab, index) => progress(`tab ${tab.id} w${tab.windowId} ${tabUrl(tab)} ${titles[owners[index]?.spaceId ?? ''] ?? '-'}${tab.pinned ? ' pinned' : ''}`));
  }
  await traceHyperTabCalls(worker);
  await startRecording(observer);
  await check('baseline');

  for (const gap of [0, 40, 120, 300]) {
    await rapid(page, ['Space 2', 'Space 3', 'Space 1', 'Space 3', 'Space 2', 'Space 1'], gap);
    await check(`rapid switching in window 1, ${gap}ms apart`);
    await rapid(secondPage, ['Space 3', 'Space 1', 'Space 2', 'Space 1'], gap);
    await check(`rapid switching in window 2, ${gap}ms apart`);
    await Promise.all([
      rapid(page, ['Space 3', 'Space 2', 'Space 1'], gap),
      rapid(secondPage, ['Space 2', 'Space 3', 'Space 1'], gap),
    ]);
    await check(`rapid switching in both windows, ${gap}ms apart`);
  }

  // A browser activation of another space's tab while the sidebar switches.
  for (let iteration = 0; iteration < 3; iteration += 1) {
    await Promise.all([
      clickDot(page, 'Space 2'),
      callChrome(worker, 'tabs.update', tabsBySpace[space3]![1], { active: true }),
    ]);
    await check(`dot click racing a tab-strip activation ${iteration}`);
  }

  // Tabs move between windows while both windows switch spaces.
  await selectSpace(page, 'Space 2');
  await selectSpace(secondPage, 'Space 3');
  const travelling = tabsBySpace[space2]![0]!;
  await moveTab(travelling, secondWindowId);
  await check('a Space 2 tab moves into window 2, which shows Space 3');
  await rapid(page, ['Space 1', 'Space 2', 'Space 3', 'Space 2'], 40);
  await check('window 1 switches after losing a tab');
  await Promise.all([moveTab(travelling, firstWindowId), rapid(page, ['Space 1', 'Space 3'], 40)]);
  await check('the tab moves back while window 1 switches');
  await Promise.all([
    moveTab(tabsBySpace[space1]![1]!, secondWindowId),
    rapid(secondPage, ['Space 1', 'Space 2'], 40),
    rapid(page, ['Space 1', 'Space 2'], 40),
  ]);
  await check('a tab moves to window 2 while both windows switch');
  await Promise.all([
    moveTab(tabsBySpace[space1]![1]!, firstWindowId),
    moveTab(secondTabsBySpace[space2]![0]!, firstWindowId),
    rapid(page, ['Space 3', 'Space 1'], 40),
  ]);
  await check('two tabs move into window 1 while it switches');
  for (let iteration = 0; iteration < 3; iteration += 1) {
    const lone = tabsBySpace[space3]![2]!;
    await Promise.all([moveTab(lone, secondWindowId), rapid(secondPage, ['Space 2', 'Space 1'], 0)]);
    await Promise.all([moveTab(lone, firstWindowId), rapid(page, ['Space 3', 'Space 2'], 0)]);
    await check(`ping-pong ${iteration}`);
  }

  // Tabs torn off into their own window and dragged back, which closes that window.
  const tearOff = (tabId: number) => callChrome(worker, 'windows.create', { focused: true, tabId });
  for (let iteration = 0; iteration < 3; iteration += 1) {
    await selectSpace(page, 'Space 2');
    const torn = tabsBySpace[space2]![1]!;
    await callChrome(worker, 'tabs.update', torn, { active: true });
    await tearOff(torn);
    await check(`a Space 2 tab is torn off ${iteration}`);
    await Promise.all([moveTab(torn, firstWindowId), rapid(page, ['Space 1', 'Space 3'], 40)]);
    await check(`the torn-off tab returns while window 1 switches ${iteration}`);
    const tornOther = tabsBySpace[space1]![0]!;
    await tearOff(tornOther);
    await Promise.all([moveTab(tornOther, secondWindowId), rapid(secondPage, ['Space 3', 'Space 1'], 40)]);
    await check(`a Space 1 tab is torn off and dropped in window 2 ${iteration}`);
    await tearOff(tornOther);
    await moveTab(tornOther, firstWindowId);
    await Promise.all([rapid(page, ['Space 1', 'Space 2', 'Space 1'], 0), rapid(secondPage, ['Space 2', 'Space 1'], 0)]);
    await check(`the Space 1 tab returns through its own window ${iteration}`);
  }

  // The Reading folder, whose bookmark is open, moves to global bookmarks and to other spaces.
  await selectSpace(page, 'Space 1');
  await page.getByRole('tab', { name: 'Bookmarks' }).click().catch(() => undefined);
  const globalButton = page.getByRole('button', { name: 'Global bookmarks' });
  const dropOn = async (source: ReturnType<Page['locator']>, target: ReturnType<Page['locator']>) => {
    await expect(source).toBeVisible();
    await pressAndPull(page, source, 3);
    const bounds = await target.boundingBox();
    if (!bounds) throw new Error('Drop target was not measurable');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 8 });
    await page.waitForTimeout(150);
    await page.mouse.up();
  };
  const globalRootId = (await allBookmarks(worker)).find((node) =>
    visibleTitle(node.title) === 'bookmarks' && !node.title.includes('spaceBookmarks') &&
    node.parentId && !node.title.includes('{'))?.id;
  for (let iteration = 0; iteration < 2; iteration += 1) {
    await dropOn(folderRow.locator('.folder-item'), globalButton);
    await expect.poll(() => bookmarkParentId(worker, folder)).toBe(globalRootId);
    await check(`folder ${iteration} moves to global bookmarks`);
    await page.keyboard.press('Escape');
    await rapid(page, ['Space 2', 'Space 3', 'Space 1'], 40);
    await check(`switching after folder ${iteration} went global`);
    await globalButton.click();
    // The panel expands from the button; until the space beneath goes, a press there lands on that space.
    await expect(page.locator('.space-panel:not(.global-bookmarks-panel)')).toHaveCount(0);
    const globalFolder = page.locator(`#global-bookmarks-panel [data-bookmark-node-id="${folder}"] .folder-item`);
    await dropOn(globalFolder, spaceDotById(page, space2));
    await expect.poll(() => bookmarkParentId(worker, folder)).toBe(space2Bookmarks);
    await check(`folder ${iteration} moves from global to Space 2`);
    await Promise.all([rapid(page, ['Space 2', 'Space 1', 'Space 2'], 40), moveTab(readingTabId, secondWindowId)]);
    await check(`switching while the folder's open tab moves windows ${iteration}`);
    await moveTab(readingTabId, firstWindowId);
    await selectSpace(page, 'Space 2');
    await page.getByRole('tab', { name: 'Bookmarks' }).click().catch(() => undefined);
    await dropOn(page.locator(`[data-bookmark-node-id="${folder}"] .folder-item`), spaceDotById(page, space1));
    await expect.poll(() => bookmarkParentId(worker, folder)).toBe(space1Bookmarks);
    await check(`folder ${iteration} moves back to Space 1`);
    await rapid(page, ['Space 1', 'Space 3', 'Space 1'], 0);
    await check(`switching after folder ${iteration} came back`);
    await selectSpace(page, 'Space 1');
  }

  expect(anomalies).toEqual([]);
}));
