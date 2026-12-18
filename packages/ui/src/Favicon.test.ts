import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  accessibleFaviconSource,
  browserHasFaviconService,
  Favicon,
  FaviconServiceContext,
  FaviconSourceContext,
  faviconAudioStateForTabs,
  faviconLoadingForTabs,
} from './Favicon';

describe('accessibleFaviconSource', () => {
  const extensionRoot = 'chrome-extension://hyper-extension/';
  const page = 'https://example.com/docs';

  it('knows which browsers serve _favicon', () => {
    expect(browserHasFaviconService(extensionRoot)).toBe(true);
    expect(browserHasFaviconService('moz-extension://hyper-extension/')).toBe(false);
    expect(browserHasFaviconService('safari-web-extension://hyper-extension/')).toBe(false);
  });

  it('rejects private resources owned by another extension', () => {
    expect(accessibleFaviconSource(
      'chrome-extension://another-extension/img/icon_64.png',
      extensionRoot,
      page,
      true,
    )).toBeUndefined();
    expect(accessibleFaviconSource(
      'moz-extension://another-extension/icon.svg',
      'moz-extension://hyper-extension/',
      page,
      false,
    )).toBeUndefined();
  });

  it('keeps data and current-extension favicon sources', () => {
    expect(accessibleFaviconSource('data:image/png;base64,AA==', extensionRoot, page, true))
      .toBe('data:image/png;base64,AA==');
    expect(accessibleFaviconSource(
      'chrome-extension://hyper-extension/icon.png',
      extensionRoot,
      page,
      true,
    )).toBe('chrome-extension://hyper-extension/icon.png');
    expect(accessibleFaviconSource(
      'moz-extension://hyper-extension/icon.svg',
      'moz-extension://hyper-extension/',
      page,
      false,
    )).toBe('moz-extension://hyper-extension/icon.svg');
  });

  it('loads a same-origin icon from the page only without a favicon service', () => {
    expect(accessibleFaviconSource('https://example.com/favicon.ico', extensionRoot, page, true))
      .toBeUndefined();
    expect(accessibleFaviconSource('https://example.com/favicon.ico', extensionRoot, page, false))
      .toBe('https://example.com/favicon.ico');
  });

  it('never loads an icon the page names on another origin', () => {
    for (const source of [
      'https://intranet.test/admin/reboot',
      'http://example.com/favicon.ico',
      'https://cdn.example.com/favicon.ico',
      'javascript:alert(1)',
    ]) {
      expect(accessibleFaviconSource(source, extensionRoot, page, false)).toBeUndefined();
    }
    expect(accessibleFaviconSource('https://example.com/favicon.ico', extensionRoot, undefined, false))
      .toBeUndefined();
  });
});

describe('Favicon', () => {
  beforeEach(() => {
    vi.stubGlobal('browser', {
      runtime: { getURL: (path: string) => `chrome-extension://hyper-extension/${path}` },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders playing and paused equaliser states only for known audio', () => {
    const props = { title: 'Live set', url: 'https://music.example/' };
    const playingMarkup = renderToStaticMarkup(createElement(
      Favicon,
      { ...props, audioState: 'playing' },
    ));
    expect(playingMarkup).toContain('favicon-audio-overlay is-playing');
    expect(playingMarkup).toContain('data-audio-state="playing"');
    expect(playingMarkup.match(/<rect/g)).toHaveLength(4);
    expect(playingMarkup).toContain('audio-equaliser-outer is-left');
    expect(playingMarkup).toContain('audio-pause-half is-left');
    expect(playingMarkup).toContain('audio-pause-half is-right');
    expect(playingMarkup).toContain('audio-equaliser-outer is-right');
    expect(playingMarkup).toContain('viewBox="0 0 10 10"');
    const pausedMarkup = renderToStaticMarkup(createElement(
      Favicon,
      { ...props, audioState: 'paused' },
    ));
    expect(pausedMarkup).toContain('favicon-audio-overlay is-paused');
    expect(pausedMarkup).toContain('data-audio-state="paused"');
    expect(pausedMarkup.match(/<rect/g)).toHaveLength(4);
    expect(renderToStaticMarkup(createElement(Favicon, props)))
      .not.toContain('favicon-audio-overlay');
  });

  it('resolves its fallback icon against the page outside an extension', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('location', { origin: 'https://site.example' });
    const markup = renderToStaticMarkup(createElement(Favicon, { title: 'Docs', url: 'https://docs.example/' }));
    expect(markup).toContain('src="https://site.example/_favicon/?pageUrl=');
  });

  it('draws the initial without asking for an icon where there is no favicon service', () => {
    const favicon = (sourceUrl?: string) => renderToStaticMarkup(createElement(
      FaviconServiceContext,
      { value: false },
      createElement(Favicon, { sourceUrl, title: 'Docs', url: 'https://docs.example/' }),
    ));
    expect(favicon()).not.toContain('<img');
    expect(favicon()).toContain('<span>D</span>');
    expect(favicon('https://docs.example/icon.png')).toContain('src="https://docs.example/icon.png"');
  });

  it('uses an embedder-provided same-origin icon source without a favicon service', () => {
    const favicon = (resolve: (pageUrl: string) => string | undefined) => renderToStaticMarkup(createElement(
      FaviconSourceContext,
      { value: resolve },
      createElement(
        FaviconServiceContext,
        { value: false },
        createElement(Favicon, { title: 'Docs', url: 'https://docs.example/guide' }),
      ),
    ));
    expect(favicon((pageUrl) => `${new URL(pageUrl).origin}/favicon.ico`))
      .toContain('src="https://docs.example/favicon.ico"');
    expect(favicon(() => 'https://icons.example/favicon.ico')).not.toContain('<img');
  });

  it('prefers playing when matching tabs have mixed audio states', () => {
    const tabs = [{ id: 1 }, { id: 2 }];
    expect(faviconAudioStateForTabs(tabs, { 1: 'paused', 2: 'playing' }))
      .toBe('playing');
    expect(faviconAudioStateForTabs(tabs, { 1: 'paused' })).toBe('paused');
    expect(faviconAudioStateForTabs(tabs, {})).toBeUndefined();
  });

  it('dims the icon and replaces audio with a spinner while loading', () => {
    const markup = renderToStaticMarkup(createElement(Favicon, {
      audioState: 'playing',
      loading: true,
      title: 'Loading page',
      url: 'https://example.com/',
    }));
    expect(markup).toContain('favicon-small has-image is-loading');
    expect(markup).toContain('class="favicon-visual"');
    expect(markup).toContain('data-loading-spinner="true"');
    expect(markup).not.toContain('favicon-audio-overlay');
  });

  it('detects loading across matching tabs', () => {
    expect(faviconLoadingForTabs([
      { status: 'complete' },
      { status: 'loading' },
    ])).toBe(true);
    expect(faviconLoadingForTabs([
      { status: 'complete' },
      {},
    ])).toBe(false);
  });
});
