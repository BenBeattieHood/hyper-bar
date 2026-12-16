import { useDraggable } from '@dnd-kit/core';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { bookmarkableTabUrl, type BrowserTab } from '../../lib/bookmarks';
import type { MediaPlaybackState } from '../../lib/mediaControl';
import { useItemGesture } from '../lib/itemGesture';
import { Favicon } from '@hyper/ui';

/**
 * The media Now Playing shows: a tab in this window, or another window's,
 * which arrives without its tab and so cannot be dragged.
 */
export interface NowPlayingMedia {
  favIconUrl?: string;
  muted: boolean;
  tab?: BrowserTab;
  title: string;
  /** The page, or for another window's media only its site, for finding an icon. */
  url: string;
}

/** The tab Now Playing's source button goes back to; one in another window comes without its tab. */
export interface NowPlayingReturnTarget {
  tab?: BrowserTab;
  title: string;
}

interface NowPlayingProps {
  media: NowPlayingMedia;
  returnTo?: NowPlayingReturnTarget;
  extensionOrigin: string;
  dropDisabled?: boolean;
  interactionDisabled?: boolean;
  mediaUnavailable?: boolean;
  playbackAccessEnabled: boolean;
  playbackState?: MediaPlaybackState;
  playbackUpdating?: boolean;
  onOpen: () => void;
  onTogglePlayback: () => void;
  onToggleMuted: () => void;
}

const playIconPath = 'M5 3 L5 9 L14 9 L5 3 Z M5 9 L5 15 L14 9 L5 9 Z';
const pauseIconPath = 'M4 3 L4 15 L8 15 L8 3 Z M10 3 L10 15 L14 15 L14 3 Z';

function PlaybackMorphIcon({ state }: { state: MediaPlaybackState }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.svg
      className="now-playing-playback-icon"
      data-playback-icon="true"
      data-playback-state={state}
      viewBox="0 0 18 18"
      aria-hidden="true"
    >
      <motion.path
        initial={false}
        animate={{ d: state === 'playing' ? pauseIconPath : playIconPath }}
        transition={reduceMotion
          ? { duration: 0 }
          : { duration: 0.32, ease: [0.4, 0, 0.2, 1] }}
      />
    </motion.svg>
  );
}

export function NowPlaying({
  media,
  returnTo,
  extensionOrigin,
  dropDisabled,
  interactionDisabled,
  mediaUnavailable,
  playbackAccessEnabled,
  playbackState,
  playbackUpdating,
  onOpen,
  onTogglePlayback,
  onToggleMuted,
}: NowPlayingProps) {
  const gesture = useItemGesture();
  const mediaTitle = media.title;
  const showingReturnTab = returnTo !== undefined;
  const buttonTab = showingReturnTab ? returnTo.tab : media.tab;
  const buttonTitle = showingReturnTab ? returnTo.title : mediaTitle;
  const dragDisabled = dropDisabled || interactionDisabled || buttonTab?.id === undefined;
  const draggable = useDraggable({
    id: `now-playing-tab:${buttonTab?.id ?? 'none'}`,
    disabled: dragDisabled,
    data: buttonTab?.id === undefined ? undefined : {
      kind: 'tab',
      tabId: buttonTab.id,
      title: buttonTitle,
      windowId: buttonTab.windowId,
      index: buttonTab.index,
      bookmarkable: Boolean(bookmarkableTabUrl(buttonTab, extensionOrigin)),
    },
  });

  const showPlaybackControl = playbackAccessEnabled && playbackState !== undefined;
  const showMuteControl = !showPlaybackControl;
  const hasControl = showPlaybackControl || showMuteControl;

  return (
    <section
      className={`now-playing${hasControl ? ' has-control' : ''}${mediaUnavailable ? ' is-unavailable' : ''}${interactionDisabled ? ' is-disabled' : ''}${draggable.isDragging ? ' is-dragging' : ''}`}
      aria-label="Now playing"
      aria-disabled={interactionDisabled || undefined}
      data-tab-id={media.tab?.id}
    >
      <button
        ref={draggable.setNodeRef}
        type="button"
        className="now-playing-source"
        disabled={interactionDisabled}
        onClick={(event) => {
          if (event.button !== 0 || !gesture.isClick(event)) return;
          onOpen();
        }}
        aria-label={showingReturnTab
          ? `Return to previous tab: ${buttonTitle}`
          : `Open audio tab: ${buttonTitle}`}
        title={buttonTitle}
        data-item-drag="true"
        // dnd-kit marks a disabled draggable aria-disabled, but the button still opens the tab.
        {...(dragDisabled ? {} : draggable.attributes)}
        {...draggable.listeners}
        onPointerDownCapture={gesture.onPointerDownCapture}
      >
        <span className="now-playing-source-icon-stage">
          <span
            className={`now-playing-source-icon-cube${showingReturnTab ? ' is-returning' : ''}`}
            data-icon-state={showingReturnTab ? 'return' : 'media'}
          >
            <span className="now-playing-source-icon-face is-media">
              <Favicon
                url={media.url}
                title={mediaTitle}
                sourceUrl={media.favIconUrl}
              />
            </span>
            <span className="now-playing-source-icon-face is-return" aria-hidden="true">
              <ArrowLeft
                className="now-playing-return-icon"
                size={16}
                strokeWidth={2.25}
              />
            </span>
          </span>
        </span>
      </button>
      {showPlaybackControl && (
        <button
          type="button"
          className="now-playing-control"
          disabled={interactionDisabled || playbackUpdating || mediaUnavailable}
          onClick={onTogglePlayback}
          aria-label={playbackState === 'playing'
            ? `Pause ${mediaTitle}`
            : `Play ${mediaTitle}`}
          title={playbackState === 'playing' ? 'Pause' : 'Play'}
        >
          <PlaybackMorphIcon state={playbackState} />
        </button>
      )}
      {showMuteControl && (
        <button
          type="button"
          className="now-playing-control"
          disabled={interactionDisabled || mediaUnavailable}
          onClick={onToggleMuted}
          aria-label={media.muted
            ? `Unmute ${mediaTitle}`
            : `Mute ${mediaTitle}`}
          title={media.muted ? 'Unmute audio tab' : 'Mute audio tab'}
        >
          {media.muted
            ? <VolumeX size={14} aria-hidden="true" />
            : <Volume2 size={14} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
}