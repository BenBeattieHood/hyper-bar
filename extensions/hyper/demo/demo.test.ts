import { connectFakeBrowser, openFakeBrowserPort } from '@hyper/fake-browser';
import { expect, it, vi } from 'vitest';
import { deriveSpaces, isSpaceTabsFolder, spaceUsesAutofolders, visibleBookmarkTitle, type BookmarkNode } from '../entrypoints/lib/bookmarks';
import { createHyperModelClient } from '../entrypoints/lib/modelClient';
import type { HyperSidebarProjection } from '../entrypoints/lib/modelPort';
import { startDemoBrowser } from './background';
import { DEMO_WINDOW_ID, demoFolderPages, demoProfile, isDemoFolder, type DemoBookmark } from './profile';

type Outline = string | { children: Outline[]; title: string };
/** A bookmark's title, or a folder's title with its children's. */
const outline = (node: BookmarkNode): Outline => node.url === undefined
  ? { children: (node.children ?? []).map(outline), title: visibleBookmarkTitle(node) }
  : visibleBookmarkTitle(node);
/** What a seeded `bookmark` should look like. */
const expectedOutline = (bookmark: DemoBookmark): Outline => isDemoFolder(bookmark)
  ? { children: bookmark.children.map(expectedOutline), title: bookmark.title }
  : bookmark.title;
/** A tab folder's title with its children's, or a tab's address. */
const tabOutline = (node: BookmarkNode): Outline => node.url === undefined
  ? { children: (node.children ?? []).map(tabOutline), title: visibleBookmarkTitle(node) }
  : node.url;
/** What a seeded space's tab list should look like. */
const expectedTabOutline = (bookmark: DemoBookmark): Outline => isDemoFolder(bookmark)
  ? { children: bookmark.children.map(expectedTabOutline), title: bookmark.title }
  : bookmark.url;
/** The node with `id` anywhere in `nodes`. */
const findNode = (nodes: readonly BookmarkNode[], id: string): BookmarkNode | undefined => {
  for (const node of nodes) {
    const found = node.id === id ? node : findNode(node.children ?? [], id);
    if (found) return found;
  }
  return undefined;
};

// Seeding sends more intents than the reconciler's read burst, so later reads wait at its paced rate.
const SEEDING_TIMEOUT_MS = 30_000;

it('seeds the demo profile through the real background and serves it to a page', async () => {
  const channel = new MessageChannel();
  // The background has no way to stop, so the fake stays installed until this file's isolated run ends.
  const started = startDemoBrowser(channel.port1, { navigationDelays: { commitMs: 1, loadMs: 1 } });
  const page = await connectFakeBrowser(openFakeBrowserPort(channel.port2), {
    kind: 'page',
    url: '/sidepanel.html',
    windowId: DEMO_WINDOW_ID,
  });
  const host = await started;

  let projection: HyperSidebarProjection | undefined;
  const client = createHyperModelClient<HyperSidebarProjection>({
    connect: (name) => page.api.runtime.connect({ name }),
    onProjection: (next) => {
      projection = next;
    },
    role: 'sidebar',
    windowId: DEMO_WINDOW_ID,
  });
  await vi.waitFor(() => expect(projection?.hyper.spaces).toHaveLength(demoProfile.spaces.length), { timeout: 5_000 });

  const { bookmarkTree, hyper, preferences, tabOwnerships, tabs, window } = projection!;
  const urlsOf = (spaceId: string) => tabs.flatMap((tab) => tab.id !== undefined && tabOwnerships[tab.id]?.spaceId === spaceId ? [tab.url] : []);
  expect(hyper.spaces.map((space) => ({
    bookmarks: hyper.localBookmarksBySpaceId[space.id]?.map(outline),
    tabList: findNode(bookmarkTree, space.id)?.children?.find((child) => isSpaceTabsFolder(child))?.children?.map(tabOutline),
    tabs: urlsOf(space.id),
    title: space.title,
  }))).toEqual(demoProfile.spaces.map((space) => ({
    bookmarks: space.bookmarks.map(expectedOutline),
    tabList: space.tabs.map(expectedTabOutline),
    tabs: [...demoFolderPages(space.tabs).map((page) => page.url), ...(space === demoProfile.spaces[0] ? ['chrome://newtab/'] : [])],
    title: space.title,
  })));
  expect(host.snapshot().windows[0]?.tabs?.find((tab) => tab.active)).toMatchObject({ url: 'chrome://newtab/' });
  // The tab folders are the profile's own, so no space gathers its tabs by site, and nor will a new one.
  expect(preferences.autofolders).toBe(false);
  expect(deriveSpaces(bookmarkTree).map((space) => spaceUsesAutofolders(space, preferences))).toEqual(demoProfile.spaces.map(() => false));
  expect(window.timedMessage).toBeUndefined();
  expect(hyper.favourites.map((node) => node.url)).toEqual(demoProfile.favourites.map((page) => page.url));
  expect(hyper.globalBookmarks.map((node) => node.url)).toEqual(demoProfile.globalBookmarks.map((page) => page.url));
  expect(tabs.map((tab) => tab.url).sort()).toEqual([
    'chrome://newtab/',
    ...demoProfile.spaces.flatMap((space) => demoFolderPages(space.tabs).map((page) => page.url)),
  ].sort());
  expect(window.activeSpaceId).toBe(hyper.spaces[0]!.id);

  client.dispose();
  page.dispose();
}, SEEDING_TIMEOUT_MS);
