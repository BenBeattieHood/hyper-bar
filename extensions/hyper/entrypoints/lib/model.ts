import { atom, createStore } from 'jotai/vanilla';
import {
  deriveBookmarkState,
  deriveSpaces,
  findHyperBookmarkStructure,
  tabBackings,
  tabBackingToken,
  type BookmarkNode,
  type BrowserTab,
  type Space,
} from './bookmarks';
import type { TabOwnership } from './tabOwnership';
import { tabUrl, urlsRepresentSamePage } from './urlIdentity';
import {
  emptyGroupOwnershipRegistry,
  groupOwnerships,
  liveSpaceColours,
  type GroupOwnershipConflict,
  type GroupOwnershipRegistry,
} from './groupOwnership';
import { preserveIdentity } from './modelIdentity';
import {
  emptyCommandStatusTable,
  retainCommandStatuses,
  settleCommand,
  type CommandFailureReason,
  type CommandStatusTable,
} from './modelActions';
import { assessStructureHealth, type StructureHealth } from './modelIntegrity';
import {
  classifyObservedTabs,
  tabDispositionsById,
  type BackingLocation,
  type TabDisposition,
} from './tabDisposition';
import { defaultHyperPreferences, type HyperPreferences } from './preferences';
import {
  noBrowserCommandCapabilities,
  type BrowserCommandCapabilities,
} from './browserCommandCapabilities';
import type { TabContentSnapshots } from './tabContent';
import type { TabMediaStates } from './mediaState';
import type { SearchItem } from './search';
import type { SearchSelectionHistory } from './searchSelection';
import type { RecentlyClosedTab } from './recentlyClosed';
import type { SharedDrag } from './sharedDrag';
import type { TimedMessage } from './timedMessages';
import {
  deriveTabBookmarkState,
  type TabBookmarkLink,
  type TabName,
} from './tabBookmarkLink';
import { normalWindowIds } from './windowState';

export interface BrowserObservation {
  bookmarkTree: BookmarkNode[];
  extensionOrigin: string;
  focusedWindowId: number | null;
  recentlyClosedTabs: RecentlyClosedTab[];
  tabGroups: Browser.tabGroups.TabGroup[];
  tabs: BrowserTab[];
  windows: Browser.windows.Window[];
}

/**
 * Durable and session-backed facts the browser does not report directly.
 * Command status is deliberately absent: an outcome belongs to the revision that
 * proves it, so it is ephemeral root state rather than persisted metadata.
 */
export interface RuntimeMetadata {
  activeSpaceIds: Readonly<Record<number, string>>;
  bookmarkImportActiveCount: number;
  commandCapabilities: BrowserCommandCapabilities;
  preferences: HyperPreferences;
  groupConflicts: readonly GroupOwnershipConflict[];
  groupOwnership: GroupOwnershipRegistry;
  historySearchItems: readonly SearchItem[];
  /** This installation's ID, which names the tabs it backs among other sessions'. */
  installationId?: string;
  mediaControlAvailable: boolean;
  mediaRetainedTabIds: Readonly<Record<number, number>>;
  mediaStates: TabMediaStates;
  /** Tabs whose page neither answers Hyper's content script nor lets Hyper script it. */
  mediaUnreachableTabIds: readonly number[];
  searchSelectionHistory: SearchSelectionHistory;
  sharedDrag: SharedDrag | null;
  // Advances whenever a tab starts showing something else, so a reader knows the
  // page it scraped no longer describes the tab.
  tabContents: TabContentSnapshots;
  tabContentVersions: Readonly<Record<number, number>>;
  tabOwnerships: Readonly<Record<number, TabOwnership>>;
  /** At most one per window: a newer message replaces the older (build spec §27). */
  timedMessages: Readonly<Record<number, TimedMessage>>;
}

export interface HyperBookmarkModel {
  backings: ReadonlyMap<string, BackingLocation>;
  favouriteSlots: Array<BookmarkNode | undefined>;
  favourites: BookmarkNode[];
  favouritesRootId?: string;
  globalBookmarks: BookmarkNode[];
  globalBookmarksRootId?: string;
  localBookmarkSpaceIds: Readonly<Record<string, string>>;
  localBookmarksBySpaceId: Readonly<Record<string, BookmarkNode[]>>;
  spaces: Space[];
  spacesRootId?: string;
}

export interface HyperProjection {
  structureHealth: StructureHealth;
  tabBookmarkLinks: ReadonlyMap<number, TabBookmarkLink>;
  tabDispositions: ReadonlyMap<number, TabDisposition>;
  tabNames: ReadonlyMap<number, TabName>;
  /** Each backed tab's own page title, by `tabPageTitle`. */
  tabPageTitles: ReadonlyMap<number, string>;
  /** What every surface calls each tab, by `deriveTabTitle`. */
  tabTitles: ReadonlyMap<number, string>;
}

export interface HyperModelSources {
  browser: BrowserObservation;
  runtime: RuntimeMetadata;
}

export interface HyperModelSnapshot extends HyperModelSources {
  commands: CommandStatusTable;
  derived: HyperProjection;
  hyper: HyperBookmarkModel;
  revision: number;
}

export const emptyBrowserObservation: BrowserObservation = {
  bookmarkTree: [],
  extensionOrigin: '',
  focusedWindowId: null,
  recentlyClosedTabs: [],
  tabGroups: [],
  tabs: [],
  windows: [],
};

export const emptyRuntimeMetadata: RuntimeMetadata = {
  activeSpaceIds: {},
  bookmarkImportActiveCount: 0,
  commandCapabilities: noBrowserCommandCapabilities,
  preferences: defaultHyperPreferences,
  groupConflicts: [],
  groupOwnership: emptyGroupOwnershipRegistry,
  historySearchItems: [],
  mediaControlAvailable: false,
  mediaRetainedTabIds: {},
  mediaStates: {},
  mediaUnreachableTabIds: [],
  searchSelectionHistory: {},
  sharedDrag: null,
  tabContents: {},
  tabContentVersions: {},
  tabOwnerships: {},
  timedMessages: {},
};

export const emptyHyperModelSources: HyperModelSources = {
  browser: emptyBrowserObservation,
  runtime: emptyRuntimeMetadata,
};

/** A backing belongs to the space whose hidden tabs folder holds it, however deeply. */
function deriveTabBackings(spaces: readonly Space[]): ReadonlyMap<string, BackingLocation> {
  const backings = new Map<string, BackingLocation>();
  for (const space of spaces) {
    for (const node of tabBackings(space)) {
      backings.set(node.id, { spaceId: space.id, token: tabBackingToken(node) });
    }
  }
  return backings;
}

/** One tab's disposition from a fresh read, by the rules the committed model applies. */
export function classifyLiveTab(
  bookmarkTree: BookmarkNode[],
  extensionOrigin: string,
  tab: BrowserTab,
  ownership: TabOwnership | undefined,
): TabDisposition {
  const spaces = deriveSpaces(bookmarkTree);
  const [entry] = classifyObservedTabs({
    backings: deriveTabBackings(spaces),
    extensionOrigin,
    knownSpaceIds: new Set(spaces.map((space) => space.id)),
    normalWindowIds: new Set([tab.windowId]),
    ownerships: ownership && tab.id !== undefined ? { [tab.id]: ownership } : {},
    tabs: [tab],
  });
  return entry!.disposition;
}

export function deriveHyperBookmarkModel(sources: HyperModelSources): HyperBookmarkModel {
  const state = deriveBookmarkState(sources.browser.bookmarkTree, Object.fromEntries(liveSpaceColours(
    sources.browser.tabGroups,
    groupOwnerships(sources.runtime.groupOwnership),
  )));
  const structure = findHyperBookmarkStructure(sources.browser.bookmarkTree);
  const { spaces } = state;
  return {
    backings: deriveTabBackings(spaces),
    favouriteSlots: state.favouriteSlots,
    favourites: state.favourites,
    favouritesRootId: structure?.favourites.id,
    globalBookmarks: state.globalBookmarks,
    ...(state.globalBookmarksRootId ? { globalBookmarksRootId: state.globalBookmarksRootId } : {}),
    localBookmarkSpaceIds: state.localBookmarkSpaceIds,
    localBookmarksBySpaceId: state.localBookmarksBySpaceId,
    spaces,
    spacesRootId: structure?.spaces.id,
  };
}

function deriveProjection(
  sources: HyperModelSources,
  hyper: HyperBookmarkModel,
): HyperProjection {
  const normalWindows = normalWindowIds(sources.browser.windows);
  const { links, names, pageTitles, titles } = deriveTabBookmarkState({
    backingNodes: new Map(hyper.spaces.flatMap((space) =>
      tabBackings(space).map((node) => [node.id, node] as const))),
    favourites: hyper.favourites,
    globalBookmarks: hyper.globalBookmarks,
    localBookmarksBySpaceId: hyper.localBookmarksBySpaceId,
    ownerships: sources.runtime.tabOwnerships,
    tabs: sources.browser.tabs,
  });
  return {
    structureHealth: assessStructureHealth(sources.browser.bookmarkTree),
    tabBookmarkLinks: links,
    tabDispositions: tabDispositionsById(classifyObservedTabs({
      backings: hyper.backings,
      extensionOrigin: sources.browser.extensionOrigin,
      knownSpaceIds: new Set(hyper.spaces.map((space) => space.id)),
      normalWindowIds: normalWindows,
      ownerships: sources.runtime.tabOwnerships,
      tabs: sources.browser.tabs,
    })),
    tabNames: names,
    tabPageTitles: pageTitles,
    tabTitles: titles,
  };
}

export function materialiseHyperModel(
  revision: number,
  sources: HyperModelSources,
  commands: CommandStatusTable = emptyCommandStatusTable,
): HyperModelSnapshot {
  const hyper = deriveHyperBookmarkModel(sources);
  return { ...sources, commands, derived: deriveProjection(sources, hyper), hyper, revision };
}

/** What the model calls a tab while it still shows `url`'s page: the name it shows, whoever gave it, and its page's own title. */
export interface ModelTabTitles {
  name?: string;
  pageTitle?: string;
}

/** A normal window's tabs, or nothing for an incognito or unknown window, which no view is shown. */
export function normalWindowTabs(
  snapshot: HyperModelSnapshot,
  windowId: number,
): BrowserTab[] | undefined {
  const window = snapshot.browser.windows.find((candidate) => candidate.id === windowId);
  if (!window || window.incognito) return undefined;
  return snapshot.browser.tabs.filter((tab) => tab.windowId === windowId);
}

export function modelTabTitles(snapshot: HyperModelSnapshot, tabId: number, url: string): ModelTabTitles {
  const tab = snapshot.browser.tabs.find((candidate) => candidate.id === tabId);
  if (!tab || !urlsRepresentSamePage(tabUrl(tab), url)) return {};
  const name = snapshot.derived.tabNames.get(tabId);
  const pageTitle = snapshot.derived.tabPageTitles.get(tabId);
  return {
    ...(name ? { name: name.title } : {}),
    ...(pageTitle === undefined ? {} : { pageTitle }),
  };
}

export const hyperModelSourcesAtom = atom<HyperModelSources>(emptyHyperModelSources);
export const browserObservationRootAtom = atom((get) => get(hyperModelSourcesAtom).browser);
export const runtimeMetadataRootAtom = atom((get) => get(hyperModelSourcesAtom).runtime);
export const bookmarkTreeAtom = atom((get) => get(browserObservationRootAtom).bookmarkTree);
export const browserTabGroupsAtom = atom((get) => get(browserObservationRootAtom).tabGroups);
export const browserTabsAtom = atom((get) => get(hyperModelSourcesAtom).browser.tabs);
export const browserWindowsAtom = atom((get) => get(browserObservationRootAtom).windows);
export const runtimeGroupOwnershipAtom = atom((get) => get(runtimeMetadataRootAtom).groupOwnership);
export const runtimeTabOwnershipsAtom = atom((get) => get(runtimeMetadataRootAtom).tabOwnerships);
export const hyperModelCommandsAtom = atom<CommandStatusTable>(emptyCommandStatusTable);
export const hyperModelRevisionRootAtom = atom(0);

export const hyperBookmarkModelAtom = atom<HyperBookmarkModel>((get) => {
  const bookmarkTree = get(bookmarkTreeAtom);
  const tabGroups = get(browserTabGroupsAtom);
  const groupOwnership = get(runtimeGroupOwnershipAtom);
  return deriveHyperBookmarkModel({
    browser: { ...emptyBrowserObservation, bookmarkTree, tabGroups },
    runtime: { ...emptyRuntimeMetadata, groupOwnership },
  });
});
export const hyperProjectionAtom = atom<HyperProjection>((get) =>
  deriveProjection({
    browser: {
      ...emptyBrowserObservation,
      bookmarkTree: get(bookmarkTreeAtom),
      extensionOrigin: get(browserObservationRootAtom).extensionOrigin,
      tabs: get(browserTabsAtom),
      windows: get(browserWindowsAtom),
    },
    runtime: {
      ...emptyRuntimeMetadata,
      groupOwnership: get(runtimeGroupOwnershipAtom),
      tabOwnerships: get(runtimeTabOwnershipsAtom),
    },
  }, get(hyperBookmarkModelAtom)));

export const hyperModelAtom = atom<HyperModelSnapshot>((get) => ({
  ...get(hyperModelSourcesAtom),
  commands: get(hyperModelCommandsAtom),
  derived: get(hyperProjectionAtom),
  hyper: get(hyperBookmarkModelAtom),
  revision: get(hyperModelRevisionRootAtom),
}));

export const hyperRevisionAtom = atom((get) => get(hyperModelRevisionRootAtom));
export const commandStatusesAtom = atom((get) => get(hyperModelCommandsAtom));
export const favouritesAtom = atom((get) => get(hyperBookmarkModelAtom).favourites);
export const spacesAtom = atom((get) => get(hyperBookmarkModelAtom).spaces);
export const structureHealthAtom = atom((get) => get(hyperProjectionAtom).structureHealth);
export const tabBookmarkLinksAtom = atom((get) => get(hyperProjectionAtom).tabBookmarkLinks);
export const tabDispositionsAtom = atom((get) => get(hyperProjectionAtom).tabDispositions);
export const tabNamesAtom = atom((get) => get(hyperProjectionAtom).tabNames);
export const tabPageTitlesAtom = atom((get) => get(hyperProjectionAtom).tabPageTitles);
export const tabTitlesAtom = atom((get) => get(hyperProjectionAtom).tabTitles);

export interface CommandSettlement {
  commandId: string;
  failure?: CommandFailureReason;
  phase: 'failed' | 'succeeded';
  result?: unknown;
}

export interface HyperModelCommit {
  /** Terminal outcomes land on the same revision as the state that proves them. */
  settle?: readonly CommandSettlement[];
  sources: HyperModelSources;
}

export const commitHyperModelAtom = atom(
  null,
  (get, set, commit: HyperModelCommit): HyperModelSnapshot => {
    const previous = get(hyperModelAtom);
    const revision = previous.revision + 1;
    const commands = retainCommandStatuses((commit.settle ?? []).reduce(
      (table, settlement) => settleCommand(table, settlement.commandId, settlement, revision),
      previous.commands,
    ));
    set(hyperModelSourcesAtom, preserveIdentity(
      { browser: previous.browser, runtime: previous.runtime },
      commit.sources,
    ));
    set(hyperModelCommandsAtom, commands);
    set(hyperModelRevisionRootAtom, revision);
    return get(hyperModelAtom);
  },
);

/**
 * Command bookkeeping advances the revision without re-deriving the tree, so a
 * view observes `pending` through the same ordered channel as everything else.
 */
export const setCommandStatusesAtom = atom(
  null,
  (get, set, commands: CommandStatusTable): HyperModelSnapshot => {
    const previous = get(hyperModelAtom);
    set(hyperModelCommandsAtom, retainCommandStatuses(commands));
    set(hyperModelRevisionRootAtom, previous.revision + 1);
    return get(hyperModelAtom);
  },
);

export const inPageSidebarPreferencesAtom = atom((get) => {
  const { inPageSidebar, inPageSidebarWidth } = get(runtimeMetadataRootAtom).preferences;
  return { enabled: inPageSidebar, width: inPageSidebarWidth };
});
export const mediaControllerInputAtom = atom((get) => get(browserTabsAtom));
export const tabContentInputAtom = atom((get) => ({
  pageTextSearch: get(runtimeMetadataRootAtom).preferences.pageTextSearch,
  tabContentVersions: get(runtimeMetadataRootAtom).tabContentVersions,
  tabs: get(browserTabsAtom),
}));
export const spaceWindowMaintenanceInputAtom = atom((get) => ({
  activeSpaceIds: get(runtimeMetadataRootAtom).activeSpaceIds,
  commands: get(commandStatusesAtom),
  groupOwnership: get(runtimeGroupOwnershipAtom),
  spaces: get(spacesAtom),
  tabGroups: get(browserTabGroupsAtom),
  windows: get(browserWindowsAtom),
}));
export const splitViewInputAtom = atom((get) => ({
  bookmarkTree: get(bookmarkTreeAtom),
  commandCapabilities: get(runtimeMetadataRootAtom).commandCapabilities,
  commands: get(commandStatusesAtom),
  tabOwnerships: get(runtimeTabOwnershipsAtom),
  tabs: get(browserTabsAtom),
}));
export const tabStripOrderInputAtom = atom((get) => ({
  autofolders: get(runtimeMetadataRootAtom).preferences.autofolders,
  browserTabs: get(browserTabsAtom),
  spaces: get(spacesAtom),
  tabDispositions: get(tabDispositionsAtom),
  tabOwnerships: get(runtimeTabOwnershipsAtom),
  syncTabStripOrder: get(runtimeMetadataRootAtom).preferences.syncTabStripOrder,
}));
export const mediaAccessInputAtom = atom((get) => ({
  mediaStates: get(runtimeMetadataRootAtom).mediaStates,
  mediaUnreachableTabIds: get(runtimeMetadataRootAtom).mediaUnreachableTabIds,
  tabs: get(browserTabsAtom),
  timedMessages: get(runtimeMetadataRootAtom).timedMessages,
}));

export type HyperModelStore = ReturnType<typeof createStore>;

export function createHyperModelStore(
  initialSources: HyperModelSources = emptyHyperModelSources,
): HyperModelStore {
  const store = createStore();
  store.set(hyperModelSourcesAtom, initialSources);
  return store;
}