import { browser } from './browser';
import { spaceBookmarkAutofolders, spaceBookmarkTitleWithAutofolders } from './bookmarks';
import { ensureHyperBookmarkStructure, saveHyperPreferences } from './bookmarkStorage';
import { preferencesFromHyperRoot, type HyperPreferences } from './preferences';

/*
 * Autofolders is chosen per space (build spec §17). A space folder's title
 * carries the choice; a space without one follows the autofolders preference,
 * which is the choice for new spaces, shown in Settings as "[New space]".
 */

/** Turns autofolders on or off for one space. */
export async function setSpaceAutofolders(spaceId: string, enabled: boolean): Promise<void> {
  const [folder] = await browser.bookmarks.get(spaceId).catch(() => []);
  const { spaces } = await ensureHyperBookmarkStructure();
  if (!folder || folder.parentId !== spaces.id || folder.url) throw new Error('This space no longer exists.');
  const title = spaceBookmarkTitleWithAutofolders(folder, enabled);
  if (title !== folder.title) await browser.bookmarks.update(spaceId, { title });
}

/**
 * Changes whether new spaces start with autofolders. Spaces that were following
 * the old choice keep it, so only spaces made from now on take the new one.
 */
export async function setNewSpaceAutofolders(enabled: boolean): Promise<void> {
  const { hyper, spaces } = await ensureHyperBookmarkStructure();
  const previous = preferencesFromHyperRoot(hyper).autofolders;
  if (previous !== enabled) {
    const folders = await browser.bookmarks.getChildren(spaces.id);
    await Promise.all(folders
      .filter((folder) => !folder.url && spaceBookmarkAutofolders(folder) === undefined)
      .map((folder) => browser.bookmarks.update(folder.id, {
        title: spaceBookmarkTitleWithAutofolders(folder, previous),
      })));
  }
  await saveHyperPreferences({ autofolders: enabled });
}

/** Saves preferences, keeping each existing space's autofolders when the choice for new spaces changes. */
export async function saveHyperPreferencesKeepingSpaces(preferences: Partial<HyperPreferences>): Promise<void> {
  const { autofolders, ...others } = preferences;
  if (autofolders !== undefined) await setNewSpaceAutofolders(autofolders);
  if (Object.keys(others).length > 0) await saveHyperPreferences(others);
}
