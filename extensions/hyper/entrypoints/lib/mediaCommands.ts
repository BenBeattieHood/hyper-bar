import type { BrowserTab } from './bookmarks';
import type { CommandAction, CommandIcon } from './commandBar';
import type { MediaControlTarget, MediaPlaybackState } from './mediaControl';
import {
  mediaTargetForWindow,
  nowPlayingTab,
  remoteNowPlaying,
  remoteNowPlayingFace,
  type RemoteNowPlayingFace,
} from './mediaState';
import type { HyperModelSnapshot } from './model';
import type { SearchCommand } from './searchIndex';
import { tabDisplayTitle } from './tabs';
import { normalWindowIds } from './windowState';

/** What a music command acts on: a tab in this window, or another window's Now Playing, named by role. */
export type NowPlayingTarget = number | 'remote';

export interface MediaCommandContext {
  /** The tab in front, which needs no switching to. */
  activeTabId?: number;
  mediaControlAvailable: boolean;
  mediaRetainedTabId?: number;
  mediaTarget?: MediaControlTarget;
  /** Another window's Now Playing, which the commands act on while this window has none of its own. */
  remoteNowPlaying?: RemoteNowPlayingFace;
  tabs: readonly BrowserTab[];
  windowId: number | null | undefined;
}

/** What a host does for a music command; a rejection is reported, never thrown. */
export interface MediaCommandHandlers {
  focus(target: NowPlayingTarget): Promise<unknown>;
  onError(message: string): void;
  setMuted(target: NowPlayingTarget, muted: boolean): Promise<unknown>;
  setPlayback(target: NowPlayingTarget, state: MediaPlaybackState): Promise<unknown>;
}

interface MediaCommandDefinition {
  failure: string;
  icon: CommandIcon;
  keywords: string[];
  label: string;
  run(handlers: MediaCommandHandlers, target: NowPlayingTarget): Promise<unknown>;
}

const MEDIA_KEYWORDS = ['music', 'audio', 'sound', 'media', 'now playing'];

const definitions = {
  pause: {
    failure: 'Playback could not be changed.',
    icon: 'pause',
    keywords: ['stop'],
    label: 'Pause music',
    run: (handlers, target) => handlers.setPlayback(target, 'paused'),
  },
  play: {
    failure: 'Playback could not be changed.',
    icon: 'play',
    keywords: ['resume', 'continue', 'unpause'],
    label: 'Play music',
    run: (handlers, target) => handlers.setPlayback(target, 'playing'),
  },
  mute: {
    failure: 'This tab could not be muted.',
    icon: 'mute',
    keywords: ['silence'],
    label: 'Mute music',
    run: (handlers, target) => handlers.setMuted(target, true),
  },
  unmute: {
    failure: 'This tab could not be unmuted.',
    icon: 'sound',
    keywords: [],
    label: 'Unmute music',
    run: (handlers, target) => handlers.setMuted(target, false),
  },
  focus: {
    failure: 'The audio tab could not be focused.',
    icon: 'music',
    keywords: ['go to', 'show'],
    label: 'Switch to music',
    run: (handlers, target) => handlers.focus(target),
  },
} satisfies Record<string, MediaCommandDefinition>;

type MediaCommandKind = keyof typeof definitions;

const MEDIA_COMMAND_PREFIX = 'media:';

function definitionFor(id: string): MediaCommandDefinition | undefined {
  if (!id.startsWith(MEDIA_COMMAND_PREFIX)) return undefined;
  const kind = id.slice(MEDIA_COMMAND_PREFIX.length);
  return Object.hasOwn(definitions, kind) ? definitions[kind as MediaCommandKind] : undefined;
}

interface NowPlayingFace {
  audible: boolean;
  muted: boolean;
  playbackState?: MediaPlaybackState;
}

/** What Now Playing offers for its media: play or pause where it shows them, muting otherwise. */
function controlKinds(face: NowPlayingFace, mediaControlAvailable: boolean): MediaCommandKind[] {
  // Now Playing dims its controls while a silent tab has no paused player.
  if (!face.audible && face.playbackState !== 'paused') return [];
  if (mediaControlAvailable && face.playbackState) {
    return [face.playbackState === 'playing' ? 'pause' : 'play'];
  }
  return [face.muted ? 'unmute' : 'mute'];
}

/** The Search commands for these choices, each naming the media it acts on. */
function commandsFor(
  kinds: readonly MediaCommandKind[],
  detail: string,
  target: Pick<SearchCommand, 'nowPlaying' | 'tabId'>,
): SearchCommand[] {
  return kinds.map((kind) => {
    const { icon, keywords, label } = definitions[kind];
    return {
      detail,
      icon,
      id: `${MEDIA_COMMAND_PREFIX}${kind}`,
      keywords: [...MEDIA_KEYWORDS, ...keywords],
      label,
      ...target,
    };
  });
}

/**
 * Search's music commands for a window. They do what Now Playing's buttons do
 * to the media it shows, so play and pause appear only where Now Playing shows
 * them and muting stands in otherwise, plus switching to the media when it is
 * not already in front. That media is this window's own, or else another
 * window's, which a command names by role. Ids name the choice rather than the
 * tab, so Search learns a pick across tabs.
 */
export function mediaCommands(context: MediaCommandContext): SearchCommand[] {
  const tab = nowPlayingTab(
    context.tabs,
    context.windowId ?? null,
    context.mediaTarget,
    context.mediaRetainedTabId,
  );
  const tabId = tab?.id;
  if (!tab || tabId === undefined) {
    const remote = context.remoteNowPlaying;
    return remote
      ? commandsFor(
        [...controlKinds(remote, context.mediaControlAvailable), 'focus'],
        remote.title,
        { nowPlaying: 'remote' },
      )
      : [];
  }
  const target = context.mediaTarget?.tabId === tabId ? context.mediaTarget : undefined;
  const kinds = controlKinds({
    audible: tab.audible === true,
    muted: tab.mutedInfo?.muted === true,
    ...(target ? { playbackState: target.state } : {}),
  }, context.mediaControlAvailable);
  if (tabId !== context.activeTabId) kinds.push('focus');
  return commandsFor(kinds, tabDisplayTitle(tab, 'Playing audio'), { tabId });
}

/** A window's music commands at one committed revision, as its sidebar would build them. */
export function windowMediaCommands(
  snapshot: HyperModelSnapshot,
  windowId: number,
): SearchCommand[] {
  const tabs = snapshot.browser.tabs.filter((tab) => tab.windowId === windowId);
  const remote = remoteNowPlaying(
    snapshot.browser.tabs,
    windowId,
    normalWindowIds(snapshot.browser.windows),
    snapshot.runtime.mediaStates,
    snapshot.runtime.mediaRetainedTabIds,
  );
  return mediaCommands({
    activeTabId: tabs.find((tab) => tab.active)?.id,
    mediaControlAvailable: snapshot.runtime.mediaControlAvailable,
    mediaRetainedTabId: snapshot.runtime.mediaRetainedTabIds[windowId],
    mediaTarget: mediaTargetForWindow(
      tabs,
      windowId,
      snapshot.runtime.mediaStates,
      snapshot.runtime.mediaRetainedTabIds,
    ),
    // Page Search is given nothing of another window's, so the music there is not named.
    ...(remote ? { remoteNowPlaying: { ...remoteNowPlayingFace(remote), title: 'In another window' } } : {}),
    tabs,
    windowId,
  });
}

/** Makes a music command runnable here, or undefined when the command is not one. */
export function mediaCommandAction(
  command: SearchCommand,
  handlers: MediaCommandHandlers,
): CommandAction | undefined {
  const definition = definitionFor(command.id);
  const target = command.tabId ?? (command.nowPlaying === 'remote' ? 'remote' : undefined);
  if (!definition || target === undefined) return undefined;
  return {
    ...command,
    run: async () => {
      try {
        await definition.run(handlers, target);
      } catch (error) {
        handlers.onError(error instanceof Error && error.message ? error.message : definition.failure);
      }
    },
  };
}

export function mediaCommandActions(
  context: MediaCommandContext,
  handlers: MediaCommandHandlers,
): CommandAction[] {
  return mediaCommands(context).flatMap((command) => mediaCommandAction(command, handlers) ?? []);
}
