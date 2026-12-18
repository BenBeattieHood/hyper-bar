import { useEffect, useRef } from 'react';
import {
  EllipsisVertical,
  Menu,
  Music2,
  Pause,
  Play,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DemoPageMedia } from 'hyper-sidebar/demo';
import type { SiteProps } from '../types';
import { useAudioPlayer, type AudioPlayback } from '../audio';
import './YouTubeMusic.css';

/** The current demo track; keep its display labels alongside its audio source. */
const SONG = {
  artist: 'Hyper',
  src: '/media/demo-track.mp3',
  title: 'Hold me like this',
};

const CURRENT_YEAR = new Date().getFullYear();
const WAVE_WIDTH = 1200;
const WAVE_HEIGHT = 500;

/** Draw a smooth, changing sine-like line in a single SVG path. */
function waveformPath(phase: number): string {
  const points: { x: number; y: number }[] = [];
  for (let x = -24; x <= WAVE_WIDTH + 24; x += 24) {
    const progress = (x + 24) / (WAVE_WIDTH + 48);
    const amplitude = 205 * (1 - 0.55 * progress);
    const y = WAVE_HEIGHT / 2 + Math.sin((x / 650) * Math.PI * 2 + phase) * amplitude;
    points.push({ x, y });
  }

  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[Math.max(0, index - 1)]!;
    const start = points[index]!;
    const end = points[index + 1]!;
    const next = points[Math.min(points.length - 1, index + 2)]!;
    const firstControlX = start.x + (end.x - previous.x) / 6;
    const firstControlY = start.y + (end.y - previous.y) / 6;
    const secondControlX = end.x - (next.x - start.x) / 6;
    const secondControlY = end.y - (next.y - start.y) / 6;
    path += ` C ${firstControlX} ${firstControlY}, ${secondControlX} ${secondControlY}, ${end.x} ${end.y}`;
  }
  return path;
}

/** A red Bézier waveform that moves only while the music is playing. */
function Waveform({ playing }: { playing: boolean }) {
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    let frame = 0;
    let started: number | undefined;
    const draw = (timestamp: number) => {
      started ??= timestamp;
      path.current?.setAttribute('d', waveformPath(((timestamp - started) / 1000) * 1.15 - 0.58));
      frame = requestAnimationFrame(draw);
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (playing && !reducedMotion) frame = requestAnimationFrame(draw);
    else path.current?.setAttribute('d', waveformPath(-0.58));
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return (
    <svg className={`site-ytm-wave${playing ? ' is-playing' : ''}`} viewBox={`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <path ref={path} d={waveformPath(-0.58)} />
    </svg>
  );
}

/** YouTube Music's now-playing view, wired to the demo audio and Hyper media controls. */
export default function YouTubeMusic({ media, tab, user }: SiteProps) {
  const muted = Boolean(tab.mutedInfo?.muted);
  const player = useAudioPlayer(muted);
  const { control, now, playback, position, restart } = player;
  const playing = playback === 'playing';
  const state: AudioPlayback | undefined = playback === 'paused' || playback === 'playing' ? playback : undefined;
  const connection = useRef<Promise<DemoPageMedia> | undefined>(undefined);
  const loaded = state !== undefined;
  const toggle = () => void control(playing ? 'paused' : 'playing');
  const trackCredit = `${SONG.artist} · ${CURRENT_YEAR}`;

  // Once the audio is ready, offer it to Hyper's media controls as a page player.
  useEffect(() => {
    if (!loaded) return;
    const opened = media({ setPlayback: control, state: now });
    connection.current = opened;
    return () => {
      connection.current = undefined;
      void opened.then((connected) => connected.dispose(), () => undefined);
    };
  }, [control, loaded, media, now]);

  // Report playback changes to Hyper just as the real page's media events would.
  useEffect(() => {
    if (!state) return;
    void connection.current?.then((connected) => connected.changed(state), () => undefined);
    if (Boolean(tab.audible) !== (state === 'playing')) void user.setAudible(tab.id, state === 'playing');
  }, [state, tab.audible, tab.id, user]);

  const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  return (
    <div className="site-ytm">
      <audio ref={player.ref} src={SONG.src} preload="auto" />
      <header className="site-ytm-top">
        <button type="button" className="site-ytm-menu" aria-label="Menu"><Menu size={20} /></button>
        <a className="site-ytm-wordmark" href="https://music.youtube.com/" aria-label="YouTube Music">
          <span className="site-ytm-logo"><Music2 size={13} fill="currentColor" /></span>
          <span>Music</span>
        </a>
        <form className="site-ytm-search" action="https://music.youtube.com/search" role="search">
          <Search size={16} aria-hidden="true" />
          <input name="q" placeholder="Search songs, albums, artists, podcasts" aria-label="Search songs, albums, artists, podcasts" autoComplete="off" />
        </form>
      </header>

      <main className="site-ytm-stage" aria-label="Now playing visualization">
        <Waveform playing={playing} />
      </main>

      <footer className="site-ytm-player" aria-label="Player">
        <div className="site-ytm-now">
          <img className="site-ytm-now-art" src="/hyper-mark.svg" alt="Hyper" />
          <span className="site-ytm-now-text">
            <strong>{SONG.title}</strong>
            <span>{trackCredit}</span>
          </span>
        </div>
        <div className="site-ytm-controls">
          <button type="button" aria-label="Shuffle" disabled><Shuffle size={18} /></button>
          <button type="button" aria-label="Previous" disabled={!loaded} onClick={restart}><SkipBack size={18} fill="currentColor" /></button>
          <button type="button" className="site-ytm-play" aria-label={playing ? 'Pause' : 'Play'} disabled={!loaded} onClick={toggle}>
            {playing ? <Pause size={20} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} />}
          </button>
          <button type="button" aria-label="Next" disabled={!loaded} onClick={restart}><SkipForward size={18} fill="currentColor" /></button>
          <button type="button" aria-label="Repeat" disabled><Repeat size={18} /></button>
        </div>
        <div className="site-ytm-tools">
          <span className="site-ytm-time">{clock(position.elapsed)} / {clock(position.duration)}</span>
          <button type="button" aria-label="Like"><ThumbsUp size={17} /></button>
          <button type="button" aria-label="Dislike"><ThumbsDown size={17} /></button>
          <button type="button" aria-label={muted ? 'Muted' : 'Volume'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <button type="button" aria-label="More options"><EllipsisVertical size={18} /></button>
        </div>
      </footer>
    </div>
  );
}
