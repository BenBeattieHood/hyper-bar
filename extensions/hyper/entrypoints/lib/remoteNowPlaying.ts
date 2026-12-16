import { browser } from './browser';
import type { MediaController } from './mediaController';
import { currentNowPlayingReturn, remoteNowPlaying } from './mediaState';
import { browserTabsAtom, browserWindowsAtom, runtimeMetadataAtom } from './model';
import { tabTarget, windowTarget } from './modelGuards';
import { intentHandler, type HyperIntentHandlers } from './modelIntents';
import {
  parseControlRemoteNowPlayingPayload,
  type ControlRemoteNowPlayingPayload,
} from './modelIntentPayloads';
import type { ModelReader } from './modelStore';
import { focusTabInWindow } from './tabs';
import { normalWindowIds } from './windowState';

interface SpaceSwitchClient {
  role: string;
  windowId: number;
}

export interface RemoteNowPlayingDependencies {
  focusTab?: (tabId: number, targetWindowId: number, sourceWindowId: number) => Promise<unknown>;
  media: Pick<MediaController, 'forgetReturn' | 'rememberReturn' | 'setPlayback'>;
  model: ModelReader;
  reconcile(): Promise<unknown>;
  setMuted?: (tabId: number, muted: boolean) => Promise<unknown>;
  /** Takes a window to the space a tab there belongs to, as activating it from its sidebar would. */
  tabSpaceSwitch: {
    admit(tabId: number, client: SpaceSwitchClient): unknown;
    run(tabId: number, client: SpaceSwitchClient): Promise<unknown>;
  };
}

interface RemoteNowPlayingTarget {
  tabId: number;
  windowId: number;
}

/**
 * Acts on another window's Now Playing for a view that never learns its tab
 * (decision 64). The worker resolves the tab from the revision it admits the
 * intent at, so the view's choice and the tab acted on cannot drift apart.
 */
export function createRemoteNowPlayingHandlers(
  dependencies: RemoteNowPlayingDependencies,
): Pick<HyperIntentHandlers, 'controlRemoteNowPlaying'> {
  const { media, model } = dependencies;
  const focusTab = dependencies.focusTab ?? focusTabInWindow;
  const setMuted = dependencies.setMuted ?? ((tabId: number, muted: boolean) => browser.tabs.update(tabId, { muted }));
  const resolve = (
    payload: ControlRemoteNowPlayingPayload,
    clientWindowId: number,
  ): RemoteNowPlayingTarget => {
    const tabs = model.read(browserTabsAtom);
    const runtime = model.read(runtimeMetadataAtom);
    if (payload.action === 'return') {
      const record = currentNowPlayingReturn(tabs, runtime.mediaReturn);
      const mediaTab = tabs.find((tab) => tab.id === record?.mediaTabId);
      const returnTab = tabs.find((tab) => tab.id === record?.returnTabId);
      if (mediaTab?.windowId !== clientWindowId || returnTab?.id === undefined) {
        throw new Error('There is no tab to go back to.');
      }
      return { tabId: returnTab.id, windowId: returnTab.windowId };
    }
    const source = remoteNowPlaying(
      tabs,
      clientWindowId,
      normalWindowIds(model.read(browserWindowsAtom)),
      runtime.mediaStates,
      runtime.mediaRetainedTabIds,
    );
    if (!source) throw new Error('Nothing is playing in another window.');
    return { tabId: source.tab.id, windowId: source.tab.windowId };
  };
  // The tab's own window shows the space the tab is in, as its sidebar would on activating it.
  const spaceClient = (target: RemoteNowPlayingTarget): SpaceSwitchClient =>
    ({ role: 'sidebar', windowId: target.windowId });
  const switchesTab = (payload: ControlRemoteNowPlayingPayload) =>
    payload.action === 'focus' || payload.action === 'return';

  return {
    controlRemoteNowPlaying: intentHandler({
      admit: (payload, client) => {
        const target = resolve(payload, client.windowId);
        if (switchesTab(payload)) dependencies.tabSpaceSwitch.admit(target.tabId, spaceClient(target));
        return target;
      },
      parse: parseControlRemoteNowPlayingPayload,
      run: async (payload, client, effects, target) => {
        if (!effects || !target) throw new Error('Another window\'s Now Playing needs the model effect lane.');
        effects.extend([tabTarget(target.tabId), windowTarget(target.windowId)]);
        if (payload.action === 'setPlayback') {
          await media.setPlayback(target.tabId, payload.state);
          return;
        }
        if (payload.action === 'setMuted') {
          await setMuted(target.tabId, payload.muted);
          return;
        }
        // Whatever the user was looking at is where Back on the music returns to.
        const returnTabId = payload.action === 'focus'
          ? model.read(browserTabsAtom).find((tab) => tab.windowId === client.windowId && tab.active)?.id
          : undefined;
        await dependencies.tabSpaceSwitch.run(target.tabId, spaceClient(target));
        await focusTab(target.tabId, target.windowId, client.windowId);
        if (payload.action === 'return') {
          await media.forgetReturn();
        } else if (returnTabId !== undefined) {
          // The return stands only while the music is in front, so it is kept once the model sees it there.
          await dependencies.reconcile();
          await media.rememberReturn({ mediaTabId: target.tabId, returnTabId });
        }
      },
      targets: (_payload, client) => [windowTarget(client.windowId)],
    }),
  };
}
