import type { Browser } from 'wxt/browser';
import { describe, expect, it, vi } from 'vitest';
import type { BrowserTab } from './bookmarks';
import { createHyperModel, type RuntimeMetadata } from './model';
import type { HyperModelPortClient } from './modelPort';
import { createRemoteNowPlayingHandlers } from './remoteNowPlaying';
import { commitTestSources } from './testFixtures';

const sidebarIn = (windowId: number): HyperModelPortClient =>
  ({ clientId: `sidebar-${windowId}`, role: 'sidebar', windowId });

const tab = (id: number, windowId: number, overrides: Partial<BrowserTab> = {}) =>
  ({ id, index: id, windowId, title: `Tab ${id}`, url: `https://site${id}.example/`, ...overrides }) as BrowserTab;

const normalWindow = (id: number) =>
  ({ id, incognito: false, type: 'normal' }) as Browser.windows.Window;

function setup(tabs: BrowserTab[], runtime: Partial<RuntimeMetadata> = {}) {
  const model = createHyperModel();
  commitTestSources(model, { tabs, windows: [normalWindow(1), normalWindow(2)] }, runtime);
  const order: string[] = [];
  const dependencies = {
    focusTab: vi.fn(async (tabId: number) => void order.push(`focus ${tabId}`)),
    media: {
      forgetReturn: vi.fn(async () => void order.push('forget')),
      rememberReturn: vi.fn(async () => void order.push('remember')),
      setPlayback: vi.fn(async () => undefined),
    },
    model,
    reconcile: vi.fn(async () => void order.push('reconcile')),
    setMuted: vi.fn(async () => undefined),
    tabSpaceSwitch: {
      admit: vi.fn(),
      run: vi.fn(async (tabId: number) => void order.push(`space ${tabId}`)),
    },
  };
  const handler = createRemoteNowPlayingHandlers(dependencies).controlRemoteNowPlaying!;
  const effects = { check: vi.fn(), extend: vi.fn(), step: vi.fn() };
  const submit = async (payload: unknown, client: HyperModelPortClient) => {
    const target = handler.admit!(payload, client);
    await handler.run(payload, client, effects, target);
  };
  return { dependencies, effects, order, submit };
}

describe('another window\'s Now Playing', () => {
  const working = tab(1, 1, { active: true });
  const music = tab(5, 2, { audible: true });

  it('brings the music\'s window forward in its space and remembers the tab to return to', async () => {
    const { dependencies, effects, order, submit } = setup([working, music]);
    await submit({ action: 'focus' }, sidebarIn(1));

    expect(dependencies.tabSpaceSwitch.admit).toHaveBeenCalledWith(5, { role: 'sidebar', windowId: 2 });
    expect(dependencies.focusTab).toHaveBeenCalledWith(5, 2, 1);
    expect(effects.extend).toHaveBeenCalledWith(['tab:5', 'window:2']);
    expect(dependencies.media.rememberReturn).toHaveBeenCalledWith({ mediaTabId: 5, returnTabId: 1 });
    // The return is kept only once the model sees the music in front.
    expect(order).toEqual(['space 5', 'focus 5', 'reconcile', 'remember']);
  });

  it('goes back from the music\'s window to the tab it was left from', async () => {
    const { dependencies, order, submit } = setup(
      [working, { ...music, active: true }],
      { mediaReturn: { mediaTabId: 5, returnTabId: 1 } },
    );
    await submit({ action: 'return' }, sidebarIn(2));

    expect(dependencies.tabSpaceSwitch.admit).toHaveBeenCalledWith(1, { role: 'sidebar', windowId: 1 });
    expect(dependencies.focusTab).toHaveBeenCalledWith(1, 1, 2);
    expect(order).toEqual(['space 1', 'focus 1', 'forget']);
  });

  it('offers the way back only in the music\'s window', async () => {
    const { submit } = setup(
      [working, { ...music, active: true }],
      { mediaReturn: { mediaTabId: 5, returnTabId: 1 } },
    );
    await expect(submit({ action: 'return' }, sidebarIn(1))).rejects.toThrow('no tab to go back to');
  });

  it('controls the music without moving focus, and refuses once nothing plays elsewhere', async () => {
    const { dependencies, submit } = setup([working, music]);
    await submit({ action: 'setPlayback', state: 'paused' }, sidebarIn(1));
    await submit({ action: 'setMuted', muted: true }, sidebarIn(1));
    expect(dependencies.media.setPlayback).toHaveBeenCalledWith(5, 'paused');
    expect(dependencies.setMuted).toHaveBeenCalledWith(5, true);
    expect(dependencies.focusTab).not.toHaveBeenCalled();

    const silent = setup([working, tab(5, 2)]);
    await expect(silent.submit({ action: 'focus' }, sidebarIn(1))).rejects.toThrow('Nothing is playing');
  });
});
