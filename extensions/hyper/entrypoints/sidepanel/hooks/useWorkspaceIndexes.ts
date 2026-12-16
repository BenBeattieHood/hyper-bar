import { useMemo } from 'react';
import {
  bookmarkFolderIdsContainingUrls,
  indexTabSpacesByPageIdentity,
  indexTabsByPageIdentity,
  type BookmarkNode,
  type Space,
} from '../../lib/bookmarks';
import { faviconAudioStateForTabs } from '@hyper/ui';
import { indexVisibleSpaceIds } from '../lib/projectionState';
import { spaceColourValue } from '../lib/groupColour';
import { tabUrl } from '../../lib/urlIdentity';
import { useSidebarState } from './useSidebarView';

export function useWorkspaceIndexes({
  audioStateByTabId,
  nodeMap,
  spaces,
  visibleTree,
}: {
  audioStateByTabId: Parameters<typeof faviconAudioStateForTabs>[1];
  nodeMap: ReadonlyMap<string, BookmarkNode>;
  spaces: Space[];
  visibleTree: BookmarkNode[];
}) {
  const favouriteIds = useSidebarState('favouriteIds');
  const remoteSpacePresence = useSidebarState('remoteSpacePresence');
  const tabBackingIds = useSidebarState('tabBackingIds');
  const tabSpaceIds = useSidebarState('tabSpaceIds');
  const tabs = useSidebarState('tabs');
  const tabsByPageIdentity = useMemo(
    () => indexTabsByPageIdentity(tabs),
    [tabs],
  );
  const audioStateByPageIdentity = useMemo(() => new Map(
    [...tabsByPageIdentity.entries()].flatMap(([identity, tabs]) => {
      const state = faviconAudioStateForTabs(tabs, audioStateByTabId);
      return state ? [[identity, state] as const] : [];
    }),
  ), [audioStateByTabId, tabsByPageIdentity]);
  const tabBackingsByTabId = useMemo(
    () => Object.fromEntries(Object.entries(tabBackingIds).flatMap(
      ([tabId, backingId]) => {
        const backing = nodeMap.get(backingId);
        return backing ? [[Number(tabId), backing] as const] : [];
      },
    )),
    [tabBackingIds, nodeMap],
  );
  const spaceIdsByPageIdentity = useMemo(
    () => indexVisibleSpaceIds({ remoteSpacePresence, tabSpaceIds, tabs }, [
      ...visibleTree,
      ...favouriteIds.flatMap((id) => nodeMap.get(id) ?? []),
    ]),
    [favouriteIds, nodeMap, remoteSpacePresence, tabSpaceIds, tabs, visibleTree],
  );
  const localSpaceIdsByPageIdentity = useMemo(
    () => indexTabSpacesByPageIdentity(tabs, tabSpaceIds),
    [tabSpaceIds, tabs],
  );
  const openBookmarkFolderIds = useMemo(() => {
    return bookmarkFolderIdsContainingUrls(
      visibleTree,
      tabs.map(tabUrl),
    );
  }, [tabs, visibleTree]);
  const spaceColours = useMemo(
    () => Object.fromEntries(spaces.map((space) => [space.id, spaceColourValue(space)])),
    [spaces],
  );
  return {
    audioStateByPageIdentity,
    localSpaceIdsByPageIdentity,
    openBookmarkFolderIds,
    spaceColours,
    spaceIdsByPageIdentity,
    tabBackingsByTabId,
    tabsByPageIdentity,
  };
}
