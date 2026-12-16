import type { FakeBrowserHost } from '@hyper/fake-browser';
import { isSpaceBookmarksFolder, type BookmarkNode } from '../entrypoints/lib/bookmarks';
import type { HyperActionKind } from '../entrypoints/lib/modelActions';
import { createHyperModelClient } from '../entrypoints/lib/modelClient';
import type { HyperSidebarProjection } from '../entrypoints/lib/modelPort';
import { demoFolderPages, isDemoFolder, type DemoBookmark, type DemoPage, type DemoProfile } from './profile';

/** The node with `id` anywhere in `nodes`. */
function findBookmark(nodes: readonly BookmarkNode[], id: string): BookmarkNode | undefined {
  for (const node of nodes) {
    const found = node.id === id ? node : findBookmark(node.children ?? [], id);
    if (found) return found;
  }
  return undefined;
}

/**
 * Arranges a freshly installed Hyper into `profile` by asking its model, as a
 * sidebar would, rather than writing Hyper's bookmark layout by hand.
 *
 * The window must open with every space's tabs, in order, which the install
 * gathers into one space; this names that space for the first and moves the
 * rest into new ones. Autofolders start off everywhere, so each space shows
 * the tab folders the profile gives it.
 */
export async function seedDemoProfile(host: FakeBrowserHost, profile: DemoProfile, windowId: number): Promise<void> {
  const sidebar = host.context({ kind: 'page', url: '/sidepanel.html', windowId });
  let projection: HyperSidebarProjection | undefined;
  const watchers = new Set<() => void>();
  const client = createHyperModelClient<HyperSidebarProjection>({
    connect: (name) => sidebar.api.runtime.connect({ name }),
    onProjection: (next) => {
      projection = next;
      for (const watcher of [...watchers]) watcher();
    },
    role: 'sidebar',
    windowId,
  });
  const until = <Value>(read: (current: HyperSidebarProjection) => Value | undefined) =>
    new Promise<Value>((resolve) => {
      const check = () => {
        const value = projection && read(projection);
        if (value === undefined) return;
        watchers.delete(check);
        resolve(value);
      };
      watchers.add(check);
      check();
    });
  const run = async (kind: HyperActionKind, payload: unknown) => {
    const outcome = await client.submitSettledIntent(kind, payload);
    if (!outcome.succeeded) throw new Error(`Seeding the demo failed at ${kind}: ${outcome.failure ?? 'no reason'}`);
    return outcome.result;
  };
  const bookmarkPages = (parentId: string, pages: readonly DemoPage[], favourites = false) => pages.length === 0
    ? Promise.resolve()
    : run('createBookmark', {
        items: pages.map((page, index) => ({
          ...(favourites ? { favouriteSlot: index } : {}),
          index,
          page,
          parentId,
        })),
      });
  // Pages go in at their places first; each folder then follows them, holding its own pages.
  const bookmarkAll = async (parentId: string, bookmarks: readonly DemoBookmark[]) => {
    await bookmarkPages(parentId, bookmarks.filter((bookmark): bookmark is DemoPage => !isDemoFolder(bookmark)));
    for (const folder of bookmarks.filter(isDemoFolder)) {
      const { id } = await run('createBookmarkFolder', { parentId }) as { id: string };
      await run('renameBookmark', { bookmarkId: id, title: folder.title });
      await bookmarkPages(id, folder.children);
    }
  };
  /** The bookmark backing the tab showing `page` once it belongs to `spaceId`. */
  const backingOf = (spaceId: string, page: DemoPage) => until((current) => {
    const tabId = tabIdsByUrl.get(page.url);
    const ownership = tabId === undefined ? undefined : current.tabOwnerships[tabId];
    return ownership?.spaceId === spaceId ? ownership.backingId : undefined;
  });
  // Each folder is made at the end of the space's tabs and filled; then the whole list takes the profile's order.
  const arrangeTabs = async (spaceId: string, entries: readonly DemoBookmark[]) => {
    if (!entries.some(isDemoFolder)) return;
    const rootIds: string[] = [];
    let tabsFolderId: string | undefined;
    for (const entry of entries) {
      if (!isDemoFolder(entry)) {
        rootIds.push(await backingOf(spaceId, entry));
        continue;
      }
      const created = await run('setTabFolder', { operation: 'create', spaceId, title: entry.title }) as BookmarkNode;
      tabsFolderId = created.parentId;
      const nodeIds = await Promise.all(entry.children.map((page) => backingOf(spaceId, page)));
      await run('setTabFolder', { nodeIds, operation: 'move', parentId: created.id, spaceId });
      rootIds.push(created.id);
    }
    await run('setTabFolder', { index: 0, nodeIds: rootIds, operation: 'move', parentId: tabsFolderId, spaceId });
  };
  let tabIdsByUrl = new Map<string, number>();

  try {
    const tabCount = profile.spaces.reduce((total, space) => total + demoFolderPages(space.tabs).length, 0);
    const installed = await until((current) => {
      const [space] = current.hyper.spaces;
      const owned = current.tabs.filter((tab) => tab.id !== undefined && current.tabOwnerships[tab.id]);
      return space && current.hyper.spacesRootId && owned.length === tabCount ? current : undefined;
    });
    tabIdsByUrl = new Map(installed.tabs.flatMap((tab) => tab.id === undefined || !tab.url ? [] : [[tab.url, tab.id] as const]));
    const spacesRootId = installed.hyper.spacesRootId!;
    const spaceIds = [installed.hyper.spaces[0]!.id];
    // Changing the choice for new spaces keeps the installed space as it was, so it is turned off too.
    await run('setSpaceAutofolders', { enabled: false });
    await run('setSpaceAutofolders', { enabled: false, spaceId: spaceIds[0] });
    for (let index = 1; index < profile.spaces.length; index += 1) {
      const created = await run('createSpace', { spacesFolderId: spacesRootId }) as { id: string };
      spaceIds.push(created.id);
      const tabIds = demoFolderPages(profile.spaces[index]!.tabs).flatMap((page) => tabIdsByUrl.get(page.url) ?? []);
      await run('setTabGroup', { spaceId: created.id, tabIds });
    }

    for (const [index, space] of profile.spaces.entries()) {
      const spaceId = spaceIds[index]!;
      await run('renameBookmark', { bookmarkId: spaceId, title: space.title });
      const folder = await until((current) => findBookmark(current.bookmarkTree, spaceId)?.children
        ?.find((child) => isSpaceBookmarksFolder(child)));
      await bookmarkAll(folder.id, space.bookmarks);
      await arrangeTabs(spaceId, space.tabs);
    }
    const { favouritesRootId, globalBookmarksRootId } = await until((current) =>
      current.hyper.favouritesRootId && current.hyper.globalBookmarksRootId ? current.hyper : undefined);
    await bookmarkPages(favouritesRootId!, profile.favourites, true);
    await bookmarkPages(globalBookmarksRootId!, profile.globalBookmarks);
    await run('selectSpace', { spaceId: spaceIds[0] });
    // Arranging tabs offers to undo the moves, which is no welcome for a visitor.
    await host.settled();
    const message = projection?.window.timedMessage;
    if (message) await run('dismissTimedMessage', { messageId: message.id });
  } finally {
    client.dispose();
    sidebar.dispose();
  }
  await host.settled();
}
