import type { Browser } from 'wxt/browser';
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
  createModelStore,
  identityModelAtom,
  modelAtom,
  modelSource,
  type ModelReader,
  type ModelStore,
} from './modelStore';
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
import type { NowPlayingReturn, TabMediaStates } from './mediaState';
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
  /** Where to go back to after switching to another window's Now Playing, while that still stands. */
  mediaReturn: NowPlayingReturn | null;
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
  mediaReturn: null,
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

/** The Hyper model parsed from bookmarks, coloured by the live groups that show each space. */
export function deriveHyperBookmarkModel(
  bookmarkTree: BookmarkNode[],
  tabGroups: Browser.tabGroups.TabGroup[],
  groupOwnership: GroupOwnershipRegistry,
): HyperBookmarkModel {
  const state = deriveBookmarkState(bookmarkTree, Object.fromEntries(liveSpaceColours(
    tabGroups,
    groupOwnerships(groupOwnership),
  )));
  const structure = findHyperBookmarkStructure(bookmarkTree);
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

/** Whether each observed tab is owned, unowned or Hyper's own page, by the backings `hyper` holds. */
export function deriveTabDispositions(
  hyper: Pick<HyperBookmarkModel, 'backings' | 'spaces'>,
  browser: Pick<BrowserObservation, 'extensionOrigin' | 'tabs' | 'windows'>,
  ownerships: RuntimeMetadata['tabOwnerships'],
): ReadonlyMap<number, TabDisposition> {
  return tabDispositionsById(classifyObservedTabs({
    backings: hyper.backings,
    extensionOrigin: browser.extensionOrigin,
    knownSpaceIds: new Set(hyper.spaces.map((space) => space.id)),
    normalWindowIds: normalWindowIds(browser.windows),
    ownerships,
    tabs: browser.tabs,
  }));
}

type TabBookmarkState = ReturnType<typeof deriveTabBookmarkState>;

/** Each owned tab's bookmark link, name and titles (build-spec §14). */
function deriveTabBookmarks(
  hyper: HyperBookmarkModel,
  ownerships: RuntimeMetadata['tabOwnerships'],
  tabs: BrowserTab[],
): TabBookmarkState {
  return deriveTabBookmarkState({
    backingNodes: new Map(hyper.spaces.flatMap((space) =>
      tabBackings(space).map((node) => [node.id, node] as const))),
    favourites: hyper.favourites,
    globalBookmarks: hyper.globalBookmarks,
    localBookmarksBySpaceId: hyper.localBookmarksBySpaceId,
    ownerships,
    tabs,
  });
}

/** The derived half of a snapshot, from the health, dispositions and tab bookmark state it was built from. */
function assembleProjection(
  structureHealth: StructureHealth,
  tabDispositions: ReadonlyMap<number, TabDisposition>,
  { links, names, pageTitles, titles }: TabBookmarkState,
): HyperProjection {
  return {
    structureHealth,
    tabBookmarkLinks: links,
    tabDispositions,
    tabNames: names,
    tabPageTitles: pageTitles,
    tabTitles: titles,
  };
}

/** The snapshot a store would hold at `revision`, derived by the same functions its atoms use. */
export function materialiseHyperModel(
  revision: number,
  sources: HyperModelSources,
  commands: CommandStatusTable = emptyCommandStatusTable,
): HyperModelSnapshot {
  const { browser, runtime } = sources;
  const hyper = deriveHyperBookmarkModel(browser.bookmarkTree, browser.tabGroups, runtime.groupOwnership);
  return {
    ...sources,
    commands,
    derived: assembleProjection(
      assessStructureHealth(browser.bookmarkTree),
      deriveTabDispositions(hyper, browser, runtime.tabOwnerships),
      deriveTabBookmarks(hyper, runtime.tabOwnerships, browser.tabs),
    ),
    hyper,
    revision,
  };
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

export function modelTabTitles(
  snapshot: {
    browser: Pick<BrowserObservation, 'tabs'>;
    derived: Pick<HyperProjection, 'tabNames' | 'tabPageTitles'>;
  },
  tabId: number,
  url: string,
): ModelTabTitles {
  const tab = snapshot.browser.tabs.find((candidate) => candidate.id === tabId);
  if (!tab || !urlsRepresentSamePage(tabUrl(tab), url)) return {};
  const name = snapshot.derived.tabNames.get(tabId);
  const pageTitle = snapshot.derived.tabPageTitles.get(tabId);
  return {
    ...(name ? { name: name.title } : {}),
    ...(pageTitle === undefined ? {} : { pageTitle }),
  };
}

/**
 * The committed inputs: everything a revision holds that is not derived from
 * the rest. A commit writes only this atom, once, so every slice and
 * derivation below moves to the new revision together.
 */
interface HyperModelRoot {
  commands: CommandStatusTable;
  revision: number;
  sources: HyperModelSources;
}

const hyperModelRootSource = modelSource<HyperModelRoot>({
  commands: emptyCommandStatusTable,
  revision: 0,
  sources: emptyHyperModelSources,
});

export const hyperRevisionAtom = modelAtom((get) => get(hyperModelRootSource).revision);
export const commandStatusesAtom = modelAtom((get) => get(hyperModelRootSource).commands);
export const browserObservationAtom = modelAtom((get) => get(hyperModelRootSource).sources.browser);
export const runtimeMetadataAtom = modelAtom((get) => get(hyperModelRootSource).sources.runtime);

export const bookmarkTreeAtom = modelAtom((get) => get(browserObservationAtom).bookmarkTree);
export const browserTabsAtom = modelAtom((get) => get(browserObservationAtom).tabs);
export const browserWindowsAtom = modelAtom((get) => get(browserObservationAtom).windows);
export const tabGroupsAtom = modelAtom((get) => get(browserObservationAtom).tabGroups);
export const extensionOriginAtom = modelAtom((get) => get(browserObservationAtom).extensionOrigin);
export const preferencesAtom = modelAtom((get) => get(runtimeMetadataAtom).preferences);
export const tabOwnershipsAtom = modelAtom((get) => get(runtimeMetadataAtom).tabOwnerships);
export const groupOwnershipAtom = modelAtom((get) => get(runtimeMetadataAtom).groupOwnership);

export const hyperBookmarkModelAtom = identityModelAtom((get) => deriveHyperBookmarkModel(
  get(bookmarkTreeAtom),
  get(tabGroupsAtom),
  get(groupOwnershipAtom),
));
export const favouritesAtom = modelAtom((get) => get(hyperBookmarkModelAtom).favourites);
export const spacesAtom = modelAtom((get) => get(hyperBookmarkModelAtom).spaces);

export const structureHealthAtom = identityModelAtom((get) => assessStructureHealth(get(bookmarkTreeAtom)));

export const tabDispositionsAtom = identityModelAtom((get) => deriveTabDispositions(
  get(hyperBookmarkModelAtom),
  {
    extensionOrigin: get(extensionOriginAtom),
    tabs: get(browserTabsAtom),
    windows: get(browserWindowsAtom),
  },
  get(tabOwnershipsAtom),
));

const tabBookmarkStateAtom = identityModelAtom((get) => deriveTabBookmarks(
  get(hyperBookmarkModelAtom),
  get(tabOwnershipsAtom),
  get(browserTabsAtom),
));

export const tabBookmarkLinksAtom = modelAtom((get) => get(tabBookmarkStateAtom).links);

export const hyperProjectionAtom = identityModelAtom((get) => assembleProjection(
  get(structureHealthAtom),
  get(tabDispositionsAtom),
  get(tabBookmarkStateAtom),
));

/** `modelTabTitles` at the model's current revision, reading only the tab and projection slices. */
export function readModelTabTitles(model: ModelReader, tabId: number, url: string): ModelTabTitles {
  return modelTabTitles({ browser: { tabs: model.read(browserTabsAtom) }, derived: model.read(hyperProjectionAtom) }, tabId, url);
}

/** The whole committed revision, for a reader that needs more than one slice at once. */
export const hyperModelAtom = modelAtom((get): HyperModelSnapshot => {
  const { commands, revision, sources } = get(hyperModelRootSource);
  return {
    ...sources,
    commands,
    derived: get(hyperProjectionAtom),
    hyper: get(hyperBookmarkModelAtom),
    revision,
  };
});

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

/**
 * The background's one model. Its root is private, so `commit` and
 * `setCommandStatuses` are the only ways a revision advances; every other
 * writer it mints is for a signal.
 */
export interface HyperModel extends ModelStore {
  commit(commit: HyperModelCommit): HyperModelSnapshot;
  /**
   * Command bookkeeping advances the revision without re-deriving the tree, so a
   * view observes `pending` through the same ordered channel as everything else.
   */
  setCommandStatuses(commands: CommandStatusTable): HyperModelSnapshot;
}

/** A model at revision zero over `initialSources`, holding its root's only writer. */
export function createHyperModel(
  initialSources: HyperModelSources = emptyHyperModelSources,
): HyperModel {
  const store = createModelStore();
  const root = store.writer(hyperModelRootSource);
  root.set({ commands: emptyCommandStatusTable, revision: 0, sources: initialSources });
  return {
    ...store,
    commit: (commit) => {
      const previous = root.get();
      const revision = previous.revision + 1;
      const commands = retainCommandStatuses((commit.settle ?? []).reduce(
        (table, settlement) => settleCommand(table, settlement.commandId, settlement, revision),
        previous.commands,
      ));
      // Every reconciliation re-reads, so an unchanged browser still arrives as
      // new objects. Keeping the previous references lets a view trust identity
      // to mean change, and lets each derived atom skip work whose inputs held.
      root.set({
        commands,
        revision,
        sources: preserveIdentity(previous.sources, commit.sources),
      });
      return store.read(hyperModelAtom);
    },
    setCommandStatuses: (commands) => {
      const previous = root.get();
      root.set({
        ...previous,
        commands: retainCommandStatuses(commands),
        revision: previous.revision + 1,
      });
      return store.read(hyperModelAtom);
    },
  };
}
