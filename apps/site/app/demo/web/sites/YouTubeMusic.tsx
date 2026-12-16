import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Cast,
  ChevronLeft,
  ChevronRight,
  EllipsisVertical,
  Menu,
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
import { Art, Avatar, hueFor } from '../shared';
import type { SiteProps } from '../types';
import { useAudioPlayer, type AudioPlayback } from '../audio';
import './YouTubeMusic.css';

/** The song the page's player holds; replace the file and its labels together. */
const SONG = {
  artist: 'Hyper',
  src: '/media/demo-track.mp3',
  title: 'Demo Track',
};

interface Track {
  title: string;
  artist: string;
  album: string;
  plays: string;
}

interface Card {
  title: string;
  subtitle: string;
  /** Artist cards are round, as the real app draws them. */
  round?: boolean;
}

const QUICK_PICKS: Track[] = [
  { title: 'Paper Lanterns', artist: 'Mira Okafor', album: 'Harbour Nights', plays: '2.4M plays' },
  { title: 'Slow Tide', artist: 'The Lindens', album: 'Low Water', plays: '815K plays' },
  { title: 'Northbound', artist: 'Ezra Vale', album: 'Northbound', plays: '1.1M plays' },
  { title: 'Glasshouse', artist: 'Juniper Hale', album: 'Greenhouse Effect', plays: '3.7M plays' },
  { title: 'Copper Sky', artist: 'Tomas Reyes', album: 'Dust & Daylight', plays: '640K plays' },
  { title: 'Late Bloom', artist: 'Ana Petrova', album: 'Late Bloom', plays: '1.9M plays' },
  { title: 'Neon Orchard', artist: 'Kofi & the Daylights', album: 'Fruit of the Night', plays: '402K plays' },
  { title: 'Little Wildfire', artist: 'Sana Iqbal', album: 'Kindling', plays: '5.2M plays' },
  { title: 'Satellite Hearts', artist: 'Low Meridian', album: 'Orbits', plays: '973K plays' },
  { title: 'Golden Hour Bus', artist: 'Priya Raman', album: 'Commuter Songs', plays: '1.3M plays' },
  { title: 'Saltwater Letters', artist: 'Nell Ashby', album: 'Coastline', plays: '588K plays' },
];

const LISTEN_AGAIN: Card[] = [
  { title: 'Harbour Nights', subtitle: 'Album - Mira Okafor' },
  { title: 'Juniper Hale', subtitle: 'Artist - 1.4M subscribers', round: true },
  { title: 'Sunday Slow Down', subtitle: 'Playlist - 54 songs' },
  { title: 'Kindling', subtitle: 'Album - Sana Iqbal' },
  { title: 'Orbits', subtitle: 'EP - Low Meridian' },
  { title: 'Ezra Vale', subtitle: 'Artist - 312K subscribers', round: true },
  { title: 'Dust & Daylight', subtitle: 'Album - Tomas Reyes' },
  { title: 'Kitchen Disco', subtitle: 'Playlist - 38 songs' },
];

const MIXED_FOR_YOU: Card[] = [
  { title: 'My Supermix', subtitle: 'Mira Okafor, The Lindens, Sana Iqbal and more' },
  { title: 'My Mix 1', subtitle: 'Juniper Hale, Ezra Vale, Nell Ashby and more' },
  { title: 'My Mix 2', subtitle: 'Kofi & the Daylights, Priya Raman and more' },
  { title: 'Discover Mix', subtitle: 'New music picked for you, updated every Wednesday' },
  { title: 'New Release Mix', subtitle: 'Fresh releases from artists you listen to' },
  { title: 'Chill Mix', subtitle: 'Low Meridian, Harbour Lights, Ana Petrova and more' },
  { title: 'Focus Mix', subtitle: 'Calm instrumentals and gentle beats' },
];

const MOODS = ['Relax', 'Energise', 'Feel good', 'Workout', 'Focus', 'Commute', 'Party', 'Sleep'];

const HOME_URL = 'https://music.youtube.com/';

/** "3:41" for 221 seconds. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Where the player is, as Hyper's media controls see it: nothing to control until it has loaded. */
const mediaState = (playback: AudioPlayback) =>
  playback === 'paused' || playback === 'playing' ? playback : undefined;

/** Three bars that bounce while the current song plays and rest while it is paused. */
function Equaliser({ playing }: { playing: boolean }) {
  return (
    <span className={`site-ytm-eq${playing ? ' is-playing' : ''}`} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

interface ShelfProps {
  cards: Card[];
  heading: string;
  /** The small line above the heading, drawn with the listener's avatar. */
  overline?: string;
}

/** A titled, sideways-scrolling row of album, artist or playlist cards. */
function Shelf({ cards, heading, overline }: ShelfProps) {
  return (
    <section className="site-ytm-shelf">
      <header className="site-ytm-shelf-head">
        {overline && <Avatar name={overline} size={36} />}
        <div className="site-ytm-shelf-title">
          {overline && <span className="site-ytm-overline">{overline}</span>}
          <h2>{heading}</h2>
        </div>
        <span className="site-ytm-more">More</span>
        <span className="site-ytm-arrow" aria-hidden="true"><ChevronLeft size={20} /></span>
        <span className="site-ytm-arrow" aria-hidden="true"><ChevronRight size={20} /></span>
      </header>
      <div className="site-ytm-cards">
        {cards.map((card) => (
          <div key={card.title} className={`site-ytm-card${card.round ? ' is-round' : ''}`}>
            <Art className="site-ytm-card-art" seed={`ytm-${card.title}`} radius={card.round ? 999 : 4} />
            <strong>{card.title}</strong>
            <span>{card.subtitle}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * YouTube Music's dark home, with an audio player for one real song.
 * The page offers that player to Hyper, so Now Playing shows it paused from
 * the start, and plays and pauses it in step with the page's own controls.
 */
export default function YouTubeMusic({ media, page, tab, user }: SiteProps) {
  const muted = Boolean(tab.mutedInfo?.muted);
  const player = useAudioPlayer(muted);
  const { control, now, playback, position, restart } = player;
  const playing = playback === 'playing';
  const state = mediaState(playback);
  const connection = useRef<Promise<DemoPageMedia> | undefined>(undefined);
  const [mood, setMood] = useState<string>();
  const query = page.url.pathname === '/search' ? page.url.searchParams.get('q')?.trim() ?? '' : '';
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const picks = words.length === 0 ? QUICK_PICKS : QUICK_PICKS.filter((pick) => {
    const text = `${pick.title} ${pick.artist} ${pick.album}`.toLowerCase();
    return words.some((word) => text.includes(word));
  });
  const loaded = state !== undefined;

  // Once the player has loaded, the page's content script finds it, as Hyper's would a real page's media.
  useEffect(() => {
    if (!loaded) return;
    const opened = media({
      setPlayback: control,
      state: now,
    });
    connection.current = opened;
    return () => {
      connection.current = undefined;
      void opened.then((opened) => opened.dispose(), () => undefined);
    };
  }, [control, loaded, media, now]);

  // Each play and pause reaches Hyper as the page's media events and its tab's sound would.
  useEffect(() => {
    if (!state) return;
    void connection.current?.then((opened) => opened.changed(state), () => undefined);
    if (Boolean(tab.audible) !== (state === 'playing')) void user.setAudible(tab.id, state === 'playing');
    // Only a change of state is reported; the tab is read, not followed, so a change of its sound does not repeat it.
  }, [state]);

  const toggle = () => void control(playing ? 'paused' : 'playing');

  return (
    <div className="site-ytm" style={{ '--site-ytm-hue': hueFor(`ytm-${SONG.title}`) } as CSSProperties}>
      <audio ref={player.ref} src={SONG.src} preload="auto" />
      <header className="site-ytm-top">
        <span className="site-ytm-icon-button" aria-hidden="true"><Menu size={24} /></span>
        <a className="site-ytm-wordmark" href={HOME_URL}>YouTube Music</a>
        <nav className="site-ytm-nav" aria-label="Main">
          <a href={HOME_URL} className={query ? undefined : 'is-selected'}>Home</a>
          <span>Explore</span>
          <span>Library</span>
        </nav>
        <form className="site-ytm-search" action="https://music.youtube.com/search" role="search">
          <Search size={20} aria-hidden="true" />
          <input name="q" defaultValue={query} placeholder="Search songs, albums, artists, podcasts" aria-label="Search" autoComplete="off" />
        </form>
        <span className="site-ytm-icon-button" aria-hidden="true"><Cast size={22} /></span>
        <Avatar name="Sam Reid" size={28} />
      </header>

      <main className="site-ytm-main">
        {query ? (
          <h1 className="site-ytm-results">
            {picks.length ? <>Results for &ldquo;{query}&rdquo;</> : <>No results for &ldquo;{query}&rdquo;</>}
          </h1>
        ) : (
          <div className="site-ytm-chips" role="group" aria-label="Moods">
            {MOODS.map((name) => (
              <button key={name} type="button" className={mood === name ? 'is-selected' : undefined} onClick={() => setMood(mood === name ? undefined : name)}>
                {name}
              </button>
            ))}
          </div>
        )}

        <section className="site-ytm-hero" aria-label="Now playing">
          <Art className="site-ytm-hero-art" seed={`ytm-${SONG.title}`} radius={8} />
          <div className="site-ytm-hero-text">
            <span className="site-ytm-overline">{playing ? 'Now playing' : 'Pick up where you left off'}</span>
            <h2>{SONG.title}</h2>
            <span className="site-ytm-hero-by">{SONG.artist}</span>
            <button type="button" className="site-ytm-hero-play" disabled={!loaded} onClick={toggle}>
              {playing ? <Pause size={20} fill="currentColor" strokeWidth={0} /> : <Play size={20} fill="currentColor" strokeWidth={0} />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
        </section>

        {!query && <Shelf overline="Sam Reid" heading="Listen again" cards={LISTEN_AGAIN} />}

        <section className="site-ytm-shelf">
          <header className="site-ytm-shelf-head">
            <div className="site-ytm-shelf-title">
              <span className="site-ytm-overline">{query ? 'Songs' : 'Start radio from a song'}</span>
              <h2>{query ? 'Top results' : 'Quick picks'}</h2>
            </div>
            <span className="site-ytm-more">Play all</span>
          </header>
          <ol className="site-ytm-picks">
            <li>
              <button type="button" className="site-ytm-row is-current" disabled={!loaded} onClick={toggle}>
                <Art className="site-ytm-row-art" seed={`ytm-${SONG.title}`} radius={2}>
                  <Equaliser playing={playing} />
                </Art>
                <span className="site-ytm-row-text">
                  <strong>{SONG.title}</strong>
                  <span>{SONG.artist}</span>
                </span>
                <span className="site-ytm-row-menu" aria-hidden="true"><EllipsisVertical size={20} /></span>
              </button>
            </li>
            {picks.map((pick) => (
              <li key={pick.title}>
                <div className="site-ytm-row">
                  <Art className="site-ytm-row-art" seed={`ytm-${pick.album}`} radius={2} />
                  <span className="site-ytm-row-text">
                    <strong>{pick.title}</strong>
                    <span>{pick.artist} &middot; {pick.plays}</span>
                  </span>
                  <span className="site-ytm-row-menu" aria-hidden="true"><EllipsisVertical size={20} /></span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {!query && <Shelf heading="Mixed for you" cards={MIXED_FOR_YOU} />}
      </main>

      <footer className="site-ytm-player" aria-label="Player">
        <div className="site-ytm-progress" aria-hidden="true">
          <span style={{ width: `${position.duration ? (position.elapsed / position.duration) * 100 : 0}%` }} />
        </div>
        <div className="site-ytm-controls">
          <button type="button" aria-label="Previous" disabled={!loaded} onClick={restart}><SkipBack size={22} fill="currentColor" /></button>
          <button type="button" className="site-ytm-play" aria-label={playing ? 'Pause' : 'Play'} disabled={!loaded} onClick={toggle}>
            {playing ? <Pause size={32} fill="currentColor" strokeWidth={0} /> : <Play size={30} fill="currentColor" strokeWidth={0} />}
          </button>
          <button type="button" aria-label="Next" disabled><SkipForward size={22} fill="currentColor" /></button>
          <span className="site-ytm-time">{clock(position.elapsed)} / {clock(position.duration)}</span>
        </div>
        <div className="site-ytm-now">
          <Art className="site-ytm-now-art" seed={`ytm-${SONG.title}`} radius={2} />
          <span className="site-ytm-now-text">
            <strong>{SONG.title}</strong>
            <span>{SONG.artist}</span>
          </span>
          <span className="site-ytm-icon-button site-ytm-thumb" aria-hidden="true"><ThumbsDown size={20} /></span>
          <span className="site-ytm-icon-button site-ytm-thumb" aria-hidden="true"><ThumbsUp size={20} /></span>
        </div>
        <div className="site-ytm-extras" aria-hidden="true">
          <span className="site-ytm-icon-button">{muted ? <VolumeX size={22} /> : <Volume2 size={22} />}</span>
          <span className="site-ytm-icon-button"><Repeat size={22} /></span>
          <span className="site-ytm-icon-button"><Shuffle size={22} /></span>
        </div>
      </footer>
    </div>
  );
}
