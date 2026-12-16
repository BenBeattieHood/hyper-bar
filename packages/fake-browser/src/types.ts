/** Chrome's tab, as `tabs.get` answers it. */
export interface Tab {
  active: boolean;
  audible: boolean;
  autoDiscardable: boolean;
  discarded: boolean;
  favIconUrl?: string;
  frozen: boolean;
  groupId: number;
  height: number;
  highlighted: boolean;
  id: number;
  incognito: boolean;
  index: number;
  lastAccessed: number;
  mutedInfo: { muted: boolean };
  openerTabId?: number;
  pendingUrl?: string;
  pinned: boolean;
  selected: boolean;
  sessionId?: string;
  status: 'complete' | 'loading' | 'unloaded';
  title: string;
  url: string;
  width: number;
  windowId: number;
}

export type WindowType = 'normal' | 'popup' | 'panel' | 'app' | 'devtools';
export type WindowState = 'normal' | 'minimized' | 'maximized' | 'fullscreen' | 'locked-fullscreen';

export interface Window {
  alwaysOnTop: boolean;
  focused: boolean;
  height: number;
  id: number;
  incognito: boolean;
  left: number;
  state: WindowState;
  tabs?: Tab[];
  top: number;
  type: WindowType;
  width: number;
}

export const TAB_GROUP_COLORS = ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'] as const;
export type TabGroupColor = typeof TAB_GROUP_COLORS[number];

export interface TabGroup {
  collapsed: boolean;
  color: TabGroupColor;
  id: number;
  shared: boolean;
  title: string;
  windowId: number;
}

export interface BookmarkTreeNode {
  children?: BookmarkTreeNode[];
  dateAdded: number;
  dateGroupModified?: number;
  folderType?: 'bookmarks-bar' | 'other' | 'mobile';
  id: string;
  index?: number;
  parentId?: string;
  syncing: boolean;
  title: string;
  url?: string;
}

export interface HistoryItem {
  id: string;
  lastVisitTime: number;
  title: string;
  typedCount: number;
  url: string;
  visitCount: number;
}

/** A page the fake can show: what a tab at that URL reports once it loads. */
export interface PageInfo {
  audible?: boolean;
  favIconUrl?: string;
  title?: string;
}

export interface BookmarkSeed {
  children?: BookmarkSeed[];
  /** Backdates the node; seeds otherwise share the moment the fake was made. */
  dateAdded?: number;
  title: string;
  url?: string;
}

export interface TabSeed {
  active?: boolean;
  audible?: boolean;
  /** Joins the group with this key in the same window. */
  group?: string;
  lastAccessed?: number;
  muted?: boolean;
  pinned?: boolean;
  title?: string;
  url: string;
}

export interface TabGroupSeed {
  collapsed?: boolean;
  color?: TabGroupColor;
  key: string;
  title?: string;
}

export interface WindowSeed {
  focused?: boolean;
  groups?: TabGroupSeed[];
  height?: number;
  left?: number;
  state?: WindowState;
  tabs: TabSeed[];
  top?: number;
  type?: WindowType;
  width?: number;
}

export interface HistorySeed {
  lastVisitTime?: number;
  title?: string;
  typedCount?: number;
  url: string;
  visitCount?: number;
}

export interface FakeBrowserOptions {
  bookmarks?: {
    bar?: BookmarkSeed[];
    mobile?: BookmarkSeed[];
    other?: BookmarkSeed[];
  };
  /** The names the browser gives its own bookmark folders; Chrome's by default. */
  bookmarkFolderTitles?: { bar: string; mobile: string; other: string };
  /** Where `runtime.getURL` resolves, ending in a slash. */
  extensionBaseUrl?: string;
  extensionId?: string;
  history?: HistorySeed[];
  /** The extension's manifest, as `runtime.getManifest` answers it. */
  manifest?: Record<string, unknown>;
  /** How long a navigation takes to commit and then to load. */
  navigationDelays?: { commitMs: number; loadMs: number };
  /** The URL a new tab opens; Chrome's by default. */
  newTabUrl?: string;
  /** What a tab at `url` shows once loaded; by default a title made from the URL and no icon. */
  page?: (url: string) => PageInfo | undefined;
  /** Builds the results page for a default-engine search. */
  searchUrl?: (text: string) => string;
  /** The side `sidePanel.getLayout` reports, where the browser has the call. */
  sidePanelSide?: 'left' | 'right';
  storage?: { local?: Record<string, unknown>; session?: Record<string, unknown>; sync?: Record<string, unknown> };
  windows?: WindowSeed[];
  /** The clock; `Date.now` by default. */
  now?: () => number;
}

/**
 * Who is calling: the background worker, an extension page such as the side
 * panel, or a content script running in a web page. A page that belongs to a
 * window answers `windows.getCurrent` with it, and one shown in a tab is that
 * tab to `tabs.getCurrent` and to message senders. A content script hears
 * `tabs.sendMessage` for its tab, and only extension contexts hear it.
 */
export interface ContextInfo {
  /** The frame a content script runs in; 0, the tab's top frame, by default. */
  frameId?: number;
  kind: 'background' | 'content' | 'page';
  tabId?: number;
  /** An extension page's URL, relative to the extension root or absolute; for a content script, its web page's URL. */
  url?: string;
  windowId?: number;
}

export interface MessageSender {
  documentId?: string;
  frameId?: number;
  id: string;
  origin?: string;
  tab?: Tab;
  url?: string;
}
