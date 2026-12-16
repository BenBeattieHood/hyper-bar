import type { Browser } from 'wxt/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaSignalsSource } from './modelSignals';
import {
  createHyperModel,
  emptyBrowserObservation,
  emptyRuntimeMetadata,
} from './model';
import { createMediaController } from './mediaController';
import type { MediaControlTarget, MediaPlaybackState, TabMediaInspection } from './mediaControl';
import type { HyperModelPortClient } from './modelPort';
import { commitTestSources } from './testFixtures';

const client: HyperModelPortClient = {
  clientId: 'sidebar-client',
  role: 'sidebar',
  windowId: 3,
};

const mediaTab = {
  audible: true,
  id: 7,
  url: 'https://example.test',
  windowId: 3,
} as Browser.tabs.Tab;

const playing = (tabId: number): TabMediaInspection => ({
  reachable: true,
  target: { elementIndex: 2, frameId: 0, state: 'playing', tabId },
});

function controllerHarness(options: {
  inspect?: (tabId: number) => Promise<TabMediaInspection>;
  setPlayback?: (
    target: MediaControlTarget,
    state: MediaPlaybackState,
  ) => Promise<MediaControlTarget | undefined>;
  tabs?: Browser.tabs.Tab[];
} = {}) {
  const store = createHyperModel({
    browser: { ...emptyBrowserObservation, tabs: options.tabs ?? [mediaTab] },
    runtime: emptyRuntimeMetadata,
  });
  const reconcile = vi.fn(async () => undefined);
  const pauseOthers = vi.fn(async () => undefined);
  const scriptingReady = vi.fn(async () => true);
  const controller = createMediaController({
    canControl: () => true,
    inspect: options.inspect ?? vi.fn(async (tabId: number) => playing(tabId)),
    media: store.writer(mediaSignalsSource),
    model: store,
    pauseOthers,
    queueMutation: (operation) => operation(),
    reconcile,
    scriptingReady,
    setPlayback: options.setPlayback ?? vi.fn(async (
      target: MediaControlTarget,
      state: MediaPlaybackState,
    ) => ({ ...target, state })),
  });
  return { controller, pauseOthers, reconcile, scriptingReady, store };
}

afterEach(() => vi.unstubAllGlobals());

describe('media controller', () => {
  it('reconciles before enforcing exclusive playback on the first worker observation', async () => {
    const first = { ...mediaTab, active: true };
    const second = { ...mediaTab, id: 8, url: 'https://second.example' };
    const { controller, pauseOthers, reconcile, store } = controllerHarness({ tabs: [first, second] });

    await controller.handlePlaybackChanged(7);

    expect(pauseOthers).toHaveBeenCalledWith([8]);
    expect(reconcile.mock.invocationCallOrder[0]).toBeLessThan(
      pauseOthers.mock.invocationCallOrder[0]!,
    );
    expect(store.read(mediaSignalsSource).mediaRetainedTabIds).toEqual({ 3: 7 });
  });

  it('hands playback to a tab that starts playing after another is retained', async () => {
    const first = { ...mediaTab, active: true };
    const second = { ...mediaTab, audible: false, id: 8, url: 'https://second.example' };
    const { controller, pauseOthers, store } = controllerHarness({ tabs: [first, second] });
    await controller.handlePlaybackChanged(7);
    pauseOthers.mockClear();

    const audibleSecond = { ...second, audible: true };
    commitTestSources(store, { tabs: [first, audibleSecond] });
    await controller.handleTabUpdated(8, { audible: true }, audibleSecond);

    expect(pauseOthers).toHaveBeenCalledWith([7]);
    expect(store.read(mediaSignalsSource).mediaRetainedTabIds).toEqual({ 3: 8 });
  });

  it('owns exclusive playback and captures an audible tab into runtime signals', async () => {
    const { controller, pauseOthers, store } = controllerHarness();

    await controller.handleTabUpdated(7, { audible: true }, mediaTab);

    expect(pauseOthers).toHaveBeenCalledWith([]);
    expect(store.read(mediaSignalsSource)).toMatchObject({
      mediaRetainedTabIds: { 3: 7 },
      mediaStates: {
        7: {
          elementIndex: 2,
          frameId: 0,
          navigationVersion: 0,
          state: 'playing',
          tabId: 7,
          url: 'https://example.test',
        },
      },
    });
  });

  it('drops an inspection result that raced a navigation', async () => {
    let resolveInspection: ((inspection: TabMediaInspection) => void) | undefined;
    const inspection = new Promise<TabMediaInspection>((resolve) => {
      resolveInspection = resolve;
    });
    const { controller, store } = controllerHarness({ inspect: () => inspection });

    const updating = controller.handlePlaybackChanged(7);
    controller.markNavigation(7);
    resolveInspection?.(playing(7));
    await updating;

    expect(store.read(mediaSignalsSource).mediaStates).toEqual({});
    expect(store.read(mediaSignalsSource).mediaNavigationVersions).toEqual({ 7: 1 });
  });

  it('sets playback only through the current model-owned target', async () => {
    const setPlayback = vi.fn(async (
      target: MediaControlTarget,
      state: MediaPlaybackState,
    ) => ({ ...target, state }));
    const { controller, store } = controllerHarness({ setPlayback });
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);

    await controller.handlers.setTabMediaPlayback!.run({ state: 'paused', tabId: 7 }, client);

    expect(setPlayback).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7 }), 'paused');
    expect(store.read(mediaSignalsSource).mediaStates[7]?.state).toBe('paused');
  });

  it('plays or pauses a tab in another window only through its own resolved call', async () => {
    const { controller, store } = controllerHarness();
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);
    const elsewhere = { ...client, windowId: 4 };

    await expect(controller.handlers.setTabMediaPlayback!.run({ state: 'paused', tabId: 7 }, elsewhere))
      .rejects.toThrow('no longer available');
    await controller.setPlayback(7, 'paused');

    expect(store.read(mediaSignalsSource).mediaStates[7]?.state).toBe('paused');
  });

  it('keeps the way back from another window\'s music until either tab closes', async () => {
    const { controller, reconcile, store } = controllerHarness();
    const mediaReturn = () => store.read(mediaSignalsSource).mediaReturn;

    await controller.rememberReturn({ mediaTabId: 7, returnTabId: 2 });
    expect(mediaReturn()).toEqual({ mediaTabId: 7, returnTabId: 2 });
    expect(reconcile).toHaveBeenCalled();
    controller.removeTab(9);
    expect(mediaReturn()).not.toBeNull();
    controller.removeTab(2);
    expect(mediaReturn()).toBeNull();

    await controller.rememberReturn({ mediaTabId: 7, returnTabId: 2 });
    controller.removeTab(7);
    expect(mediaReturn()).toBeNull();
  });

  it('never retains, inspects, or pauses an incognito tab', async () => {
    const privateTab = { ...mediaTab, incognito: true };
    const inspect = vi.fn(async (tabId: number) => playing(tabId));
    const { controller, pauseOthers, store } = controllerHarness({ inspect, tabs: [privateTab] });

    await controller.handleTabUpdated(7, { audible: true }, privateTab);

    expect(inspect).not.toHaveBeenCalled();
    expect(pauseOthers).not.toHaveBeenCalled();
    expect(store.read(mediaSignalsSource).mediaRetainedTabIds).toEqual({});
    expect(store.read(mediaSignalsSource).mediaStates).toEqual({});
  });

  it('cancels silent-retention grace when navigation invalidates its media target', async () => {
    vi.useFakeTimers();
    try {
      const tab = { ...mediaTab };
      const { controller } = controllerHarness({ tabs: [tab] });

      await controller.handleTabUpdated(7, { audible: true }, tab);
      tab.audible = false;
      await controller.handleTabUpdated(7, { audible: false }, tab);
      expect(vi.getTimerCount()).toBe(1);

      controller.markNavigation(7);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['a page', 'https://example.test', 5_000],
    ['a music site', 'https://music.amazon.test/watch?v=a', 10_000],
  ])('holds a silent tab on %s whose player is gone for its grace, in case the next track is loading', async (_, url, grace) => {
    vi.useFakeTimers();
    try {
      let inspection = playing(7);
      const tab = { ...mediaTab, url };
      const { controller, store } = controllerHarness({ inspect: async () => inspection, tabs: [tab] });
      await controller.handleTabUpdated(7, { audible: true }, tab);
      tab.audible = false;
      commitTestSources(store, { tabs: [{ ...tab }] });
      inspection = { reachable: true };

      await controller.handlePlaybackChanged(7);
      await vi.advanceTimersByTimeAsync(grace - 100);
      expect(store.read(mediaSignalsSource).mediaRetainedTabIds).toEqual({ 3: 7 });

      await vi.advanceTimersByTimeAsync(200);
      expect(store.read(mediaSignalsSource).mediaRetainedTabIds).toEqual({});
    } finally {
      vi.useRealTimers();
    }
  });

  it('releases a tab with a shorter grace on time while a longer one is still waiting', async () => {
    vi.useFakeTimers();
    try {
      const music = { ...mediaTab, url: 'https://music.amazon.test/watch?v=a' };
      const video = { ...mediaTab, id: 8, windowId: 4 };
      const { controller, store } = controllerHarness({
        inspect: async () => ({ reachable: true }),
        tabs: [music, video],
      });
      const retained = () => store.read(mediaSignalsSource).mediaRetainedTabIds;
      await controller.handlePlaybackChanged(7);
      expect(retained()).toEqual({ 3: 7, 4: 8 });

      music.audible = false;
      commitTestSources(store, { tabs: [{ ...music }, { ...video }] });
      await controller.handlePlaybackChanged(7);
      await vi.advanceTimersByTimeAsync(1_000);
      video.audible = false;
      commitTestSources(store, { tabs: [{ ...music }, { ...video }] });
      await controller.handlePlaybackChanged(8);

      await vi.advanceTimersByTimeAsync(5_100);
      expect(retained()).toEqual({ 3: 7 });
      await vi.advanceTimersByTimeAsync(4_000);
      expect(retained()).toEqual({});
    } finally {
      vi.useRealTimers();
    }
  });

  it('records a page it cannot reach until a grant lets it find the player', async () => {
    let inspection: TabMediaInspection = { reachable: false };
    const inspect = vi.fn(async () => inspection);
    const { controller, reconcile, scriptingReady, store } = controllerHarness({ inspect });

    await controller.handleTabUpdated(7, { audible: true }, mediaTab);
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([7]);
    expect(store.read(mediaSignalsSource).mediaStates).toEqual({});
    expect(reconcile).toHaveBeenCalled();

    inspection = playing(7);
    await controller.handlePermissionsChanged();

    expect(scriptingReady.mock.invocationCallOrder[0]).toBeLessThan(
      inspect.mock.invocationCallOrder[1]!,
    );
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([]);
    expect(store.read(mediaSignalsSource).mediaStates[7]?.state).toBe('playing');
  });

  it('reinspects one tab on demand and settles with what it found', async () => {
    let inspection: TabMediaInspection = { reachable: false };
    const { controller, store } = controllerHarness({ inspect: async () => inspection });
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);

    await expect(controller.reinspect(7)).resolves.toEqual({ reachable: false });

    inspection = playing(7);

    await expect(controller.reinspect(7)).resolves.toMatchObject({
      reachable: true,
      target: { state: 'playing', tabId: 7 },
    });
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([]);

    inspection = { reachable: true };

    await expect(controller.reinspect(7)).resolves.toEqual({ reachable: true });
  });

  it('drops a player once the access it was found through is removed', async () => {
    let inspection = playing(7);
    const { controller, store } = controllerHarness({ inspect: async () => inspection });
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);
    expect(store.read(mediaSignalsSource).mediaStates[7]).toBeDefined();

    inspection = { reachable: false };
    await controller.handlePermissionsChanged();

    expect(store.read(mediaSignalsSource).mediaStates).toEqual({});
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([7]);
  });

  it('forgets an unreachable page once it navigates or closes', async () => {
    const { controller, store } = controllerHarness({ inspect: async () => ({ reachable: false }) });
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);

    controller.markNavigation(7);
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([]);

    await controller.reinspect(7);
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([7]);
    controller.removeTab(7);
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([]);
  });

  it('keeps what it knew about reaching a page when an inspection fails outright', async () => {
    const inspect = vi.fn<(tabId: number) => Promise<TabMediaInspection>>()
      .mockResolvedValueOnce({ reachable: false })
      .mockRejectedValueOnce(new Error('Inspection failed'));
    const { controller, store } = controllerHarness({ inspect });
    await controller.handleTabUpdated(7, { audible: true }, mediaTab);

    await controller.reinspect(7);

    expect(inspect).toHaveBeenCalledTimes(2);
    expect(store.read(mediaSignalsSource).mediaUnreachableTabIds).toEqual([7]);
  });
});