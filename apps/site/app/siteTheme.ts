export type SiteTheme = 'dark' | 'light';

/** Where the home page keeps the theme a visitor picked; without one it follows the device. */
export const SITE_THEME_KEY = 'hyper-site-theme';

/** The theme the visitor picked, or the device's when they have not picked one or storage is blocked. */
export function resolveSiteTheme(): SiteTheme {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(SITE_THEME_KEY);
  } catch {
    // Storage can be blocked, as in some private windows; the device's theme still applies.
  }
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Sets the theme on the page before it first paints, so a visitor who picked
 * the other theme never sees a flash of the device's. The demo's frame
 * inherits the page's colour scheme, so it follows too.
 */
export const SITE_THEME_SCRIPT = `(function(){var t=null;try{t=localStorage.getItem(${JSON.stringify(SITE_THEME_KEY)})}catch(e){}if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t})()`;
