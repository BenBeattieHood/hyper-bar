import { browser } from './browser';
import {
  createHyperModel,
  hyperRevisionAtom,
  preferencesAtom,
  type HyperModel,
} from './model';
import { createHyperModelReconciler, type HyperModelReconciler } from './modelReconciler';
import { createBrowserModelSourcesReader } from './modelSources';
import {
  historySearchItemsSource,
  mediaSignalsSource,
  runtimeSignalsAtom,
  sharedDragSource,
  tabContentSignalsSource,
  timedMessagesSource,
} from './modelSignals';
import { createMediaController, type MediaController } from './mediaController';
import { createMediaAccessOffers } from './mediaAccessOffers';
import { isMediaPlaybackChangedMessage } from './mediaControl';
import {
  createInPageSidebarController,
  type InPageSidebarController,
} from './inPageSidebarController';
import { createTabContentController, type TabContentController } from './tabContentController';
import { createTabFrameTokens, type TabFrameTokens } from './tabFrameTokens';
import { createSearchController, type SearchController } from './searchController';
import { createTabOwnershipWriter, getTabOwnership, type TabOwnership } from './tabOwnership';
import { createWindowActiveSpaceWriter } from './windowState';
import { createDuplicateController, type DuplicateController } from './duplicateController';
import { createSharedDragController, type SharedDragController } from './sharedDrag';
import { saveHyperPreferences, type TabBackingLocation } from './bookmarkStorage';
import { createDedupeWinnerPlacement, type DedupeWinnerPlacement } from './dedupeWinnerPlacement';
import type { DeduplicationLevel } from './preferences';
import {
  createTabBookmarkLinkController,
  inferredLinkInputsAtom,
  type TabBookmarkLinkController,
} from './tabBookmarkLinkController';
import { renameTabDocumentTitle } from './tabDocumentTitle';
import { createTabTitlePresenter, tabTitleInputsAtom } from './tabTitlePresenter';
import { createTimedMessages, type TimedMessages } from './timedMessages';

interface BackgroundModelRuntimeDependencies {
  queueMutation<Result>(operation: () => Promise<Result>): Promise<Result>;
  tabBackingLocations: ReadonlyMap<number, Pick<TabBackingLocation, 'backingId'>>;
}

export interface BackgroundModelRuntime {
  /** The deduplication setting, read as each tab is considered, and where a dedupe leaves the kept tab. */
  dedupe: { deduplication(): DeduplicationLevel; winnerPlacement: DedupeWinnerPlacement };
  duplicateController: DuplicateController;
  inPageSidebar: InPageSidebarController;
  mediaController: MediaController;
  /** The model, for the worker to mint its own signals' writers and hand narrower views on. */
  model: HyperModel;
  /** Resolves once the model has been observed, so no view is shown the empty seed model. */
  modelRead: Promise<void>;
  /** The tokens that admit the page Search frames Hyper's content script places. */
  pageSearchTokens: TabFrameTokens;
  persistTabOwnership: (tabId: number, ownership: TabOwnership) => Promise<void>;
  persistWindowActiveSpace: (windowId: number, spaceId: string) => Promise<void>;
  reconciler: HyperModelReconciler;
  searchController: SearchController;
  sharedDrag: SharedDragController;
  tabBookmarkLinks: TabBookmarkLinkController;
  tabContentController: TabContentController;
  timedMessages: TimedMessages;
}

/**
 * Holds the circular controller/reconciler relationship outside the worker
 * entrypoint. Controllers publish what they know into signal sources
 * (`modelSignals.ts`) through the one writer minted for each here; a signal
 * write only schedules a read, and reconciliation is still the sole route into
 * the committed root snapshot. Controllers otherwise get a `ModelReader`, so
 * none of them can write the model.
 */
export function createBackgroundModelRuntime(
  dependencies: BackgroundModelRuntimeDependencies,
): BackgroundModelRuntime {
  const model = createHyperModel();
  let reconciler: HyperModelReconciler;
  const { queueMutation } = dependencies;
  const reconcile = () => reconciler.scheduleReconciliation();
  const tabContentController = createTabContentController({
    content: model.writer(tabContentSignalsSource),
    model,
    reconcile,
  });
  const mediaController = createMediaController({
    media: model.writer(mediaSignalsSource),
    model,
    queueMutation,
    reconcile,
  });
  const searchController = createSearchController({
    historyItems: model.writer(historySearchItemsSource),
    model,
    reconcile,
  });
  const timedMessages = createTimedMessages({
    durationMs: () => model.read(preferencesAtom).timedMessageSeconds * 1_000,
    signal: model.writer(timedMessagesSource),
  });
  const deduplication = () => model.read(preferencesAtom).deduplication;
  const dedupeWinners = createDedupeWinnerPlacement({
    queueMutation,
    tabBackingLocations: dependencies.tabBackingLocations,
  });
  const duplicateController = createDuplicateController({
    deduplication,
    getTabOwnership,
    messages: timedMessages,
    queueMutation,
    winnerPlacement: dedupeWinners,
  });
  const tabBookmarkLinks = createTabBookmarkLinkController({
    messages: timedMessages,
    model,
    queueMutation,
  });
  const sharedDrag = createSharedDragController({ model, offered: model.writer(sharedDragSource) });
  reconciler = createHyperModelReconciler(
    model,
    createBrowserModelSourcesReader(() => ({
      ...model.read(runtimeSignalsAtom),
      mediaControlAvailable: mediaController.mediaControlAvailable(),
    })),
  );
  const reconcileAfterPersistence = () => void reconcile().catch(() => undefined);
  const persistTabOwnership = createTabOwnershipWriter(reconcileAfterPersistence);
  const persistWindowActiveSpace = createWindowActiveSpaceWriter(
    reconcileAfterPersistence,
  );
  const modelRead = new Promise<void>((resolve) => {
    const unsubscribe = model.react(hyperRevisionAtom, () => {
      unsubscribe();
      resolve();
    });
  });
  // A changed signal is evidence the model is stale, like a browser event. The
  // first read takes every signal written before it, so nothing waits on it.
  void modelRead.then(() => model.react(runtimeSignalsAtom, () => void reconcile().catch((error) => {
    console.error('Unable to reconcile the Hyper model after a signal changed.', error);
  })));
  const inPageSidebar = createInPageSidebarController({
    enabled: () => model.read(preferencesAtom).inPageSidebar,
    modelRead,
    saveWidth: (inPageSidebarWidth) => saveHyperPreferences({ inPageSidebarWidth }),
    width: () => model.read(preferencesAtom).inPageSidebarWidth,
  });
  model.react(preferencesAtom, () => inPageSidebar.refresh());
  // Any website can frame page Search's URL, so the port admits only a frame carrying the token issued with its overlay.
  const pageSearchTokens = createTabFrameTokens('hyperPageSearchTokens');
  const tabTitles = createTabTitlePresenter({ setDocumentTitle: renameTabDocumentTitle });
  model.react(inferredLinkInputsAtom, (inputs) => tabBookmarkLinks.recordInferredLinks(inputs));
  model.react(tabTitleInputsAtom, (inputs) => tabTitles.present(inputs));
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const inPageSidebarState = inPageSidebar.handleMessage(message, sender);
    if (inPageSidebarState) return inPageSidebarState;
    if (!isMediaPlaybackChangedMessage(message)) return;
    const tabId = sender.tab?.id;
    if (tabId === undefined || sender.tab?.incognito) return;
    return mediaController.handlePlaybackChanged(tabId).catch(() => undefined);
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    void mediaController.handleTabUpdated(tabId, changeInfo, tab).catch((error) => {
      console.error('Unable to update media controls.', error);
    });
  });
  const recheckMediaAccess = () => {
    void mediaController.handlePermissionsChanged().catch((error) => {
      console.error('Unable to recheck media access.', error);
    });
  };
  browser.permissions?.onAdded?.addListener(recheckMediaAccess);
  browser.permissions?.onRemoved?.addListener(recheckMediaAccess);
  createMediaAccessOffers({ media: mediaController, messages: timedMessages, model });
  const forgetTab = (tabId: number) => {
    mediaController.removeTab(tabId);
    duplicateController.removeTab(tabId);
    inPageSidebar.removeTab(tabId);
    pageSearchTokens.removeTab(tabId);
    tabBookmarkLinks.removeTab(tabId);
    tabTitles.removeTab(tabId);
    timedMessages.removeTab(tabId);
  };
  browser.tabs.onRemoved.addListener(forgetTab);
  // A tab the browser replaces, as discarding does, carries on under the new ID with none of the old one's state.
  browser.tabs.onReplaced.addListener((_addedTabId, removedTabId) => forgetTab(removedTabId));
  return {
    dedupe: { deduplication, winnerPlacement: dedupeWinners },
    duplicateController,
    inPageSidebar,
    mediaController,
    model,
    modelRead,
    pageSearchTokens,
    persistTabOwnership,
    persistWindowActiveSpace,
    reconciler,
    searchController,
    sharedDrag,
    tabBookmarkLinks,
    tabContentController,
    timedMessages,
  };
}