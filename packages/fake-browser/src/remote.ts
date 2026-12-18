import {
  buildApi, connectName, extensionUrl, type ApiShape, type FakeBrowserApi, type FakePort,
} from './api';
import { clone } from './core';
import { createEvent, type Listener, type ListenerSet } from './events';
import { NO_RESPONSE, type FakeBrowserContext, type FakeBrowserHost, type FakeBrowserSnapshot } from './host';
import type { ContextInfo, MessageSender } from './types';

/** The message a realm posts to the fake's endpoint, carrying the port it will talk over. */
export const FAKE_BROWSER_CONNECT = 'hyper-fake-browser/connect';

interface MessageEventLike {
  data: unknown;
}

/** A `MessagePort`, `Worker` or worker global: anything that posts and receives messages. */
export interface Endpoint {
  addEventListener(type: 'message', listener: (event: MessageEventLike) => void): void;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  removeEventListener?(type: 'message', listener: (event: MessageEventLike) => void): void;
  start?(): void;
}

type PortLike = Endpoint & { close?(): void };

type ClientMessage =
  | { context: ContextInfo; type: 'hello' }
  | { args: unknown[]; id: number; method: string; type: 'call' }
  | { action: string; args: unknown[]; id: number; type: 'stage' | 'user' }
  | { event: string; type: 'listen' | 'unlisten' }
  | { name: string; portId: number; type: 'connect' }
  | { message: unknown; portId: number; type: 'port-message' }
  | { portId: number; type: 'port-disconnect' }
  | { error?: string; id: number; responded: boolean; response?: unknown; type: 'message-response' }
  | { type: 'goodbye' | 'watch' };

type ServerMessage =
  | { base: string; extensionId: string; manifest: Record<string, unknown>; shape: ApiShape; type: 'ready' }
  | { id: number; type: 'result'; value: unknown }
  | { id: number; message: string; type: 'error' }
  | { args: unknown[]; event: string; type: 'event' }
  | { id: number; message: unknown; sender: MessageSender; type: 'message' }
  | { message: unknown; portId: number; type: 'port-message' }
  | { error?: string; portId: number; type: 'port-disconnect' }
  | { snapshot: FakeBrowserSnapshot; type: 'snapshot' };

/** The text of an error, which is all of it that crosses realms. */
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

/** Finds a call or event in a `browser` object by its `namespace.member` name. */
const member = (api: FakeBrowserApi, path: string) =>
  path.split('.').reduce<any>((node, key) => node?.[key], api);

/** Serves the fake to other realms: each one posts `FAKE_BROWSER_CONNECT` with a port to `endpoint`. */
export function serveFakeBrowser(host: FakeBrowserHost, endpoint: Endpoint): () => void {
  const onMessage = (event: MessageEventLike) => {
    const data = event.data as { port?: PortLike; type?: string } | null;
    if (data?.type === FAKE_BROWSER_CONNECT && data.port) serveFakeBrowserPort(host, data.port);
  };
  endpoint.addEventListener('message', onMessage);
  endpoint.start?.();
  return () => endpoint.removeEventListener?.('message', onMessage);
}

/** Serves one realm over `port`, as the context it names in its first message. */
export function serveFakeBrowserPort(host: FakeBrowserHost, port: PortLike): void {
  let context: FakeBrowserContext | undefined;
  const ports = new Map<number, FakePort>();
  const listening = new Map<string, Listener>();
  const replies = new Map<number, { reject(error: Error): void; resolve(value: unknown): void }>();
  let lastRequest = 0;
  let unwatch: (() => void) | undefined;
  const post = (message: ServerMessage) => port.postMessage(message);
  const answer = (id: number, run: () => unknown) => {
    Promise.resolve().then(run).then(
      (value) => post({ id, type: 'result', value }),
      (error: unknown) => post({ id, message: errorMessage(error), type: 'error' }),
    );
  };
  const listenerFor = (event: string): Listener | undefined => {
    if (event === 'runtime.onConnect') return undefined;
    if (event === 'runtime.onMessage') {
      return ((message: unknown, sender: MessageSender) => new Promise((resolve, reject) => {
        const id = lastRequest += 1;
        replies.set(id, { reject, resolve });
        post({ id, message, sender, type: 'message' });
      })) as Listener;
    }
    return ((...args: unknown[]) => post({ args, event, type: 'event' })) as Listener;
  };
  const goodbye = () => {
    unwatch?.();
    context?.dispose();
    for (const reply of replies.values()) reply.resolve(NO_RESPONSE);
    replies.clear();
    port.close?.();
  };

  port.addEventListener('message', (event) => {
    const message = event.data as ClientMessage;
    if (message.type === 'hello') {
      context = host.context(message.context);
      post({ base: host.base, extensionId: host.extensionId, manifest: host.manifest(), shape: host.shape, type: 'ready' });
      return;
    }
    if (message.type === 'watch') {
      unwatch ??= host.subscribe((snapshot) => post({ snapshot, type: 'snapshot' }));
      post({ snapshot: host.snapshot(), type: 'snapshot' });
      return;
    }
    if (message.type === 'user' || message.type === 'stage') {
      answer(message.id, () => (host[message.type] as Record<string, (...args: unknown[]) => unknown>)[message.action]!(...message.args));
      return;
    }
    if (message.type === 'goodbye') {
      goodbye();
      return;
    }
    if (!context) return;
    const api = context.api;
    switch (message.type) {
      case 'call':
        answer(message.id, () => {
          const call = member(api, message.method);
          if (typeof call !== 'function') throw new Error(`The fake browser has no ${message.method}.`);
          return call(...message.args);
        });
        break;
      case 'listen': {
        const listener = listenerFor(message.event);
        if (!listener || listening.has(message.event)) break;
        listening.set(message.event, listener);
        member(api, message.event).addListener(listener);
        break;
      }
      case 'unlisten': {
        const listener = listening.get(message.event);
        if (!listener) break;
        listening.delete(message.event);
        member(api, message.event).removeListener(listener);
        break;
      }
      case 'message-response': {
        const reply = replies.get(message.id);
        replies.delete(message.id);
        if (message.error !== undefined) reply?.reject(new Error(message.error));
        else reply?.resolve(message.responded ? message.response : NO_RESPONSE);
        break;
      }
      case 'connect': {
        const runtimePort = api.runtime.connect({ name: message.name }) as FakePort;
        const portId = message.portId;
        ports.set(portId, runtimePort);
        runtimePort.onMessage.addListener(((payload: unknown) => post({ message: payload, portId, type: 'port-message' })) as Listener);
        runtimePort.onDisconnect.addListener((() => {
          ports.delete(portId);
          const error = (api.runtime.lastError as { message?: string } | undefined)?.message;
          post({ ...(error ? { error } : {}), portId, type: 'port-disconnect' });
        }) as Listener);
        break;
      }
      case 'port-message':
        try {
          ports.get(message.portId)?.postMessage(message.message);
        } catch {
          // The background disconnected first; the realm hears of it from the disconnect already sent.
        }
        break;
      case 'port-disconnect':
        ports.get(message.portId)?.disconnect();
        ports.delete(message.portId);
        break;
    }
  });
  port.start?.();
}

/** Opens a port to a fake served at `endpoint`, to hand to `connectFakeBrowser` here or in another realm. */
export function openFakeBrowserPort(endpoint: Endpoint): MessagePort {
  const channel = new MessageChannel();
  endpoint.postMessage({ port: channel.port2, type: FAKE_BROWSER_CONNECT }, [channel.port2]);
  return channel.port1;
}

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

type Promised<T> = { [K in keyof T]: T[K] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never };

/** A fake browser served from another realm, as one extension context sees it. */
export interface RemoteFakeBrowser {
  api: FakeBrowserApi;
  /** Ends the context, as closing its page would. */
  dispose(): void;
  /** Sets the API as `target.browser` and `target.chrome`. */
  install(target: object): void;
  /** The browser's latest windows, tabs and groups, once `subscribe` has been called. */
  snapshot(): FakeBrowserSnapshot | undefined;
  /** Sets up the browser's state directly, as `host.stage` does. */
  stage: Promised<FakeBrowserHost['stage']>;
  subscribe(watcher: (snapshot: FakeBrowserSnapshot) => void): () => void;
  user: Promised<FakeBrowserHost['user']>;
}

/** Talks to a served fake over `port` as the extension context `context`. */
export function connectFakeBrowser(port: PortLike, context: ContextInfo): Promise<RemoteFakeBrowser> {
  const post = (message: ClientMessage) => port.postMessage(message);
  const pending = new Map<number, { reject(error: Error): void; resolve(value: unknown): void }>();
  const events = new Map<string, ListenerSet>();
  const ports = new Map<number, { connected: boolean; onDisconnect: ListenerSet; onMessage: ListenerSet; port: FakePort }>();
  const watchers = new Set<(snapshot: FakeBrowserSnapshot) => void>();
  let latest: FakeBrowserSnapshot | undefined;
  let lastId = 0;
  let watching = false;
  let api: FakeBrowserApi | undefined;

  const request = (message: WithoutId<Extract<ClientMessage, { type: 'call' | 'stage' | 'user' }>>) => new Promise<unknown>((resolve, reject) => {
    const id = lastId += 1;
    pending.set(id, { reject, resolve });
    post({ ...message, id } as ClientMessage);
  });
  const deliver = (set: ListenerSet | undefined, args: unknown[]) => {
    for (const listener of set?.listeners() ?? []) {
      try {
        (listener as (...values: unknown[]) => unknown)(...args);
      } catch (error) {
        console.error('A fake browser listener threw.', error);
      }
    }
  };
  const answerMessage = (id: number, message: unknown, sender: MessageSender) => {
    let done = false;
    let waiting = 0;
    const reply = (response: Omit<Extract<ClientMessage, { type: 'message-response' }>, 'id' | 'type'>) => {
      if (done) return;
      done = true;
      post({ ...response, id, type: 'message-response' });
    };
    const respond = (response: unknown) => reply({ responded: true, response });
    for (const listener of events.get('runtime.onMessage')?.listeners() ?? []) {
      let result: unknown;
      try {
        result = (listener as (...values: unknown[]) => unknown)(message, sender, respond);
      } catch (error) {
        console.error('A fake browser listener threw.', error);
        continue;
      }
      if (result === true) {
        waiting += 1;
      } else if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
        waiting += 1;
        (result as PromiseLike<unknown>).then(respond, (error: unknown) => reply({ error: errorMessage(error), responded: false }));
      }
    }
    if (waiting === 0) reply({ responded: false });
  };
  const makePort = (name: string): FakePort => {
    const portId = lastId += 1;
    const record = {
      connected: true,
      onDisconnect: createEvent(),
      onMessage: createEvent(),
      port: undefined as unknown as FakePort,
    };
    record.port = {
      disconnect: () => {
        if (!record.connected) return;
        record.connected = false;
        ports.delete(portId);
        post({ portId, type: 'port-disconnect' });
      },
      name,
      onDisconnect: record.onDisconnect,
      onMessage: record.onMessage,
      postMessage: (message) => {
        if (!record.connected) throw new Error('Attempting to use a disconnected port object');
        post({ message, portId, type: 'port-message' });
      },
    };
    ports.set(portId, record);
    post({ name, portId, type: 'connect' });
    return record.port;
  };

  return new Promise((resolveReady) => {
    port.addEventListener('message', (event) => {
      const message = event.data as ServerMessage;
      switch (message.type) {
        case 'ready': {
          const { base, extensionId, manifest, shape } = message;
          api = buildApi({
            call: (method, args) => request({ args, method, type: 'call' }),
            event: (name) => {
              const set = createEvent((listening) => post({ event: name, type: listening ? 'listen' : 'unlisten' }));
              events.set(name, set);
              return set;
            },
            runtime: {
              connect: (info, maybeInfo) => makePort(connectName(info, maybeInfo)),
              getManifest: () => clone(manifest),
              getURL: (path) => extensionUrl(base, path),
              id: extensionId,
            },
            shape,
          });
          const actions = <Actions>(type: 'stage' | 'user') => new Proxy({}, {
            get: (_target, action) => typeof action === 'string'
              ? (...args: unknown[]) => request({ action, args, type })
              : undefined,
          }) as Actions;
          resolveReady({
            api,
            dispose: () => {
              post({ type: 'goodbye' });
              port.close?.();
            },
            install: (target) => Object.assign(target, { browser: api, chrome: api }),
            snapshot: () => latest,
            subscribe: (watcher) => {
              watchers.add(watcher);
              if (!watching) {
                watching = true;
                post({ type: 'watch' });
              } else if (latest) {
                watcher(latest);
              }
              return () => {
                watchers.delete(watcher);
              };
            },
            stage: actions<RemoteFakeBrowser['stage']>('stage'),
            user: actions<RemoteFakeBrowser['user']>('user'),
          });
          break;
        }
        case 'result':
          pending.get(message.id)?.resolve(message.value);
          pending.delete(message.id);
          break;
        case 'error':
          pending.get(message.id)?.reject(new Error(message.message));
          pending.delete(message.id);
          break;
        case 'event':
          deliver(events.get(message.event), message.args);
          break;
        case 'message':
          answerMessage(message.id, message.message, message.sender);
          break;
        case 'port-message': {
          const record = ports.get(message.portId);
          if (record?.connected) deliver(record.onMessage, [message.message, record.port]);
          break;
        }
        case 'port-disconnect': {
          const record = ports.get(message.portId);
          if (!record?.connected) break;
          record.connected = false;
          ports.delete(message.portId);
          const runtime = api!.runtime as { lastError?: { message: string } };
          if (message.error) runtime.lastError = { message: message.error };
          try {
            deliver(record.onDisconnect, [record.port]);
          } finally {
            runtime.lastError = undefined;
          }
          break;
        }
        case 'snapshot':
          latest = message.snapshot;
          for (const watcher of [...watchers]) watcher(message.snapshot);
          break;
      }
    });
    port.start?.();
    post({ context, type: 'hello' });
  });
}
