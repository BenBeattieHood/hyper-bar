'use client';

import { createContext, useContext, useEffect, useState, type CSSProperties } from 'react';

const fallbackColours = [
  '#c9513b',
  '#22776c',
  '#3c6e9f',
  '#8d5e3d',
  '#a34161',
  '#697538',
] as const;

/** The colour `url` always gets, by the sum of its character codes. */
function fallbackColourFor(url: string): string {
  const total = Array.from(url).reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return fallbackColours[total % fallbackColours.length] ?? fallbackColours[0];
}

/** The tab fields the favicon helpers read, so callers can pass any tab shape. */
export interface FaviconTab {
  id?: number;
  status?: string;
}

/**
 * Whether the browser's `_favicon` service can be asked for page icons.
 * Only an extension page has one, so an embedder without it, such as the site's demos,
 * turns this off and icons go straight to their initial instead of failing a request each.
 */
export const FaviconServiceContext = createContext(true);

/** Supplies an optional same-origin icon source where a browser has no `_favicon` service. */
export const FaviconSourceContext = createContext<(pageUrl: string) => string | undefined>(() => undefined);

/**
 * The root extension resources resolve against: the extension's own origin,
 * or the page's when the sidebar runs outside an extension.
 * A server render has neither, so it uses a placeholder whose icons fail to the initial.
 */
function extensionRoot(): string {
  const runtime = (globalThis as { browser?: { runtime?: { getURL?: (path: string) => string } } }).browser?.runtime;
  return runtime?.getURL?.('/') ?? `${globalThis.location?.origin ?? 'https://hyper.invalid'}/`;
}

function initialFor(title: string, url: string): string {
  const trimmedTitle = title.trim();
  if (trimmedTitle) return trimmedTitle.slice(0, 1).toLocaleUpperCase();
  try {
    return new URL(url).hostname.slice(0, 1).toLocaleUpperCase() || '?';
  } catch {
    return '?';
  }
}

interface FaviconProps {
  audioState?: FaviconAudioState;
  loading?: boolean;
  url: string;
  title: string;
  size?: 'small' | 'large';
  sourceUrl?: string;
}

export type FaviconAudioState = 'paused' | 'playing';

export type FaviconAudioStates = Readonly<Record<
  number,
  FaviconAudioState | undefined
>>;

export function faviconAudioStateForTabs(
  tabs: readonly FaviconTab[],
  states: FaviconAudioStates,
): FaviconAudioState | undefined {
  let paused = false;
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    const state = states[tab.id];
    if (state === 'playing') return 'playing';
    if (state === 'paused') paused = true;
  }
  return paused ? 'paused' : undefined;
}

export function faviconLoadingForTabs(tabs: readonly FaviconTab[]): boolean {
  return tabs.some((tab) => tab.status === 'loading');
}

/**
 * Whether the browser behind `extensionRoot` serves `_favicon`: Chromium browsers do,
 * Firefox and Safari extensions do not.
 */
export function browserHasFaviconService(extensionRoot: string): boolean {
  try {
    const { protocol } = new URL(extensionRoot);
    return protocol !== 'moz-extension:' && protocol !== 'safari-web-extension:';
  } catch {
    return false;
  }
}

/**
 * The icon address `pageUrl` declared, when Hyper may load it itself: inline data,
 * Hyper's own resources, or, only where there is no `_favicon` service, an address on the page's own origin.
 * A page names its icon, and Hyper's request carries Hyper's standing with every site,
 * so where the browser keeps its own `_favicon` copy, Hyper never asks the site.
 */
export function accessibleFaviconSource(
  sourceUrl: string | undefined,
  extensionRoot: string,
  pageUrl: string | undefined,
  faviconService: boolean,
): string | undefined {
  if (!sourceUrl) return undefined;
  const originOf = (url: URL) => `${url.protocol}//${url.host}`;
  try {
    const source = new URL(sourceUrl, extensionRoot);
    if (source.protocol === 'data:') return sourceUrl;
    if (originOf(source) === originOf(new URL(extensionRoot))) return sourceUrl;
    return !faviconService
      && pageUrl
      && (source.protocol === 'https:' || source.protocol === 'http:')
      && originOf(source) === originOf(new URL(pageUrl))
      ? sourceUrl
      : undefined;
  } catch {
    return undefined;
  }
}

export function Favicon({
  audioState,
  loading = false,
  url,
  title,
  size = 'small',
  sourceUrl,
}: FaviconProps) {
  const root = extensionRoot();
  const faviconService = useContext(FaviconServiceContext) && browserHasFaviconService(root);
  const sourceForPage = useContext(FaviconSourceContext);
  const accessibleSource = accessibleFaviconSource(sourceUrl ?? sourceForPage(url), root, url, faviconService);
  const fallbackSrc = new URL(
    `_favicon/?pageUrl=${encodeURIComponent(url)}&size=${size === 'large' ? 32 : 16}`,
    root,
  ).href;
  const [sourceFailed, setSourceFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setSourceFailed(false);
    setFallbackFailed(false);
  }, [accessibleSource, fallbackSrc]);

  const usingSource = Boolean(accessibleSource && !sourceFailed);
  const src = usingSource ? accessibleSource as string : fallbackSrc;
  const showingFallbackText = !usingSource && (fallbackFailed || !faviconService);

  return (
    <span
      className={`favicon favicon-${size}${showingFallbackText ? '' : ' has-image'}${loading ? ' is-loading' : ''}`}
      style={{ '--favicon-colour': fallbackColourFor(url) } as CSSProperties}
      aria-hidden="true"
    >
      <span className="favicon-visual">
        {!showingFallbackText && (
          <img
            src={src}
            alt=""
            onError={() => {
              if (usingSource) setSourceFailed(true);
              else setFallbackFailed(true);
            }}
            draggable={false}
          />
        )}
        {showingFallbackText && <span>{initialFor(title, url)}</span>}
      </span>
      {audioState && !loading && (
        <svg
          className={`favicon-audio-overlay is-${audioState}`}
          data-audio-equaliser="true"
          data-audio-state={audioState}
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <rect className="audio-equaliser-outer is-left" x="1" y="2" width="2" height="6" rx="1" />
          <rect className="audio-pause-half is-left" x="4" y="4" width="2" height="4" rx="1" />
          <rect className="audio-pause-half is-right" x="4" y="4" width="2" height="4" rx="1" />
          <rect className="audio-equaliser-outer is-right" x="7" y="3" width="2" height="5" rx="1" />
        </svg>
      )}
      {loading && <span className="favicon-loading-spinner" data-loading-spinner="true" />}
    </span>
  );
}