'use client';

import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight, Bookmark, Check, Clock3, Folder, Music2, Pause, Play, Search, ShieldCheck, Star, Volume2, VolumeX } from 'lucide-react';

export type FeatureDemoKind = 'search' | 'spaces' | 'tidy' | 'favourites' | 'media' | 'privacy';

type FeatureDemoProps = {
  kind: FeatureDemoKind;
  searchKey: string;
  sourceUrl: string;
};

const sampleSearchItems = [
  { id: 'tab-review', title: 'Q3 design review', detail: 'Open tab · Product launch', type: 'Tab' },
  { id: 'bookmark-system', title: 'Design system checklist', detail: 'Bookmark · Design system', type: 'Saved' },
  { id: 'history-notes', title: 'Research notes: design systems', detail: 'Recent visit · Reading', type: 'History' },
  { id: 'tab-tokens', title: 'Design tokens in Figma', detail: 'Open tab · Design system', type: 'Tab' },
];

const sampleSpaces = [
  { name: 'Product launch', colour: 'green', tabs: ['Q3 launch plan', 'Release checklist', 'Team stand-up'] },
  { name: 'Design system', colour: 'blue', tabs: ['Component library', 'Design tokens', 'Accessibility notes'] },
  { name: 'Weekend trip', colour: 'amber', tabs: ['Train times', 'Stay in Kyoto', 'Places to eat'] },
];

/** A local, sample-only search that demonstrates finding tabs, bookmarks, and history together. */
function SearchRestoreDemo({ searchKey }: Pick<FeatureDemoProps, 'searchKey'>) {
  const [query, setQuery] = useState('design');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const results = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return sampleSearchItems.filter((item) => !needle || `${item.title} ${item.detail}`.toLocaleLowerCase().includes(needle));
  }, [query]);
  const selected = sampleSearchItems.find((item) => item.id === selectedId);

  return (
    <div className="feature-demo feature-demo-search">
      <div className="feature-demo-heading">
        <span><Search size={14} aria-hidden="true" /> Tabs, bookmarks &amp; history</span>
        <kbd>{searchKey}</kbd>
      </div>
      <label className="feature-search-field">
        <Search size={15} aria-hidden="true" />
        <input aria-label="Try searching sample tabs, bookmarks, and history" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId(null); }} />
        <span className="feature-search-count">{results.length}</span>
      </label>
      <div className="feature-search-results" aria-label="Sample search results">
        {results.map((item) => (
          <button className={`feature-search-result${selectedId === item.id ? ' is-selected' : ''}`} key={item.id} type="button" onClick={() => setSelectedId(item.id)}>
            <i aria-hidden="true">{item.type === 'Tab' ? 'T' : item.type === 'Saved' ? 'B' : 'H'}</i>
            <span><b>{item.title}</b><small>{item.detail}</small></span>
            <em>{item.type}</em>
          </button>
        ))}
        {results.length === 0 && <p className="feature-demo-empty">No sample pages match that search.</p>}
      </div>
      <p className="feature-demo-feedback" aria-live="polite">
        {selected ? <><Check size={12} aria-hidden="true" /> Ready to reopen “{selected.title}”</> : 'Sample data only · your browser stays untouched'}
      </p>
    </div>
  );
}

/** A tiny switchable workspace that shows how each Space keeps its own tabs together. */
function SpacesDemo() {
  const [activeSpace, setActiveSpace] = useState(sampleSpaces[0].name);
  const space = sampleSpaces.find((item) => item.name === activeSpace) ?? sampleSpaces[0];

  return (
    <div className="feature-demo feature-demo-spaces">
      <div className="feature-demo-heading"><span><Folder size={14} aria-hidden="true" /> Choose a Space</span><small>3 workspaces</small></div>
      <div className="feature-space-picker" role="group" aria-label="Sample Spaces">
        {sampleSpaces.map((item) => (
          <button className={activeSpace === item.name ? 'is-selected' : ''} key={item.name} type="button" aria-pressed={activeSpace === item.name} onClick={() => setActiveSpace(item.name)}>
            <i className={`feature-space-dot is-${item.colour}`} aria-hidden="true" />{item.name}
          </button>
        ))}
      </div>
      <div className="feature-space-list" aria-live="polite">
        <div className="feature-space-list-heading"><b>{space.name}</b><span>Tabs stay with this project</span></div>
        {space.tabs.map((tab, index) => <div className="feature-space-tab" key={tab}><i aria-hidden="true">{index + 1}</i>{tab}<span aria-hidden="true">↗</span></div>)}
      </div>
      <p className="feature-demo-feedback"><Check size={12} aria-hidden="true" /> Switch context without losing your place</p>
    </div>
  );
}

/** Interactive sample of site-based Autofolders and reversible duplicate cleanup. */
function TidyDemo() {
  const [autoFolders, setAutoFolders] = useState(true);
  const [cleaned, setCleaned] = useState(false);

  return (
    <div className="feature-demo feature-demo-tidy">
      <div className="feature-demo-heading"><span><Folder size={14} aria-hidden="true" /> Tabs that organise themselves</span><small>Sample folder</small></div>
      <button className="feature-toggle-row" type="button" role="switch" aria-checked={autoFolders} onClick={() => setAutoFolders((value) => !value)}>
        <span>Group tabs by site <small>Autofolders</small></span><i className={autoFolders ? 'is-on' : ''}><b /></i>
      </button>
      {autoFolders ? (
        <div className="feature-auto-folder">
          <div className="feature-auto-folder-heading"><Folder size={14} aria-hidden="true" /><b>github.com</b><small>{cleaned ? '2 tabs' : '3 tabs'}</small></div>
          <div className="feature-folder-tab"><span className="feature-site-mark">G</span>Pull request #142</div>
          <div className="feature-folder-tab"><span className="feature-site-mark">G</span>Issue #87 · sidebar flickers</div>
          {!cleaned && <div className="feature-folder-tab is-duplicate"><span className="feature-site-mark">G</span>Issue #87 · sidebar flickers <small>duplicate</small></div>}
        </div>
      ) : (
        <div className="feature-auto-folder is-unfiled">
          <div className="feature-folder-tab"><span className="feature-site-mark">G</span>Pull request #142</div>
          <div className="feature-folder-tab"><span className="feature-site-mark">G</span>Issue #87 · sidebar flickers</div>
          {!cleaned && <div className="feature-folder-tab is-duplicate"><span className="feature-site-mark">G</span>Issue #87 · sidebar flickers <small>duplicate</small></div>}
        </div>
      )}
      <div className="feature-tidy-actions">
        <p aria-live="polite">{cleaned ? 'One copy closed.' : 'Same page twice? Sweep up the extra.'}</p>
        {cleaned ? (
          <button type="button" onClick={() => setCleaned(false)}>Undo</button>
        ) : (
          <button type="button" onClick={() => setCleaned(true)}>Close duplicate</button>
        )}
      </div>
    </div>
  );
}

const favouriteTiles = [
  { title: 'Calendar', label: 'Favourite', mark: 'C', colour: 'violet' },
  { title: 'Team chat', label: 'Favourite', mark: 'T', colour: 'blue' },
  { title: 'Q3 launch plan', label: 'Recent tab', mark: 'Q', colour: 'green' },
  { title: 'Design checklist', label: 'Recent tab', mark: 'D', colour: 'amber' },
];

const recentTabs = ['Roadmap draft', 'Issue #87 · sidebar flickers', 'Kyoto train times'];

/** Clickable favourite tiles show pinned pages alongside recent tabs in empty slots. */
function FavouritesDemo() {
  const [view, setView] = useState<'favourites' | 'recent'>('favourites');
  const [opened, setOpened] = useState<string | null>(null);

  return (
    <div className="feature-demo feature-demo-favourites">
      <div className="feature-demo-heading"><span><Star size={14} aria-hidden="true" /> Quick access</span><small>Across every Space</small></div>
      <div className="feature-demo-switcher" role="group" aria-label="Choose a sample tile list">
        <button className={view === 'favourites' ? 'is-selected' : ''} type="button" aria-pressed={view === 'favourites'} onClick={() => { setView('favourites'); setOpened(null); }}>Favourites</button>
        <button className={view === 'recent' ? 'is-selected' : ''} type="button" aria-pressed={view === 'recent'} onClick={() => { setView('recent'); setOpened(null); }}>Recent tabs</button>
      </div>
      {view === 'favourites' ? (
        <div className="feature-favourite-grid">
          {favouriteTiles.map((tile) => (
            <button className="feature-favourite-tile" key={tile.title} type="button" onClick={() => setOpened(tile.title)}>
              <i className={`is-${tile.colour}`} aria-hidden="true">{tile.mark}</i><b>{tile.title}</b><small>{tile.label}</small>
            </button>
          ))}
        </div>
      ) : (
        <div className="feature-recent-list">
          {recentTabs.map((tab, index) => <button key={tab} type="button" onClick={() => setOpened(tab)}><Clock3 size={13} aria-hidden="true" /><span>{tab}</span><small>{index === 0 ? 'Closed just now' : `${index + 1} tabs back`}</small></button>)}
        </div>
      )}
      <p className="feature-demo-feedback" aria-live="polite">{opened ? <><Check size={12} aria-hidden="true" /> Ready to open “{opened}”</> : view === 'favourites' ? 'Empty favourite slots stay useful with recent tabs' : 'Reopen a tab you closed recently'}</p>
    </div>
  );
}

/** A working, sample-audio player for Hyper's sidebar Now Playing controls. */
function MediaDemo() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [status, setStatus] = useState('Sample audio · controlled from the sidebar');

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => setStatus('Audio playback is unavailable in this browser.'));
    } else {
      audio.pause();
    }
  };

  const toggleMuted = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setMuted(audio.muted);
  };

  return (
    <div className="feature-demo feature-demo-media">
      <div className="feature-demo-heading"><span><Music2 size={14} aria-hidden="true" /> Now Playing</span><small>Sidebar controls</small></div>
      <div className="feature-player-card">
        <div className="feature-player-art" aria-hidden="true"><Music2 size={20} /></div>
        <div className="feature-player-copy"><b>Small Hours</b><span>Hyper demo track</span></div>
        <span className={`feature-player-state${playing ? ' is-playing' : ''}`}>{playing ? 'Playing' : 'Paused'}</span>
      </div>
      <div className="feature-player-controls">
        <button type="button" aria-label={playing ? 'Pause sample track' : 'Play sample track'} onClick={togglePlayback}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
        <div className={`feature-waveform${playing ? ' is-playing' : ''}`} aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} style={{ '--wave': `${18 + ((index * 17) % 70)}%` } as CSSProperties} />)}</div>
        <button type="button" aria-label={muted ? 'Unmute sample track' : 'Mute sample track'} onClick={toggleMuted}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
      </div>
      <p className="feature-demo-feedback" aria-live="polite">{status}</p>
      <audio ref={audioRef} src="/media/demo-track.mp3" preload="none" aria-hidden="true" tabIndex={-1} onPlay={() => { setPlaying(true); setStatus('Sample audio · controlled from the sidebar'); }} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </div>
  );
}

/** Explains Hyper's local data boundary and links directly to the public source. */
function PrivacyDemo({ sourceUrl }: Pick<FeatureDemoProps, 'sourceUrl'>) {
  return (
    <div className="feature-demo feature-demo-privacy">
      <div className="feature-demo-heading"><span><ShieldCheck size={14} aria-hidden="true" /> Your browser is the boundary</span><small>Open source</small></div>
      <div className="feature-privacy-card">
        <div className="feature-privacy-browser"><span><Bookmark size={15} aria-hidden="true" /> Stored in your browser</span><Check size={15} aria-label="Stays in your browser" /></div>
        <div className="feature-privacy-items"><span>Tabs &amp; Spaces</span><span>Bookmarks</span><span>History</span><span>Page text · memory only</span></div>
        <div className="feature-privacy-boundary"><i aria-hidden="true" /><span>No Hyper server to send it to</span></div>
      </div>
      <div className="feature-privacy-footer"><p>No account. No backend. No analytics. Browser sync is yours to choose.</p><a href={sourceUrl} target="_blank" rel="noopener noreferrer">Read the source <ArrowUpRight size={13} aria-hidden="true" /></a></div>
    </div>
  );
}

/** Renders the focused interactive preview that belongs to the selected homepage feature. */
export default function FeatureDemo(props: FeatureDemoProps) {
  switch (props.kind) {
    case 'search': return <SearchRestoreDemo searchKey={props.searchKey} />;
    case 'spaces': return <SpacesDemo />;
    case 'tidy': return <TidyDemo />;
    case 'favourites': return <FavouritesDemo />;
    case 'media': return <MediaDemo />;
    case 'privacy': return <PrivacyDemo sourceUrl={props.sourceUrl} />;
  }
}