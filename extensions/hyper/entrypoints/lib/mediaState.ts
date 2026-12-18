import type { BrowserTab } from './bookmarks';
import type { MediaControlTarget, MediaPlaybackState } from './mediaControl';
import { isMusicSite } from './musicSites';
import { isHttpUrl, tabUrl } from './urlIdentity';

export interface TabMediaState extends MediaControlTarget {
  navigationVersion: number;
  url: string;
}

export type TabMediaStates = Readonly<Record<number, TabMediaState>>;

export function tabMediaUrl(tab: BrowserTab): string | undefined {
  const url = tabUrl(tab);
  return isHttpUrl(url) ? url : undefined;
}

export function canInspectTabMedia(tab: BrowserTab): boolean {
  return tab.id !== undefined && !tab.discarded && !tab.incognito && tabMediaUrl(tab) !== undefined;
}

export function tabMediaStateMatchesTab(
  state: TabMediaState,
  tab: BrowserTab | undefined,
  navigationVersions: Readonly<Record<number, number>>,
): boolean {
  const tabId = tab?.id;
  if (tabId === undefined || !tab) return false;
  return state.tabId === tabId &&
    state.url === tabMediaUrl(tab) &&
    state.navigationVersion === (navigationVersions[tabId] ?? 0);
}

export function currentTabMediaStates(
  tabs: BrowserTab[],
  navigationVersions: Readonly<Record<number, number>>,
  states: TabMediaStates,
): TabMediaStates {
  return Object.fromEntries(Object.entries(states).flatMap(([tabId, state]) => {
    const tab = tabs.find((candidate) => candidate.id === Number(tabId));
    return tabMediaStateMatchesTab(state, tab, navigationVersions)
      ? [[Number(tabId), state] as const]
      : [];
  }));
}

export function currentMediaRetainedTabIds(
  tabs: BrowserTab[],
  retainedTabIds: Readonly<Record<number, number>>,
): Readonly<Record<number, number>> {
  return Object.fromEntries(Object.entries(retainedTabIds).flatMap(([windowId, tabId]) => {
    const tab = tabs.find((candidate) => candidate.id === tabId);
    return tab && !tab.incognito && tab.windowId === Number(windowId)
      ? [[Number(windowId), tabId] as const]
      : [];
  }));
}

/** The pages media control could not reach that are still open and inspectable. */
export function currentMediaUnreachableTabIds(
  tabs: readonly BrowserTab[],
  unreachableTabIds: readonly number[],
): readonly number[] {
  return unreachableTabIds.filter((tabId) => tabs.some((tab) =>
    tab.id === tabId && canInspectTabMedia(tab)));
}

export function mediaTargetForWindow(
  tabs: readonly BrowserTab[],
  windowId: number,
  states: TabMediaStates,
  retainedTabIds: Readonly<Record<number, number>>,
): TabMediaState | undefined {
  const candidates = Object.values(states).filter((state) => tabs.some((tab) =>
    tab.id === state.tabId && tab.windowId === windowId));
  const retainedTabId = retainedTabIds[windowId];
  const retained = candidates.find((state) => state.tabId === retainedTabId);
  const playing = candidates.find((state) => state.state === 'playing');
  if (retained ?? playing) return retained ?? playing;
  // Between tracks the retained tab has no player, and keeps Now Playing over another tab's paused one.
  if (tabs.some((tab) => tab.id === retainedTabId && tab.windowId === windowId)) return undefined;
  return candidates.find((state) => state.state === 'paused');
}

/**
 * The tabs Now Playing shows for a window, the one it controls first. It is
 * shown exactly when this is not empty.
 */
export function mediaControlTabs(
  tabs: readonly BrowserTab[],
  currentWindowId: number | null,
  target?: MediaControlTarget,
  retainedTabId?: number,
): BrowserTab[] {
  const audibleTabs = tabs.filter((tab) =>
    tab.windowId === currentWindowId && tab.audible);
  if (audibleTabs.length > 0) {
    const preferredTabId = retainedTabId ?? target?.tabId;
    const preferredTab = audibleTabs.find((tab) => tab.id === preferredTabId);
    return preferredTab
      ? [preferredTab, ...audibleTabs.filter((tab) => tab !== preferredTab)]
      : audibleTabs;
  }
  if (target) {
    const controlledTab = tabs.find((tab) =>
      tab.id === target.tabId && tab.windowId === currentWindowId);
    if (controlledTab) return [controlledTab];
  }
  const retainedTab = tabs.find((tab) =>
    tab.id === retainedTabId && tab.windowId === currentWindowId);
  return retainedTab ? [retainedTab] : [];
}

/** The tab Now Playing shows first in a window, which its controls act on. */
export function nowPlayingTab(
  tabs: readonly BrowserTab[],
  windowId: number | null,
  target?: MediaControlTarget,
  retainedTabId?: number,
): BrowserTab | undefined {
  return mediaControlTabs(tabs, windowId, target, retainedTabId).find((tab) => tab.id !== undefined);
}

/**
 * A window's music-site tabs while Now Playing is shown there. Music is
 * background rather than the task in hand, and Now Playing already focuses and
 * controls it, so the favourites bar leaves these out of its recent tabs.
 */
export function backgroundMusicTabIds(
  tabs: readonly BrowserTab[],
  windowId: number,
  target?: MediaControlTarget,
  retainedTabId?: number,
): number[] {
  if (mediaControlTabs(tabs, windowId, target, retainedTabId).length === 0) return [];
  return tabs.flatMap((tab) =>
    tab.id !== undefined &&
    tab.windowId === windowId &&
    isMusicSite(tabUrl(tab))
      ? [tab.id]
      : []);
}
/** The tab a window's Now Playing shows, and the media target controlling it when there is one. */
export interface NowPlayingSource {
  tab: BrowserTab & { id: number };
  target?: TabMediaState;
}

/** What a window's own Now Playing shows, or undefined while it shows nothing. */
export function windowNowPlaying(
  tabs: readonly BrowserTab[],
  windowId: number,
  states: TabMediaStates,
  retainedTabIds: Readonly<Record<number, number>>,
): NowPlayingSource | undefined {
  const target = mediaTargetForWindow(tabs, windowId, states, retainedTabIds);
  const tab = nowPlayingTab(tabs, windowId, target, retainedTabIds[windowId]);
  if (tab?.id === undefined) return undefined;
  return { tab: tab as NowPlayingSource['tab'], ...(target?.tabId === tab.id ? { target } : {}) };
}

/** Whether the media is still sounding, or its player still playing while muted. */
const isLive = (source: NowPlayingSource) =>
  source.tab.audible === true || source.target?.state === 'playing';

/** Whether one window's media outranks another's: live first, then the most recently used. */
function ranksBefore(left: NowPlayingSource, right: NowPlayingSource): boolean {
  if (isLive(left) !== isLive(right)) return isLive(left);
  const recency = (left.tab.lastAccessed ?? 0) - (right.tab.lastAccessed ?? 0);
  return recency !== 0 ? recency > 0 : left.tab.windowId < right.tab.windowId;
}

/**
 * What Now Playing shows in a window with nothing of its own: another normal
 * window's Now Playing, one still playing before one paused, then the one most
 * recently used. A window's own Now Playing always wins.
 */
export function remoteNowPlaying(
  tabs: readonly BrowserTab[],
  windowId: number,
  normalWindowIds: Iterable<number>,
  states: TabMediaStates,
  retainedTabIds: Readonly<Record<number, number>>,
): NowPlayingSource | undefined {
  if (windowNowPlaying(tabs, windowId, states, retainedTabIds)) return undefined;
  let best: NowPlayingSource | undefined;
  for (const otherWindowId of normalWindowIds) {
    if (otherWindowId === windowId) continue;
    const source = windowNowPlaying(tabs, otherWindowId, states, retainedTabIds);
    if (source && !source.tab.incognito && (!best || ranksBefore(source, best))) best = source;
  }
  return best;
}

/**
 * Another window's Now Playing as a view sees it. Like remote presence it never
 * carries the tab's ID, page URL or window: only what Now Playing draws, with
 * the site's origin standing in for the page so an icon can still be found. Its
 * title is the page's own, never a URL shown in place of a missing title.
 */
export interface RemoteNowPlayingFace {
  audible: boolean;
  favIconUrl?: string;
  muted: boolean;
  /** The controlled player's state, present only while Hyper holds a target for it. */
  playbackState?: MediaPlaybackState;
  siteUrl?: string;
  title: string;
}

/** Another window's Now Playing reduced to the face a view may see. */
export function remoteNowPlayingFace(source: NowPlayingSource): RemoteNowPlayingFace {
  const url = tabMediaUrl(source.tab);
  return {
    audible: source.tab.audible === true,
    ...(source.tab.favIconUrl ? { favIconUrl: source.tab.favIconUrl } : {}),
    muted: source.tab.mutedInfo?.muted === true,
    ...(source.target ? { playbackState: source.target.state } : {}),
    ...(url ? { siteUrl: new URL(url).origin } : {}),
    title: source.tab.title?.trim() || 'Playing audio',
  };
}

/** The tab to go back to after switching to another window's Now Playing. */
export interface NowPlayingReturn {
  mediaTabId: number;
  returnTabId: number;
}

/**
 * A return stands while the media tab it switched to is still in front of its
 * window, and both tabs are open in different normal windows.
 */
export function currentNowPlayingReturn(
  tabs: readonly BrowserTab[],
  record: NowPlayingReturn | null,
): NowPlayingReturn | null {
  if (!record) return null;
  const mediaTab = tabs.find((tab) => tab.id === record.mediaTabId);
  const returnTab = tabs.find((tab) => tab.id === record.returnTabId);
  return mediaTab?.active && returnTab &&
    !mediaTab.incognito && !returnTab.incognito &&
    mediaTab.windowId !== returnTab.windowId
    ? record
    : null;
}

/** The return a window's Now Playing offers: the tab's title only, since it is in another window. */
export function nowPlayingReturnFace(
  tabs: readonly BrowserTab[],
  windowId: number,
  record: NowPlayingReturn | null,
): { title: string } | undefined {
  const current = currentNowPlayingReturn(tabs, record);
  if (!current) return undefined;
  const mediaTab = tabs.find((tab) => tab.id === current.mediaTabId);
  const returnTab = tabs.find((tab) => tab.id === current.returnTabId);
  return mediaTab?.windowId === windowId && returnTab
    ? { title: returnTab.title?.trim() || 'Previous tab' }
    : undefined;
}
