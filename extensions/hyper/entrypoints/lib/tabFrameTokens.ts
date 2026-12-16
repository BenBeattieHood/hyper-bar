import { sessionStorageArea, type SessionStorageArea } from './sessionValues';

export interface TabFrameTokens {
  authorize(tabId: number, token: string): boolean;
  /** The tab's token, issued on first request and kept until the tab closes. */
  issue(tabId: number): Promise<string>;
  /** Tokens are restored before any frame may reconnect with one. */
  ready: Promise<void>;
  removeTab(tabId: number): void;
}

/**
 * Random per-tab tokens that let a web-accessible Hyper page prove Hyper's own
 * content script placed it in a tab. Any website can frame such a page, but
 * only the content script learns its tab's token, which it puts in the frame's
 * URL behind a closed shadow root.
 *
 * Tokens persist in `storage.session` under `storageKey`, so a woken worker
 * still recognises frames it issued.
 */
export function createTabFrameTokens(
  storageKey: string,
  session: Pick<SessionStorageArea, 'get' | 'set'> | undefined = sessionStorageArea(),
): TabFrameTokens {
  const tokens = new Map<number, string>();
  const ready = (session?.get(storageKey) ?? Promise.resolve({} as Record<string, unknown>)).then((stored) => {
    const saved = stored[storageKey];
    if (!saved || typeof saved !== 'object') return;
    for (const [tabId, token] of Object.entries(saved)) {
      if (typeof token === 'string' && !tokens.has(Number(tabId))) tokens.set(Number(tabId), token);
    }
  }).catch(() => undefined);
  const persist = () => void session?.set({ [storageKey]: Object.fromEntries(tokens) })
    .catch(() => undefined);

  return {
    authorize: (tabId, token) => tokens.get(tabId) === token,
    async issue(tabId) {
      await ready;
      let token = tokens.get(tabId);
      if (!token) {
        token = crypto.randomUUID();
        tokens.set(tabId, token);
        persist();
      }
      return token;
    },
    ready,
    removeTab(tabId) {
      if (tokens.delete(tabId)) persist();
    },
  };
}
