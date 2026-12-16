import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOwnedTabActions, type OwnedTabActionDependencies } from './ownedTabActions';
import { testTab } from './testFixtures';

vi.mock('./bookmarks', async (importOriginal) => ({
  ...await importOriginal<typeof import('./bookmarks')>(),
  deriveSpaces: () => [{ id: 'work' }],
  shownSpaces: <Space>(spaces: Space[]) => spaces,
}));
vi.mock('./tabOwnership', () => ({
  getTabOwnership: vi.fn(async () => ({ spaceId: 'work' })),
  loadTabOwnerships: vi.fn(async (tabs: { id?: number }[]) =>
    Object.fromEntries(tabs.map((tab) => [tab.id, { spaceId: 'work' }]))),
}));
vi.mock('./windowState', () => ({ getWindowActiveSpaceId: vi.fn(async () => 'work') }));

const url = 'https://docs.test/page';
const openTab = testTab({ id: 5, url, windowId: 1 });
const newTab = testTab({ id: 9, url, windowId: 1 });

function setup(overrides: Partial<OwnedTabActionDependencies> = {}) {
  const tabsApi = {
    create: vi.fn(async () => newTab),
    get: vi.fn(async (tabId: number) => tabId === openTab.id ? openTab : newTab),
    query: vi.fn(async () => [openTab]),
    remove: vi.fn(async () => undefined),
    update: vi.fn(async () => {
      throw new Error('No tab with id: 5.');
    }),
  };
  vi.stubGlobal('browser', {
    bookmarks: { getTree: vi.fn(async () => []) },
    tabs: tabsApi,
    windows: {
      get: vi.fn(async () => ({ id: 1, incognito: false })),
      update: vi.fn(async () => undefined),
    },
  });
  const dependencies: OwnedTabActionDependencies = {
    backingClaimedByAnotherLiveTab: vi.fn(async () => false),
    duplicateController: { allow: vi.fn(async () => true) },
    markIntentionalTab: vi.fn(),
    persistWindowActiveSpace: vi.fn(async () => undefined),
    routeTab: vi.fn(async () => undefined),
    tabBookmarkLinks: { claim: vi.fn(async () => undefined), renameTab: vi.fn(async () => undefined) },
    ...overrides,
  };
  const open = () => createOwnedTabActions(dependencies).openTabInSpace({
    active: true,
    destinationSpaceId: 'work',
    forceNew: false,
    reuse: 'browser',
    url,
    windowId: 1,
  });
  return { dependencies, open, tabsApi };
}

describe('opening a page in a space', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens the page in a new tab when its open tab cannot be shown', async () => {
    const { dependencies, open, tabsApi } = setup();

    await expect(open()).resolves.toEqual({ created: true, tab: newTab });
    expect(tabsApi.create).toHaveBeenCalledWith(expect.objectContaining({ url, windowId: 1 }));
    expect(dependencies.routeTab).toHaveBeenCalledWith(newTab.id, 'work');
    // Deduplication would otherwise send the user back to the tab that would not show.
    expect(dependencies.duplicateController.allow).toHaveBeenCalledWith(newTab.id);
    expect(tabsApi.remove).not.toHaveBeenCalled();
  });

  it('cancels the new tab and reports the failure when that tab cannot be placed either', async () => {
    const { open, tabsApi } = setup({
      routeTab: vi.fn(async () => {
        throw new Error('The tab could not be routed.');
      }),
    });

    await expect(open()).rejects.toThrow('The tab could not be routed.');
    expect(tabsApi.create).toHaveBeenCalledOnce();
    expect(tabsApi.remove).toHaveBeenCalledWith(newTab.id);
  });
});
