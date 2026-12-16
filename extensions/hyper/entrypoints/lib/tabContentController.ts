import { createCoalescedAsyncRunner } from './async';
import { browserTabsAtom, runtimeMetadataAtom, type BrowserObservation, type RuntimeMetadata } from './model';
import type { TabContentSignals } from './modelSignals';
import { identityModelAtom, type ModelReader, type ModelWriter } from './modelStore';
import { tabContentRefreshIds, type TabContentSnapshots } from './tabContent';
import { captureTabContents } from './tabContentCapture';

interface CaptureInputs {
  pageTextSearch: boolean;
  tabContentVersions: RuntimeMetadata['tabContentVersions'];
  tabs: BrowserObservation['tabs'];
}

/** What capturing page text reads from the model, and so what it runs on. */
const captureInputsAtom = identityModelAtom((get): CaptureInputs => {
  const { preferences, tabContentVersions } = get(runtimeMetadataAtom);
  return {
    pageTextSearch: preferences.pageTextSearch,
    tabContentVersions,
    tabs: get(browserTabsAtom),
  };
});

export interface TabContentControllerDependencies {
  /** The page-text signal this controller alone writes. */
  content: ModelWriter<TabContentSignals>;
  model: ModelReader;
  reconcile(): Promise<unknown>;
}

export interface TabContentController {
  markNavigation(tabId: number): void;
  removeTab(tabId: number): void;
  refresh(): Promise<void>;
}

/**
 * Holds discardable page-text cache data beside the background model while the
 * `pageTextSearch` preference is on. A fresh reconciliation filters every entry
 * against the current tab URL and navigation version before it can enter a projection.
 */
export function createTabContentController(
  dependencies: TabContentControllerDependencies,
): TabContentController {
  const { content, model } = dependencies;
  const signals = () => content.get();
  const setSnapshots = (contentSnapshots: TabContentSnapshots) =>
    content.set({ ...signals(), contentSnapshots });
  // A tab is asked once per navigation version and load status, so a capture sent
  // before the new page's script was listening is retried once the page loads.
  const attemptedCaptures = new Map<number, string>();

  const clearSnapshots = () => {
    setSnapshots({});
    attemptedCaptures.clear();
  };

  const refresh = createCoalescedAsyncRunner(async () => {
    const { pageTextSearch, tabContentVersions, tabs } = model.read(captureInputsAtom);
    if (!pageTextSearch) {
      if (Object.keys(signals().contentSnapshots).length > 0 || attemptedCaptures.size > 0) {
        clearSnapshots();
        await dependencies.reconcile();
      }
      return;
    }
    const attemptKeys = new Map(tabs.flatMap((tab) => tab.id === undefined
      ? []
      : [[tab.id, `${tabContentVersions[tab.id] ?? 0}:${tab.status ?? ''}`] as const]));
    const refreshIds = tabContentRefreshIds(
      tabs,
      tabContentVersions,
      signals().contentSnapshots,
    ).filter((tabId) => attemptedCaptures.get(tabId) !== attemptKeys.get(tabId));
    if (refreshIds.length === 0) return;

    for (const tabId of refreshIds) attemptedCaptures.set(tabId, attemptKeys.get(tabId) ?? '');
    const nextSnapshots = await captureTabContents(
      tabs,
      tabContentVersions,
      new Set(refreshIds),
    );
    if (Object.keys(nextSnapshots).length === 0) return;
    setSnapshots({ ...signals().contentSnapshots, ...nextSnapshots });
    await dependencies.reconcile();
  });

  model.react(captureInputsAtom, () => {
    void refresh().catch((error) => {
      console.error('Unable to refresh page-content search.', error);
    });
  });

  const forgetTab = (tabId: number) => {
    if (tabId in signals().contentSnapshots) {
      const nextSnapshots = { ...signals().contentSnapshots };
      delete nextSnapshots[tabId];
      setSnapshots(nextSnapshots);
    }
    attemptedCaptures.delete(tabId);
  };

  return {
    markNavigation(tabId) {
      const { contentVersions } = signals();
      content.set({
        ...signals(),
        contentVersions: { ...contentVersions, [tabId]: (contentVersions[tabId] ?? 0) + 1 },
      });
      forgetTab(tabId);
    },
    removeTab(tabId) {
      forgetTab(tabId);
      if (!(tabId in signals().contentVersions)) return;
      const contentVersions = { ...signals().contentVersions };
      delete contentVersions[tabId];
      content.set({ ...signals(), contentVersions });
    },
    refresh,
  };
}
