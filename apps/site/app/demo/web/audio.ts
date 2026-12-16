'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type AudioPlayback = 'loading' | 'paused' | 'playing' | 'unavailable';

/** Where the audio is and how long it runs, in seconds. */
export interface AudioPosition {
  duration: number;
  elapsed: number;
}

/**
 * Follows the `<audio>` element `ref` is given: whether it has loaded, is
 * playing or paused, and where it is, so a page can draw its controls round
 * it and offer it to Hyper's media controls.
 */
export function useAudioPlayer(muted: boolean) {
  const [audio, ref] = useState<HTMLAudioElement | null>(null);
  const [playback, setPlayback] = useState<AudioPlayback>('loading');
  const [position, setPosition] = useState<AudioPosition>({ duration: 0, elapsed: 0 });
  const element = useRef<HTMLAudioElement | null>(null);
  element.current = audio;

  useEffect(() => {
    if (!audio) return;
    const measure = () => setPosition({
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      elapsed: audio.currentTime,
    });
    const ready = () => {
      measure();
      setPlayback(audio.paused ? 'paused' : 'playing');
    };
    const listeners: [string, () => void][] = [
      ['loadedmetadata', ready],
      ['playing', () => setPlayback('playing')],
      ['pause', () => setPlayback('paused')],
      ['ended', () => setPlayback('paused')],
      ['timeupdate', measure],
      ['durationchange', measure],
      ['error', () => setPlayback('unavailable')],
    ];
    for (const [type, listener] of listeners) audio.addEventListener(type, listener);
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) ready();
    return () => {
      for (const [type, listener] of listeners) audio.removeEventListener(type, listener);
    };
  }, [audio]);

  useEffect(() => {
    if (audio) audio.muted = muted;
  }, [audio, muted]);

  /** Where the audio is now, for callers outside React's render: nothing until it has loaded. */
  const now = useCallback((): 'paused' | 'playing' | undefined => {
    const current = element.current;
    if (!current || current.readyState < HTMLMediaElement.HAVE_METADATA || current.error) return undefined;
    return current.paused ? 'paused' : 'playing';
  }, []);

  /** Plays or pauses, and settles with where that left the audio. */
  const control = useCallback(async (state: 'paused' | 'playing') => {
    const current = element.current;
    if (!current) return undefined;
    if (state === 'paused') current.pause();
    // The browser may refuse to play without the visitor's gesture, which leaves the audio paused.
    else await current.play().catch(() => undefined);
    return now();
  }, [now]);

  const restart = useCallback(() => {
    if (element.current) element.current.currentTime = 0;
  }, []);

  return { control, now, playback, position, ref, restart };
}
