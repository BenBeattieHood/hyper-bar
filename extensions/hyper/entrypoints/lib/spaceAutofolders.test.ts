import { afterEach, describe, expect, it, vi } from 'vitest';
import { deriveSpaces, findHyperBookmarkStructure, spaceBookmarkTitleWithAutofolders, spaceUsesAutofolders } from './bookmarks';
import { preferencesFromHyperRoot } from './preferences';
import { saveHyperPreferencesKeepingSpaces, setSpaceAutofolders } from './spaceAutofolders';
import { createBookmarkTree, hyperBookmarkTree } from './testBookmarkTree';

/** Spaces `work`, which chose autofolders on, and `home` and `play`, which follow the choice for new spaces. */
function installBrowser() {
  const tree = createBookmarkTree(hyperBookmarkTree([
    { id: 'work', title: spaceBookmarkTitleWithAutofolders({ title: 'Work' }, true) },
    { id: 'home', title: 'Home' },
    { id: 'play', title: 'Play' },
  ])[0]!);
  vi.stubGlobal('browser', { bookmarks: tree.api });
  const read = async () => {
    const nodes = await tree.api.getTree();
    const preferences = preferencesFromHyperRoot(findHyperBookmarkStructure(nodes)!.hyper);
    return Object.fromEntries(deriveSpaces(nodes).map((space) =>
      [space.id, spaceUsesAutofolders(space, preferences)]));
  };
  return { read, tree };
}

describe('per-space autofolders', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('changes one space and leaves the rest following the choice for new spaces', async () => {
    const browser = installBrowser();
    await setSpaceAutofolders('home', false);

    expect(await browser.read()).toEqual({ home: false, play: true, work: true });
    expect(deriveSpaces(await browser.tree.api.getTree()).find((space) => space.id === 'play')?.autofolders)
      .toBeUndefined();
  });

  it('keeps every existing space as it was when the choice for new spaces changes', async () => {
    const browser = installBrowser();
    await saveHyperPreferencesKeepingSpaces({ autofolders: true, timedMessageSeconds: 9 });
    expect(await browser.read()).toEqual({ home: true, play: true, work: true });

    await saveHyperPreferencesKeepingSpaces({ autofolders: false });
    await browser.tree.api.create({ parentId: findHyperBookmarkStructure(await browser.tree.api.getTree())!.spaces.id, title: 'New' });

    const nodes = await browser.tree.api.getTree();
    const preferences = preferencesFromHyperRoot(findHyperBookmarkStructure(nodes)!.hyper);
    expect(preferences).toMatchObject({ autofolders: false, timedMessageSeconds: 9 });
    expect(deriveSpaces(nodes).map((space) => [space.title, spaceUsesAutofolders(space, preferences)]))
      .toEqual([['Work', true], ['Home', true], ['Play', true], ['New', false]]);
  });

  it('refuses a folder that is not a space', async () => {
    installBrowser();

    await expect(setSpaceAutofolders('missing', true)).rejects.toThrow('This space no longer exists.');
  });
});
