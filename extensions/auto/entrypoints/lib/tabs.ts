import { browser } from 'wxt/browser';

/**
 * A page the browser will not let an extension drive with chrome.debugger, by what the user would call it.
 * A custom New Tab page from another extension still reports `chrome://newtab/`, so it counts as the New Tab page.
 */
type BlockedPage = 'newTab' | 'browser' | 'extension' | 'store';

const BLOCKED_PAGE_NAMES: Record<BlockedPage, string> = {
  newTab: 'the New Tab page',
  browser: 'browser pages',
  extension: "other extensions' pages",
  store: 'the extension store',
};

const NEW_TAB_HOSTS = new Set(['newtab', 'new-tab-page', 'local-ntp']);
const EXTENSION_PROTOCOLS = new Set(['chrome-extension:', 'extension:']);
const BROWSER_PROTOCOLS = new Set([
  'chrome:', 'chrome-untrusted:', 'chrome-search:', 'devtools:', 'view-source:', 'edge:', 'brave:', 'opera:', 'vivaldi:',
]);
const BLANK_URL = 'about:blank';

/** The URL, when it parses. */
function parseUrl(url: string | undefined): URL | undefined {
  if (!url) return undefined;
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

/** Whether the page is a web page: `http:`, `https:` or `file:`. */
function isWebPage(url: URL): boolean {
  return ['http:', 'https:', 'file:'].includes(url.protocol);
}

/** Whether the web page is an extension store, which the browser keeps extensions away from. */
function isStorePage(url: URL): boolean {
  const host = url.hostname;
  if (host === 'chromewebstore.google.com' || host === 'microsoftedge.microsoft.com') return true;
  return host === 'chrome.google.com' && url.pathname.startsWith('/webstore');
}

/** Which page the browser keeps extensions from, or undefined for a web page or a tab with no page, such as `about:blank`. */
function blockedPage(url: URL | undefined): BlockedPage | undefined {
  if (!url) return undefined;
  if (isWebPage(url)) return isStorePage(url) ? 'store' : undefined;
  if (EXTENSION_PROTOCOLS.has(url.protocol)) return 'extension';
  if (!BROWSER_PROTOCOLS.has(url.protocol)) return undefined;
  return NEW_TAB_HOSTS.has(url.hostname) ? 'newTab' : 'browser';
}

/** The pages chrome.debugger may drive and that are worth recording: web pages other than the extension stores. */
export function isRecordableUrl(url: string | undefined): boolean {
  const parsed = parseUrl(url);
  return parsed !== undefined && isWebPage(parsed) && !isStorePage(parsed);
}

/** Why the recorder cannot record the page at `url`. */
export function unrecordableMessage(url: string | undefined): string {
  const blocked = blockedPage(parseUrl(url));
  return blocked
    ? `Browsers do not let extensions record on ${BLOCKED_PAGE_NAMES[blocked]}.`
    : 'Open a web page in this window to record on it.';
}

/** Why an automation that does not start by going to a page cannot run on the page at `url`. */
export function unplayableMessage(url: string | undefined): string {
  const blocked = blockedPage(parseUrl(url));
  const reason = blocked
    ? `Browsers do not let extensions run on ${BLOCKED_PAGE_NAMES[blocked]}.`
    : 'Automations can only run on web pages.';
  return `${reason} Start the automation with a Go to step to run it from here.`;
}

/**
 * The web page a typed address names, as Go to opens it: `example.com` is `https://example.com/`, and a local host is
 * `http:`. Throws with what to type instead when it names no web page, or one the browser keeps extensions from.
 */
export function webAddress(typed: string): string {
  const text = typed.trim();
  if (text === '') throw new Error('Type a web address, such as example.com.');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(text);
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/:]+:\d+(\/|$)/.test(text);
  const url = parseUrl(hasScheme ? text : `${local ? 'http' : 'https'}://${text}`);
  const blocked = blockedPage(url);
  if (blocked) throw new Error(`Browsers do not let extensions record on ${BLOCKED_PAGE_NAMES[blocked]}.`);
  const named = hasScheme || local ? Boolean(url?.hostname) : Boolean(url?.hostname.includes('.'));
  if (!url || !isWebPage(url) || (url.protocol !== 'file:' && !named)) {
    throw new Error(`${text} is not a web address. Type one such as example.com.`);
  }
  return url.href;
}

export interface CurrentTab {
  id: number;
  title?: string;
  url?: string;
}

/** The window's active tab, when it has an id. */
export async function currentTab(windowId: number): Promise<CurrentTab | undefined> {
  const [tab] = await browser.tabs.query({ active: true, windowId });
  return tab?.id === undefined ? undefined : { id: tab.id, title: tab.title, url: tab.url };
}

/** Opens `url` in the tab, as if the user typed it in the address bar. */
export async function openInTab(tabId: number, url: string): Promise<void> {
  await browser.tabs.update(tabId, { url });
}

const BLANK_TIMEOUT_MS = 5000;
const BLANK_POLL_MS = 50;

/**
 * Replaces the tab's page with a blank one, which chrome.debugger may drive, and resolves once it has loaded.
 * A run that starts by going to a page uses it to leave a page the browser keeps extensions from, such as the New Tab page.
 */
export async function openBlankPage(tabId: number): Promise<void> {
  await browser.tabs.update(tabId, { url: BLANK_URL });
  const deadline = Date.now() + BLANK_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const tab = await browser.tabs.get(tabId);
    if (tab.url === BLANK_URL && tab.status === 'complete') return;
    await new Promise((resolve) => setTimeout(resolve, BLANK_POLL_MS));
  }
  throw new Error('The tab did not leave its page for a blank one.');
}
