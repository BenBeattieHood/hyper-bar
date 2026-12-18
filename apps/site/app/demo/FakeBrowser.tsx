'use client';

import { Favicon } from '@hyper/ui';
import { ArrowLeft, ArrowRight, Play, Plus, RotateCw, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { DEMO_WINDOW_ID, HELP_SEARCH_REQUEST_EVENT, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import AddressBar from './AddressBar';
import { useBrowserAppearance } from './browserAppearance';
import { demoWebPage, playsInBackground, SEARCH_URL } from './web/catalogue';
import { demoHelpTarget } from './web/help';
import HelpFrame from './web/HelpFrame';
import NewTabFrame from './web/NewTabFrame';
import { useDemoTour } from './tour/useDemoTour';
import type { BrowserTab as Tab } from './web/types';
import WebPage from './web/WebPage';

const NEW_TAB_URL = 'chrome://newtab/';

/** The label the browser shows for `tab`: its title, else its address. */
const titleFor = (tab: Tab | undefined) => tab?.title?.trim() || tab?.url || 'New Tab';

/** A window caption glyph, drawn with the hairline 10px strokes of the Windows frame. */
const CaptionGlyph = ({ path }: { path: string }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1"><path d={path} /></svg>
);

/** Where typing `text` into the address bar goes: the address, or a search for it. */
function destinationFor(text: string): string {
  const trimmed = text.trim();
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) return trimmed;
  if (/^[^\s]+\.[^\s]{2,}$/.test(trimmed)) return `https://${trimmed}`;
  return `${SEARCH_URL}${encodeURIComponent(trimmed)}`;
}

/** How far from the tab strip's ends the active tab is kept, clear of their fades and with room for its feet. */
const ACTIVE_TAB_MARGIN = 20;

/** Marks each end of the tab strip that has tabs scrolled out past it, which the strip fades. */
function markOverflow(strip: HTMLElement): void {
  strip.toggleAttribute('data-overflows-start', strip.scrollLeft > 0.5);
  strip.toggleAttribute('data-overflows-end', strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 0.5);
}

/**
 * Scrolls the tab strip, when its tabs overflow it, to show the active tab
 * whole, as it changes and as the strip narrows, and fades the ends tabs are
 * scrolled out past. It scrolls only the strip, since scrollIntoView could
 * also scroll the site around the demo.
 */
function useTabStripScroll(list: RefObject<HTMLElement | null>, activeTabId: number | undefined): void {
  // Tabs opening, closing and groups folding change what overflows without resizing the strip.
  useEffect(() => {
    if (list.current) markOverflow(list.current);
  });

  useEffect(() => {
    const strip = list.current;
    if (!strip) return;
    const onScroll = () => markOverflow(strip);
    strip.addEventListener('scroll', onScroll, { passive: true });
    return () => strip.removeEventListener('scroll', onScroll);
  }, [list]);

  useEffect(() => {
    const strip = list.current;
    if (!strip) return;
    const reveal = () => {
      const tab = strip.querySelector('.browser-tab-button.is-active');
      if (!tab) return;
      const stripBox = strip.getBoundingClientRect();
      const tabBox = tab.getBoundingClientRect();
      const before = stripBox.left - (tabBox.left - ACTIVE_TAB_MARGIN);
      const after = tabBox.right + ACTIVE_TAB_MARGIN - stripBox.right;
      if (before > 0) strip.scrollLeft -= before;
      else if (after > 0) strip.scrollLeft += Math.min(after, -before);
      markOverflow(strip);
    };
    reveal();
    const resizes = new ResizeObserver(reveal);
    resizes.observe(strip);
    return () => resizes.disconnect();
  }, [activeTabId, list]);
}

interface FakeBrowserProps {
  /** Opens a port to the fake browser, for a new tab page's frame or a page's content script to connect over. */
  openPort: () => MessagePort;
  remote: RemoteFakeBrowser;
  Sidebar: ComponentType;
}

/** A browser window drawn around the fake browser's tab strip, with Hyper's real sidebar as its side panel. */
export default function FakeBrowser({ openPort, remote, Sidebar }: FakeBrowserProps) {
  const snapshot = useSyncExternalStore(remote.subscribe, remote.snapshot, remote.snapshot);
  const appearance = useBrowserAppearance();
  const window = snapshot?.windows.find((candidate) => candidate.id === DEMO_WINDOW_ID);
  const tabs = window?.tabs ?? [];
  const activeTab = tabs.find((tab) => tab.active);
  const history = activeTab ? snapshot?.navigation[activeTab.id] : undefined;
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  // A tab's page is drawn once the tab is first shown, then kept, with its scroll, until it closes or is
  // discarded. A page with a player is drawn from the start, since Hyper finds its media in the background.
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set());
  if (activeTab && !shown.has(activeTab.id)) setShown(new Set(shown).add(activeTab.id));
  const pages = tabs.filter((tab) => !tab.discarded && (shown.has(tab.id) || playsInBackground(demoWebPage(tab.url ?? '')?.kind)));
  const contentRef = useRef<HTMLDivElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  useTabStripScroll(tabListRef, activeTab?.id);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !new URLSearchParams(globalThis.location.search).has('tour'));
  const dismissWelcome = useCallback(() => setWelcomeOpen(false), []);
  const startTour = useDemoTour(remote, dismissWelcome);

  useEffect(() => {
    const pageWindow = document.defaultView;
    if (!pageWindow) return;
    pageWindow.addEventListener(HELP_SEARCH_REQUEST_EVENT, dismissWelcome);
    return () => pageWindow.removeEventListener(HELP_SEARCH_REQUEST_EVENT, dismissWelcome);
  }, [dismissWelcome]);

  const navigate = (text: string) => {
    const url = destinationFor(text);
    void (activeTab ? remote.user.navigate(activeTab.id, url) : remote.user.openTab(DEMO_WINDOW_ID, url));
  };

  const resizeSidebar = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const content = contentRef.current;
    if (!content) return;
    const bounds = content.getBoundingClientRect();
    const minimum = 280;
    const maximum = Math.max(minimum, bounds.width - 320);
    setSidebarWidth(Math.min(maximum, Math.max(minimum, bounds.right - event.clientX)));
  };

  const groups = new Map((snapshot?.groups ?? []).map((group) => [group.id, group]));
  const tabButton = (tab: Tab) => (
    <div
      key={tab.id}
      role="tab"
      tabIndex={0}
      aria-selected={tab.active}
      className={`browser-tab-button${tab.active ? ' is-active' : ''}`}
      onClick={() => void remote.user.activateTab(tab.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') void remote.user.activateTab(tab.id);
      }}
      onAuxClick={(event) => {
        if (event.button === 1) void remote.user.closeTab(tab.id);
      }}
      title={titleFor(tab)}
    >
      <Favicon
        url={tab.url}
        title={titleFor(tab)}
        sourceUrl={tab.url === NEW_TAB_URL ? '/hyper-icon.svg' : tab.favIconUrl}
        loading={tab.status === 'loading'}
      />
      <span>{titleFor(tab)}</span>
      <button
        type="button"
        className="browser-tab-close"
        aria-label={`Close ${titleFor(tab)}`}
        onClick={(event) => {
          event.stopPropagation();
          void remote.user.closeTab(tab.id);
        }}
      ><X size={16} strokeWidth={1.5} absoluteStrokeWidth /></button>
    </div>
  );
  // Each run of tabs in one group sits behind that group's chip, as the browser draws it. The strip's
  // grid gives each chip its own width, and each tab a column that shrinks evenly with the rest.
  const strip: ReactNode[] = [];
  const columns: string[] = [];
  for (let index = 0; index < tabs.length;) {
    const tab = tabs[index]!;
    const group = groups.get(tab.groupId);
    if (!group) {
      strip.push(tabButton(tab));
      columns.push('var(--tab-track)');
      index += 1;
      continue;
    }
    let end = index;
    while (end < tabs.length && tabs[end]!.groupId === group.id) end += 1;
    const shownTabs = group.collapsed ? 0 : end - index;
    columns.push('max-content', ...Array<string>(shownTabs).fill('var(--tab-track)'));
    strip.push(
      <div
        key={`group-${group.id}`}
        role="group"
        aria-label={group.title || 'Unnamed group'}
        className={`browser-tab-group${group.collapsed ? ' is-collapsed' : ''}`}
        style={{ '--tab-group-colour': `var(--tab-group-${group.color})`, gridColumn: `span ${1 + shownTabs}` } as CSSProperties}
      >
        <button
          type="button"
          className="browser-tab-group-chip"
          onClick={() => void remote.user.toggleGroup(group.id)}
          aria-expanded={!group.collapsed}
          aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${group.title || 'unnamed'} tab group`}
        >
          {group.title || <span className="browser-tab-group-dot" />}
        </button>
        {!group.collapsed && tabs.slice(index, end).map(tabButton)}
      </div>,
    );
    index = end;
  }

  return (
    <div
      className="hyper-browser-window"
      aria-label={`Hyper live browser sandbox styled as ${appearance.label}`}
      data-browser={appearance.browser}
      data-platform={appearance.platform}
      data-theme={appearance.theme}
    >
      {/* The tabs share the window's title bar, as Chromium browsers draw them. */}
      <div className="hyper-browser-tabs" inert={welcomeOpen}>
        <div className="browser-window-controls" aria-hidden="true"><i /><i /><i /></div>
        <div className="browser-tab-list" role="tablist" aria-label="Browser tabs" ref={tabListRef} style={{ gridTemplateColumns: columns.join(' ') }}>{strip}</div>
        <button type="button" className="browser-tab-add" onClick={() => void remote.user.openTab(DEMO_WINDOW_ID)} aria-label="New browser tab">
          <Plus size={24} strokeWidth={1.25} absoluteStrokeWidth />
        </button>
        <span className="browser-window-actions" aria-hidden="true">
          <i><CaptionGlyph path="M0 5.5h10" /></i>
          <i><CaptionGlyph path="M1.5 .5h7a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z" /></i>
          <i><CaptionGlyph path="M.5 .5l9 9M9.5 .5l-9 9" /></i>
        </span>
      </div>

      <div className="hyper-browser-toolbar" inert={welcomeOpen}>
        <button type="button" className="browser-toolbar-button" disabled={!history?.canGoBack} onClick={() => activeTab && void remote.user.goBack(activeTab.id)} aria-label="Go back">
          <ArrowLeft size={24} strokeWidth={1.5} absoluteStrokeWidth />
        </button>
        {/* The browser shows forward only once there is somewhere to go. */}
        {history?.canGoForward && (
          <button type="button" className="browser-toolbar-button" onClick={() => activeTab && void remote.user.goForward(activeTab.id)} aria-label="Go forward">
            <ArrowRight size={24} strokeWidth={1.5} absoluteStrokeWidth />
          </button>
        )}
        <button type="button" className="browser-toolbar-button" disabled={!activeTab} onClick={() => activeTab && void remote.user.reload(activeTab.id)} aria-label="Reload page">
          <RotateCw size={19} strokeWidth={1.5} absoluteStrokeWidth />
        </button>
        <AddressBar url={activeTab?.url} onNavigate={navigate} />
      </div>

      <div
        ref={contentRef}
        className="hyper-browser-content"
        inert={welcomeOpen}
        style={sidebarWidth === null ? undefined : { gridTemplateColumns: `minmax(0, 1fr) ${sidebarWidth}px` }}
      >
        <div className="browser-page-area">
          {pages.map((tab) => {
            // A tab keeps its page while the next one loads, but a new tab has none until its first commits.
            const url = tab.url || tab.pendingUrl;
            if (!url) return null;
            const help = demoHelpTarget(url);
            return url === NEW_TAB_URL
              ? <NewTabFrame key={tab.id} active={tab.active} openPort={openPort} tab={tab} />
              : help
                ? <HelpFrame key={tab.id} active={tab.active} openPort={openPort} tab={tab} target={help} />
                : <WebPage key={tab.id} active={tab.active} openPort={openPort} tab={tab} theme={appearance.theme} url={url} user={remote.user} />;
          })}
        </div>
        <aside className="browser-extension" aria-label="Hyper extension">
          <div
            className="browser-content-resize-handle"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={resizeSidebar}
            onPointerUp={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
            onPointerCancel={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
          />
          <Sidebar />
        </aside>
      </div>
      {welcomeOpen && (
        <div className="demo-welcome-overlay">
          <section className="demo-welcome-card" role="dialog" aria-modal="true" aria-label="Welcome to the Hyper live demo">
            <img className="demo-welcome-icon" src="/hyper-icon.svg" alt="" />
            <p>
              The best way to understand Hyper is to see it live. This is a fully-functional live demo of Hyper - press 'Start' to follow a walkthrough, then feel free to navigate, dragdrop, and play with all the features.
            </p>
            <button type="button" className="demo-welcome-start" onClick={startTour} autoFocus>
              Start <Play size={15} fill="currentColor" aria-hidden="true" />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
