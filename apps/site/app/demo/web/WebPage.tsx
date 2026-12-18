'use client';

import {
  useCallback,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { connectDemoPageMedia, type DemoPagePlayer, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import { demoWebPage, pageColorScheme, type SiteKind } from './catalogue';
import type { BrowserTab, SiteProps } from './types';
import Calendar from './sites/Calendar';
import Chart from './sites/Chart';
import Docs from './sites/Docs';
import Flights from './sites/Flights';
import Generic from './sites/Generic';
import GitHub from './sites/GitHub';
import Gmail from './sites/Gmail';
import GoogleDoc from './sites/GoogleDoc';
import GoogleSearch from './sites/GoogleSearch';
import Jira from './sites/Jira';
import Learning from './sites/Learning';
import News from './sites/News';
import Npm from './sites/Npm';
import Quote from './sites/Quote';
import Recipe from './sites/Recipe';
import Slack from './sites/Slack';
import Stays from './sites/Stays';
import TravelGuide from './sites/TravelGuide';
import Wikipedia from './sites/Wikipedia';
import YouTube from './sites/YouTube';
import YouTubeMusic from './sites/YouTubeMusic';
import './web.css';

const sites: Record<SiteKind, ComponentType<SiteProps>> = {
  calendar: Calendar,
  chart: Chart,
  docs: Docs,
  flights: Flights,
  generic: Generic,
  github: GitHub,
  gmail: Gmail,
  googleDoc: GoogleDoc,
  googleSearch: GoogleSearch,
  jira: Jira,
  learning: Learning,
  news: News,
  npm: Npm,
  quote: Quote,
  recipe: Recipe,
  slack: Slack,
  stays: Stays,
  travelGuide: TravelGuide,
  wikipedia: Wikipedia,
  youtube: YouTube,
  youtubeMusic: YouTubeMusic,
};

type Disposition = 'background' | 'current' | 'foreground';

/** Where a click on a link opens it, as Chromium reads the modifier keys and button. */
function dispositionFor(event: ReactMouseEvent, target: string | null): Disposition {
  const newTab = event.metaKey || event.ctrlKey || event.button === 1;
  if (newTab) return event.shiftKey ? 'foreground' : 'background';
  return event.shiftKey || target === '_blank' ? 'foreground' : 'current';
}

/** The link `event` landed on, when it is one the page can follow. */
const linkAt = (event: { target: EventTarget }) =>
  event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;

/** Turns this page's link and form presses into what the fake browser does with them. */
function usePageNavigation(tab: BrowserTab, url: URL, user: RemoteFakeBrowser['user']) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string>();

  const follow = (href: string, disposition: Disposition) => {
    const destination = new URL(href, url);
    const sameDocument = disposition === 'current' && destination.hash &&
      `${destination.origin}${destination.pathname}${destination.search}` === `${url.origin}${url.pathname}${url.search}`;
    if (sameDocument) {
      scrollRef.current?.querySelector(`#${CSS.escape(decodeURIComponent(destination.hash.slice(1)))}`)?.scrollIntoView({ behavior: 'smooth' });
    }
    void user.followLink(tab.id, destination.href, disposition);
  };

  // Links are caught on the way down, so a page's own handlers can never let one reach the visitor's browser.
  return {
    onAuxClick: (event: ReactMouseEvent) => {
      const link = linkAt(event);
      if (!link || event.button !== 1) return;
      event.preventDefault();
      follow(link.getAttribute('href')!, dispositionFor(event, link.target));
    },
    onClick: (event: ReactMouseEvent) => {
      const link = linkAt(event);
      if (!link || event.button !== 0) return;
      event.preventDefault();
      follow(link.getAttribute('href')!, dispositionFor(event, link.target));
    },
    // A press of the middle button would start the visitor's browser autoscrolling.
    onMouseDown: (event: ReactMouseEvent) => {
      if (event.button === 1 && linkAt(event)) event.preventDefault();
    },
    onMouseOut: () => setStatus(undefined),
    onMouseOver: (event: ReactMouseEvent) => {
      const link = linkAt(event);
      setStatus(link ? new URL(link.getAttribute('href')!, url).href : undefined);
    },
    onSubmit: (event: FormEvent<HTMLDivElement>) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      event.preventDefault();
      const form = event.target;
      const action = new URL(form.getAttribute('action') ?? url.href, url);
      action.search = new URLSearchParams(
        [...new FormData(form)].flatMap(([name, value]) => typeof value === 'string' ? [[name, value]] : []),
      ).toString();
      void user.followLink(tab.id, action.href, 'current');
    },
    scrollRef,
    status,
  };
}

interface WebPageProps {
  active: boolean;
  /** Opens a port to the fake browser, for the page's content script to connect over. */
  openPort: () => MessagePort;
  tab: BrowserTab;
  /** The browser's theme, which pages of sites with a dark mode follow. */
  theme: 'dark' | 'light';
  /** The address the tab shows. */
  url: string;
  user: RemoteFakeBrowser['user'];
}

/**
 * What a tab shows: the demo web's page at its address, in a viewport of its
 * own that keeps its scroll while the tab is in the background. Its links
 * and forms go through the fake browser, as a real page's would, so the
 * sidebar sees every navigation.
 */
export default function WebPage({ active, openPort, tab, theme, url, user }: WebPageProps) {
  const page = demoWebPage(url) ?? demoWebPage('https://example.com/')!;
  const navigation = usePageNavigation(tab, page.url, user);
  const tabId = tab.id;
  const address = page.url.href;
  const media = useCallback(
    (player: DemoPagePlayer) => connectDemoPageMedia(openPort(), { tabId, url: address }, player),
    [address, openPort, tabId],
  );
  const Site = sites[page.kind];
  return (
    <div className="web-viewport" hidden={!active}>
      <div
        // A new address is a new document, which starts at the top.
        key={page.url.href}
        ref={navigation.scrollRef}
        className="web-scroll"
        data-quiet-content="true"
        data-color-scheme={pageColorScheme(page, theme)}
        onAuxClickCapture={navigation.onAuxClick}
        onClickCapture={navigation.onClick}
        onMouseDown={navigation.onMouseDown}
        onMouseOut={navigation.onMouseOut}
        onMouseOver={navigation.onMouseOver}
        onSubmit={navigation.onSubmit}
      >
        <Site media={media} page={page} tab={tab} user={user} />
      </div>
      {navigation.status && <div className="web-status" role="status">{navigation.status}</div>}
    </div>
  );
}
