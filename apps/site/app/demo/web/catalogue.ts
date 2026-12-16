import { demoProfile, demoProfilePages } from 'hyper-sidebar/demo';
import { helpDocumentTitle } from 'hyper-sidebar/help/topics';
import { demoHelpTarget } from './help';

/** The kinds of site the demo web imitates, each drawn by its own page in `sites/`. */
export type SiteKind =
  | 'calendar'
  | 'chart'
  | 'docs'
  | 'flights'
  | 'generic'
  | 'github'
  | 'gmail'
  | 'googleDoc'
  | 'googleSearch'
  | 'jira'
  | 'learning'
  | 'news'
  | 'npm'
  | 'quote'
  | 'recipe'
  | 'slack'
  | 'stays'
  | 'travelGuide'
  | 'wikipedia'
  | 'youtube'
  | 'youtubeMusic';

/**
 * The colour schemes a site draws, as the real site offers them: `light` or
 * `dark` alone, or `both`, when it has a dark mode, which the page shows
 * while the browser's theme is dark.
 */
type SiteColorSchemes = 'both' | 'dark' | 'light';

const siteColorSchemes: Record<SiteKind, SiteColorSchemes | ((host: string) => SiteColorSchemes)> = {
  calendar: 'both',
  // TradingView's lookalike draws its dark theme only.
  chart: 'dark',
  // Rive's documentation opens dark until a visitor chooses otherwise.
  docs: 'dark',
  flights: 'light',
  generic: 'light',
  github: 'both',
  gmail: 'both',
  googleDoc: 'light',
  googleSearch: 'both',
  jira: 'both',
  learning: (host) => host === 'mathsisfun.com' ? 'both' : 'light',
  news: 'light',
  npm: 'both',
  quote: 'both',
  recipe: 'light',
  slack: 'both',
  stays: 'light',
  travelGuide: (host) => host === 'visitgreece.gr' ? 'both' : 'light',
  wikipedia: 'both',
  youtube: 'both',
  youtubeMusic: 'dark',
};

/** The colour scheme `page` draws in a browser whose theme is `browser`. */
export function pageColorScheme(page: DemoWebPage, browser: 'dark' | 'light'): 'dark' | 'light' {
  const schemes = siteColorSchemes[page.kind];
  const offered = typeof schemes === 'function' ? schemes(page.url.hostname.replace(/^www\./, '')) : schemes;
  return offered === 'both' ? browser : offered;
}

/** A page of the demo web: what a tab at its address shows and is titled. */
export interface DemoWebPage {
  kind: SiteKind;
  title: string;
  url: URL;
}

/** The web's search engine, which the address bar and Hyper's default-engine search both use. */
export const SEARCH_URL = 'https://www.google.com/search?q=';

/** Every page the demo profile names, which are the only pages demo sites link to. */
export const profilePages = demoProfilePages(demoProfile);

/** An address as the catalogue keys it: without its fragment. */
const key = (url: URL) => `${url.origin}${url.pathname}${url.search}`;

const profileTitles = new Map(profilePages.map((page) => [key(new URL(page.url)), page.title]));

const siteKinds: [test: (host: string, path: string) => boolean, kind: SiteKind][] = [
  [(host, path) => /(^|\.)google\.[a-z.]+$/.test(host) && path === '/search', 'googleSearch'],
  [(host) => host === 'mail.google.com', 'gmail'],
  [(host) => host === 'calendar.google.com', 'calendar'],
  [(host) => host === 'docs.google.com', 'googleDoc'],
  [(host) => host === 'app.slack.com', 'slack'],
  [(host) => host === 'github.com', 'github'],
  [(host) => host.endsWith('.atlassian.net'), 'jira'],
  [(host) => host === 'npmjs.com', 'npm'],
  [(host) => ['bloomberg.com', 'cnbc.com', 'ft.com', 'marketwatch.com', 'reuters.com'].includes(host), 'news'],
  [(host) => host === 'finance.yahoo.com', 'quote'],
  [(host) => host === 'tradingview.com', 'chart'],
  [(host) => host === 'music.youtube.com', 'youtubeMusic'],
  [(host) => host === 'youtube.com', 'youtube'],
  [(host) => host === 'lonelyplanet.com' || host === 'visitgreece.gr', 'travelGuide'],
  [(host) => host === 'skyscanner.net', 'flights'],
  [(host) => host === 'booking.com' || host.startsWith('airbnb.'), 'stays'],
  [(host) => host === 'rive.app', 'docs'],
  [(host, path) => ['khanacademy.org', 'mathsisfun.com', 'nrich.maths.org', 'youcubed.org'].includes(host)
    || (host === 'bbc.co.uk' && path.startsWith('/bitesize')), 'learning'],
  [(host) => host.endsWith('wikipedia.org'), 'wikipedia'],
  [(host) => host === 'bbcgoodfood.com', 'recipe'],
];

/** Words from the end of a path, as a page names itself: `Number_sense` reads "Number sense". */
export const pathTitle = (url: URL) => decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? url.hostname)
  .replace(/\.html?$/, '')
  .replace(/[_-]+/g, ' ');

/** A site's name from its host: `www.lonelyplanet.com` reads "Lonelyplanet". */
const siteName = (host: string) => {
  const name = host.split('.').at(-2) ?? host;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** The title a page the profile does not name gives itself. */
function inventedTitle(kind: SiteKind, url: URL): string {
  const host = url.hostname.replace(/^www\./, '');
  switch (kind) {
    case 'googleSearch': {
      const query = url.searchParams.get('q')?.trim();
      return query ? `${query} - Google Search` : 'Google';
    }
    case 'github': return url.pathname.split('/').filter(Boolean).slice(0, 2).join('/') || 'GitHub';
    case 'wikipedia': return `${pathTitle(url)} - Wikipedia`;
    case 'generic': return siteName(host);
    default: return url.pathname.length > 1 ? `${pathTitle(url)} - ${siteName(host)}` : siteName(host);
  }
}

/** The page at `address`: one the profile names, or one its site draws for any of its addresses. */
export function demoWebPage(address: string): DemoWebPage | undefined {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  const host = url.hostname.replace(/^www\./, '');
  const kind = siteKinds.find(([test]) => test(host, url.pathname))?.[1] ?? 'generic';
  return { kind, title: profileTitles.get(key(url)) ?? inventedTitle(kind, url), url };
}

/**
 * Whether a kind of page has a player Hyper should find while its tab is in
 * the background, so the demo draws it before the tab is first shown.
 */
export const playsInBackground = (kind: SiteKind | undefined): boolean => kind === 'youtubeMusic';

/** What the fake browser shows for a tab loading `url`: the demo web page's title, or a help topic's. */
export function demoWebPageInfo(url: string): { title: string } | undefined {
  const help = demoHelpTarget(url);
  if (help) return { title: helpDocumentTitle(help.topic) };
  const page = demoWebPage(url);
  return page ? { title: page.title } : undefined;
}

/** The profile's pages that match words of `query`, most matched first: the demo web is only what the profile knows. */
export function searchDemoWeb(query: string): DemoWebPage[] {
  // Short words, such as "in" or "for", would match nearly every page.
  const words = query.toLowerCase().split(/[^a-z\d]+/).filter((word) => word.length > 2);
  return profilePages
    .filter((page) => !page.url.startsWith(SEARCH_URL))
    .map((page) => {
      const title = page.title.toLowerCase();
      const url = page.url.toLowerCase();
      const score = words.reduce((total, word) => total + (title.includes(word) ? 2 : url.includes(word) ? 1 : 0), 0);
      return { page: demoWebPage(page.url)!, score };
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((match) => match.page);
}
