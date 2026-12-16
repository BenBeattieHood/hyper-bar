import { useEffect, useMemo, useRef, useState } from 'react';
import type { BrowserTab } from '../../lib/bookmarks';
import { tabDisplayTitle, tabDisplayUrl } from '../../lib/tabs';
import type { FaviconAudioState } from '@hyper/ui';
import type { NowPlayingMedia, NowPlayingReturnTarget } from '../components/NowPlaying';
import { errorMessage, type Notify } from '../lib/notify';
import { useMediaControls } from './useMediaControls';
import { useSidebarActions, useSidebarState } from './useSidebarView';

export function useNowPlaying({
  activeWindowTab,
  clearSelectedTabsAfter,
  showNotice,
}: {
  activeWindowTab: BrowserTab | undefined;
  clearSelectedTabsAfter<Result>(operation: Promise<Result>): Promise<Result>;
  showNotice: Notify;
}) {
  const { controlRemoteNowPlaying, focusTab, setTabMuted } = useSidebarActions();
  const currentWindowId = useSidebarState('currentWindowId');
  const remoteReturn = useSidebarState('nowPlayingReturn');
  const tabs = useSidebarState('tabs');
  const [mediaReturnTabId, setMediaReturnTabId] = useState<number>();
  const previousActiveTabIdRef = useRef<number | undefined>(undefined);
  const pendingMediaReturnTabIdRef = useRef<number | undefined>(undefined);
  const mediaControls = useMediaControls();
  const { remote } = mediaControls;
  const audioStateByTabId = useMemo(() => Object.fromEntries(
    tabs.flatMap((tab) => {
      if (tab.id === undefined) return [];
      const controlledState = tab.id === mediaControls.controlledTabId
        ? mediaControls.playbackState
        : undefined;
      const audioState: FaviconAudioState | undefined =
        tab.mutedInfo?.muted && (tab.audible || controlledState)
          ? 'paused'
          : controlledState ?? (tab.audible ? 'playing' : undefined);
      return audioState ? [[tab.id, audioState] as const] : [];
    }),
  ), [
    tabs,
    mediaControls.controlledTabId,
    mediaControls.playbackState,
  ]);
  const selectedMediaTab = mediaControls.displayTabs.find(
    (tab) => tab.id !== undefined,
  );
  useEffect(() => {
    const activeTabId = activeWindowTab?.id;
    const mediaTabId = selectedMediaTab?.id;
    if (activeTabId === undefined) return;
    if (activeTabId === mediaTabId) {
      const returnTabId = pendingMediaReturnTabIdRef.current ??
        previousActiveTabIdRef.current;
      pendingMediaReturnTabIdRef.current = undefined;
      if (returnTabId !== undefined && returnTabId !== mediaTabId) {
        setMediaReturnTabId(returnTabId);
      }
    }
    previousActiveTabIdRef.current = activeTabId;
  }, [activeWindowTab?.id, selectedMediaTab?.id]);
  const mediaReturnTab = activeWindowTab?.id === selectedMediaTab?.id
    ? tabs.find((tab) =>
        tab.id === mediaReturnTabId &&
        tab.windowId === currentWindowId)
    : undefined;

  const media: NowPlayingMedia | undefined = selectedMediaTab
    ? {
        favIconUrl: selectedMediaTab.favIconUrl,
        muted: selectedMediaTab.mutedInfo?.muted === true,
        tab: selectedMediaTab,
        title: tabDisplayTitle(selectedMediaTab, 'Playing audio'),
        url: tabDisplayUrl(selectedMediaTab),
      }
    : remote && {
        favIconUrl: remote.favIconUrl,
        muted: remote.muted,
        title: remote.title,
        url: remote.siteUrl ?? '',
      };
  // A return to another window outranks one within this window: it is the
  // tab the user was on when they came here for the music.
  const returnTo: NowPlayingReturnTarget | undefined = !media
    ? undefined
    : remoteReturn
      ? { title: remoteReturn.title }
      : mediaReturnTab && mediaReturnTab.id !== selectedMediaTab?.id
        ? { tab: mediaReturnTab, title: tabDisplayTitle(mediaReturnTab, 'Previous tab') }
        : undefined;

  const focusAudibleTab = async (tab: BrowserTab) => {
    try {
      if (tab.id !== undefined && tab.id === selectedMediaTab?.id) {
        if (activeWindowTab?.id !== undefined && activeWindowTab.id !== tab.id) {
          pendingMediaReturnTabIdRef.current = activeWindowTab.id;
          setMediaReturnTabId(activeWindowTab.id);
        }
      }
      // Activating it moves the window to its space.
      await clearSelectedTabsAfter(focusTab(tab));
    } catch (error) {
      showNotice(errorMessage(error, 'The audio tab could not be focused'));
    }
  };
  /** Goes to what Now Playing's source button shows: the media, or the tab to return to. */
  const openNowPlaying = async () => {
    if (remoteReturn && returnTo && !returnTo.tab) {
      try {
        await controlRemoteNowPlaying({ action: 'return' });
      } catch (error) {
        showNotice(errorMessage(error, 'The previous tab could not be focused'));
      }
      return;
    }
    const tab = returnTo?.tab ?? media?.tab;
    if (tab) {
      await focusAudibleTab(tab);
      return;
    }
    if (!remote) return;
    try {
      await controlRemoteNowPlaying({ action: 'focus' });
    } catch (error) {
      showNotice(errorMessage(error, 'The audio tab could not be focused'));
    }
  };
  const toggleNowPlayingMuted = async () => {
    try {
      if (selectedMediaTab?.id !== undefined) {
        await setTabMuted(selectedMediaTab.id, !selectedMediaTab.mutedInfo?.muted);
      } else if (remote) {
        await controlRemoteNowPlaying({ action: 'setMuted', muted: !remote.muted });
      }
    } catch (error) {
      showNotice(errorMessage(error, 'The audio tab could not be muted'));
    }
  };

  return {
    audioStateByTabId,
    focusAudibleTab,
    mediaControls,
    nowPlaying: {
      open: openNowPlaying,
      toggleMuted: toggleNowPlayingMuted,
      view: media && { media, ...(returnTo ? { returnTo } : {}) },
    },
  };
}
