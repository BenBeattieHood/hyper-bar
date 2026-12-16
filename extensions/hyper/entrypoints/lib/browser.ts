import type { browser as wxtBrowser } from 'wxt/browser';

type BrowserApi = typeof wxtBrowser;

/** The extension API this context runs against: the browser's own, a test's stub, or the site's in-memory fake. */
function currentBrowser(): BrowserApi {
  const scope = globalThis as unknown as { browser?: BrowserApi; chrome?: BrowserApi };
  return (scope.browser ?? scope.chrome) as BrowserApi;
}

/**
 * Every member is read from the global at the moment it is used, never bound at
 * import, so a test can stub the API per case and the site can install its fake
 * after this module has loaded.
 */
export const browser: BrowserApi = new Proxy({} as BrowserApi, {
  get: (_target, key) => Reflect.get(currentBrowser() ?? {}, key),
  has: (_target, key) => key in (currentBrowser() ?? {}),
  ownKeys: () => Reflect.ownKeys(currentBrowser() ?? {}),
  getOwnPropertyDescriptor: (_target, key) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(currentBrowser() ?? {}, key);
    // The empty target holds nothing, so every forwarded member must report as configurable.
    return descriptor && { ...descriptor, configurable: true };
  },
});
