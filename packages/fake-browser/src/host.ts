import {
  buildApi, connectName, extensionUrl, jsonClone, originOf, sentMessage,
  type ApiShape, type FakeBrowserApi, type FakePort,
} from './api';
import { createBookmarks } from './bookmarks';
import { clone, type Caller, type Core, type Domain, type Method } from './core';
import { createDelivery } from './delivery';
import { createEvent, type ListenerSet } from './events';
import { createHistory } from './history';
import { createMisc } from './misc';
import { createSessions } from './sessions';
import { createStorage } from './storage';
import { createTabStrip, type BrowserState } from './tabStrip';
import type { ContextInfo, FakeBrowserOptions, MessageSender, Tab } from './types';

/**
 * What a `runtime.onMessage` listener in another realm resolves with when none
 * of that realm's listeners answered, so the sender keeps waiting for others.
 */
export const NO_RESPONSE = Symbol('fake-browser.no-response');

const DEFAULT_EXTENSION_ID = 'kfaebhacmmbbcdfeoniohgibeepgjjnl';
/** The API namespaces Chromium gives a content script; the rest are the extension's alone. */
const CONTENT_SCRIPT_NAMESPACES = ['runtime.', 'storage.'];
const NO_RECEIVER = 'Could not establish connection. Receiving end does not exist.';

export interface FakeBrowserSnapshot extends BrowserState {
  /** Windows whose side panel the extension has opened. */
  openSidePanels: number[];
}

/** One extension context: the background, a page or a content script, with its own `browser` object. */
export interface FakeBrowserContext {
  api: FakeBrowserApi;
  /** Removes the context's listeners and disconnects its ports, as closing its page would. */
  dispose(): void;
  info: ContextInfo;
}

interface ContextRecord extends FakeBrowserContext {
  caller: Caller;
  events: Map<string, ListenerSet>;
  ports: Set<PortEnd>;
}

interface PortEnd {
  connected: boolean;
  context: ContextRecord;
  onDisconnect: ListenerSet;
  onMessage: ListenerSet;
  peers: Set<PortEnd>;
  port: FakePort;
}

/** Whether an API method or listener answered with a promise. */
const thenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as { then?: unknown } | null)?.then === 'function';

/** Rejects with an `Error`, as the browser always does. */
const asError = (error: unknown) => error instanceof Error ? error : new Error(String(error));

/** Copies a call's arguments, so the fake never keeps an object the extension still holds. */
function cloneArgs(args: unknown[]): unknown[] {
  try {
    return structuredClone(args);
  } catch {
    return args;
  }
}

/**
 * An in-memory browser for running Hyper outside one: its background and its
 * views each get a `browser` object over shared windows, tabs, bookmarks,
 * history and storage, which behave as Chromium's do.
 */
export function createFakeBrowserHost(options: FakeBrowserOptions = {}) {
  const extensionId = options.extensionId ?? DEFAULT_EXTENSION_ID;
  const base = options.extensionBaseUrl ?? `chrome-extension://${extensionId}/`;
  const manifest = options.manifest ?? { manifest_version: 3, name: 'Extension', version: '0.0.0' };
  const resolve = (url: string) => extensionUrl(base, url);
  const delivery = createDelivery();
  const contexts = new Set<ContextRecord>();
  const watchers = new Set<(snapshot: FakeBrowserSnapshot) => void>();
  let notifyQueued = false;
  let lastContextId = 0;

  const changed = () => {
    if (notifyQueued || watchers.size === 0) return;
    notifyQueued = true;
    delivery.send(() => {
      notifyQueued = false;
      const current = snapshot();
      for (const watcher of [...watchers]) watcher(current);
    });
  };
  const dispatch = (context: ContextRecord, set: ListenerSet, args: unknown[]) => {
    if (!contexts.has(context)) return;
    for (const listener of set.listeners()) {
      try {
        (listener as (...values: unknown[]) => unknown)(...args);
      } catch (error) {
        console.error('A fake browser listener threw.', error);
      }
    }
  };
  const isContentScript = (context: ContextRecord) => context.info.kind === 'content';
  const contentScriptMay = (member: string) => CONTENT_SCRIPT_NAMESPACES.some((namespace) => member.startsWith(namespace));
  const core: Core = {
    emit(event, ...args) {
      if (!eventNames.has(event)) throw new Error(`The fake browser has no event ${event}.`);
      for (const context of contexts) {
        if (isContentScript(context) && !contentScriptMay(event)) continue;
        const set = context.events.get(event)!;
        if (!set.hasListeners()) continue;
        const copy = clone(args);
        delivery.send(() => dispatch(context, set, copy));
      }
      changed();
    },
    changed,
    now: options.now ?? Date.now,
    options,
  };

  const history = createHistory(core);
  let sessions: ReturnType<typeof createSessions> | undefined;
  const tabStrip = createTabStrip(core, {
    closed: (tab) => sessions?.closed(tab),
    resolveUrl: resolve,
    visit: history.visit,
  });
  sessions = createSessions(core, tabStrip.restoreTab);
  const bookmarks = createBookmarks(core);
  const storage = createStorage(core);
  const misc = createMisc(core, tabStrip);

  const contextByKey = (key: number) => [...contexts].find((context) => context.caller.key === key);
  const tabOf = (context: ContextRecord): Tab | undefined => {
    const tabId = context.info.tabId;
    if (tabId === undefined) return undefined;
    try {
      return tabStrip.tab(tabId);
    } catch {
      return undefined;
    }
  };
  const senderOf = (context: ContextRecord): MessageSender => {
    const origin = originOf(base);
    if (context.info.kind === 'background') {
      const worker = (manifest.background as { service_worker?: string } | undefined)?.service_worker ?? 'background.js';
      return { id: extensionId, origin, url: resolve(worker) };
    }
    const tab = tabOf(context);
    if (isContentScript(context)) {
      const url = context.info.url ?? tab?.url ?? '';
      return {
        documentId: `fake-document-${context.caller.key}`,
        frameId: context.info.frameId ?? 0,
        id: extensionId,
        origin: originOf(url),
        url,
        ...(tab ? { tab } : {}),
      };
    }
    return {
      documentId: `fake-document-${context.caller.key}`,
      id: extensionId,
      origin,
      url: resolve(context.info.url ?? '/'),
      ...(tab ? { frameId: 0, tab } : {}),
    };
  };

  const makeEnd = (context: ContextRecord, name: string, sender?: MessageSender): PortEnd => {
    const end: PortEnd = {
      connected: true,
      context,
      onDisconnect: createEvent(),
      onMessage: createEvent(),
      peers: new Set(),
      port: undefined as unknown as FakePort,
    };
    end.port = {
      disconnect: () => drop(end),
      name,
      onDisconnect: end.onDisconnect,
      onMessage: end.onMessage,
      postMessage: (message) => {
        if (!end.connected) throw new Error('Attempting to use a disconnected port object');
        for (const peer of end.peers) {
          const copy = jsonClone(message);
          delivery.send(() => {
            if (peer.connected) dispatch(peer.context, peer.onMessage, [copy, peer.port]);
          });
        }
      },
      ...(sender ? { sender } : {}),
    };
    context.ports.add(end);
    return end;
  };
  const closeEnd = (end: PortEnd, error?: string) => {
    end.connected = false;
    end.context.ports.delete(end);
    delivery.send(() => {
      const runtime = end.context.api.runtime as { lastError?: { message: string } };
      if (error) runtime.lastError = { message: error };
      try {
        dispatch(end.context, end.onDisconnect, [end.port]);
      } finally {
        runtime.lastError = undefined;
      }
    });
  };
  /** Disconnects `end`: each peer hears of it once it has no other peer, but `end` itself does not. */
  const drop = (end: PortEnd) => {
    if (!end.connected) return;
    end.connected = false;
    end.context.ports.delete(end);
    for (const peer of end.peers) {
      peer.peers.delete(end);
      if (peer.peers.size === 0 && peer.connected) closeEnd(peer);
    }
    end.peers.clear();
  };
  const connect = (from: ContextRecord, name: string): FakePort => {
    const own = makeEnd(from, name);
    const targets = [...contexts].filter((context) =>
      context !== from && !isContentScript(context) && context.events.get('runtime.onConnect')!.hasListeners());
    if (targets.length === 0) {
      closeEnd(own, NO_RECEIVER);
      return own.port;
    }
    const sender = senderOf(from);
    for (const target of targets) {
      const peer = makeEnd(target, name, clone(sender));
      own.peers.add(peer);
      peer.peers.add(own);
      delivery.send(() => {
        if (peer.connected) dispatch(target, target.events.get('runtime.onConnect')!, [peer.port]);
      });
    }
    return own.port;
  };

  /**
   * Sends `message` from `from` to the contexts `receives` picks, and settles
   * with the first answer: `runtime.sendMessage` reaches the extension's own
   * contexts, and `tabs.sendMessage` a tab's content scripts.
   */
  const sendMessage = (
    from: ContextRecord,
    message: unknown,
    receives: (context: ContextRecord) => boolean = (context) => !isContentScript(context),
  ) => new Promise<unknown>((resolveResponse, reject) => {
    const targets = [...contexts].filter((context) =>
      context !== from && receives(context) && context.events.get('runtime.onMessage')!.hasListeners());
    if (targets.length === 0) {
      reject(new Error(NO_RECEIVER));
      return;
    }
    const sender = senderOf(from);
    let settled = false;
    let waiting = 0;
    const respond = (value: unknown) => {
      if (settled) return;
      settled = true;
      resolveResponse(jsonClone(value));
    };
    const finish = () => {
      if (settled || waiting > 0) return;
      settled = true;
      reject(new Error('The message port closed before a response was received.'));
    };
    delivery.send(() => {
      for (const target of targets) {
        if (!contexts.has(target)) continue;
        const copy = jsonClone(message);
        for (const listener of target.events.get('runtime.onMessage')!.listeners()) {
          let result: unknown;
          try {
            result = (listener as (...values: unknown[]) => unknown)(copy, clone(sender), respond);
          } catch (error) {
            console.error('A fake browser listener threw.', error);
            continue;
          }
          if (result === true) {
            waiting += 1;
          } else if (thenable(result)) {
            waiting += 1;
            result.then((value) => {
              waiting -= 1;
              if (value === NO_RESPONSE) finish();
              else respond(value);
            }, (error: unknown) => {
              waiting -= 1;
              if (settled) return;
              settled = true;
              reject(new Error(asError(error).message));
            });
          }
        }
      }
      finish();
    });
  });

  const runtime: Domain = {
    events: [
      'runtime.onConnect', 'runtime.onInstalled', 'runtime.onMessage', 'runtime.onStartup',
      'runtime.onSuspend', 'runtime.onUpdateAvailable',
    ],
    methods: {
      'runtime.getPlatformInfo': () => ({ arch: 'arm64', nacl_arch: 'arm', os: 'mac' }),
      'runtime.openOptionsPage': () => undefined,
      'runtime.reload': () => undefined,
      'runtime.sendMessage': (caller, ...args: unknown[]) => sendMessage(contextByKey(caller.key)!, sentMessage(args)),
      'runtime.setUninstallURL': () => undefined,
      'tabs.sendMessage': (caller, tabId: number, message: unknown, options?: { frameId?: number }) => {
        tabStrip.tab(tabId);
        return sendMessage(contextByKey(caller.key)!, message, (context) =>
          isContentScript(context) && context.info.tabId === tabId &&
          (options?.frameId === undefined || (context.info.frameId ?? 0) === options.frameId));
      },
    },
  };

  const domains = [runtime, tabStrip.domain, bookmarks.domain, storage.domain, history.domain, sessions.domain, ...misc.domains];
  const methods = new Map<string, Method>(domains.flatMap((domain) => Object.entries(domain.methods)));
  const eventNames = new Set(domains.flatMap((domain) => domain.events));
  const shape: ApiShape = {
    constants: Object.assign({}, ...domains.map((domain) => domain.constants ?? {})),
    events: [...eventNames],
    methods: [...methods.keys()],
  };

  const call = (context: ContextRecord, method: string, args: unknown[]): Promise<unknown> => {
    const run = methods.get(method);
    if (!contexts.has(context)) return Promise.reject(new Error('Extension context invalidated.'));
    if (!run) return Promise.reject(new Error(`The fake browser has no ${method}.`));
    if (isContentScript(context) && !contentScriptMay(method)) {
      return Promise.reject(new Error(`${method} is not available to content scripts.`));
    }
    let result: unknown;
    try {
      result = run(context.caller, ...cloneArgs(args));
    } catch (error) {
      return delivery.answer(() => {
        throw asError(error);
      });
    }
    if (thenable(result)) {
      return Promise.resolve(result).then(
        (value) => delivery.answer(() => clone(value)),
        (error: unknown) => delivery.answer(() => {
          throw asError(error);
        }),
      );
    }
    const value = clone(result);
    return delivery.answer(() => value);
  };

  const context = (info: ContextInfo): FakeBrowserContext => {
    const key = lastContextId += 1;
    const record = {
      caller: { context: { ...info }, key },
      events: new Map(shape.events.map((name) => [name, createEvent()])),
      info: { ...info },
      ports: new Set(),
    } as unknown as ContextRecord;
    record.api = buildApi({
      call: (method, args) => call(record, method, args),
      event: (name) => record.events.get(name)!,
      runtime: {
        connect: (connectInfo, maybeInfo) => connect(record, connectName(connectInfo, maybeInfo)),
        getManifest: () => clone(manifest),
        getURL: resolve,
        id: extensionId,
      },
      shape,
    });
    record.dispose = () => {
      if (!contexts.delete(record)) return;
      for (const end of [...record.ports]) drop(end);
    };
    contexts.add(record);
    return record;
  };

  const snapshot = (): FakeBrowserSnapshot => {
    const state = tabStrip.state();
    return {
      ...state,
      openSidePanels: state.windows.map((window) => window.id).filter((id) => misc.sidePanel.isOpen(id)),
    };
  };
  const activeTab = () => {
    const { focusedWindowId, windows } = tabStrip.state();
    const window = windows.find((candidate) => candidate.id === focusedWindowId) ?? windows[0];
    return window?.tabs?.find((tab) => tab.active);
  };
  const userActions = Object.fromEntries(Object.entries(tabStrip.user).map(([name, action]) =>
    [name, (...args: unknown[]) => clone((action as (...values: unknown[]) => unknown)(...args))])) as typeof tabStrip.user;

  return {
    /** The extension's root, where `runtime.getURL` resolves. */
    base,
    bookmarks: () => bookmarks.tree(),
    context,
    extensionId,
    history: () => history.items(),
    /** Makes a context and sets it as `target.browser` and `target.chrome`, where extension code looks for it. */
    install(target: object, info: ContextInfo): FakeBrowserContext {
      const created = context(info);
      Object.assign(target, { browser: created.api, chrome: created.api });
      return created;
    },
    manifest: () => clone(manifest),
    /** Fires `runtime.onInstalled`, as installing or updating the extension does. */
    fireInstalled: (details: { previousVersion?: string; reason: string } = { reason: 'install' }) =>
      core.emit('runtime.onInstalled', details),
    fireStartup: () => core.emit('runtime.onStartup'),
    /** Resolves once navigations have loaded and every event sent so far has been delivered. */
    async settled() {
      do {
        await tabStrip.idle();
        await delivery.settled();
      } while (tabStrip.busy());
    },
    shape,
    snapshot,
    /** Sets up the browser's state directly, as no person or extension could, for a demo to tidy up after itself. */
    stage: {
      setLastAccessed: (times: ReadonlyArray<{ lastAccessed: number; tabId: number }>) => tabStrip.setLastAccessed(times),
    },
    subscribe(watcher: (snapshot: FakeBrowserSnapshot) => void) {
      watchers.add(watcher);
      return () => {
        watchers.delete(watcher);
      };
    },
    storage: (area: 'local' | 'session' | 'sync') => methods.get(`storage.${area}.get`)!({ context: { kind: 'page' }, key: 0 }, null),
    /** What a person does in the browser's own UI, outside the extension. */
    user: {
      ...userActions,
      /** Clicks the extension's toolbar button in the focused window. */
      clickAction: () => core.emit('action.onClicked', activeTab()),
      closeSidePanel: (windowId: number) => misc.sidePanel.close(windowId),
      /** Presses one of the extension's keyboard shortcuts. */
      command: (name: string) => core.emit('commands.onCommand', name, activeTab()),
    },
  };
}

export type FakeBrowserHost = ReturnType<typeof createFakeBrowserHost>;
