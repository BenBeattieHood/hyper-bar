import type { Browser } from 'wxt/browser';
import { browser } from './browser';
import type { OpenTabInSpaceOptions } from './bookmarkOperations';
import type { BrowserTab } from './bookmarks';
import type { NewTabOrigin } from './duplicateController';
import type { NavigationUpdate } from './navigationDedupe';
import type { DeduplicationLevel } from './preferences';
import { focusTabInWindow, isBlankTabPage, tabById, tabsInBrowsingContext } from './tabs';
import { getTabOwnership, loadTabOwnerships, type TabOwnership } from './tabOwnership';
import type { TimedMessages } from './timedMessages';
import { normaliseUrl, tabUrl } from './urlIdentity';

/** How a cross-space message names the other space, falling back when it has no title. */
const spaceName = (spaceTitle: string | undefined) => spaceTitle?.trim() || 'another space';

/** The Balanced offer's text, naming the space that already shows the page. */
export function alreadyOpenText(spaceTitle: string | undefined): string {
  return `Link open in ${spaceName(spaceTitle)}. Switch?`;
}

/** The Max notice's text, naming the space Hyper switched to. */
export function switchedToText(spaceTitle: string | undefined): string {
  return `Switched to ${spaceName(spaceTitle)}`;
}

/** Hyper's own tabs, a restored session and a native Duplicate are not the user opening a page. */
export function offersSwitchOnFirstLoad(origin: NewTabOrigin): boolean {
  return origin !== 'hyper' && origin !== 'restored' && origin !== 'duplicate';
}

function isWebPage(identity: string): boolean {
  return /^(?:https?|file):/.test(identity);
}

/**
 * The tab another space shows this page in, preferring the source's window,
 * then a tab its window shows, then the oldest. None when the source's own
 * space already shows the page anywhere: same-space duplicates are
 * `navigationDedupe.ts` and `duplicateController.ts` business.
 */
export function otherSpaceTab(
  source: { id: number; incognito: boolean; spaceId: string; windowId: number },
  identity: string,
  tabs: readonly BrowserTab[],
  ownerships: Readonly<Record<number, Pick<TabOwnership, 'spaceId'>>>,
): { spaceId: string; tab: BrowserTab & { id: number } } | undefined {
  const showing = tabsInBrowsingContext([...tabs], source.incognito).filter((tab): tab is BrowserTab & { id: number } =>
    tab.id !== undefined &&
    tab.id !== source.id &&
    ownerships[tab.id] !== undefined &&
    normaliseUrl(tabUrl(tab)) === identity);
  if (showing.some((tab) => ownerships[tab.id]?.spaceId === source.spaceId)) return undefined;
  const rank = (tab: BrowserTab & { id: number }) =>
    (tab.windowId === source.windowId ? 0 : 2) + (tab.active ? 0 : 1);
  const [tab] = showing.sort((left, right) => (rank(left) - rank(right)) || (left.id - right.id));
  const spaceId = tab && ownerships[tab.id]?.spaceId;
  return tab && spaceId ? { spaceId, tab } : undefined;
}

interface PendingSwitch {
  /** The tab came new to this page, so taking it back closes it. */
  fromNewTab: boolean;
  identity: string;
  previousUrl?: string;
  sourceSpaceId: string;
  sourceTabId: number;
  sourceUrl: string;
  sourceWindowId: number;
  spaceTitle: string | undefined;
  targetSpaceId: string;
  targetTabId: number;
}

interface ChoosingClient {
  role: string;
  windowId: number;
}

export interface CrossSpaceDuplicatesDependencies {
  /** Read as each page arrives, so a changed setting applies to the next one. */
  deduplication(): DeduplicationLevel;
  messages: Pick<TimedMessages, 'offer'>;
  newTabUrl: string;
  queueMutation<Result>(operation: () => Promise<Result>): Promise<Result>;
  /** Opens a page as a tab of a space, as Hyper's own open does. */
  openTabInSpace(options: Pick<OpenTabInSpaceOptions, 'active' | 'destinationSpaceId' | 'forceNew' | 'reuse' | 'url' | 'windowId'>):
    Promise<{ tab: Pick<Browser.tabs.Tab, 'id'> }>;
  spaceTitle(spaceId: string): string | undefined;
  /** Takes a window to the space a tab belongs to, as a tab click in the sidebar does. */
  tabSpaceSwitch: {
    admit(tabId: number, client: ChoosingClient): void;
    run(tabId: number, client: ChoosingClient): Promise<void>;
  };
}

/**
 * Handles a page the user just opened that another space already has open
 * (build spec §13.6). At Balanced, Hyper offers to switch: the user may well
 * want the page in this space too, so nothing happens unless they press the
 * tick. At Max, Hyper switches at once and offers an undo. Either way the
 * window goes to that space and tab, and the tab the user just used goes back,
 * or closes if the page opened it. Undo brings the page back in the space it
 * was opened in, as a duplicate the user chose.
 */
export function createCrossSpaceDuplicates(dependencies: CrossSpaceDuplicatesDependencies) {
  // How a tab's first page should be treated, until that page arrives.
  const firstLoads = new Map<number, 'exempt' | 'user'>();
  // The page each tab Hyper sent back is expected to show next.
  const returning = new Map<number, string | null>();
  // The page each tab was let keep after the user undid a switch, until it shows another.
  const kept = new Map<number, string>();

  /** Whether the user undid a switch for this tab and page; showing any other page ends that choice. */
  const keptDuplicate = (tabId: number, identity: string) => {
    const page = kept.get(tabId);
    if (page === identity) return true;
    if (page !== undefined) kept.delete(tabId);
    return false;
  };

  /** Sends the source back where it was, unless it has already left the page. */
  const returnSource = async (pending: PendingSwitch) => {
    const source = await tabById(pending.sourceTabId);
    if (source?.id === undefined || normaliseUrl(tabUrl(source)) !== pending.identity) return;
    if (pending.fromNewTab) {
      await browser.tabs.remove(source.id).catch(() => undefined);
      return;
    }
    const runtimeTabs = browser.tabs as typeof browser.tabs & { goBack?: (tabId: number) => Promise<void> };
    if (!runtimeTabs.goBack) return;
    returning.set(source.id, normaliseUrl(pending.previousUrl));
    await runtimeTabs.goBack(source.id).catch(() => void returning.delete(source.id as number));
  };

  const switchToExisting = async (pending: PendingSwitch) => {
    const [target, ownership] = await Promise.all([
      tabById(pending.targetTabId),
      getTabOwnership(pending.targetTabId),
    ]);
    if (
      target?.id === undefined ||
      normaliseUrl(tabUrl(target)) !== pending.identity ||
      ownership?.spaceId !== pending.targetSpaceId
    ) throw new Error(`That page is no longer open in ${pending.spaceTitle?.trim() || 'that space'}.`);
    await showTab(target.id, target.windowId, pending.sourceWindowId);
    await dependencies.queueMutation(() => returnSource(pending));
  };

  /** Takes a window to a tab's space and the tab, as that window's sidebar tab click would. */
  const showTab = async (tabId: number, windowId: number, fromWindowId: number) => {
    const client = { role: 'sidebar', windowId };
    dependencies.tabSpaceSwitch.admit(tabId, client);
    await dependencies.tabSpaceSwitch.run(tabId, client);
    await focusTabInWindow(tabId, windowId, fromWindowId);
  };

  /** Undoes a Max switch: the page opens again in the space it was opened in, where the user was. */
  const undoSwitch = async (pending: PendingSwitch) => {
    const source = await tabById(pending.sourceTabId);
    const ownership = source?.id === undefined ? undefined : await getTabOwnership(source.id);
    if (source?.id !== undefined && source.windowId === pending.sourceWindowId &&
      ownership?.spaceId === pending.sourceSpaceId) {
      kept.set(source.id, pending.identity);
      returning.delete(source.id);
      await showTab(source.id, source.windowId, source.windowId);
      await browser.tabs.update(source.id, { active: true, url: pending.sourceUrl });
      return;
    }
    const { tab: { id: reopened } } = await dependencies.openTabInSpace({
      active: true,
      destinationSpaceId: pending.sourceSpaceId,
      forceNew: true,
      reuse: 'window',
      url: pending.sourceUrl,
      windowId: pending.sourceWindowId,
    });
    if (reopened === undefined) throw new Error('That page could not be opened again.');
    kept.set(reopened, pending.identity);
    await showTab(reopened, pending.sourceWindowId, pending.sourceWindowId);
  };

  /** Switches at once, leaving an undo in the window the user now looks at. */
  const switchNow = async (pending: PendingSwitch, detail: string | undefined) => {
    await switchToExisting(pending);
    const target = await tabById(pending.targetTabId);
    dependencies.messages.offer(target?.windowId ?? pending.sourceWindowId, {
      act: () => undoSwitch(pending),
      ...(detail ? { detail } : {}),
      kind: 'undo',
      tabId: pending.targetTabId,
      text: switchedToText(pending.spaceTitle),
    });
  };

  return {
    /** Whether this navigation is Hyper sending a tab back; it is never offered or deduped. */
    consumeReturn(tabId: number, url: string): boolean {
      if (!returning.has(tabId)) return false;
      const expected = returning.get(tabId);
      returning.delete(tabId);
      return expected === normaliseUrl(url);
    },

    forgetTab(tabId: number) {
      firstLoads.delete(tabId);
      kept.delete(tabId);
      returning.delete(tabId);
    },

    /** Called as a tab is created, before its first page arrives. */
    noteNewTab(tabId: number, origin: NewTabOrigin) {
      firstLoads.set(tabId, offersSwitchOnFirstLoad(origin) ? 'user' : 'exempt');
    },

    /**
     * Offers the switch, or at Max makes it, if another space already shows
     * the page this navigation reached. A switch Max makes runs after this
     * call, as it waits on the mutation queue this call is part of.
     */
    async offerSwitch(tabId: number, { newTabNavigation, previousUrl, url }: NavigationUpdate): Promise<boolean> {
      const identity = normaliseUrl(url);
      if (!identity || isBlankTabPage(url, dependencies.newTabUrl)) return false;
      const firstLoad = firstLoads.get(tabId);
      firstLoads.delete(tabId);
      const level = dependencies.deduplication();
      if (level === 'none' || firstLoad === 'exempt' || !isWebPage(identity)) return false;
      if (keptDuplicate(tabId, identity)) return false;
      const fromNewTab = firstLoad === 'user' || newTabNavigation || !previousUrl ||
        isBlankTabPage(previousUrl, dependencies.newTabUrl);
      // A reload or a fragment change is not opening a page.
      if (!fromNewTab && normaliseUrl(previousUrl) === identity) return false;
      const source = await tabById(tabId);
      if (source?.id === undefined || normaliseUrl(tabUrl(source)) !== identity) return false;
      // Ownerships are read only for the tabs showing the page, so a busy browser costs one query.
      const tabs = (await browser.tabs.query({}))
        .filter((candidate) => normaliseUrl(tabUrl(candidate)) === identity);
      if (!tabs.some((candidate) => candidate.id !== source.id)) return false;
      const ownerships = await loadTabOwnerships(tabs);
      const sourceSpaceId = ownerships[source.id]?.spaceId;
      if (!sourceSpaceId) return false;
      const found = otherSpaceTab(
        { id: source.id, incognito: source.incognito, spaceId: sourceSpaceId, windowId: source.windowId },
        identity,
        tabs,
        ownerships,
      );
      if (!found) return false;
      const spaceTitle = dependencies.spaceTitle(found.spaceId);
      const pending: PendingSwitch = {
        fromNewTab,
        identity,
        ...(previousUrl ? { previousUrl } : {}),
        sourceSpaceId,
        sourceTabId: source.id,
        sourceUrl: tabUrl(source) ?? url,
        sourceWindowId: source.windowId,
        spaceTitle,
        targetSpaceId: found.spaceId,
        targetTabId: found.tab.id,
      };
      if (level === 'max') {
        void switchNow(pending, found.tab.title).catch(() => undefined);
        return true;
      }
      dependencies.messages.offer(source.windowId, {
        act: () => switchToExisting(pending),
        ...(found.tab.title ? { detail: found.tab.title } : {}),
        kind: 'opt-in',
        tabId: source.id,
        text: alreadyOpenText(spaceTitle),
      });
      return true;
    },
  };
}

export type CrossSpaceDuplicates = ReturnType<typeof createCrossSpaceDuplicates>;
