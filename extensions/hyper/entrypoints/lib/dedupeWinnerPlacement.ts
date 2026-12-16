import type { Browser } from 'wxt/browser';
import { browser } from './browser';
import { isSpaceTabsFolder } from './bookmarks';
import {
  bookmarkById,
  moveTabTreeNode,
  tabTreePlace,
  tabTreeUnit,
  type TabBackingLocation,
} from './bookmarkStorage';
import { tabBackingPlaceInStrip } from './tabBackingSync';
import { getTabOwnership } from './tabOwnership';
import { tabById } from './tabs';
import { normaliseUrl, tabUrl } from './urlIdentity';

/**
 * Where a tab closed as a duplicate stood in its space's tab tree, named by
 * the nodes either side of it, so the tab it was closed for can take its
 * place once the dedupe can no longer be undone.
 */
export interface DuplicatePlace {
  nextId?: string;
  parentId: string;
  previousId?: string;
  spaceId: string;
  winnerIdentity: string;
  winnerTabId: number;
  windowId: number;
}

export interface DedupeWinnerPlacementDependencies {
  queueMutation<Result>(operation: () => Promise<Result>): Promise<Result>;
  tabBackingLocations: ReadonlyMap<number, Pick<TabBackingLocation, 'backingId'>>;
}

/**
 * Moves the tab a dedupe kept to where the closed duplicate stood (build spec
 * §13.7), but only within one tab folder: a winner in another folder, or in a
 * split view, stays where the user put it.
 */
export function createDedupeWinnerPlacement(dependencies: DedupeWinnerPlacementDependencies) {
  const backingOf = async (tabId: number) =>
    dependencies.tabBackingLocations.get(tabId)?.backingId ?? (await getTabOwnership(tabId))?.backingId;

  /** The winner's backing, while it still shows its page in the duplicate's window and space. */
  const winnerNode = async (
    place: Pick<DuplicatePlace, 'spaceId' | 'winnerIdentity' | 'winnerTabId' | 'windowId'>,
  ) => {
    const [tab, ownership, backingId] = await Promise.all([
      tabById(place.winnerTabId),
      getTabOwnership(place.winnerTabId),
      backingOf(place.winnerTabId),
    ]);
    if (
      !tab ||
      tab.windowId !== place.windowId ||
      ownership?.spaceId !== place.spaceId ||
      normaliseUrl(tabUrl(tab)) !== place.winnerIdentity ||
      !backingId
    ) return undefined;
    const unit = await tabTreeUnit(backingId, place.spaceId);
    return unit?.id === backingId ? unit : undefined;
  };

  /** The folder and index the duplicate holds, or where its backing would go if it has none yet. */
  const duplicateSlot = async (
    duplicate: Browser.tabs.Tab & { id: number },
    winner: Browser.bookmarks.BookmarkTreeNode,
    winnerTabId: number,
    spaceId: string,
  ): Promise<{ parentId: string; index: number; own?: string } | undefined> => {
    const backingId = await backingOf(duplicate.id);
    const unit = backingId ? await tabTreeUnit(backingId, spaceId) : undefined;
    if (unit) {
      return unit.id === backingId && unit.parentId && unit.index !== undefined
        ? { parentId: unit.parentId, index: unit.index, own: unit.id }
        : undefined;
    }
    const strip = await tabBackingPlaceInStrip(
      duplicate,
      spaceId,
      dependencies.tabBackingLocations,
      new Set([winnerTabId]),
    );
    const slot = strip ? await tabTreePlace(strip, spaceId) : undefined;
    if (slot) return slot;
    // With no backed tab after it, a new tab's backing goes last in its space's Tabs folder.
    const parent = await bookmarkById(winner.parentId);
    if (!parent || !isSpaceTabsFolder(parent)) return undefined;
    const children = await browser.bookmarks.getChildren(parent.id);
    return { parentId: parent.id, index: children.length };
  };

  return {
    /**
     * Notes where `duplicate` stands just before it closes in favour of
     * `winnerTabId`. Nothing is noted unless both share a tab folder.
     */
    async remember(
      duplicate: Browser.tabs.Tab,
      winnerTabId: number,
      spaceId: string,
    ): Promise<DuplicatePlace | undefined> {
      if (duplicate.id === undefined) return undefined;
      const winnerTab = await tabById(winnerTabId);
      const winnerIdentity = normaliseUrl(tabUrl(winnerTab));
      if (!winnerTab || winnerTab.windowId !== duplicate.windowId || !winnerIdentity) return undefined;
      const facts = { spaceId, winnerIdentity, winnerTabId, windowId: duplicate.windowId };
      const winner = await winnerNode(facts);
      if (!winner) return undefined;
      const slot = await duplicateSlot(duplicate as Browser.tabs.Tab & { id: number }, winner, winnerTabId, spaceId)
        .catch(() => undefined);
      if (!slot || slot.parentId !== winner.parentId) return undefined;
      const siblings = (await browser.bookmarks.getChildren(slot.parentId))
        .filter((node) => node.id !== winner.id);
      const slotIndex = siblings.findIndex((node) => node.index !== undefined && node.index >= slot.index);
      const before = slotIndex === -1 ? siblings : siblings.slice(0, slotIndex);
      const after = slotIndex === -1 ? [] : siblings.slice(slotIndex).filter((node) => node.id !== slot.own);
      const previousId = before.at(-1)?.id;
      const nextId = after[0]?.id;
      return {
        ...facts,
        ...(nextId ? { nextId } : {}),
        parentId: slot.parentId,
        ...(previousId ? { previousId } : {}),
      };
    },

    /** Moves the winner between the duplicate's old neighbours, if both it and they are still there. */
    restore(place: DuplicatePlace): Promise<void> {
      return dependencies.queueMutation(async () => {
        const node = await winnerNode(place);
        if (!node || node.parentId !== place.parentId || node.index === undefined) return;
        const siblings = await browser.bookmarks.getChildren(place.parentId);
        const at = (id: string | undefined) => id === undefined ? -1 : siblings.findIndex((sibling) => sibling.id === id);
        const next = at(place.nextId);
        const previous = at(place.previousId);
        const index = next >= 0 ? next : previous >= 0 ? previous + 1 : -1;
        // A move within one folder counts its index from before the node is taken out.
        if (index < 0 || index === node.index || index === node.index + 1) return;
        await moveTabTreeNode(place.spaceId, node.id, { parentId: place.parentId, index });
      }).catch(() => undefined);
    },
  };
}

export type DedupeWinnerPlacement = ReturnType<typeof createDedupeWinnerPlacement>;
