import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrowserTab } from '../../lib/bookmarks';
import type { CommandStatus } from '../../lib/modelActions';
import type { HyperModelClient } from '../../lib/modelClient';
import type { HyperSidebarProjection } from '../../lib/modelPort';
import { createSidebarView } from './sidebarView';
import {
  addOverlayAtom,
  admitOverlayAtom,
  browserStateAtom,
  connectionLostAtom,
  createSidebarViewStore,
  holdActiveSpaceAtom,
  receiveCommandStatusesAtom,
  receiveProjectionAtom,
  releaseActiveSpaceAtom,
  sidebarFieldAtom,
  type BrowserStateEdit,
} from './sidebarViewStore';

const fakeModel = vi.hoisted(() => ({
  options: undefined as undefined | { onProjection(projection: unknown): void },
  submitted: [] as { kind: string; payload: unknown }[],
}));

vi.mock('../../lib/modelClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../lib/modelClient')>(),
  createHyperModelClient: (options: NonNullable<typeof fakeModel.options>) => {
    fakeModel.options = options;
    return {
      dispose: () => undefined,
      submitIntent: async (kind: string, payload: unknown) => {
        fakeModel.submitted.push({ kind, payload });
        return { reason: 'test', status: 'rejected' };
      },
    } as unknown as HyperModelClient;
  },
}));

function projection(overrides: {
  activeSpaceId?: string;
  bookmarkImportInProgress?: boolean;
  commands?: CommandStatus[];
  revision?: number;
} = {}): HyperSidebarProjection {
  return {
    bookmarkImportInProgress: overrides.bookmarkImportInProgress ?? false,
    bookmarkTree: [],
    commands: overrides.commands ?? [],
    hyper: {
      backings: new Map(),
      bookmarks: [],
      favourites: [],
      favouriteSlots: [],
      localBookmarkSpaceIds: [],
      localBookmarksBySpaceId: {},
      spaces: [],
    },
    revision: overrides.revision ?? 1,
    remoteSpacePresence: { bookmarkSpaceIds: {}, otherWindowTabCounts: {}, tabSpaceIds: {} },
    structureHealth: { status: 'healthy' },
    tabOwnerships: {},
    tabs: [],
    window: {
      activeSpaceId: overrides.activeSpaceId ?? 'space-a',
      focused: false,
      groupIdsBySpace: { 'space-a': 1, 'space-b': 2 },
      incognito: false,
      tabDispositions: {},
      windowId: 7,
    },
  } as unknown as HyperSidebarProjection;
}

function status(commandId: string, phase: CommandStatus['phase']): CommandStatus {
  return { clientId: 'client', commandId, kind: 'setPreference', phase, startedRevision: 1, targets: [] };
}

const openingTab = (title: string): BrowserStateEdit => (current) => ({
  ...current,
  tabs: [...current.tabs, { title } as BrowserTab],
});

const tabTitles = (store: ReturnType<typeof createSidebarViewStore>) =>
  store.get(browserStateAtom).tabs.map((tab) => tab.title);

describe('sidebar view store', () => {
  it('stays loading through the unread model and an import, then settles for good', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection({ revision: 0 }));
    expect(store.get(browserStateAtom).isLoading).toBe(true);
    expect(store.get(browserStateAtom).currentWindowId).toBeNull();

    store.set(receiveProjectionAtom, projection({ bookmarkImportInProgress: true }));
    expect(store.get(browserStateAtom).isLoading).toBe(true);
    expect(store.get(browserStateAtom).currentWindowId).toBe(7);

    store.set(receiveProjectionAtom, projection({ revision: 2 }));
    store.set(receiveProjectionAtom, projection({ bookmarkImportInProgress: true, revision: 3 }));
    expect(store.get(browserStateAtom).isLoading).toBe(false);
  });

  it('holds a space being switched to until the model reports it, then follows the model', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    store.set(holdActiveSpaceAtom, 'space-b');
    expect(store.get(browserStateAtom)).toMatchObject({ activeGroupId: 2, activeSpaceId: 'space-b' });

    store.set(receiveProjectionAtom, projection({ revision: 2 }));
    expect(store.get(browserStateAtom).activeSpaceId).toBe('space-b');

    store.set(receiveProjectionAtom, projection({ activeSpaceId: 'space-b', revision: 3 }));
    // Retired on arrival, so a later move elsewhere shows even before the selection settles.
    store.set(receiveProjectionAtom, projection({ activeSpaceId: 'space-a', revision: 4 }));
    expect(store.get(browserStateAtom).activeSpaceId).toBe('space-a');
  });

  it('hands the space back only if the hold is still on it', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    store.set(holdActiveSpaceAtom, 'space-b');
    store.set(releaseActiveSpaceAtom, 'space-c');
    expect(store.get(browserStateAtom).activeSpaceId).toBe('space-b');
    store.set(releaseActiveSpaceAtom, 'space-b');
    expect(store.get(browserStateAtom).activeSpaceId).toBe('space-a');
  });

  it('shows an edit until the commit that settles its command', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    store.set(addOverlayAtom, 'a', openingTab('draft'));
    store.set(admitOverlayAtom, 'a');
    store.set(receiveCommandStatusesAtom, [status('a', 'pending')]);
    expect(tabTitles(store)).toEqual(['draft']);

    store.set(receiveProjectionAtom, projection({ commands: [status('a', 'succeeded')], revision: 2 }));
    expect(tabTitles(store)).toEqual([]);
  });

  it('drops admitted edits when the port drops, keeping ones still to be sent', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    store.set(addOverlayAtom, 'sent', openingTab('sent'));
    store.set(admitOverlayAtom, 'sent');
    store.set(addOverlayAtom, 'unsent', openingTab('unsent'));
    store.set(connectionLostAtom);
    expect(tabTitles(store)).toEqual(['unsent']);
  });

  it('keeps every unchanged field by reference across commits', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    const before = store.get(browserStateAtom);
    store.set(receiveProjectionAtom, projection({ revision: 2 }));
    const after = store.get(browserStateAtom);
    expect(after.tabs).toBe(before.tabs);
    expect(after.bookmarkTree).toBe(before.bookmarkTree);
    expect(after.modelRevision).toBe(2);
  });

  it('wakes a field\'s readers only when that field changes', () => {
    const store = createSidebarViewStore();
    store.set(receiveProjectionAtom, projection());
    const woken: string[] = [];
    store.sub(sidebarFieldAtom('tabs'), () => woken.push('tabs'));
    store.sub(sidebarFieldAtom('modelRevision'), () => woken.push('modelRevision'));
    store.sub(sidebarFieldAtom('isBackingOperationPending'), () => woken.push('pending'));
    store.set(receiveProjectionAtom, projection({ revision: 2 }));
    expect(woken).toEqual(['modelRevision']);
    store.set(receiveProjectionAtom, projection({ bookmarkImportInProgress: true, revision: 3 }));
    expect(store.get(sidebarFieldAtom('isBackingOperationPending'))).toBe(true);
    expect(woken).toEqual(['modelRevision', 'modelRevision', 'pending']);
  });
});

describe('sidebar view', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    fakeModel.options = undefined;
    fakeModel.submitted = [];
  });

  it('keeps its actions for good, each acting on the state as it is when it runs', async () => {
    vi.stubGlobal('browser', { windows: { getCurrent: async () => ({ id: 7 }) } });
    const view = createSidebarView();
    const disconnect = view.connect();
    await vi.waitFor(() => expect(fakeModel.options).toBeDefined());
    fakeModel.options?.onProjection(projection({ activeSpaceId: 'space-a' }));
    const { actions } = view;
    const { openBookmark } = actions;

    fakeModel.options?.onProjection(projection({ activeSpaceId: 'space-b', revision: 2 }));
    await openBookmark('https://example.com/').catch(() => undefined);

    expect(view.actions).toBe(actions);
    expect(view.actions.openBookmark).toBe(openBookmark);
    expect(fakeModel.submitted).toEqual([{
      kind: 'openBookmark',
      payload: expect.objectContaining({ destinationSpaceId: 'space-b' }),
    }]);
    disconnect();
  });
});
