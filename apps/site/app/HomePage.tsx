'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowUpRight, BookOpen, Check, Compass, Folder, Hash, Layers, Moon, Music2, Search, ShieldCheck, Sparkles, Star, Sun, type LucideIcon } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import { DEMO_WINDOW_ID } from 'hyper-sidebar/demo';
import { searchHelp, helpSearchItemTarget } from 'hyper-sidebar/help/search';
import { currentPlatform, helpKeyChoices, helpPlainText, type ShortcutPlatform } from 'hyper-sidebar/help/topics';
import './site-theme.css';
import HyperDemo from './HyperDemo';
import IdentityBanner from './IdentityBanner';
import { useDemoTourLauncher } from './useDemoTourLauncher';
import { useHeaderMakesRoomForDemo } from './useHeaderMakesRoomForDemo';
import FeatureDemo, { type FeatureDemoKind } from './FeatureDemos';
import {
  FEATURE_PREVIEW_ASK,
  FEATURE_PREVIEW_PORT,
  FEATURE_PREVIEW_PORT_REQUEST,
  FEATURE_PREVIEW_READY,
  type FeaturePreviewPortResponse,
} from './demo/featurePreviewMessages';
import { HELP_EMBED_CONNECT, HELP_EMBED_READY } from './help/helpEmbedMessages';
import { helpTargetHref } from './help/helpLinks';
import { resolveSiteTheme, SITE_THEME_KEY, type SiteTheme as Theme } from './siteTheme';

const HYPER_STORE_URL = 'https://chromewebstore.google.com/detail/hyper/hmehbjpfbehoidnpnlpoabdgbfkdgbpk';
const SOURCE_URL = 'https://github.com/BenBeattieHood/hyper-bar';
const HELP_RESULT_LIMIT = 5;
/** A subscription that never fires, for a value that cannot change after the page loads. */
const subscribeNever = () => () => { };

/** Hyper's keys for the visitor's platform; the prerendered page draws generic keys until it hydrates. */
function useShortcutLabels() {
  const platform = useSyncExternalStore<ShortcutPlatform>(subscribeNever, () => currentPlatform, () => 'other');
  return {
    search: helpKeyChoices({ shortcut: 'search' }, platform).labels[0],
    platform,
  };
}

/** Whether a key press belongs to a field the visitor is typing in. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

const comparisonRows: { feature: string; hyper: string; arc: string; zen: string }[] = [
  { feature: 'Vertical tabs with full titles', hyper: 'Yes', arc: 'Yes', zen: 'Yes' },
  { feature: 'Spaces for separate lines of work', hyper: 'Yes', arc: 'Yes', zen: 'Yes' },
  { feature: 'Spaces persist across restarts', hyper: 'Yes', arc: 'Partial', zen: 'Partial' },
  { feature: 'Spaces stored in your synced bookmarks', hyper: 'Yes', arc: 'No', zen: 'No' },
  { feature: 'Duplicate-tab detection and cleanup', hyper: 'Yes', arc: 'No', zen: 'No' },
  { feature: 'Automatic per-site tab grouping', hyper: 'Yes', arc: 'No', zen: 'Manual' },
  { feature: 'Search across tabs, bookmarks, Spaces, and history', hyper: 'Yes', arc: 'Partial', zen: 'Partial' },
  { feature: 'Optional full-text search of open pages', hyper: 'Yes', arc: 'No', zen: 'No' },
  { feature: 'Keyboard-first controls', hyper: 'Yes', arc: 'Partial', zen: 'Partial' },
  { feature: 'Works across major browsers', hyper: 'Yes', arc: 'No', zen: 'No' },
  { feature: 'Open source and free', hyper: 'Yes', arc: 'No', zen: 'Yes' },
];

const browsers = [
  { name: 'Chrome', icon: '/browser-google-chrome-icon.svg' },
  { name: 'Edge', icon: '/browser-edge-icon.svg' },
  { name: 'Firefox', icon: '/browser-firefox-icon.svg' },
  { name: 'Brave', icon: '/browser-brave-icon.svg' },
  { name: 'Vivaldi', icon: '/browser-vivaldi-icon.svg' },
  { name: 'Opera', icon: '/browser-opera-icon.svg' },
];

function Arrow({ down = false }: { down?: boolean }) {
  const Icon = down ? ArrowDown : ArrowUpRight;
  return <Icon size={13} strokeWidth={2} aria-hidden="true" />;
}

/** The shared install link used in the site navigation and footer. */
function InstallLink({ footer = false }: { footer?: boolean }) {
  return (
    <a className={`nav-action${footer ? ' footer-install' : ''}`} href={HYPER_STORE_URL} target="_blank" rel="noopener noreferrer">
      <img className="install-link-icon" src="/hyper-mark.svg" alt="" aria-hidden="true" />
      <span>Install</span>
    </a>
  );
}

function SectionHeading({ kicker, title, children }: { kicker: string; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{kicker}</p>
      <h2>{title}</h2>
      <p className="section-description">{children}</p>
    </div>
  );
}

const features: { kind: FeatureDemoKind; number: string; shortTitle: string; byline: string; icon: LucideIcon; title: string; benefit: string; body: string }[] = [
  {
    kind: 'search',
    number: '01',
    shortTitle: 'Search & restore',
    byline: 'Find it, then pick up where you left off',
    icon: Search,
    title: 'Find anything. Pick up where you left off.',
    benefit: 'One search reaches your whole browser.',
    body: 'Search open tabs in every Space and window, bookmarks, favourites, and recent history together. Hyper saves tabs as bookmarks as they open, so a restart or closed window doesn’t erase your work.',
  },
  {
    kind: 'spaces',
    number: '02',
    shortTitle: 'Spaces',
    byline: 'Keep each task in its own place',
    icon: Layers,
    title: 'Switch focus, not just tabs.',
    benefit: 'Separate projects without losing your place.',
    body: 'Give each project, trip, or line of thought its own Space with its own tabs and bookmarks. Switch context when you need to focus, then return to the same working set later.',
  },
  {
    kind: 'tidy',
    number: '03',
    shortTitle: 'Automatic tidy-up',
    byline: 'Autofolders and duplicate cleanup',
    icon: Folder,
    title: 'Less tab clutter, without the busywork.',
    benefit: 'Group by site. Sweep away copies. Undo anytime.',
    body: 'Autofolders gather tabs from the same site, and duplicate detection helps keep the same page from splitting your attention. Clean up copies when you want to, with a quick undo if Hyper guessed wrong.',
  },
  {
    kind: 'favourites',
    number: '04',
    shortTitle: 'Favourite tiles',
    byline: 'Your go-to pages, always close',
    icon: Star,
    title: 'A quick launchpad that stays useful.',
    benefit: 'Your favourite pages, plus recent tabs in the empty spots.',
    body: 'Pin the pages you want in every Space. Until you fill a tile, Hyper puts one of your recent tabs there, so the top of the sidebar is useful from day one. Recent tabs also makes closed pages easy to reopen.',
  },
  {
    kind: 'media',
    number: '05',
    shortTitle: 'Media controls',
    byline: 'Pause or mute without tab-hunting',
    icon: Music2,
    title: 'Stay in your flow while audio plays.',
    benefit: 'Control what’s playing right from the sidebar.',
    body: 'Now Playing puts play, pause, and mute controls within reach, so you can quiet a tab without leaving the task you’re working on.',
  },
  {
    kind: 'privacy',
    number: '06',
    shortTitle: 'Private & open source',
    byline: 'Your browsing stays in your browser',
    icon: ShieldCheck,
    title: 'Private by design. Open source by choice.',
    benefit: 'No Hyper account, backend, or analytics.',
    body: 'Your tabs, bookmarks, Spaces, and history stay in your browser; optional page text is held in memory only. Hyper is open source, and your browser’s own sync is yours to choose.',
  },
];

function ThemeControl({ theme, onToggle }: { theme: Theme | null; onToggle: () => void }) {
  return (
    <button className="theme-control" type="button" onClick={onToggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
      <span className="theme-icon" aria-hidden="true"><Sun className="when-dark" size={15} strokeWidth={1.8} /><Moon className="when-light" size={15} strokeWidth={1.8} /></span>
      <span><span className="when-dark">Dark</span><span className="when-light">Light</span></span>
    </button>
  );
}

export default function HomePage() {
  const headerRef = useRef<HTMLElement | null>(null);
  const demoRef = useRef<HTMLDivElement | null>(null);
  const demoFrameRef = useRef<HTMLIFrameElement | null>(null);
  const featureFrameRef = useRef<HTMLIFrameElement | null>(null);
  const helpInputRef = useRef<HTMLInputElement | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [activeFeatureIndex, setActiveFeatureIndex] = useState(0);
  const [helpQuery, setHelpQuery] = useState('');
  const shortcuts = useShortcutLabels();
  const helpResults = useMemo(() => searchHelp(helpQuery, HELP_RESULT_LIMIT), [helpQuery]);
  useHeaderMakesRoomForDemo(headerRef, demoRef);
  const startTour = useDemoTourLauncher(demoRef);

  useEffect(() => {
    const demoFrame = demoFrameRef.current;
    const featureFrame = featureFrameRef.current;
    if (!demoFrame || !featureFrame) return;
    const origin = window.location.origin;
    let demoReady = false;
    let previewReady = false;
    let requestNumber = 0;
    const pending = new Map<string, Window>();
    const requestPort = () => {
      const preview = featureFrame.contentWindow;
      if (!demoReady || !previewReady || !preview) return;
      const requestId = `${activeFeatureIndex}-${++requestNumber}`;
      pending.set(requestId, preview);
      demoFrame.contentWindow?.postMessage({ type: FEATURE_PREVIEW_PORT_REQUEST, requestId }, origin);
    };
    const askDemo = () => demoFrame.contentWindow?.postMessage({ type: FEATURE_PREVIEW_ASK }, origin);
    const askPreview = () => featureFrame.contentWindow?.postMessage({ type: FEATURE_PREVIEW_ASK }, origin);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      if (event.source === demoFrame.contentWindow) {
        if (event.data?.type === FEATURE_PREVIEW_READY) {
          demoReady = true;
          requestPort();
          return;
        }
        if (event.data?.type === FEATURE_PREVIEW_PORT) {
          const response = event.data as FeaturePreviewPortResponse;
          const preview = pending.get(response.requestId);
          pending.delete(response.requestId);
          const [port] = event.ports;
          if (preview && preview === featureFrame.contentWindow && port) {
            preview.postMessage({ type: HELP_EMBED_CONNECT, windowId: DEMO_WINDOW_ID }, origin, [port]);
          } else {
            port?.close();
          }
          return;
        }
      }
      if (event.source === featureFrame.contentWindow && event.data?.type === HELP_EMBED_READY) {
        previewReady = true;
        requestPort();
      }
    };
    window.addEventListener('message', onMessage);
    demoFrame.addEventListener('load', askDemo);
    featureFrame.addEventListener('load', askPreview);
    askDemo();
    askPreview();
    return () => {
      window.removeEventListener('message', onMessage);
      demoFrame.removeEventListener('load', askDemo);
      featureFrame.removeEventListener('load', askPreview);
      pending.clear();
    };
  }, [activeFeatureIndex]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const updateTheme = () => {
      const next = resolveSiteTheme();
      setTheme(next);
      document.documentElement.dataset.theme = next;
    };
    updateTheme();
    media.addEventListener('change', updateTheme);
    return () => media.removeEventListener('change', updateTheme);
  }, []);

  // `/` jumps to help search, as the field's key hint says.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      event.preventDefault();
      helpInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    try {
      window.localStorage.setItem(SITE_THEME_KEY, next);
    } catch {
      // Without storage the choice lasts until the page reloads.
    }
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }, [theme]);

  const handleFeatureTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % features.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + features.length) % features.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = features.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    setActiveFeatureIndex(nextIndex);
    document.getElementById(`feature-tab-${features[nextIndex].kind}`)?.focus();
  };

  return (
    <div className="site-shell" id="top">
      <header className="site-nav" aria-label="Primary navigation" ref={headerRef}>
        <a className="brand" href="#top" aria-label="Hyper home"><img className="brand-icon" src="/hyper-icon.svg" alt="" aria-hidden="true" /><span>Hyper</span></a>
        <nav aria-label="Site links">
          <a href="#demo">Demo</a>
          <a href="#features">Features</a>
          <a href="#browsers">Browsers</a>
          <a href="#compare">Compare</a>
          <a href="#help">Help</a>
        </nav>
        <div className="nav-actions">
          <ThemeControl theme={theme} onToggle={toggleTheme} />
          <InstallLink />
        </div>
      </header>

      <main>
        <IdentityBanner />

        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-glow" aria-hidden="true" />
          <h1 id="hero-title"><span>Introducing</span><br /><em>a focused browsing</em></h1>
          <p className="hero-copy">
            Hyper brings tabs, bookmarks, and recent history into a calm, searchable sidebar. Organise your work into Spaces, then find anything again in a keystroke.
          </p>
        </section>

        <section className="demo-section content-section">
          <div className="demo-intro">
            <p className="eyebrow hero-badge"><span className="eyebrow-dot" /> Live demo</p>
            <button className="tour-launch" type="button" onClick={startTour}>
              <Compass size={14} strokeWidth={1.8} aria-hidden="true" />
              Take the tour
            </button>
          </div>
          <div className="demo-layout">
            <div className="demo-frame" id="demo" ref={demoRef}>
              <HyperDemo frameRef={demoFrameRef} />
            </div>
          </div>
        </section>

        <section className="feature-section content-section" id="features">
          <SectionHeading kicker="Features" title={<>Less tab hunting.<br /><em>More task focus.</em></>}>
            Search, Spaces, and more—using Hyper itself. These real controls share the live demo, so every change stays in sync.
          </SectionHeading>
          <div className="feature-explorer">
            <div className="feature-tabs" role="tablist" aria-label="Hyper features" aria-orientation="vertical">
              {features.map((feature, index) => {
                const FeatureIcon = feature.icon;
                const isActive = index === activeFeatureIndex;
                return (
                  <button
                    className={`feature-tab${isActive ? ' is-active' : ''}`}
                    id={`feature-tab-${feature.kind}`}
                    key={feature.kind}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls={`feature-panel-${feature.kind}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setActiveFeatureIndex(index)}
                    onKeyDown={(event) => handleFeatureTabKeyDown(event, index)}
                  >
                    <span className="feature-tab-icon"><FeatureIcon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="feature-tab-copy">
                      <span className="feature-tab-title">{feature.shortTitle}</span>
                      <span className="feature-tab-byline">{feature.byline}</span>
                    </span>
                    <span className="feature-tab-number">{feature.number}</span>
                  </button>
                );
              })}
            </div>
            {features.map((feature, index) => (
              <div
                className="feature-panel"
                id={`feature-panel-${feature.kind}`}
                key={feature.kind}
                role="tabpanel"
                aria-labelledby={`feature-tab-${feature.kind}`}
                tabIndex={0}
                hidden={index !== activeFeatureIndex}
              >
                <div className="feature-panel-copy">
                  <p className="feature-index">{feature.number} <span>/ {feature.kind}</span></p>
                  <h3>{feature.title}</h3>
                  <p className="feature-benefit">{feature.benefit}</p>
                  <p className="feature-body">{feature.body}</p>
                </div>
                <div className="feature-panel-visual">
                  {index === activeFeatureIndex && <FeatureDemo key={feature.kind} kind={feature.kind} frameRef={featureFrameRef} />}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="compatibility-section content-section" id="browsers">
          <SectionHeading kicker="Works everywhere" title={<>Your browser.<br /><em>Your Spaces.</em></>}>
            Hyper is built for the browsers you already use. Chromium browsers share the full feature set; Firefox has its own build.
          </SectionHeading>
          <div className="browser-grid">
            {browsers.map((browser) => (
              <div className="browser-card" key={browser.name}>
                <img className="browser-mark" src={browser.icon} alt={browser.name} />
                <span className="eyebrow browser-name"><Check className="browser-check" aria-hidden="true" />{browser.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="comparison-section content-section" id="compare">
          <SectionHeading kicker="How it compares" title={<>Your tabs. Your browser.<br /><em>Your choice.</em></>}>
            See how Hyper’s browser-first approach compares with Arc and Zen. Features can vary by browser and version.
          </SectionHeading>
          <div className="comparison-table-wrap">
            <table className="comparison-table">
              <thead><tr><th scope="col">Feature</th><th scope="col" className="hyper-column">Hyper</th><th scope="col">Arc</th><th scope="col">Zen</th></tr></thead>
              <tbody>{comparisonRows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  {[row.hyper, row.arc, row.zen].map((value, index) => (
                    <td key={`${row.feature}-${index}`} className={index === 0 ? 'hyper-column' : ''}>
                      <span className={`comparison-value ${value === 'Yes' ? 'is-yes' : value === 'No' ? 'is-no' : 'is-partial'}`}>
                        <i aria-hidden="true">{value === 'Yes' ? <Check size={12} strokeWidth={2.5} /> : value === 'No' ? '×' : '·'}</i>{value}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>

        <section className="install-section content-section" id="install">
          <div className="install-glow" aria-hidden="true" />
          <img className="brand-icon install-mark" src="/hyper-icon.svg" alt="" aria-hidden="true" />
          <p className="eyebrow">Make room for focus</p>
          <h2>Ready to tame<br /><em>your tabs?</em></h2>
          <p>Free and open source. Your tabs, bookmarks, and Spaces stay in your browser and follow its own sync.</p>
          <a className="primary-action install-cta" href={HYPER_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/hyper-mark.svg" alt="" aria-hidden="true" />Install Hyper - all browsers</a>
          <small>Also available for Edge, Firefox, Brave, Vivaldi, and Opera.</small>
        </section>

        <section className="help-section content-section" id="help">
          <SectionHeading kicker="Need a hand?" title={<>Help, exactly when<br /><em>you want it.</em></>}>
            Ask in your own words, like you would a friend. Hyper’s help finds the guide, shortcut, or answer that fits.
          </SectionHeading>
          <div className="help-search-slot">
            <label className="help-search-field">
              <span aria-hidden="true">⌕</span>
              <input
                ref={helpInputRef}
                type="search"
                aria-label="Search help"
                aria-controls="help-results"
                autoComplete="off"
                value={helpQuery}
                onChange={(event) => setHelpQuery(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape') setHelpQuery(''); }}
                placeholder="Ask anything, like ‘how do I restore a closed Space?’"
              />
              <kbd aria-hidden="true">/</kbd>
            </label>
            <ul className="help-results" id="help-results" aria-label={helpQuery.trim() ? 'Help answers' : 'Help topics'}>
              {helpResults.map((item) => {
                const target = helpSearchItemTarget(item);
                if (!target) return null;
                const ResultIcon = target.section ? Hash : BookOpen;
                return (
                  <li key={item.id}>
                    <a className="help-result" href={helpTargetHref(target)}>
                      <i aria-hidden="true"><ResultIcon size={13} strokeWidth={2} /></i>
                      <span>
                        <b>{helpPlainText(target.section ? item.detail ?? item.title : item.title, shortcuts.platform)}</b>
                        <small>{target.section ? item.title : helpPlainText(item.detail ?? '', shortcuts.platform)}</small>
                      </span>
                      <em aria-hidden="true">↗</em>
                    </a>
                  </li>
                );
              })}
            </ul>
            <p aria-live="polite">
              {helpQuery.trim() && helpResults.length === 0 ? 'No answer for that one yet. ' : ''}
              <a href="/help/">Browse every help topic <Arrow /></a>
            </p>
          </div>
        </section>

        <section className="upcoming-section content-section" aria-labelledby="upcoming-title">
          <div className="upcoming-card">
            <div className="upcoming-copy">
              <p className="upcoming-label"><Sparkles size={14} aria-hidden="true" /> Coming soon</p>
              <h2 id="upcoming-title">There’s more<br /><em>on the way.</em></h2>
              <p>We’re working on something new to make browsing with Hyper even better. It’s still taking shape, so stay tuned.</p>
              <span className="upcoming-status"><i aria-hidden="true" /> In the works</span>
            </div>
            <div className="upcoming-art" aria-hidden="true">
              <div className="upcoming-orbit upcoming-orbit-one" />
              <div className="upcoming-orbit upcoming-orbit-two" />
              <div className="upcoming-preview">
                <div className="upcoming-preview-top">
                  <span><i /> <i /> <i /></span>
                  <b>Something new</b>
                  <Sparkles size={15} />
                </div>
                <div className="upcoming-preview-content">
                  <span className="upcoming-preview-kicker">A little more focus</span>
                  <span className="upcoming-skeleton skeleton-wide" />
                  <span className="upcoming-skeleton skeleton-short" />
                  <div className="upcoming-preview-cards"><i /><i /><i /></div>
                </div>
              </div>
              <div className="upcoming-float-card"><Sparkles size={17} /><span><b>On its way</b><small>A new Hyper feature</small></span></div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <InstallLink footer />
        <p>Move through the web, your way.</p>
        <div className="footer-links">
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">Source <Arrow /></a>
          <a href="#help">Help</a>
        </div>
        <span className="copyright">© {new Date().getFullYear()} Ben Beattie-Hood</span>
      </footer>
    </div>
  );
}
