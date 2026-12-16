import { useMemo, useRef, useState } from 'react';
import type { MediaPlaybackState } from '../../lib/mediaControl';
import { mediaControlTabs } from '../../lib/mediaState';
import { useSidebarActions, useSidebarState } from './useSidebarView';

/**
 * The background owns media observation and the current target. The sidebar
 * merely chooses how that committed state is presented and submits playback
 * changes as explicit intents. With no media of its own, a window presents
 * another window's Now Playing, which it controls by role.
 */
export function useMediaControls() {
  const { controlRemoteNowPlaying, setTabMediaPlayback } = useSidebarActions();
  const currentWindowId = useSidebarState('currentWindowId');
  const mediaControlAvailable = useSidebarState('mediaControlAvailable');
  const mediaRetainedTabId = useSidebarState('mediaRetainedTabId');
  const mediaTarget = useSidebarState('mediaTarget');
  const remoteNowPlaying = useSidebarState('remoteNowPlaying');
  const tabs = useSidebarState('tabs');
  const [isUpdating, setIsUpdating] = useState(false);
  const displayTabs = useMemo(
    () => mediaControlTabs(tabs, currentWindowId, mediaTarget, mediaRetainedTabId),
    [currentWindowId, mediaRetainedTabId, mediaTarget, tabs],
  );
  const selectedTab = displayTabs.find((tab) => tab.id !== undefined);
  const remote = selectedTab ? undefined : remoteNowPlaying;
  const targetForSelected = mediaTarget && mediaTarget.tabId === selectedTab?.id
    ? mediaTarget
    : undefined;
  const committedPlaybackState = remote ? remote.playbackState : targetForSelected?.state;
  // A retained tab that has fallen silent without a committed paused target is
  // still shown, but dimmed and uncontrollable, until the background recaptures
  // its media or releases the slot.
  const isUnavailable = remote
    ? !remote.audible && committedPlaybackState !== 'paused'
    : selectedTab !== undefined && !selectedTab.audible && committedPlaybackState !== 'paused';
  // Between tracks the player can vanish before the slot is released; the
  // dimmed control keeps the play/pause it had rather than turning into mute.
  const mediaKey = remote ? `remote:${remote.title}` : selectedTab?.id;
  const lastPlaybackRef = useRef<{ key: typeof mediaKey; state: MediaPlaybackState } | undefined>(undefined);
  if (committedPlaybackState) lastPlaybackRef.current = { key: mediaKey, state: committedPlaybackState };
  const lastPlayback = lastPlaybackRef.current;
  const playbackState = committedPlaybackState ??
    (isUnavailable && lastPlayback && lastPlayback.key === mediaKey ? lastPlayback.state : undefined);

  const togglePlayback = async () => {
    if (isUpdating || isUnavailable || !mediaControlAvailable || !playbackState) return;
    const next: MediaPlaybackState = playbackState === 'playing' ? 'paused' : 'playing';
    setIsUpdating(true);
    try {
      if (remote) {
        await controlRemoteNowPlaying({ action: 'setPlayback', state: next });
      } else if (mediaTarget) {
        await setTabMediaPlayback(mediaTarget.tabId, next);
      }
    } finally {
      setIsUpdating(false);
    }
  };

  return {
    controlledTabId: remote ? undefined : mediaTarget?.tabId,
    displayTabs,
    isUnavailable,
    isUpdating,
    playbackAccessEnabled: mediaControlAvailable,
    playbackState,
    remote,
    togglePlayback,
  };
}
