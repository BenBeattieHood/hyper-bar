import { expect, it, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import { AutomationController } from '../../entrypoints/lib/automationController';
import { ModelServer } from '../../entrypoints/lib/modelServer';
import { ModelStore } from '../../entrypoints/lib/modelStore';
import { PROTOCOL_VERSION } from '../../entrypoints/lib/protocol';

it('does not resurrect a sidebar port that disconnects while the model is loading', async () => {
  let finishLibraryLoad!: (library: undefined) => void;
  const store = new ModelStore({
    loadLibrary: () => new Promise((resolve) => { finishLibraryLoad = resolve; }),
    saveLibrary: async () => undefined,
    loadDraft: async () => undefined,
    saveDraft: async () => undefined,
  });
  const controller = { sidebarConnected: vi.fn(), sidebarDisconnected: vi.fn() } as unknown as AutomationController;
  const server = new ModelServer(store, controller, 'chrome-extension://auto/sidepanel.html');
  const messages = new Set<(message: unknown) => void>();
  const disconnects = new Set<() => void>();
  const port = {
    name: 'auto-model',
    sender: { url: 'chrome-extension://auto/sidepanel.html' },
    onMessage: { addListener: (listener: (message: unknown) => void) => messages.add(listener) },
    onDisconnect: { addListener: (listener: () => void) => disconnects.add(listener) },
    postMessage: () => undefined,
    disconnect: () => undefined,
  } as unknown as Browser.runtime.Port;

  server.accept(port);
  for (const listener of messages) listener({ type: 'hello', protocolVersion: PROTOCOL_VERSION, clientId: 'view', windowId: 1 });
  for (const listener of disconnects) listener();
  finishLibraryLoad(undefined);
  await store.ready;
  await Promise.resolve();

  expect(server.hasSidebar(1)).toBe(false);
  expect(controller.sidebarConnected).not.toHaveBeenCalled();
});
