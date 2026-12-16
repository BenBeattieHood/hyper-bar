import type { ContextInfo, FakeBrowserOptions } from './types';

/** The calling context, as an API method sees it. */
export interface Caller {
  context: ContextInfo;
  key: number;
}

// A method takes whatever its namespace takes in Chrome.
export type Method = (caller: Caller, ...args: any[]) => unknown;

/** One namespace's slice of the fake: its calls keyed `namespace.call`, its events and its constants. */
export interface Domain {
  constants?: Record<string, Record<string, unknown>>;
  events: readonly string[];
  methods: Record<string, Method>;
}

/** What every domain shares: the clock, event dispatch, and change notification for watchers. */
export interface Core {
  emit(event: string, ...args: unknown[]): void;
  /** Tells watchers the browser's visible state changed. */
  changed(): void;
  now(): number;
  options: FakeBrowserOptions;
}

/** Copies a value the way crossing into the extension would, so no caller holds the fake's own state. */
export function clone<T>(value: T): T {
  return value === undefined ? value : structuredClone(value);
}

/** Matches a Chrome match pattern such as `https://*.example.com/*` or `<all_urls>`. */
export function matchesPattern(pattern: string, url: string): boolean {
  if (pattern === '<all_urls>') return /^(https?|file|ftp|wss?):/.test(url);
  const match = /^(\*|[a-z-]+):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!match) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const [, scheme, host, path] = match as unknown as [string, string, string, string];
  const protocol = parsed.protocol.slice(0, -1);
  if (scheme === '*' ? !['http', 'https', 'ws', 'wss'].includes(protocol) : scheme !== protocol) return false;
  if (host !== '*') {
    const hostname = parsed.hostname;
    if (host.startsWith('*.')) {
      const base = host.slice(2);
      if (hostname !== base && !hostname.endsWith(`.${base}`)) return false;
    } else if (hostname !== host) {
      return false;
    }
  }
  return globMatches(path, `${parsed.pathname}${parsed.search}`);
}

/** Matches `*` against any run of characters, as Chrome's title and path patterns do. */
export function globMatches(glob: string, text: string): boolean {
  const pattern = glob.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${pattern}$`, 'i').test(text);
}
