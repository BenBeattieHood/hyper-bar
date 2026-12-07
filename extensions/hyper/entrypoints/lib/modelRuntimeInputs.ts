import { atom } from 'jotai/vanilla';
import type { SearchItem } from './search';
import type { SharedDrag } from './sharedDrag';
import type { TabContentSnapshots } from './tabContent';
import type { TabMediaStates } from './mediaState';
import type { TimedMessage } from './timedMessages';
import type { RuntimeSignals } from './modelSources';

/** Background-controller inputs. These atoms are written by their owning controller, never derived. */
export const bookmarkImportActiveCountAtom = atom(0);
export const tabStatusesAtom = atom<RuntimeSignals['statuses']>(new Map());
export const mediaControlAvailableAtom = atom(false);
export const mediaNavigationVersionsAtom = atom<Readonly<Record<number, number>>>({});
export const mediaRetainedTabIdsAtom = atom<Readonly<Record<number, number>>>({});
export const mediaStatesAtom = atom<TabMediaStates>({});
export const mediaUnreachableTabIdsAtom = atom<readonly number[]>([]);
export const historySearchItemsAtom = atom<readonly SearchItem[]>([]);
export const sharedDragAtom = atom<SharedDrag | null>(null);
export const contentSnapshotsAtom = atom<TabContentSnapshots>({});
export const contentVersionsAtom = atom<Readonly<Record<number, number>>>({});
export const timedMessagesAtom = atom<Readonly<Record<number, TimedMessage>>>({});

export const runtimeSignalsAtom = atom<RuntimeSignals>((get) => ({
  bookmarkImportActiveCount: get(bookmarkImportActiveCountAtom),
  contentSnapshots: get(contentSnapshotsAtom),
  contentVersions: get(contentVersionsAtom),
  historySearchItems: get(historySearchItemsAtom),
  mediaControlAvailable: get(mediaControlAvailableAtom),
  mediaNavigationVersions: get(mediaNavigationVersionsAtom),
  mediaRetainedTabIds: get(mediaRetainedTabIdsAtom),
  mediaStates: get(mediaStatesAtom),
  mediaUnreachableTabIds: get(mediaUnreachableTabIdsAtom),
  sharedDrag: get(sharedDragAtom),
  statuses: get(tabStatusesAtom),
  timedMessages: get(timedMessagesAtom),
}));
