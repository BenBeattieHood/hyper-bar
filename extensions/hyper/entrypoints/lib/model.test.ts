import type { Browser } from 'wxt/browser';
import { describe, expect, it } from 'vitest';
import {
  createHyperModel,
  browserTabsAtom,
  hyperBookmarkModelAtom,
  hyperModelAtom,
  hyperRevisionAtom,
  structureHealthAtom,
  modelTabTitles,
  spacesAtom,
} from './model';
import { identityModelAtom } from './modelStore';
import { hyperBookmarkTree, spaceTabsFolder, testBacking } from './testBookmarkTree';
import { commitTestSources, testTab } from './testFixtures';

describe('Hyper model store', () => {
  it('commits browser and runtime sources as one incrementing snapshot', () => {
    const model = createHyperModel();
    const revisions: number[] = [];
    const unsubscribe = model.react(hyperModelAtom, () =>
      revisions.push(model.read(hyperRevisionAtom)));

    const snapshot = commitTestSources(model, { focusedWindowId: 9 }, {
      activeSpaceIds: { 9: 'space-1' },
      bookmarkImportActiveCount: 1,
      historySearchItems: [{
        detail: 'History',
        id: 'history:1',
        kind: 'history',
        source: 'history',
        title: 'Design notes',
      }],
    });

    expect(revisions).toEqual([1]);
    expect(snapshot).toMatchObject({
      revision: 1,
      browser: { focusedWindowId: 9 },
      runtime: {
        activeSpaceIds: { 9: 'space-1' },
        bookmarkImportActiveCount: 1,
        historySearchItems: [{ id: 'history:1', title: 'Design notes' }],
      },
      hyper: { spaces: [] },
    });
    expect(model.read(hyperModelAtom)).toBe(snapshot);
    expect(model.read(spacesAtom)).toEqual([]);

    unsubscribe();
  });

  it('keeps every slice a commit did not change, down to the derived model', () => {
    const tree = () => hyperBookmarkTree([{ id: 'space-1', title: 'Space 1', children: [
      spaceTabsFolder('space-1', [testBacking('direct', 'token-1')]),
    ] }]);
    const windows = [{ id: 9, incognito: false, type: 'normal' } as Browser.windows.Window];
    const model = createHyperModel();
    const first = commitTestSources(model, { bookmarkTree: tree(), windows });
    const hyper = model.read(hyperBookmarkModelAtom);
    const health = model.read(structureHealthAtom);

    const unchanged = commitTestSources(model, { bookmarkTree: tree(), windows });
    expect(unchanged.revision).toBe(2);
    expect(unchanged.browser).toBe(first.browser);
    expect(unchanged.hyper).toBe(first.hyper);
    expect(unchanged.derived).toBe(first.derived);

    const tabsOnly = commitTestSources(model, {
      bookmarkTree: tree(),
      tabs: [testTab({ id: 1, url: 'https://example.com', windowId: 9 })],
      windows,
    });
    expect(tabsOnly.browser.bookmarkTree).toBe(first.browser.bookmarkTree);
    expect(model.read(hyperBookmarkModelAtom)).toBe(hyper);
    expect(model.read(structureHealthAtom)).toBe(health);
    expect(tabsOnly.derived).not.toBe(first.derived);
  });

  it('wakes a reaction only on a commit that changed what it reads', () => {
    const model = createHyperModel();
    const tabs = [testTab({ id: 1, url: 'https://example.com', windowId: 9 })];
    commitTestSources(model, { tabs });
    const inputs = identityModelAtom((get) => ({ tabs: get(browserTabsAtom) }));
    const runs: unknown[] = [];
    model.react(inputs, () => runs.push(model.read(inputs)));

    model.setCommandStatuses({});
    commitTestSources(model, { focusedWindowId: 9, tabs: [testTab({ id: 1, url: 'https://example.com', windowId: 9 })] });
    expect(runs).toEqual([]);

    commitTestSources(model, { tabs: [testTab({ id: 1, url: 'https://example.com/next', windowId: 9 })] });
    expect(runs).toHaveLength(1);
  });

  it('owns tabs by the backings each space keeps, and calls each by the title its backing keeps', () => {
    const tree = hyperBookmarkTree([{ id: 'space-1', title: 'Space 1', children: [spaceTabsFolder('space-1', [
      testBacking('direct', 'token-1'),
      {
        id: 'folder',
        title: `Folder ${JSON.stringify({ hyper: { tabFolder: true } })}`,
        children: [testBacking('nested', 'token-2')],
      },
    ])] }]);
    const snapshot = commitTestSources(createHyperModel(), {
      bookmarkTree: tree,
      tabs: [
        testTab({ id: 1, title: 'example.com', url: 'https://example.com/direct', windowId: 9 }),
        testTab({ id: 2, title: 'Nested live', url: 'https://example.com/nested', windowId: 9 }),
      ],
      windows: [{ id: 9, incognito: false, type: 'normal' } as Browser.windows.Window],
    }, {
      tabOwnerships: {
        1: { backingId: 'direct', backingToken: 'token-1', spaceId: 'space-1', windowId: 9 },
        2: { backingId: 'nested', backingToken: 'token-2', spaceId: 'space-1', windowId: 9 },
      },
    });

    expect([...snapshot.derived.tabDispositions]).toEqual([
      [1, { backingId: 'direct', spaceId: 'space-1', status: 'owned' }],
      [2, { backingId: 'nested', spaceId: 'space-1', status: 'owned' }],
    ]);
    expect(Object.fromEntries(snapshot.derived.tabTitles)).toEqual({ 1: 'Page', 2: 'Page' });
    expect(Object.fromEntries(snapshot.derived.tabPageTitles)).toEqual({ 1: 'Page', 2: 'Page' });
    expect(modelTabTitles(snapshot, 1, 'https://example.com/direct')).toEqual({ pageTitle: 'Page' });
    expect(modelTabTitles(snapshot, 1, 'https://example.com/elsewhere')).toEqual({});
  });

  it('gives a bookmark made from a tab the name the tab shows, even when its linked bookmark gave it', () => {
    const tree = hyperBookmarkTree([{ id: 'space-1', title: 'Space 1', children: [
      spaceTabsFolder('space-1', [{ ...testBacking('backing', 'token-1'), url: 'https://example.com/docs' }]),
      {
        id: 'bookmarks',
        title: `bookmarks ${JSON.stringify({ hyper: { spaceBookmarks: true, spaceId: 'space-1' } })}`,
        children: [{ id: 'named', title: 'Team docs {"isCustomName":true}', url: 'https://example.com/docs' }],
      },
    ] }]);
    const snapshot = commitTestSources(createHyperModel(), {
      bookmarkTree: tree,
      tabs: [testTab({ id: 1, title: 'Page', url: 'https://example.com/docs', windowId: 9 })],
      windows: [{ id: 9, incognito: false, type: 'normal' } as Browser.windows.Window],
    }, {
      tabOwnerships: { 1: { backingId: 'backing', backingToken: 'token-1', spaceId: 'space-1', windowId: 9 } },
    });

    expect(modelTabTitles(snapshot, 1, 'https://example.com/docs')).toEqual({ name: 'Team docs', pageTitle: 'Page' });
  });
});