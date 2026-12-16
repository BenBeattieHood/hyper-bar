import type { Browser } from 'wxt/browser';
import { vi } from 'vitest';
import {
  emptyBrowserObservation,
  emptyRuntimeMetadata,
  materialiseHyperModel,
  type BrowserObservation,
  type HyperModel,
  type HyperModelSnapshot,
  type RuntimeMetadata,
} from './model';
import type { ModelAtom, ModelReader } from './modelStore';

export function testTab(
  overrides: Partial<Browser.tabs.Tab> = {},
): Browser.tabs.Tab {
  return {
    id: 1,
    active: false,
    autoDiscardable: true,
    discarded: false,
    frozen: false,
    groupId: -1,
    highlighted: false,
    incognito: false,
    index: 0,
    lastAccessed: 0,
    pinned: false,
    selected: false,
    windowId: 1,
    ...overrides,
  };
}

/** Commits one revision whose sources are empty apart from the given fields. */
export function commitTestSources(
  model: Pick<HyperModel, 'commit'>,
  browser: Partial<BrowserObservation> = {},
  runtime: Partial<RuntimeMetadata> = {},
): HyperModelSnapshot {
  return model.commit({ sources: {
    browser: { ...emptyBrowserObservation, ...browser },
    runtime: { ...emptyRuntimeMetadata, ...runtime },
  } });
}

/**
 * A model reader over hand-made values, for a controller test that needs no real
 * derivation. `notify` runs every reaction with what `read` now answers.
 */
export function stubModelReader(read: (source: ModelAtom<unknown>) => unknown) {
  const reactions = new Set<() => void>();
  const reader = {
    react: (source: ModelAtom<unknown>, run: (value: unknown) => void) => {
      const reaction = () => run(read(source));
      reactions.add(reaction);
      return () => void reactions.delete(reaction);
    },
    read,
  } as ModelReader;
  return { notify: () => reactions.forEach((reaction) => reaction()), reader };
}

type Keys = string | string[] | null | undefined;

/** An in-memory `storage.local` or `storage.session` area whose `values` tests can seed and read. */
export function fakeStorageArea(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial));
  const keysOf = (keys: Keys) => keys == null ? [...values.keys()] : typeof keys === 'string' ? [keys] : keys;
  return {
    get: vi.fn(async (keys?: Keys) =>
      Object.fromEntries(keysOf(keys).flatMap((key) => values.has(key) ? [[key, values.get(key)]] : []))),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const key of keysOf(keys)) values.delete(key);
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) values.set(key, value);
    }),
    values,
  };
}

export const remoteSourceOwnership = {
  backingId: 'backing-2',
  backingToken: 'token-2',
  spaceId: 'two',
  url: 'https://shared.example',
  windowId: 2,
};

/** Windows 1 and 2 both show the shared page; window 2's tab is space two's. */
export function remoteTabSnapshot(overrides: Partial<HyperModelSnapshot> = {}): HyperModelSnapshot {
  const model = materialiseHyperModel(1, {
    browser: {
      ...emptyBrowserObservation,
      tabs: [
        { id: 1, index: 0, windowId: 1, url: 'https://shared.example' } as Browser.tabs.Tab,
        { id: 2, index: 3, windowId: 2, url: 'https://shared.example' } as Browser.tabs.Tab,
      ],
      windows: [
        { id: 1, incognito: false, type: 'normal' } as Browser.windows.Window,
        { id: 2, incognito: false, type: 'normal' } as Browser.windows.Window,
      ],
    },
    runtime: { ...emptyRuntimeMetadata, tabOwnerships: { 2: remoteSourceOwnership } },
  });
  return {
    ...model,
    ...overrides,
    derived: {
      ...model.derived,
      tabDispositions: new Map([[2, {
        backingId: remoteSourceOwnership.backingId,
        spaceId: remoteSourceOwnership.spaceId,
        status: 'owned' as const,
      }]]),
      ...overrides.derived,
    },
    hyper: { ...model.hyper, ...overrides.hyper },
  };
}
