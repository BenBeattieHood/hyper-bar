import { clone, globMatches, matchesPattern, type Caller, type Core, type Domain } from './core';
import {
  TAB_GROUP_COLORS,
  type Tab,
  type TabGroup,
  type TabGroupColor,
  type Window,
  type WindowSeed,
  type WindowState,
  type WindowType,
} from './types';

export const TAB_ID_NONE = -1;
export const WINDOW_ID_NONE = -1;
export const WINDOW_ID_CURRENT = -2;
export const TAB_GROUP_ID_NONE = -1;
const TAB_INDEX_NONE = -1;

interface TabRecord {
  active: boolean;
  audible: boolean;
  autoDiscardable: boolean;
  discarded: boolean;
  favIconUrl?: string;
  groupId: number;
  highlighted: boolean;
  /** Back and forward history, with the current entry at `historyIndex`. */
  history: string[];
  historyIndex: number;
  id: number;
  lastAccessed: number;
  muted: boolean;
  /** Bumped by each navigation, so a superseded one stops where it is. */
  navigation: number;
  openerTabId?: number;
  pendingUrl?: string;
  pinned: boolean;
  status: Tab['status'];
  title: string;
  url: string;
  windowId: number;
  zoom: number;
}

interface WindowRecord {
  alwaysOnTop: boolean;
  height: number;
  id: number;
  left: number;
  state: WindowState;
  tabs: number[];
  top: number;
  type: WindowType;
  width: number;
}

type GroupRecord = Omit<TabGroup, 'shared'>;

export interface NavigationOptions {
  /** `push` adds a history entry, `traverse` walks to an existing one, and `reload` loads the current one again. */
  mode?: 'push' | 'reload' | 'traverse';
  transition?: 'auto_bookmark' | 'link' | 'reload' | 'typed';
}

export interface BrowserState {
  focusedWindowId: number;
  groups: TabGroup[];
  /** Whether each tab, by id, can go back or forward, which the browser's toolbar shows. */
  navigation: Record<number, { canGoBack: boolean; canGoForward: boolean }>;
  windows: Window[];
}

export interface TabStripDependencies {
  /** Resolves a relative URL the way Chrome does, against the extension's root. */
  resolveUrl(url: string): string;
  /** Records a committed navigation in history. */
  visit(url: string, title: string, transition: string): void;
  /** Records a closed tab for `sessions`. */
  closed(tab: Tab): void;
}

/** Chrome's title for a page that names itself nothing: its URL without the scheme. */
function untitled(url: string): string {
  return url.replace(/^[a-z-]+:\/\//, '');
}

/** Whether a navigation only changes the URL's fragment, which Chrome does without loading. */
function sameDocument(from: string, to: string): boolean {
  if (!to.includes('#')) return false;
  return from.split('#')[0] === to.split('#')[0];
}

/**
 * `windows`, `tabs` and `tabGroups`, sharing one model because Chromium keeps
 * their invariants together: pinned tabs lead their window, a group's tabs are
 * contiguous and in one window, each window with tabs has one active tab, and
 * a window closes with its last tab.
 */
export function createTabStrip(core: Core, dependencies: TabStripDependencies) {
  const windows = new Map<number, WindowRecord>();
  const tabs = new Map<number, TabRecord>();
  const groups = new Map<number, GroupRecord>();
  /** Windows by when they last had focus, most recent last. */
  const focusOrder: number[] = [];
  let focusedWindowId = WINDOW_ID_NONE;
  let lastWindowId = 0;
  let lastTabId = 0;
  let lastGroupId = 0;
  const newTabUrl = core.options.newTabUrl ?? 'chrome://newtab/';
  const delays = core.options.navigationDelays ?? { commitMs: 0, loadMs: 0 };
  const pageFor = (url: string) => core.options.page?.(url);
  const titleFor = (url: string) =>
    pageFor(url)?.title ?? (url === newTabUrl || url === 'chrome://newtab/' ? 'New Tab' : untitled(url));

  const tabRecord = (id: unknown): TabRecord => {
    const tab = typeof id === 'number' ? tabs.get(id) : undefined;
    if (!tab) throw new Error(`No tab with id: ${String(id)}.`);
    return tab;
  };
  const windowRecord = (id: unknown): WindowRecord => {
    const window = typeof id === 'number' ? windows.get(id) : undefined;
    if (!window) throw new Error(`No window with id: ${String(id)}.`);
    return window;
  };
  const groupRecord = (id: unknown): GroupRecord => {
    const group = typeof id === 'number' ? groups.get(id) : undefined;
    if (!group) throw new Error(`No group with id: ${String(id)}.`);
    return group;
  };
  const indexOf = (tab: TabRecord) => windowRecord(tab.windowId).tabs.indexOf(tab.id);
  const tabAt = (window: WindowRecord, index: number) => {
    const id = window.tabs[index];
    return id === undefined ? undefined : tabs.get(id);
  };
  const pinnedCount = (window: WindowRecord, except?: number) =>
    window.tabs.filter((id) => id !== except && tabs.get(id)?.pinned).length;
  const groupTabs = (groupId: number) => {
    const group = groupRecord(groupId);
    return windowRecord(group.windowId).tabs.flatMap((id) => {
      const tab = tabs.get(id);
      return tab?.groupId === groupId ? [tab] : [];
    });
  };

  const tabView = (tab: TabRecord): Tab => {
    const window = windowRecord(tab.windowId);
    return {
      active: tab.active,
      audible: tab.audible,
      autoDiscardable: tab.autoDiscardable,
      discarded: tab.discarded,
      ...(tab.favIconUrl ? { favIconUrl: tab.favIconUrl } : {}),
      frozen: false,
      groupId: tab.groupId,
      height: window.height - 88,
      highlighted: tab.highlighted,
      id: tab.id,
      incognito: false,
      index: indexOf(tab),
      lastAccessed: tab.lastAccessed,
      mutedInfo: { muted: tab.muted },
      ...(tab.openerTabId === undefined ? {} : { openerTabId: tab.openerTabId }),
      ...(tab.pendingUrl === undefined ? {} : { pendingUrl: tab.pendingUrl }),
      pinned: tab.pinned,
      selected: tab.highlighted,
      status: tab.status,
      title: tab.title,
      url: tab.url,
      width: window.width,
      windowId: tab.windowId,
    };
  };
  const windowView = (window: WindowRecord, populate = false): Window => ({
    alwaysOnTop: window.alwaysOnTop,
    focused: window.id === focusedWindowId,
    height: window.height,
    id: window.id,
    incognito: false,
    left: window.left,
    state: window.state,
    ...(populate ? { tabs: window.tabs.map((id) => tabView(tabRecord(id))) } : {}),
    top: window.top,
    type: window.type,
    width: window.width,
  });
  const groupView = (group: GroupRecord): TabGroup => ({ ...group, shared: false });

  const updated = (tab: TabRecord, changeInfo: Record<string, unknown>) => {
    core.emit('tabs.onUpdated', tab.id, changeInfo, tabView(tab));
  };
  const navigationDetails = (tab: TabRecord, url: string) => ({
    documentLifecycle: 'active',
    frameId: 0,
    frameType: 'outermost_frame',
    parentFrameId: -1,
    processId: tab.id,
    tabId: tab.id,
    timeStamp: core.now(),
    url,
  });

  /** The window a caller means by "current": its own, its tab's, or the one last focused. */
  const currentWindowId = (caller?: Caller): number => {
    const own = caller?.context.windowId;
    if (own !== undefined && windows.has(own)) return own;
    const tabId = caller?.context.tabId;
    if (tabId !== undefined && tabs.has(tabId)) return tabRecord(tabId).windowId;
    return lastFocusedWindowId();
  };
  const lastFocusedWindowId = () => {
    for (let index = focusOrder.length - 1; index >= 0; index -= 1) {
      const id = focusOrder[index]!;
      if (windows.has(id)) return id;
    }
    return windows.keys().next().value ?? WINDOW_ID_NONE;
  };
  const windowIdFrom = (caller: Caller | undefined, windowId: unknown) =>
    windowId === WINDOW_ID_CURRENT || windowId === undefined ? currentWindowId(caller) : windowId as number;

  const focus = (windowId: number) => {
    if (focusedWindowId === windowId) return;
    focusedWindowId = windowId;
    if (windowId !== WINDOW_ID_NONE) {
      const at = focusOrder.indexOf(windowId);
      if (at >= 0) focusOrder.splice(at, 1);
      focusOrder.push(windowId);
    }
    core.emit('windows.onFocusChanged', windowId);
  };

  const activate = (tab: TabRecord) => {
    if (tab.active) return;
    const window = windowRecord(tab.windowId);
    for (const id of window.tabs) {
      const other = tabRecord(id);
      if (other.active || other.highlighted) {
        other.active = false;
        other.highlighted = false;
      }
    }
    tab.active = true;
    tab.highlighted = true;
    tab.lastAccessed = core.now();
    core.emit('tabs.onActivated', { tabId: tab.id, windowId: tab.windowId });
    core.emit('tabs.onHighlighted', { tabIds: [tab.id], windowId: tab.windowId });
    if (tab.discarded) {
      tab.discarded = false;
      updated(tab, { discarded: false });
      navigate(tab, tab.url, { mode: 'reload', transition: 'reload' });
    }
  };
  /** Makes another tab active once `index` in `window` stops being shown, preferring its right. */
  const activateSuccessor = (window: WindowRecord, index: number, avoidGroup?: number) => {
    const candidates = [
      ...window.tabs.slice(index),
      ...window.tabs.slice(0, index).reverse(),
    ].map((id) => tabRecord(id));
    const next = candidates.find((tab) => tab.groupId === TAB_GROUP_ID_NONE || tab.groupId !== avoidGroup) ??
      candidates[0];
    if (next) activate(next);
  };

  const removeGroupIfEmpty = (groupId: number) => {
    const group = groups.get(groupId);
    if (!group) return;
    const window = windows.get(group.windowId);
    if (window?.tabs.some((id) => tabs.get(id)?.groupId === groupId)) return;
    groups.delete(groupId);
    core.emit('tabGroups.onRemoved', groupView(group));
  };
  const setGroup = (tab: TabRecord, groupId: number) => {
    if (tab.groupId === groupId) return;
    const previous = tab.groupId;
    tab.groupId = groupId;
    updated(tab, { groupId });
    if (previous !== TAB_GROUP_ID_NONE) removeGroupIfEmpty(previous);
  };
  /** A tab joins the group it lands inside and leaves one it lands outside. */
  const settleGroup = (tab: TabRecord) => {
    if (tab.pinned) {
      setGroup(tab, TAB_GROUP_ID_NONE);
      return;
    }
    const window = windowRecord(tab.windowId);
    const index = window.tabs.indexOf(tab.id);
    const left = tabAt(window, index - 1);
    const right = tabAt(window, index + 1);
    if (left && right && left.groupId !== TAB_GROUP_ID_NONE && left.groupId === right.groupId) {
      setGroup(tab, left.groupId);
      return;
    }
    if (tab.groupId === TAB_GROUP_ID_NONE) return;
    const group = groups.get(tab.groupId);
    const stillBeside = left?.groupId === tab.groupId || right?.groupId === tab.groupId;
    const alone = !window.tabs.some((id) => id !== tab.id && tabs.get(id)?.groupId === tab.groupId);
    if (group?.windowId !== tab.windowId || (!stillBeside && !alone)) setGroup(tab, TAB_GROUP_ID_NONE);
  };
  /** Where a tab may sit: a pinned tab among the pinned, any other after them. */
  const allowedIndex = (window: WindowRecord, tab: TabRecord, requested: number) => {
    const length = window.tabs.length;
    const index = requested < 0 || requested > length ? length : requested;
    const pinned = pinnedCount(window, tab.id);
    return tab.pinned ? Math.min(index, pinned) : Math.max(index, pinned);
  };

  const closeWindow = (window: WindowRecord) => {
    for (const id of [...window.tabs].reverse()) removeTab(tabRecord(id), true);
    windows.delete(window.id);
    core.emit('windows.onRemoved', window.id);
    if (focusedWindowId === window.id) {
      focusedWindowId = WINDOW_ID_NONE;
      const next = lastFocusedWindowId();
      if (next !== WINDOW_ID_NONE) focus(next);
      else core.emit('windows.onFocusChanged', WINDOW_ID_NONE);
    }
  };
  const removeTab = (tab: TabRecord, windowClosing = false) => {
    const window = windowRecord(tab.windowId);
    const index = window.tabs.indexOf(tab.id);
    const isWindowClosing = windowClosing || window.tabs.length === 1;
    dependencies.closed(tabView(tab));
    window.tabs.splice(index, 1);
    tabs.delete(tab.id);
    tab.navigation += 1;
    core.emit('tabs.onRemoved', tab.id, { isWindowClosing, windowId: window.id });
    if (tab.groupId !== TAB_GROUP_ID_NONE) removeGroupIfEmpty(tab.groupId);
    if (isWindowClosing) {
      if (!windowClosing) closeWindow(window);
      return;
    }
    if (tab.active) activateSuccessor(window, index);
  };

  /** Moves a tab to `requestedIndex` in `windowId`, by Chromium's rules, then settles its group. */
  const place = (tab: TabRecord, windowId: number, requestedIndex: number, settle = true) => {
    const from = windowRecord(tab.windowId);
    const to = windowRecord(windowId);
    const fromIndex = from.tabs.indexOf(tab.id);
    from.tabs.splice(fromIndex, 1);
    if (from === to) {
      const index = allowedIndex(to, tab, requestedIndex);
      to.tabs.splice(index, 0, tab.id);
      if (index !== fromIndex) core.emit('tabs.onMoved', tab.id, { fromIndex, toIndex: index, windowId });
    } else {
      if (tab.groupId !== TAB_GROUP_ID_NONE) {
        const previous = tab.groupId;
        tab.groupId = TAB_GROUP_ID_NONE;
        removeGroupIfEmpty(previous);
      }
      core.emit('tabs.onDetached', tab.id, { oldPosition: fromIndex, oldWindowId: from.id });
      const wasActive = tab.active;
      tab.active = false;
      tab.highlighted = false;
      tab.windowId = to.id;
      const index = allowedIndex(to, tab, requestedIndex);
      to.tabs.splice(index, 0, tab.id);
      core.emit('tabs.onAttached', tab.id, { newPosition: index, newWindowId: to.id });
      if (to.tabs.length === 1) activate(tab);
      if (from.tabs.length === 0) closeWindow(from);
      else if (wasActive) activateSuccessor(from, fromIndex);
    }
    if (settle) settleGroup(tab);
  };

  const navigate = (tab: TabRecord, rawUrl: string, options: NavigationOptions = {}) => {
    const url = dependencies.resolveUrl(rawUrl);
    const mode = options.mode ?? 'push';
    const transition = options.transition ?? 'link';
    const generation = tab.navigation += 1;
    const live = () => tabs.get(tab.id) === tab && tab.navigation === generation;
    const commitHistory = () => {
      if (mode === 'push') {
        tab.history.splice(tab.historyIndex + 1, Infinity, url);
        tab.historyIndex = tab.history.length - 1;
      }
    };
    if (mode === 'push' && sameDocument(tab.url, url)) {
      tab.url = url;
      commitHistory();
      core.emit('webNavigation.onReferenceFragmentUpdated', {
        ...navigationDetails(tab, url),
        transitionQualifiers: [],
        transitionType: transition,
      });
      updated(tab, { url });
      dependencies.visit(url, tab.title, transition);
      return;
    }
    core.emit('webNavigation.onBeforeNavigate', navigationDetails(tab, url));
    tab.pendingUrl = url;
    tab.status = 'loading';
    updated(tab, { status: 'loading' });
    later(delays.commitMs, () => {
      if (!live()) return;
      const changed = tab.url !== url;
      delete tab.pendingUrl;
      tab.url = url;
      tab.title = untitled(url);
      delete tab.favIconUrl;
      tab.audible = false;
      commitHistory();
      updated(tab, { status: 'loading', ...(changed ? { url } : {}) });
      core.emit('webNavigation.onCommitted', {
        ...navigationDetails(tab, url),
        transitionQualifiers: [],
        transitionType: transition,
      });
      later(delays.loadMs, () => {
        if (!live()) return;
        const page = pageFor(url);
        tab.title = titleFor(url);
        updated(tab, { title: tab.title });
        dependencies.visit(url, tab.title, transition);
        core.emit('webNavigation.onDOMContentLoaded', navigationDetails(tab, url));
        tab.status = 'complete';
        updated(tab, { status: 'complete' });
        core.emit('webNavigation.onCompleted', navigationDetails(tab, url));
        if (page?.favIconUrl) {
          tab.favIconUrl = page.favIconUrl;
          updated(tab, { favIconUrl: page.favIconUrl });
        }
        if (page?.audible) {
          tab.audible = true;
          updated(tab, { audible: true });
        }
      });
    });
  };
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const idleWaiters: (() => void)[] = [];
  const later = (delayMs: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
      if (timers.size === 0) for (const resolve of idleWaiters.splice(0)) resolve();
    }, delayMs);
    timers.add(timer);
  };

  const createTab = (
    windowId: number,
    properties: {
      active?: boolean;
      index?: number;
      /** The page whose link opened this tab, which the browser reports as its navigation's source. */
      linkSource?: TabRecord;
      openerTabId?: number;
      pinned?: boolean;
      url?: string;
    },
  ): TabRecord => {
    const window = windowRecord(windowId);
    const tab: TabRecord = {
      active: false,
      audible: false,
      autoDiscardable: true,
      discarded: false,
      groupId: TAB_GROUP_ID_NONE,
      highlighted: false,
      history: [],
      historyIndex: -1,
      id: lastTabId += 1,
      lastAccessed: core.now(),
      muted: false,
      navigation: 0,
      ...(properties.openerTabId === undefined ? {} : { openerTabId: properties.openerTabId }),
      pinned: properties.pinned ?? false,
      status: 'loading',
      title: '',
      url: '',
      windowId,
      zoom: 1,
    };
    tabs.set(tab.id, tab);
    window.tabs.splice(allowedIndex(window, tab, properties.index ?? -1), 0, tab.id);
    const index = window.tabs.indexOf(tab.id);
    const left = tabAt(window, index - 1);
    const right = tabAt(window, index + 1);
    if (!tab.pinned && left && right && left.groupId !== TAB_GROUP_ID_NONE && left.groupId === right.groupId) {
      tab.groupId = left.groupId;
    }
    const url = dependencies.resolveUrl(properties.url ?? newTabUrl);
    tab.pendingUrl = url;
    core.emit('tabs.onCreated', tabView(tab));
    if (properties.linkSource) {
      core.emit('webNavigation.onCreatedNavigationTarget', {
        sourceFrameId: 0,
        sourceProcessId: properties.linkSource.id,
        sourceTabId: properties.linkSource.id,
        tabId: tab.id,
        timeStamp: core.now(),
        url,
      });
    }
    if (properties.active !== false || window.tabs.length === 1) activate(tab);
    navigate(tab, url, { transition: 'link' });
    return tab;
  };

  const createWindow = (properties: {
    focused?: boolean;
    height?: number;
    left?: number;
    state?: WindowState;
    tabId?: number;
    top?: number;
    type?: WindowType;
    url?: string | string[];
    width?: number;
  } = {}): WindowRecord => {
    const window: WindowRecord = {
      alwaysOnTop: false,
      height: properties.height ?? 900,
      id: lastWindowId += 1,
      left: properties.left ?? 0,
      state: properties.state ?? 'normal',
      tabs: [],
      top: properties.top ?? 0,
      type: properties.type ?? 'normal',
      width: properties.width ?? 1440,
    };
    windows.set(window.id, window);
    core.emit('windows.onCreated', windowView(window));
    if (properties.tabId !== undefined) {
      place(tabRecord(properties.tabId), window.id, 0);
    } else {
      const urls = properties.url === undefined ? [newTabUrl] : [properties.url].flat();
      urls.forEach((url, index) => createTab(window.id, { active: index === 0, url }));
    }
    if (properties.focused !== false) focus(window.id);
    return window;
  };

  const seedWindow = (seed: WindowSeed) => {
    const window: WindowRecord = {
      alwaysOnTop: false,
      height: seed.height ?? 900,
      id: lastWindowId += 1,
      left: seed.left ?? 0,
      state: seed.state ?? 'normal',
      tabs: [],
      top: seed.top ?? 0,
      type: seed.type ?? 'normal',
      width: seed.width ?? 1440,
    };
    windows.set(window.id, window);
    const groupIds = new Map<string, number>();
    for (const spec of seed.groups ?? []) {
      const id = lastGroupId += 1;
      groupIds.set(spec.key, id);
      groups.set(id, {
        collapsed: spec.collapsed ?? false,
        color: spec.color ?? TAB_GROUP_COLORS[(id - 1) % TAB_GROUP_COLORS.length]!,
        id,
        title: spec.title ?? '',
        windowId: window.id,
      });
    }
    const ordered = [...seed.tabs.filter((tab) => tab.pinned), ...seed.tabs.filter((tab) => !tab.pinned)];
    const now = core.now();
    ordered.forEach((spec, index) => {
      const url = dependencies.resolveUrl(spec.url);
      const page = pageFor(url);
      const tab: TabRecord = {
        active: false,
        audible: spec.audible ?? page?.audible ?? false,
        autoDiscardable: true,
        discarded: false,
        ...(page?.favIconUrl ? { favIconUrl: page.favIconUrl } : {}),
        groupId: spec.group === undefined || spec.pinned ? TAB_GROUP_ID_NONE : groupIds.get(spec.group) ?? TAB_GROUP_ID_NONE,
        highlighted: false,
        history: [url],
        historyIndex: 0,
        id: lastTabId += 1,
        lastAccessed: spec.lastAccessed ?? now - (ordered.length - index) * 60_000,
        muted: spec.muted ?? false,
        navigation: 0,
        pinned: spec.pinned ?? false,
        status: 'complete',
        title: spec.title ?? titleFor(url),
        url,
        windowId: window.id,
        zoom: 1,
      };
      tabs.set(tab.id, tab);
      window.tabs.push(tab.id);
    });
    const active = window.tabs.map((id) => tabRecord(id)).find((tab) =>
      ordered[window.tabs.indexOf(tab.id)]?.active) ?? tabAt(window, 0);
    if (active) {
      active.active = true;
      active.highlighted = true;
      active.lastAccessed = now;
    }
    for (const id of groupIds.values()) {
      if (!window.tabs.some((tabId) => tabs.get(tabId)?.groupId === id)) groups.delete(id);
    }
    if (seed.focused) focusOrder.push(window.id);
  };
  for (const seed of core.options.windows ?? [{ tabs: [{ url: newTabUrl }] }]) seedWindow(seed);
  if (!focusOrder.length && windows.size) focusOrder.push(windows.keys().next().value!);
  focusedWindowId = focusOrder.at(-1) ?? WINDOW_ID_NONE;

  const tabIdsFrom = (ids: number | number[]) => (Array.isArray(ids) ? ids : [ids]);
  const tabFor = (caller: Caller, tabId: unknown) => {
    if (typeof tabId === 'number') return tabRecord(tabId);
    const own = caller.context.tabId;
    if (own !== undefined) return tabRecord(own);
    const window = windowRecord(currentWindowId(caller));
    const active = window.tabs.map((id) => tabRecord(id)).find((tab) => tab.active);
    if (!active) throw new Error('No active tab.');
    return active;
  };
  const setPinned = (tab: TabRecord, pinned: boolean) => {
    if (tab.pinned === pinned) return;
    if (pinned) setGroup(tab, TAB_GROUP_ID_NONE);
    const window = windowRecord(tab.windowId);
    const boundary = pinnedCount(window, tab.id);
    tab.pinned = pinned;
    updated(tab, { pinned });
    place(tab, window.id, boundary, false);
  };
  const collapse = (group: GroupRecord) => {
    const window = windowRecord(group.windowId);
    const active = window.tabs.map((id) => tabRecord(id)).find((tab) => tab.active);
    if (active?.groupId !== group.id) return;
    const index = window.tabs.indexOf(active.id);
    const outside = [...window.tabs.slice(index), ...window.tabs.slice(0, index).reverse()]
      .map((id) => tabRecord(id))
      .find((tab) => tab.groupId !== group.id);
    if (outside) activate(outside);
  };

  const query = (caller: Caller, info: Record<string, unknown> = {}) => {
    const current = currentWindowId(caller);
    const lastFocused = lastFocusedWindowId();
    const urls = info.url === undefined ? undefined : [info.url].flat() as string[];
    return [...windows.values()].flatMap((window) => window.tabs.map((id) => tabRecord(id)))
      .filter((tab) => {
        const window = windowRecord(tab.windowId);
        const checks: [string, unknown][] = [
          ['active', tab.active],
          ['audible', tab.audible],
          ['autoDiscardable', tab.autoDiscardable],
          ['discarded', tab.discarded],
          ['frozen', false],
          ['groupId', tab.groupId],
          ['highlighted', tab.highlighted],
          ['index', indexOf(tab)],
          ['muted', tab.muted],
          ['pinned', tab.pinned],
          ['status', tab.status],
          ['windowType', window.type],
        ];
        if (checks.some(([key, value]) => info[key] !== undefined && info[key] !== value)) return false;
        if (info.windowId !== undefined && windowIdFrom(caller, info.windowId) !== tab.windowId) return false;
        if (info.currentWindow !== undefined && (tab.windowId === current) !== info.currentWindow) return false;
        if (info.lastFocusedWindow !== undefined && (tab.windowId === lastFocused) !== info.lastFocusedWindow) return false;
        if (typeof info.title === 'string' && !globMatches(info.title, tab.title)) return false;
        if (urls && !urls.some((pattern) => matchesPattern(pattern, tab.url))) return false;
        return true;
      })
      .map(tabView);
  };

  const domain: Domain = {
    constants: {
      tabGroups: { TAB_GROUP_ID_NONE },
      tabs: { MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND: 2, TAB_ID_NONE, TAB_INDEX_NONE },
      windows: { WINDOW_ID_CURRENT, WINDOW_ID_NONE },
    },
    events: [
      'tabGroups.onCreated',
      'tabGroups.onMoved',
      'tabGroups.onRemoved',
      'tabGroups.onUpdated',
      'tabs.onActivated',
      'tabs.onAttached',
      'tabs.onCreated',
      'tabs.onDetached',
      'tabs.onHighlighted',
      'tabs.onMoved',
      'tabs.onRemoved',
      'tabs.onReplaced',
      'tabs.onUpdated',
      'tabs.onZoomChange',
      'webNavigation.onBeforeNavigate',
      'webNavigation.onCommitted',
      'webNavigation.onCompleted',
      'webNavigation.onCreatedNavigationTarget',
      'webNavigation.onDOMContentLoaded',
      'webNavigation.onErrorOccurred',
      'webNavigation.onHistoryStateUpdated',
      'webNavigation.onReferenceFragmentUpdated',
      'webNavigation.onTabReplaced',
      'windows.onBoundsChanged',
      'windows.onCreated',
      'windows.onFocusChanged',
      'windows.onRemoved',
    ],
    methods: {
      'tabGroups.get': (_caller, groupId: number) => groupView(groupRecord(groupId)),
      'tabGroups.move': (caller, groupId: number, properties: { index: number; windowId?: number }) => {
        const group = groupRecord(groupId);
        const members = groupTabs(groupId);
        const memberIds = new Set(members.map((tab) => tab.id));
        const from = windowRecord(group.windowId);
        const target = windowRecord(windowIdFrom(caller, properties.windowId ?? group.windowId));
        const remaining = target.tabs.filter((id) => !memberIds.has(id));
        const index = properties.index < 0 ? remaining.length : Math.min(properties.index, remaining.length);
        const before = remaining[index - 1] === undefined ? undefined : tabs.get(remaining[index - 1]!);
        const after = remaining[index] === undefined ? undefined : tabs.get(remaining[index]!);
        if (before && after && before.groupId !== TAB_GROUP_ID_NONE && before.groupId === after.groupId) {
          throw new Error('Cannot move the group to an index that is in the middle of another group.');
        }
        if (index < remaining.filter((id) => tabs.get(id)?.pinned).length) {
          throw new Error('Cannot move the group to an index that is in the middle of pinned tabs.');
        }
        const oldIndexes = new Map(members.map((tab) => [tab.id, from.tabs.indexOf(tab.id)]));
        if (from === target) {
          target.tabs.splice(0, Infinity, ...remaining.slice(0, index), ...memberIds, ...remaining.slice(index));
          for (const tab of members) {
            const toIndex = target.tabs.indexOf(tab.id);
            const fromIndex = oldIndexes.get(tab.id)!;
            if (toIndex !== fromIndex) core.emit('tabs.onMoved', tab.id, { fromIndex, toIndex, windowId: target.id });
          }
        } else {
          const wasActive = members.find((tab) => tab.active);
          for (const tab of members) {
            from.tabs.splice(from.tabs.indexOf(tab.id), 1);
            core.emit('tabs.onDetached', tab.id, { oldPosition: oldIndexes.get(tab.id)!, oldWindowId: from.id });
            tab.active = false;
            tab.highlighted = false;
            tab.windowId = target.id;
          }
          group.windowId = target.id;
          target.tabs.splice(index, 0, ...memberIds);
          for (const tab of members) {
            core.emit('tabs.onAttached', tab.id, { newPosition: indexOf(tab), newWindowId: target.id });
          }
          if (!target.tabs.some((id) => tabs.get(id)?.active)) activate(members[0]!);
          if (from.tabs.length === 0) closeWindow(from);
          else if (wasActive) activateSuccessor(from, oldIndexes.get(wasActive.id)!);
        }
        core.emit('tabGroups.onMoved', groupView(group));
        return groupView(group);
      },
      'tabGroups.query': (caller, info: Partial<TabGroup> = {}) => [...windows.values()]
        .flatMap((window) => [...new Set(window.tabs.map((id) => tabRecord(id).groupId))])
        .filter((id) => id !== TAB_GROUP_ID_NONE)
        .map((id) => groupRecord(id))
        .filter((group) => info.windowId === undefined || windowIdFrom(caller, info.windowId) === group.windowId)
        .filter((group) => info.collapsed === undefined || info.collapsed === group.collapsed)
        .filter((group) => info.color === undefined || info.color === group.color)
        .filter((group) => info.title === undefined || globMatches(info.title, group.title))
        .map(groupView),
      'tabGroups.update': (_caller, groupId: number, changes: { collapsed?: boolean; color?: TabGroupColor; title?: string }) => {
        const group = groupRecord(groupId);
        if (changes.color !== undefined && !TAB_GROUP_COLORS.includes(changes.color)) {
          throw new Error(`Invalid color: ${String(changes.color)}.`);
        }
        const next = { ...group, ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) };
        const changed = next.collapsed !== group.collapsed || next.color !== group.color || next.title !== group.title;
        Object.assign(group, next);
        if (changed) core.emit('tabGroups.onUpdated', groupView(group));
        if (changes.collapsed) collapse(group);
        return groupView(group);
      },

      'tabs.create': (caller, properties: {
        active?: boolean;
        index?: number;
        openerTabId?: number;
        pinned?: boolean;
        url?: string;
        windowId?: number;
      } = {}) => {
        const windowId = windowIdFrom(caller, properties.windowId);
        if (!windows.has(windowId)) throw new Error('No current window');
        return tabView(createTab(windowId, properties));
      },
      'tabs.discard': (_caller, tabId?: number) => {
        const tab = tabRecord(tabId);
        if (tab.active) return undefined;
        if (!tab.discarded) {
          tab.discarded = true;
          tab.status = 'unloaded';
          updated(tab, { discarded: true, status: 'unloaded' });
        }
        return tabView(tab);
      },
      'tabs.duplicate': (_caller, tabId: number) => {
        const source = tabRecord(tabId);
        const tab = createTab(source.windowId, {
          index: indexOf(source) + 1,
          openerTabId: source.id,
          pinned: source.pinned,
          url: source.url,
        });
        if (source.groupId !== TAB_GROUP_ID_NONE) setGroup(tab, source.groupId);
        return tabView(tab);
      },
      'tabs.get': (_caller, tabId: number) => tabView(tabRecord(tabId)),
      'tabs.getCurrent': (caller) => {
        const tabId = caller.context.tabId;
        return tabId !== undefined && tabs.has(tabId) ? tabView(tabRecord(tabId)) : undefined;
      },
      'tabs.getZoom': (caller, tabId?: number) => tabFor(caller, tabId).zoom,
      'tabs.getZoomSettings': () => ({ defaultZoomFactor: 1, mode: 'automatic', scope: 'per-origin' }),
      'tabs.goBack': (caller, tabId?: number) => {
        const tab = tabFor(caller, tabId);
        if (tab.historyIndex <= 0) throw new Error('Cannot find a next page in history.');
        tab.historyIndex -= 1;
        navigate(tab, tab.history[tab.historyIndex]!, { mode: 'traverse' });
      },
      'tabs.goForward': (caller, tabId?: number) => {
        const tab = tabFor(caller, tabId);
        if (tab.historyIndex >= tab.history.length - 1) throw new Error('Cannot find a next page in history.');
        tab.historyIndex += 1;
        navigate(tab, tab.history[tab.historyIndex]!, { mode: 'traverse' });
      },
      'tabs.group': (caller, options: { createProperties?: { windowId?: number }; groupId?: number; tabIds: number | number[] }) => {
        const members = tabIdsFrom(options.tabIds).map((id) => tabRecord(id));
        if (!members.length) throw new Error('You must specify at least one tab.');
        let group: GroupRecord;
        let index: number;
        if (options.groupId !== undefined) {
          group = groupRecord(options.groupId);
          const existing = groupTabs(group.id);
          index = existing.length ? indexOf(existing.at(-1)!) + 1 : -1;
        } else {
          const windowId = windowIdFrom(caller, options.createProperties?.windowId ?? members[0]!.windowId);
          windowRecord(windowId);
          const used = new Set([...groups.values()].map((existing) => existing.color));
          group = {
            collapsed: false,
            color: TAB_GROUP_COLORS.find((color) => !used.has(color)) ?? TAB_GROUP_COLORS[0],
            id: lastGroupId += 1,
            title: '',
            windowId,
          };
          groups.set(group.id, group);
          core.emit('tabGroups.onCreated', groupView(group));
          index = members[0]!.windowId === windowId ? indexOf(members[0]!) : -1;
        }
        for (const tab of members) {
          if (tab.pinned) {
            tab.pinned = false;
            updated(tab, { pinned: false });
          }
          const target = windowRecord(group.windowId);
          const from = tab.windowId === group.windowId ? target.tabs.indexOf(tab.id) : -1;
          const at = index < 0 ? -1 : from >= 0 && from < index ? index - 1 : index;
          place(tab, group.windowId, at, false);
          setGroup(tab, group.id);
          index = indexOf(tab) + 1;
        }
        return group.id;
      },
      'tabs.highlight': (_caller, info: { tabs: number | number[]; windowId?: number }) => {
        const window = windowRecord(info.windowId ?? currentWindowId());
        const [first] = [info.tabs].flat();
        const tab = tabAt(window, first ?? 0);
        if (!tab) throw new Error(`No tab at index: ${String(first)}.`);
        activate(tab);
        return windowView(window, true);
      },
      'tabs.move': (_caller, ids: number | number[], properties: { index: number; windowId?: number }) => {
        const moved = tabIdsFrom(ids).map((id, offset) => {
          const tab = tabRecord(id);
          const windowId = properties.windowId ?? tab.windowId;
          windowRecord(windowId);
          place(tab, windowId, properties.index < 0 ? -1 : properties.index + offset);
          return tabView(tab);
        });
        return Array.isArray(ids) ? moved : moved[0];
      },
      'tabs.query': query,
      'tabs.reload': (caller, tabId?: number) => {
        const tab = tabFor(caller, tabId);
        navigate(tab, tab.url, { mode: 'reload', transition: 'reload' });
      },
      'tabs.remove': (_caller, ids: number | number[]) => {
        const removing = tabIdsFrom(ids).map((id) => tabRecord(id));
        for (const tab of removing) if (tabs.has(tab.id)) removeTab(tab);
      },
      'tabs.setZoom': (caller, tabIdOrZoom: number, zoom?: number) => {
        const tab = tabFor(caller, zoom === undefined ? undefined : tabIdOrZoom);
        const newZoomFactor = zoom ?? tabIdOrZoom;
        const oldZoomFactor = tab.zoom;
        tab.zoom = newZoomFactor === 0 ? 1 : newZoomFactor;
        core.emit('tabs.onZoomChange', {
          newZoomFactor: tab.zoom,
          oldZoomFactor,
          tabId: tab.id,
          zoomSettings: { mode: 'automatic', scope: 'per-origin' },
        });
      },
      'tabs.ungroup': (_caller, ids: number | number[]) => {
        for (const tab of tabIdsFrom(ids).map((id) => tabRecord(id))) {
          if (tab.groupId === TAB_GROUP_ID_NONE) continue;
          const members = groupTabs(tab.groupId);
          const last = members.at(-1)!;
          const groupId = tab.groupId;
          if (last !== tab) {
            tab.groupId = TAB_GROUP_ID_NONE;
            place(tab, tab.windowId, indexOf(last), false);
            tab.groupId = groupId;
          }
          setGroup(tab, TAB_GROUP_ID_NONE);
        }
      },
      'tabs.update': (caller, tabIdOrProperties: number | Record<string, unknown>, maybeProperties?: Record<string, unknown>) => {
        const properties = (typeof tabIdOrProperties === 'object' ? tabIdOrProperties : maybeProperties) ?? {};
        const tab = tabFor(caller, typeof tabIdOrProperties === 'number' ? tabIdOrProperties : undefined);
        if (properties.pinned !== undefined) setPinned(tab, Boolean(properties.pinned));
        if (properties.muted !== undefined && properties.muted !== tab.muted) {
          tab.muted = Boolean(properties.muted);
          updated(tab, { mutedInfo: { muted: tab.muted } });
        }
        if (properties.autoDiscardable !== undefined && properties.autoDiscardable !== tab.autoDiscardable) {
          tab.autoDiscardable = Boolean(properties.autoDiscardable);
          updated(tab, { autoDiscardable: tab.autoDiscardable });
        }
        if (properties.openerTabId !== undefined) {
          tabRecord(properties.openerTabId);
          tab.openerTabId = properties.openerTabId as number;
        }
        if (properties.active === true || properties.highlighted === true) activate(tab);
        if (typeof properties.url === 'string') navigate(tab, properties.url, { transition: 'link' });
        return tabView(tab);
      },

      'windows.create': (_caller, properties = {}) => windowView(createWindow(properties), true),
      'windows.get': (caller, windowId: number, options: { populate?: boolean } = {}) =>
        windowView(windowRecord(windowIdFrom(caller, windowId)), options.populate),
      'windows.getAll': (_caller, options: { populate?: boolean; windowTypes?: WindowType[] } = {}) => [...windows.values()]
        .filter((window) => (options.windowTypes ?? ['normal', 'popup', 'panel', 'app', 'devtools']).includes(window.type))
        .map((window) => windowView(window, options.populate)),
      'windows.getCurrent': (caller, options: { populate?: boolean } = {}) =>
        windowView(windowRecord(currentWindowId(caller)), options.populate),
      'windows.getLastFocused': (_caller, options: { populate?: boolean } = {}) =>
        windowView(windowRecord(lastFocusedWindowId()), options.populate),
      'windows.remove': (_caller, windowId: number) => closeWindow(windowRecord(windowId)),
      'windows.update': (caller, windowId: number, changes: Partial<Window> & { drawAttention?: boolean } = {}) => {
        const window = windowRecord(windowIdFrom(caller, windowId));
        const bounds = (['left', 'top', 'width', 'height'] as const).filter((key) =>
          changes[key] !== undefined && changes[key] !== window[key]);
        for (const key of bounds) window[key] = changes[key]!;
        if (changes.state !== undefined) window.state = changes.state;
        if (bounds.length) core.emit('windows.onBoundsChanged', windowView(window));
        if (changes.focused === true) focus(window.id);
        if (changes.focused === false && focusedWindowId === window.id) focus(WINDOW_ID_NONE);
        return windowView(window);
      },
    },
  };

  return {
    domain,
    currentWindowId,
    /** Whether a navigation is still loading. */
    busy: () => timers.size > 0,
    /** Resolves once no navigation is still loading. */
    idle: () => timers.size === 0 ? Promise.resolve() : new Promise<void>((resolve) => idleWaiters.push(resolve)),
    state: (): BrowserState => clone({
      focusedWindowId,
      groups: [...groups.values()].map(groupView),
      navigation: Object.fromEntries([...tabs.values()].map((tab) => [tab.id, {
        canGoBack: tab.historyIndex > 0,
        canGoForward: tab.historyIndex < tab.history.length - 1,
      }])),
      windows: [...windows.values()].map((window) => windowView(window, true)),
    }),
    tab: (tabId: number) => tabView(tabRecord(tabId)),
    /** What a person does in the browser's own UI. */
    user: {
      activateTab: (tabId: number) => {
        const tab = tabRecord(tabId);
        focus(tab.windowId);
        activate(tab);
      },
      closeTab: (tabId: number) => removeTab(tabRecord(tabId)),
      /**
       * Clicks a link to `url` in a tab's page. It loads there, or, as a
       * Cmd/Ctrl or middle click does, in a new tab of the page's group,
       * after the page and any tabs its links opened just before.
       */
      followLink: (tabId: number, url: string, disposition: 'background' | 'current' | 'foreground' = 'current') => {
        const source = tabRecord(tabId);
        if (disposition === 'current') {
          navigate(source, url, { transition: 'link' });
          return tabView(source);
        }
        const window = windowRecord(source.windowId);
        let index = window.tabs.indexOf(source.id) + 1;
        while (tabAt(window, index)?.openerTabId === source.id) index += 1;
        const tab = createTab(source.windowId, {
          active: disposition === 'foreground',
          index,
          linkSource: source,
          openerTabId: source.id,
          url,
        });
        if (!source.pinned && source.groupId !== TAB_GROUP_ID_NONE) setGroup(tab, source.groupId);
        return tabView(tab);
      },
      closeWindow: (windowId: number) => closeWindow(windowRecord(windowId)),
      focusWindow: (windowId: number) => {
        if (windowId !== WINDOW_ID_NONE) windowRecord(windowId);
        focus(windowId);
      },
      goBack: (tabId: number) => domain.methods['tabs.goBack']!({ context: { kind: 'page' }, key: 0 }, tabId),
      goForward: (tabId: number) => domain.methods['tabs.goForward']!({ context: { kind: 'page' }, key: 0 }, tabId),
      moveTab: (tabId: number, windowId: number, index: number) => place(tabRecord(tabId), windowId, index),
      navigate: (tabId: number, url: string) => navigate(tabRecord(tabId), url, { transition: 'typed' }),
      openTab: (windowId: number, url?: string) => {
        focus(windowId);
        return tabView(createTab(windowId, { url: url ?? newTabUrl }));
      },
      openWindow: (url?: string) => windowView(createWindow({ url: url ?? newTabUrl }), true),
      reload: (tabId: number) => navigate(tabRecord(tabId), tabRecord(tabId).url, { mode: 'reload', transition: 'reload' }),
      setAudible: (tabId: number, audible: boolean) => {
        const tab = tabRecord(tabId);
        if (tab.audible === audible) return;
        tab.audible = audible;
        updated(tab, { audible });
      },
      setMuted: (tabId: number, muted: boolean) => {
        const tab = tabRecord(tabId);
        if (tab.muted === muted) return;
        tab.muted = muted;
        updated(tab, { mutedInfo: { muted } });
      },
      /** Clicks a group's chip, which collapses or expands it. */
      toggleGroup: (groupId: number) => {
        const group = groupRecord(groupId);
        return domain.methods['tabGroups.update']!({ context: { kind: 'page' }, key: 0 }, groupId, { collapsed: !group.collapsed });
      },
      togglePinned: (tabId: number) => {
        const tab = tabRecord(tabId);
        setPinned(tab, !tab.pinned);
      },
    },
    /**
     * Sets when tabs were last used, as the browser keeps it, without an event,
     * since Chromium sends none for it. A demo puts recency back this way after
     * showing what it changes.
     */
    setLastAccessed: (times: ReadonlyArray<{ lastAccessed: number; tabId: number }>) => {
      for (const { lastAccessed, tabId } of times) tabRecord(tabId).lastAccessed = lastAccessed;
    },
    /** Opens a tab at `url`, or a window if there is none, as `sessions.restore` and default-engine search do. */
    restoreTab: (tab: Tab) => {
      const windowId = windows.has(tab.windowId) ? tab.windowId : createWindow({ url: [] }).id;
      return tabView(createTab(windowId, { index: tab.index, pinned: tab.pinned, url: tab.url }));
    },
    navigateTab: (tabId: number, url: string) => navigate(tabRecord(tabId), url, { transition: 'link' }),
  };
}

export type TabStrip = ReturnType<typeof createTabStrip>;
