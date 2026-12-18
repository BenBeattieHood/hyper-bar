/** The real root favicon of a mocked HTTP(S) site, when used in the live demo. */
export function demoFaviconSource(pageUrl: string): string | undefined {
  try {
    const page = new URL(pageUrl);
    if (page.protocol !== 'http:' && page.protocol !== 'https:') return undefined;
    return new URL('/favicon.ico', page).href;
  } catch {
    return undefined;
  }
}