'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BookOpen, Bookmark, Folder, Hash, Layers, PanelLeft, Search, ShieldCheck, Sparkles } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import { searchHelp, helpSearchItemTarget } from 'hyper-sidebar/help/search';
import { currentPlatform, helpKeyChoices, helpKeyLabel, helpPlainText, type ShortcutPlatform } from 'hyper-sidebar/help/topics';
import './site-theme.css';
import HyperDemo from './HyperDemo';
import { helpTargetHref } from './help/helpLinks';
import { resolveSiteTheme, SITE_THEME_KEY, type SiteTheme as Theme } from './siteTheme';

const HYPER_STORE_URL = 'https://chromewebstore.google.com/detail/hyper/hmehbjpfbehoidnpnlpoabdgbfkdgbpk';
const SOURCE_URL = 'https://github.com/BenBeattieHood/hyper-bar';
const HELP_RESULT_LIMIT = 5;
const SPACE_SHORTCUT_IDS = ['space1', 'space2', 'space3', 'space4', 'space5', 'space6', 'space7', 'space8', 'space9'] as const;

/** A subscription that never fires, for a value that cannot change after the page loads. */
const subscribeNever = () => () => {};

/** Hyper's keys for the visitor's platform; the prerendered page draws generic keys until it hydrates. */
function useShortcutLabels() {
  const platform = useSyncExternalStore<ShortcutPlatform>(subscribeNever, () => currentPlatform, () => 'other');
  return {
    search: helpKeyChoices({ shortcut: 'search' }, platform).labels[0],
    spaces: helpKeyLabel({ shortcut: SPACE_SHORTCUT_IDS }, platform),
    platform,
  };
}

/** Whether a key press belongs to a field the visitor is typing in. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

const tourSteps = [
  {
    label: 'Welcome to Hyper',
    hint: 'Explore a working, isolated demo of the extension. It uses sample data only and never touches your real browser.',
  },
  {
    label: 'Switch between Spaces',
    hint: 'Choose a different Space in the sidebar to move between separate lines of work without losing your tabs.',
  },
  {
    label: 'Keep tabs in view',
    hint: 'The sidebar keeps full tab titles visible. Open, close, and rearrange tabs directly in the demo.',
  },
  {
    label: 'Find anything',
    hint: 'Open Hyper’s search in the sidebar to search tabs, bookmarks, Spaces, favourites, and recent history together.',
  },
  {
    label: 'Your data stays yours',
    hint: 'The demo runs locally in this page. The extension stores its data in your browser and uses its bookmark sync across devices.',
  },
  {
    label: 'Explore freely',
    hint: 'Try the controls in the browser frame. You can reset this guide any time; reloading the page resets the demo data.',
  },
];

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
  { name: 'Chrome', mark: 'C', className: 'browser-chrome', note: 'Full feature set' },
  { name: 'Edge', mark: 'e', className: 'browser-edge', note: 'Full feature set' },
  { name: 'Firefox', mark: 'F', className: 'browser-firefox', note: 'Firefox build available' },
  { name: 'Brave', mark: 'B', className: 'browser-brave', note: 'Chromium-based' },
  { name: 'Vivaldi', mark: 'V', className: 'browser-vivaldi', note: 'Chromium-based' },
  { name: 'Opera', mark: 'O', className: 'browser-opera', note: 'Chromium-based' },
];

function Arrow({ down = false }: { down?: boolean }) {
  return <span aria-hidden="true">{down ? '↓' : '↗'}</span>;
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

function FeatureVisual({ kind, searchKey }: { kind: string; searchKey: string }) {
  if (kind === 'spaces') {
    return (
      <div className="feature-visual visual-spaces" aria-hidden="true">
        <div className="space-row selected"><i className="dot dot-green" /><b>Engineering</b><small>8 tabs</small></div>
        <div className="space-row"><i className="dot dot-amber" /><b>Reading</b><small>12 tabs</small></div>
        <div className="space-row"><i className="dot dot-blue" /><b>Trip planning</b><small>4 tabs</small></div>
      </div>
    );
  }
  if (kind === 'tabs') {
    return (
      <div className="feature-visual visual-tabs" aria-hidden="true">
        <div className="mini-tab active"><i>G</i><span>Hyper · Pull request #142</span><b>×</b></div>
        <div className="mini-tab"><i className="mail-icon">M</i><span>Primary - 3 new messages</span></div>
        <div className="mini-tab"><i className="figma-icon">F</i><span>Auth flow - sign-in screens</span></div>
        <div className="mini-tab"><i className="video-icon">▶</i><span>Type Deep Dive - 24:17</span></div>
      </div>
    );
  }
  if (kind === 'folders') {
    return (
      <div className="feature-visual visual-folders" aria-hidden="true">
        <div className="folder-head"><span>▰</span><b>github.com</b><small>auto · 3 tabs</small></div>
        <div className="folder-child">Pull request #142</div>
        <div className="folder-child">Issue #87 - sidebar flickers</div>
        <div className="duplicate-note"><span>✦</span> 2 duplicate tabs ready to clean up</div>
      </div>
    );
  }
  if (kind === 'search') {
    return (
      <div className="feature-visual visual-search" aria-hidden="true">
        <div className="search-field"><span>⌕</span> kyoto <kbd>{searchKey}</kbd></div>
        <div className="search-result"><i>✈</i><span><b>Kyoto stays - Airbnb</b><small>Tab · Trip planning</small></span><em>Tab</em></div>
        <div className="search-result"><i>◈</i><span><b>Kyoto travel notes</b><small>Bookmark · Reading</small></span><em>Saved</em></div>
      </div>
    );
  }
  if (kind === 'sync') {
    return (
      <div className="feature-visual visual-sync" aria-hidden="true">
        <span className="tree-muted">Bookmarks</span>
        <span className="tree-main">└─ Hyper</span>
        <span className="tree-child">├─ Favourites</span>
        <span className="tree-child">├─ Bookmarks</span>
        <span className="tree-child">└─ Spaces</span>
        <span className="sync-stamp">↗ Synced by your browser</span>
      </div>
    );
  }
  return (
    <div className="feature-visual visual-private" aria-hidden="true">
      <div><span>Tabs, bookmarks &amp; Spaces</span><b>Stays local</b></div>
      <div><span>Browsing history</span><b>Stays local</b></div>
      <div><span>Page text (optional)</span><b>Stays local</b></div>
      <small>No account. No server. Open source.</small>
    </div>
  );
}

const features = [
  {
    kind: 'spaces',
    number: '01',
    shortTitle: 'Spaces',
    byline: 'Keep work in context',
    icon: Layers,
    title: 'Spaces that hold your work',
    benefit: 'Switch context without losing your place.',
    body: 'Give each project, trip, or line of thought its own Space. Tabs and bookmarks stay together across restarts, so you can pick up where you left off.',
  },
  {
    kind: 'tabs',
    number: '02',
    shortTitle: 'Vertical tabs',
    byline: 'See every page at a glance',
    icon: PanelLeft,
    title: 'Vertical tabs with full titles',
    benefit: 'Know what’s open at a glance.',
    body: 'A persistent sidebar keeps every tab readable and easy to reach. Reorder, group, move, or close tabs without hunting through a row of tiny favicons.',
  },
  {
    kind: 'folders',
    number: '03',
    shortTitle: 'Autofolders',
    byline: 'Group and tidy automatically',
    icon: Folder,
    title: 'Autofolders and duplicate cleanup',
    benefit: 'Let the busywork tidy itself.',
    body: 'Tabs from the same site can group automatically. Hyper also spots duplicate pages so you can clear the clutter without losing the one you need.',
  },
  {
    kind: 'search',
    number: '04',
    shortTitle: 'Search',
    byline: 'Find anything, fast',
    icon: Search,
    title: 'Search that finds anything',
    benefit: 'One search for your whole browser.',
    body: 'Search tabs, bookmarks, Spaces, favourites, and recent history together. Optional page-text search can even find a phrase you only half remember.',
  },
  {
    kind: 'sync',
    number: '05',
    shortTitle: 'Bookmark sync',
    byline: 'Your browser does the syncing',
    icon: Bookmark,
    title: 'Bookmarks that sync themselves',
    benefit: 'No account, export, or lock-in.',
    body: 'Hyper stores its organisation in your browser’s bookmark tree. Your existing browser sync carries it between devices, and your bookmarks remain yours if you leave.',
  },
  {
    kind: 'private',
    number: '06',
    shortTitle: 'Privacy',
    byline: 'Your data stays yours',
    icon: ShieldCheck,
    title: 'Private by design',
    benefit: 'Your browsing stays yours.',
    body: 'Hyper is open source, needs no account, and keeps your data in your browser. Optional page-text search stays on your device too.',
  },
];

function ThemeControl({ theme, onToggle }: { theme: Theme | null; onToggle: () => void }) {
  return (
    <button className="theme-control" type="button" onClick={onToggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
      <span className="theme-icon" aria-hidden="true"><span className="when-dark">☼</span><span className="when-light">☾</span></span>
      <span><span className="when-dark">Dark</span><span className="when-light">Light</span></span>
    </button>
  );
}

export default function HomePage() {
  const demoRef = useRef<HTMLElement | null>(null);
  const helpInputRef = useRef<HTMLInputElement | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [tourStep, setTourStep] = useState(0);
  const [activeFeatureIndex, setActiveFeatureIndex] = useState(0);
  const [helpQuery, setHelpQuery] = useState('');
  const shortcuts = useShortcutLabels();
  const helpResults = useMemo(() => searchHelp(helpQuery, HELP_RESULT_LIMIT), [helpQuery]);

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

  const scrollToDemo = useCallback(() => {
    demoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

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
      <header className="site-nav" aria-label="Primary navigation">
        <a className="brand" href="#top" aria-label="Hyper home"><span className="brand-mark">h</span><span>Hyper</span></a>
        <nav aria-label="Site links">
          <a href="#demo">Demo</a>
          <a href="#features">Features</a>
          <a href="#browsers">Browsers</a>
          <a href="#compare">Compare</a>
          <a href="#help">Help</a>
        </nav>
        <div className="nav-actions">
          <ThemeControl theme={theme} onToggle={toggleTheme} />
          <a className="nav-action" href={HYPER_STORE_URL} target="_blank" rel="noopener noreferrer">Install <Arrow /></a>
        </div>
      </header>

      <main>
        <section className="identity-banner" aria-labelledby="identity-banner-title">
          <h2 id="identity-banner-title">Is this you?</h2>
        </section>

        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-glow" aria-hidden="true" />
          <p className="eyebrow hero-badge"><span className="eyebrow-dot" /> Free &amp; open source · your data stays local</p>
          <h1 id="hero-title">A million tabs, tamed into<br /><em>spaces that work.</em></h1>
          <p className="hero-copy">
            Hyper brings tabs, bookmarks, and recent history into a calm, searchable sidebar. Organise your work into Spaces, then find anything again in a keystroke.
          </p>
          <div className="hero-actions">
            <button className="primary-action" type="button" onClick={scrollToDemo}>Try the live demo <Arrow down /></button>
            <a className="secondary-action" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">View source <Arrow /></a>
          </div>
          <p className="hero-proof"><span>Keyboard-first</span><i /> <span>No account needed</span><i /> <span>Works across major browsers</span></p>
        </section>

        <section className="demo-section content-section" id="demo" ref={demoRef}>
          <SectionHeading kicker="Try it right here" title={<>This is Hyper, <em>running live.</em></>}>
            Explore a working sandbox powered by Hyper’s production sidebar. Follow the short guide or click around. Your real browser data is never involved.
          </SectionHeading>
          <div className="demo-layout">
            <div className="demo-frame">
              <div className="demo-frame-heading">
                <span className="demo-live"><i /> Live demo</span>
                <span>Sample data · resets on reload</span>
              </div>
              <HyperDemo />
            </div>
            <aside className="tour-card" aria-label="Demo walkthrough">
              <div className="tour-card-top">
                <span className="tour-kicker">Guided tour</span>
                <button type="button" className="tour-reset" onClick={() => setTourStep(0)}>Reset</button>
              </div>
              <div className="tour-progress" aria-label={`Step ${tourStep + 1} of ${tourSteps.length}`}>
                {tourSteps.map((step, index) => (
                  <button key={step.label} type="button" aria-label={`Go to step ${index + 1}: ${step.label}`} aria-current={index === tourStep ? 'step' : undefined} onClick={() => setTourStep(index)} className={index <= tourStep ? 'complete' : ''} />
                ))}
              </div>
              <span className="tour-step-number">0{tourStep + 1} <span>/ 0{tourSteps.length}</span></span>
              <h3>{tourSteps[tourStep].label}</h3>
              <p>{tourSteps[tourStep].hint}</p>
              <div className="tour-actions">
                {tourStep > 0 && <button className="tour-previous" type="button" onClick={() => setTourStep((step) => Math.max(0, step - 1))}>Back</button>}
                <button className="tour-next" type="button" onClick={() => setTourStep((step) => (step + 1) % tourSteps.length)}>{tourStep === tourSteps.length - 1 ? 'Start again' : 'Next step'} <Arrow /></button>
              </div>
              <div className="tour-shortcuts">
                <span>Useful shortcuts, in the sidebar</span>
                <kbd>{shortcuts.search}</kbd><small>Search</small>
                <kbd>{shortcuts.spaces}</kbd><small>Switch Space</small>
              </div>
            </aside>
          </div>
        </section>

        <section className="feature-section content-section" id="features">
          <SectionHeading kicker="Features" title={<>Simple on day one.<br /><em>Deeper every day.</em></>}>
            A calmer way to browse that scales up as you lean on it. Each feature solves a real bit of tab chaos.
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
                <div className="feature-panel-visual"><FeatureVisual kind={feature.kind} searchKey={shortcuts.search} /></div>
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
                <span className={`browser-mark ${browser.className}`} aria-hidden="true">{browser.mark}</span>
                <b>{browser.name}</b>
                <small>{browser.note}</small>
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
                        <i aria-hidden="true">{value === 'Yes' ? '✓' : value === 'No' ? '×' : '·'}</i>{value}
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
          <span className="brand-mark install-mark" aria-hidden="true">h</span>
          <p className="eyebrow">Make room for focus</p>
          <h2>Ready to tame<br /><em>your tabs?</em></h2>
          <p>Free and open source. Your tabs, bookmarks, and Spaces stay in your browser and follow its own sync.</p>
          <a className="primary-action" href={HYPER_STORE_URL} target="_blank" rel="noopener noreferrer">Add to Chrome - it’s free <Arrow /></a>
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
        <a className="brand" href="#top"><span className="brand-mark">h</span><span>Hyper</span></a>
        <p>Move through the web, your way.</p>
        <div className="footer-links">
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">Source <Arrow /></a>
          <a href="#help">Help</a>
          <a href={HYPER_STORE_URL} target="_blank" rel="noopener noreferrer">Install</a>
        </div>
        <span className="copyright">© {new Date().getFullYear()} Ben Beattie-Hood</span>
      </footer>
    </div>
  );
}
