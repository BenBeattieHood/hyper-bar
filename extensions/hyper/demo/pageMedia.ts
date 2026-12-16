import { connectFakeBrowser, type RemoteFakeBrowser } from '@hyper/fake-browser';
import {
  isMediaControlMessage,
  mediaPlaybackChangedMessageType,
  type FrameMediaState,
  type MediaPlaybackState,
} from '../entrypoints/lib/mediaControl';

/** A player a demo web page shows, as Hyper's content script would find it among the page's media. */
export interface DemoPagePlayer {
  /** Where the player is, or `undefined` while it has nothing to play or resume. */
  state(): MediaPlaybackState | undefined;
  /** Plays or pauses, and settles with where that left the player. */
  setPlayback(state: MediaPlaybackState): Promise<MediaPlaybackState | undefined>;
}

export interface DemoPageMedia {
  /** Tells Hyper the player has started or stopped, as the page's `play` and `pause` events would. */
  changed(state: MediaPlaybackState): void;
  /** Ends the content script, as leaving the page would. */
  dispose(): void;
}

/** The page's one player, as Hyper's content script reports a frame's media. */
const frameState = (state: MediaPlaybackState | undefined): FrameMediaState | null =>
  state ? { elementIndex: 0, state } : null;

/**
 * Connects over `port` as Hyper's content script in tab `tabId`, showing
 * `url`, so Hyper's media controls find, play and pause `player` exactly as
 * they would a real page's audio or video.
 */
export async function connectDemoPageMedia(
  port: MessagePort,
  tab: { tabId: number; url: string },
  player: DemoPagePlayer,
): Promise<DemoPageMedia> {
  const remote: RemoteFakeBrowser = await connectFakeBrowser(port, { kind: 'content', tabId: tab.tabId, url: tab.url });
  const { runtime } = remote.api;
  runtime.onMessage.addListener((message: unknown) => {
    if (!isMediaControlMessage(message)) return undefined;
    if (message.action === 'inspect') return Promise.resolve(frameState(player.state()));
    return player.setPlayback(message.state).then(frameState);
  });
  return {
    changed: (state) => {
      void runtime.sendMessage({ state, type: mediaPlaybackChangedMessageType }).catch(() => undefined);
    },
    dispose: () => remote.dispose(),
  };
}
