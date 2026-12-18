import type { Browser } from 'wxt/browser';
import { browser } from './browser';
import { createKeyedCoalescer } from './async';
import type { DedupeWinnerPlacement, DuplicatePlace } from './dedupeWinnerPlacement';
import type { DeduplicationLevel } from './preferences';
import { findReusableTab, focusTabInWindow, isBlankTabPage, isNewTabPage, pendingTabOperationIsCurrent, sameNavigationUrl, tabById } from './tabs';
import { getTabOwnership, loadTabOwnerships } from './tabOwnership';
import type { TimedMessages } from './timedMessages';
import { normaliseUrl, tabUrl } from './urlIdentity';
import { windowById } from './windowState';

/** The least time between one tab's updates for navigations that only change its fragment. */
export const FRAGMENT_UPDATE_INTERVAL_MS = 250;

/** One URL change of a tab, as the background hands it on for dedupe and routing. */
export interface NavigationUpdate {
  generation: number;
  newTabNavigation: boolean;
  previousUrl?: string;
  url: string;
}

/** Folds a newer navigation into one still waiting: it ends where the newer does, but began where the waiting one did. */
export function mergeNavigationUpdates(
  waiting: NavigationUpdate,
  next: NavigationUpdate,
): NavigationUpdate {
  if (next.generation < waiting.generation) return waiting;
  return {
    ...next,
    newTabNavigation: waiting.newTabNavigation || next.newTabNavigation,
    previousUrl: waiting.previousUrl,
  };
}

/**
 * Hands each tab's navigations to `run` through `enqueue`, folding those that
 * pile up meanwhile into one. A page that only rewrites its fragment, as some
 * do nonstop, is also held to one update per `FRAGMENT_UPDATE_INTERVAL_MS`.
 */
export function createNavigationUpdateQueue(
  enqueue: (operation: () => Promise<void>) => Promise<void>,
  run: (tabId: number, update: NavigationUpdate) => Promise<void>,
): (tabId: number, update: NavigationUpdate) => Promise<void> {
  const documents = createKeyedCoalescer(enqueue, run, { merge: mergeNavigationUpdates });
  const fragments = createKeyedCoalescer(enqueue, run, {
    merge: mergeNavigationUpdates,
    minIntervalMs: FRAGMENT_UPDATE_INTERVAL_MS,
  });
  return (tabId, update) => (
    update.previousUrl !== undefined && normaliseUrl(update.previousUrl) === normaliseUrl(update.url)
      ? fragments
      : documents
  )(tabId, update);
}

/** A tab sent back (or closed) because the page it opened is already open in its space. */
export interface PendingDeduplicatedBack {
  /** A copy the user opened that the deduplication setting closed rather than kept, so its message offers undo. */
  prevented?: boolean;
  sourceGeneration: number;
  /** A link the user opened in the background, so taking the dedupe back leaves them on its page. */
  sourceOpenedInBackground?: boolean;
  sourceOpenerTabId?: number;
  sourceWasActive: boolean;
  sourceWasNewTab: boolean;
  sourceTabId: number;
  sourceUrl: string;
  sourceWindowId: number;
  targetGeneration: number | undefined;
  targetSpaceId: string;
  targetTabId: number;
  targetUrl: string;
  targetWindowId: number;
  tabUpdates: NavigationUpdate[];
}

export interface NavigationDedupeDependencies {
  /** Read as each tab is considered, so a changed setting applies to the next one. */
  deduplication(): DeduplicationLevel;
  /** Each tab's navigation generation, advanced by the background on every navigation. */
  generations: ReadonlyMap<number, number>;
  /** A tab Hyper opens itself is not the user's new tab, so it is never deduped or offered dedupe. */
  markIntentionalTab(tabId: number): void;
  messages: Pick<TimedMessages, 'offer'>;
  newTabUrl: string;
  persistWindowActiveSpace(windowId: number, spaceId: string): Promise<void>;
  queueMutation<Result>(operation: () => Promise<Result>): Promise<Result>;
  winnerPlacement: Pick<DedupeWinnerPlacement, 'remember' | 'restore'>;
}

export const DEDUPLICATED_TAB_TEXT = 'Deduplicated tab';
export const DUPLICATE_PREVENTED_TEXT = 'Duplicate prevented';

const PENDING_BACK_TIMEOUT_MS = 500;

const tabShows = (tab: Browser.tabs.Tab, url: string) => sameNavigationUrl(tabUrl(tab) ?? '', url);

/** Both tabs, if a deduplicated back's source and target still show their pages in its space with the target in front. */
async function deduplicatedBackHolds(pending: PendingDeduplicatedBack, crossWindow: boolean) {
  const [source, sourceOwnership, target, targetOwnership, targetWindow] = await Promise.all([
    tabById(pending.sourceTabId),
    getTabOwnership(pending.sourceTabId),
    tabById(pending.targetTabId),
    getTabOwnership(pending.targetTabId),
    windowById(pending.targetWindowId),
  ]);
  const holds = source?.windowId === pending.sourceWindowId &&
    tabShows(source, pending.sourceUrl) &&
    sourceOwnership?.spaceId === pending.targetSpaceId &&
    target?.windowId === pending.targetWindowId &&
    tabShows(target, pending.targetUrl) &&
    targetOwnership?.spaceId === pending.targetSpaceId &&
    target.active &&
    (!crossWindow || targetWindow?.focused);
  return holds ? { source, target } : undefined;
}

/** Another tab in the same window and space already showing this page. */
async function sameSpaceTabShowing(
  source: { id: number; incognito: boolean; windowId: number },
  spaceId: string,
  identity: string,
) {
  const windowTabs = (await browser.tabs.query({ windowId: source.windowId }))
    .filter((tab) => tab.id !== undefined && tab.id !== source.id);
  const ownerships = await loadTabOwnerships(windowTabs);
  return findReusableTab(
    windowTabs.filter((tab) => ownerships[tab.id as number]?.spaceId === spaceId),
    identity,
    { incognito: source.incognito, windowId: source.windowId },
    'window',
  );
}

/**
 * Keeps one tab per page in a space and window: a tab that navigates to, or
 * opens, a page its space already shows hands focus to the existing tab and is
 * sent back or closed. Every step re-reads both tabs, so any change the user
 * makes meanwhile wins over the dedupe.
 */
export function createNavigationDedupe(dependencies: NavigationDedupeDependencies) {
  const { generations, winnerPlacement } = dependencies;
  const deduplicating = () => dependencies.deduplication() !== 'none';
  const pendingBacks = new Map<number, PendingDeduplicatedBack>();
  // The page each tab was let keep after the user cancelled its dedupe, until it shows another.
  const kept = new Map<number, string>();

  /** Whether the user chose to keep this tab on this page; showing any other page ends that choice. */
  const keptDuplicate = (tabId: number, identity: string) => {
    const page = kept.get(tabId);
    if (page === identity) return true;
    if (page !== undefined) kept.delete(tabId);
    return false;
  };

  /**
   * Cancels a dedupe: the source tab makes the navigation it was taken back
   * from, or, if it was closed, opens again where it was.
   */
  const cancelDedupe = async (pending: PendingDeduplicatedBack, sourceIndex: number) => {
    const identity = normaliseUrl(pending.sourceUrl);
    if (!identity) throw new Error('That page can no longer be opened.');
    if (pendingBacks.get(pending.sourceTabId) === pending) pendingBacks.delete(pending.sourceTabId);
    const source = await tabById(pending.sourceTabId);
    if (source?.id !== undefined && source.windowId === pending.sourceWindowId) {
      kept.set(source.id, identity);
      await browser.tabs.update(source.id, { active: true, url: pending.sourceUrl });
    } else {
      if (!await windowById(pending.sourceWindowId)) {
        throw new Error('The window that tab was in has closed.');
      }
      const reopened = await browser.tabs.create({
        active: !pending.sourceOpenedInBackground,
        index: sourceIndex,
        url: pending.sourceUrl,
        windowId: pending.sourceWindowId,
      });
      if (reopened.id === undefined) return;
      dependencies.markIntentionalTab(reopened.id);
      kept.set(reopened.id, identity);
      if (pending.sourceOpenedInBackground && pending.sourceOpenerTabId !== undefined) {
        await browser.tabs.update(pending.sourceOpenerTabId, { active: true }).catch(() => undefined);
      }
    }
    if (pending.sourceWindowId !== pending.targetWindowId) {
      await browser.windows.update(pending.sourceWindowId, { focused: true });
    }
  };

  /**
   * Deduping is a best guess the user can cancel (build spec §27 case b); at
   * Max, or for a copy the user opened, it is a prevention they can undo. Once
   * the chance passes, the tab kept takes the closed one's place.
   */
  const offerCancel = (
    pending: PendingDeduplicatedBack,
    sourceIndex: number,
    title?: string,
    place?: DuplicatePlace,
  ) => {
    const max = dependencies.deduplication() === 'max';
    dependencies.messages.offer(pending.targetWindowId, {
      act: () => dependencies.queueMutation(() => cancelDedupe(pending, sourceIndex)),
      ...(title ? { detail: title } : {}),
      kind: max || pending.prevented ? 'undo' : 'opt-out',
      ...(place ? { settle: () => void winnerPlacement.restore(place) } : {}),
      tabId: pending.targetTabId,
      text: max ? DUPLICATE_PREVENTED_TEXT : DEDUPLICATED_TAB_TEXT,
    });
  };

  /** Notes where a tab about to close in favour of `targetTabId` stands; a failure only costs the move. */
  const rememberPlace = (source: Browser.tabs.Tab, targetTabId: number, spaceId: string) =>
    winnerPlacement.remember(source, targetTabId, spaceId).catch(() => undefined);

  const focusTarget = async (
    pending: PendingDeduplicatedBack,
    expectedSourceUrl: string,
    expectedSourceGeneration?: number,
    sourceUrlConfirmed = false,
  ): Promise<boolean> => {
    const readVisibility = async () => {
      const [source, sourceWindow, sourceOwnership, target, targetWindow, targetOwnership] =
        await Promise.all([
          tabById(pending.sourceTabId),
          windowById(pending.sourceWindowId),
          getTabOwnership(pending.sourceTabId),
          tabById(pending.targetTabId),
          windowById(pending.targetWindowId),
          getTabOwnership(pending.targetTabId),
        ]);
      const sourceMatches = Boolean(
        source?.windowId === pending.sourceWindowId &&
        (sourceUrlConfirmed ||
          tabShows(source, expectedSourceUrl)) &&
        sourceOwnership?.spaceId === pending.targetSpaceId &&
        (expectedSourceGeneration === undefined ||
          generations.get(pending.sourceTabId) === expectedSourceGeneration)
      );
      const targetMatches = Boolean(
        target?.id === pending.targetTabId &&
        target.windowId === pending.targetWindowId &&
        tabShows(target, pending.targetUrl) &&
        targetOwnership?.spaceId === pending.targetSpaceId &&
        generations.get(pending.targetTabId) === pending.targetGeneration
      );
      return {
        sourceIsActive: Boolean(sourceMatches && source?.active),
        sourceIsVisible: Boolean(sourceMatches && source?.active && sourceWindow?.focused),
        target,
        targetIsActive: Boolean(targetMatches && target?.active),
        targetIsVisible: Boolean(targetMatches && target?.active && targetWindow?.focused),
        targetMatches,
      };
    };
    const rememberTargetSpace = () => {
      void dependencies.persistWindowActiveSpace(pending.targetWindowId, pending.targetSpaceId)
        .catch(() => undefined);
    };
    const initial = await readVisibility();
    if (!initial.targetMatches) return false;
    const sameWindow = pending.sourceWindowId === pending.targetWindowId;
    if (initial.targetIsActive) {
      rememberTargetSpace();
      return true;
    }
    if (sameWindow) {
      if (!initial.sourceIsActive && !pending.sourceWasActive) return false;
    } else if (!initial.sourceIsVisible || initial.targetIsVisible) return false;
    try {
      const focused = await focusTabInWindow(
        pending.targetTabId,
        pending.targetWindowId,
        pending.sourceWindowId,
        browser,
        async () => {
          const current = await readVisibility();
          return current.targetMatches && (sameWindow
            ? pending.sourceWasActive || current.sourceIsActive || current.targetIsActive
            : current.sourceIsVisible || current.targetIsVisible);
        },
      );
      if (!focused) return false;
      const final = await readVisibility();
      if (!final.targetIsActive || (!sameWindow && !final.targetIsVisible)) return false;
      rememberTargetSpace();
      return true;
    } catch {
      return false;
    }
  };

  /** Closes the source once its back navigation has settled, if nothing has moved on. */
  const closeSourceAfterBack = (tabId: number, pendingBack: PendingDeduplicatedBack) => {
    setTimeout(() => {
      void (async () => {
        const expectedGenerations = [
          [tabId, pendingBack.sourceGeneration],
          [pendingBack.targetTabId, pendingBack.targetGeneration],
        ] as const;
        const isCurrent = () => pendingTabOperationIsCurrent(
          pendingBacks,
          tabId,
          pendingBack,
          generations,
          expectedGenerations,
        );
        if (!isCurrent()) return;
        const held = await deduplicatedBackHolds(
          pendingBack,
          pendingBack.sourceWindowId !== pendingBack.targetWindowId,
        );
        if (!isCurrent() || !held || held.source.openerTabId !== pendingBack.sourceOpenerTabId) return;
        pendingBacks.delete(tabId);
        await browser.tabs.remove(tabId).catch(() => undefined);
      })();
    }, PENDING_BACK_TIMEOUT_MS);
  };

  /** A tab that navigated to a page its space already shows goes back, and the existing tab takes focus. */
  const focusExistingSameSpaceNavigation = async (
    tabId: number,
    url: string,
    generation: number,
    previousUrl?: string,
    newTabNavigation = false,
  ): Promise<boolean> => {
    const identity = normaliseUrl(url);
    if (!deduplicating() || !identity || keptDuplicate(tabId, identity)) return false;
    const [tab, ownership] = await Promise.all([
      tabById(tabId),
      getTabOwnership(tabId),
    ]);
    const priorUrl = previousUrl ?? ownership?.url;
    if (
      !tab ||
      !tab.active ||
      generations.get(tabId) !== generation ||
      normaliseUrl(tabUrl(tab)) !== identity ||
      !ownership ||
      // A link's new tab may only learn its page here, with no page before it.
      (!newTabNavigation && (!priorUrl || sameNavigationUrl(priorUrl, url)))
    ) return false;
    const reusable = await sameSpaceTabShowing(
      { id: tabId, incognito: tab.incognito, windowId: tab.windowId },
      ownership.spaceId,
      identity,
    );
    if (reusable?.id === undefined) return false;
    const [latestSource, latestSourceWindow, latestTarget, latestTargetOwnership] = await Promise.all([
      tabById(tabId),
      windowById(tab.windowId),
      tabById(reusable.id),
      getTabOwnership(reusable.id),
    ]);
    const sameWindow = reusable.windowId === tab.windowId;
    if (
      !latestSource?.active ||
      (!sameWindow && !latestSourceWindow?.focused) ||
      generations.get(tabId) !== generation ||
      normaliseUrl(tabUrl(latestSource)) !== identity ||
      normaliseUrl(tabUrl(latestTarget)) !== identity ||
      latestTargetOwnership?.spaceId !== ownership.spaceId
    ) return false;
    const runtimeTabs = browser.tabs as typeof browser.tabs & {
      goBack?: (tabId: number) => Promise<void>;
    };
    if (!runtimeTabs.goBack) return false;
    const pendingBack: PendingDeduplicatedBack = {
      sourceGeneration: generation,
      sourceOpenerTabId: latestSource.openerTabId,
      sourceWasActive: true,
      sourceWasNewTab: newTabNavigation,
      sourceTabId: tabId,
      sourceUrl: tabUrl(latestSource) ?? url,
      sourceWindowId: latestSource.windowId,
      targetGeneration: generations.get(reusable.id),
      targetSpaceId: ownership.spaceId,
      targetTabId: reusable.id,
      targetUrl: tabUrl(latestTarget) ?? url,
      targetWindowId: reusable.windowId,
      tabUpdates: [],
    };
    if (!await focusTarget(
      pendingBack,
      pendingBack.sourceUrl,
      pendingBack.sourceGeneration,
    )) return false;
    const final = await deduplicatedBackHolds(pendingBack, !sameWindow);
    if (
      !final ||
      generations.get(tabId) !== generation ||
      generations.get(pendingBack.targetTabId) !== pendingBack.targetGeneration
    ) return false;
    if (pendingBack.sourceWasNewTab) {
      const place = await rememberPlace(latestSource, pendingBack.targetTabId, ownership.spaceId);
      try {
        await browser.tabs.remove(tabId);
        offerCancel(pendingBack, latestSource.index, final.target.title, place);
        return true;
      } catch {
        // Fall through to history restoration if the source changed before removal.
      }
    }
    pendingBacks.set(tabId, pendingBack);
    try {
      await runtimeTabs.goBack(tabId);
    } catch {
      if (pendingBacks.get(tabId) !== pendingBack) return true;
      pendingBacks.delete(tabId);
      return focusTarget(
        pendingBack,
        pendingBack.sourceUrl,
        pendingBack.sourceGeneration,
      );
    }
    offerCancel(pendingBack, latestSource.index, final.target.title);
    closeSourceAfterBack(tabId, pendingBack);
    return true;
  };

  /**
   * A new tab opened on a page its space already shows closes, and the
   * existing tab takes focus. A copy the user opened that the deduplication
   * setting `prevented` closes too, even from the background, as if the user
   * had opened it in front.
   */
  const closeNewlyGroupedDuplicate = async (
    tabId: number,
    confirmedNavigation?: { generation: number; url: string },
    activeAtCreation = false,
    prevented = false,
  ): Promise<boolean> => {
    if (!deduplicating()) return false;
    const [source, sourceOwnership] = await Promise.all([
      tabById(tabId),
      getTabOwnership(tabId),
    ]);
    const sourceUrl = tabUrl(source);
    if (!confirmedNavigation && isBlankTabPage(sourceUrl, dependencies.newTabUrl)) return false;
    const identity = normaliseUrl(confirmedNavigation?.url ?? sourceUrl);
    if (
      !source ||
      (!source.active && !activeAtCreation && !prevented) ||
      !sourceOwnership ||
      !identity ||
      keptDuplicate(tabId, identity) ||
      (confirmedNavigation && generations.get(tabId) !== confirmedNavigation.generation)
    ) return false;
    const target = await sameSpaceTabShowing(
      { id: tabId, incognito: source.incognito, windowId: source.windowId },
      sourceOwnership.spaceId,
      identity,
    );
    if (target?.id === undefined) return false;
    return closeInFavourOf(
      tabId,
      source,
      sourceOwnership.spaceId,
      target,
      (url) => normaliseUrl(url) === identity,
      activeAtCreation || prevented,
      confirmedNavigation,
      prevented && !source.active,
      prevented,
    );
  };

  /**
   * A new tab page opened from any other page closes, and the one its space
   * already has in the window takes focus. One opened from a new tab page is
   * the user asking for another, so it is kept.
   */
  const closeRedundantNewTabPage = async (tabId: number, activeAtCreation = false): Promise<boolean> => {
    if (!deduplicating()) return false;
    const isNewTab = (url?: string) => isNewTabPage(url, dependencies.newTabUrl);
    const [source, sourceOwnership] = await Promise.all([
      tabById(tabId),
      getTabOwnership(tabId),
    ]);
    if (
      !source ||
      (!source.active && !activeAtCreation) ||
      !sourceOwnership ||
      !isNewTab(tabUrl(source))
    ) return false;
    const others = (await browser.tabs.query({ windowId: source.windowId }))
      .filter((tab) => tab.id !== undefined && tab.id !== tabId)
      .sort((left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0));
    // The browser stamps the tab it leaves for the new one, so the latest is the one the user was on.
    if (isNewTab(tabUrl(others[0]))) return false;
    const ownerships = await loadTabOwnerships(others);
    const target = others.find((tab) =>
      !tab.pinned &&
      ownerships[tab.id as number]?.spaceId === sourceOwnership.spaceId &&
      isNewTab(tabUrl(tab)));
    if (target?.id === undefined) return false;
    return closeInFavourOf(tabId, source, sourceOwnership.spaceId, target, isNewTab, activeAtCreation);
  };

  /** Closes a new tab once the same-space `target` showing its page is focused instead. */
  const closeInFavourOf = async (
    tabId: number,
    source: Browser.tabs.Tab,
    spaceId: string,
    target: Browser.tabs.Tab,
    showsPage: (url: string | undefined) => boolean,
    activeAtCreation: boolean,
    confirmedNavigation?: { generation: number; url: string },
    openedInBackground = false,
    prevented = false,
  ): Promise<boolean> => {
    const targetTabId = target.id as number;
    const pending: PendingDeduplicatedBack = {
      ...(prevented ? { prevented: true } : {}),
      sourceGeneration: confirmedNavigation?.generation ?? generations.get(tabId) ?? 0,
      ...(openedInBackground ? { sourceOpenedInBackground: true } : {}),
      sourceOpenerTabId: source.openerTabId,
      sourceWasActive: source.active || activeAtCreation,
      sourceWasNewTab: true,
      sourceTabId: tabId,
      sourceUrl: confirmedNavigation?.url ?? tabUrl(source) ?? '',
      sourceWindowId: source.windowId,
      targetGeneration: generations.get(targetTabId),
      targetSpaceId: spaceId,
      targetTabId,
      targetUrl: tabUrl(target) ?? '',
      targetWindowId: target.windowId,
      tabUpdates: [],
    };
    if (!await focusTarget(
      pending,
      pending.sourceUrl,
      confirmedNavigation?.generation,
      Boolean(confirmedNavigation),
    )) return false;
    const [latestSource, latestTarget, latestTargetOwnership] = await Promise.all([
      tabById(tabId),
      tabById(targetTabId),
      getTabOwnership(targetTabId),
    ]);
    if (
      (confirmedNavigation
        ? generations.get(tabId) !== confirmedNavigation.generation
        : !showsPage(tabUrl(latestSource))) ||
      !showsPage(tabUrl(latestTarget)) ||
      latestTargetOwnership?.spaceId !== spaceId ||
      !latestTarget?.active
    ) return false;
    const place = await rememberPlace(latestSource ?? source, targetTabId, spaceId);
    await browser.tabs.remove(tabId);
    offerCancel(pending, source.index, latestTarget.title, place);
    return true;
  };

  return {
    closeNewlyGroupedDuplicate,
    closeRedundantNewTabPage,
    focusExistingSameSpaceNavigation,
    focusTarget,
    /** Forgets a closed tab's kept duplicate. */
    forgetTab(tabId: number) {
      kept.delete(tabId);
    },
    pendingBacks,
  };
}
