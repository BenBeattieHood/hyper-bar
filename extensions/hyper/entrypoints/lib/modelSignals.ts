import { modelAtom, modelSource, type ModelWriter } from './modelStore';
import type { SearchItem } from './search';
import type { SharedDrag } from './sharedDrag';
import type { TabContentSnapshots } from './tabContent';
import type { NowPlayingReturn, TabMediaStates } from './mediaState';
import type { TimedMessage } from './timedMessages';

/**
 * Sources for what the background knows that a browser query cannot say.
 *
 * Each has one writer, minted for the controller that owns the signal by the
 * composition root; a second mint throws. None of them is the model: a
 * reconciliation reads them once, at the start of its browser read, filters them
 * against the tabs that read finds, and commits the result with the rest of the
 * snapshot. Writing one therefore never changes a committed revision; it only
 * makes the next read necessary (`runtimeSignalsAtom`).
 */

export type TabLoadStatus = 'complete' | 'loading';

export type TabStatuses = ReadonlyMap<number, TabLoadStatus>;

/** Navigation events reach the background before a tab query would report them. */
export const tabStatusesSource = modelSource<TabStatuses>(new Map());

/** Records a tab's load status, or forgets it with `undefined`. */
export function setTabStatus(
  statuses: ModelWriter<TabStatuses>,
  tabId: number,
  status: TabLoadStatus | undefined,
): void {
  const current = statuses.get();
  if (current.get(tabId) === status) return;
  const next = new Map(current);
  if (status === undefined) next.delete(tabId);
  else next.set(tabId, status);
  statuses.set(next);
}

export const bookmarkImportActiveCountSource = modelSource(0);

export const historySearchItemsSource = modelSource<readonly SearchItem[]>([]);

/** The one drag a sidebar has offered to other windows, while it is still offered. */
export const sharedDragSource = modelSource<SharedDrag | null>(null);

export interface TabContentSignals {
  contentSnapshots: TabContentSnapshots;
  /** Advances whenever a tab starts showing something else. */
  contentVersions: Readonly<Record<number, number>>;
}

export const tabContentSignalsSource = modelSource<TabContentSignals>({
  contentSnapshots: {},
  contentVersions: {},
});

export interface MediaSignals {
  mediaNavigationVersions: Readonly<Record<number, number>>;
  /** Where to go back to after switching to another window's Now Playing. */
  mediaReturn: NowPlayingReturn | null;
  mediaRetainedTabIds: Readonly<Record<number, number>>;
  mediaStates: TabMediaStates;
  mediaUnreachableTabIds: readonly number[];
}

export const mediaSignalsSource = modelSource<MediaSignals>({
  mediaNavigationVersions: {},
  mediaReturn: null,
  mediaRetainedTabIds: {},
  mediaStates: {},
  mediaUnreachableTabIds: [],
});

export type TimedMessageSignal = Readonly<Record<number, TimedMessage>>;

/** At most one per window: a newer message replaces the older (build spec §27). */
export const timedMessagesSource = modelSource<TimedMessageSignal>({});

/** Every signal, as one value a reader takes at the start of its read. */
export interface RuntimeSignalValues extends MediaSignals, TabContentSignals {
  bookmarkImportActiveCount: number;
  historySearchItems: readonly SearchItem[];
  sharedDrag: SharedDrag | null;
  statuses: TabStatuses;
  timedMessages: TimedMessageSignal;
}

export const runtimeSignalsAtom = modelAtom((get): RuntimeSignalValues => ({
  bookmarkImportActiveCount: get(bookmarkImportActiveCountSource),
  historySearchItems: get(historySearchItemsSource),
  sharedDrag: get(sharedDragSource),
  statuses: get(tabStatusesSource),
  timedMessages: get(timedMessagesSource),
  ...get(mediaSignalsSource),
  ...get(tabContentSignalsSource),
}));
