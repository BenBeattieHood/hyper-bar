'use client';

import { useEffect, useState } from 'react';

export type DemoBrowser = 'brave' | 'chrome' | 'edge' | 'firefox' | 'other';
export type DemoTheme = 'dark' | 'light';
export type DemoPlatform = 'mac' | 'other' | 'windows';

export interface BrowserAppearance {
  browser: DemoBrowser;
  label: string;
  platform: DemoPlatform;
  theme: DemoTheme;
}

const labels: Record<DemoBrowser, string> = {
  brave: 'Brave',
  chrome: 'Chrome',
  edge: 'Edge',
  firefox: 'Firefox',
  other: 'Browser',
};

const platforms: readonly DemoPlatform[] = ['mac', 'other', 'windows'];

/** The visitor's operating system, whose window frame the sandbox draws around its tabs; `?platform=` previews another. */
function detectPlatform(): DemoPlatform {
  const requested = new URLSearchParams(location.search).get('platform');
  if (platforms.includes(requested as DemoPlatform)) return requested as DemoPlatform;
  const platform = navigator.platform || navigator.userAgent;
  if (/Mac|iPhone|iPad|iPod/i.test(platform)) return 'mac';
  if (/Win/i.test(platform)) return 'windows';
  return 'other';
}

/** The visitor's browser, whose frame and accent colour the sandbox imitates. */
function browserFromUserAgent(): DemoBrowser {
  const ua = navigator.userAgent;
  if (/Edg(?:e|A|iOS)?\//i.test(ua)) return 'edge';
  if (/Firefox|FxiOS\//i.test(ua)) return 'firefox';
  if (/Chrome|CriOS\//i.test(ua)) return 'chrome';
  return 'other';
}

export function useBrowserAppearance(): BrowserAppearance {
  const [browser, setBrowser] = useState<DemoBrowser>('other');
  const [theme, setTheme] = useState<DemoTheme>('light');
  const [platform, setPlatform] = useState<DemoPlatform>('other');

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    // `?theme=` previews the other theme regardless of the visitor's preference.
    const requestedTheme = new URLSearchParams(location.search).get('theme');
    const updateTheme = () => setTheme(requestedTheme === 'dark' || requestedTheme === 'light' ? requestedTheme : media.matches ? 'dark' : 'light');
    updateTheme();
    media.addEventListener('change', updateTheme);

    setPlatform(detectPlatform());
    setBrowser(browserFromUserAgent());

    let disposed = false;
    const brave = (navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }).brave;
    brave?.isBrave?.().then((isBrave) => {
      if (!disposed && isBrave) setBrowser('brave');
    }).catch(() => undefined);

    return () => {
      disposed = true;
      media.removeEventListener('change', updateTheme);
    };
  }, []);

  return { browser, label: labels[browser], platform, theme };
}
