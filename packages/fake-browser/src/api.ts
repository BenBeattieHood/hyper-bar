import type { FakeEvent } from './events';
import type { MessageSender } from './types';

/** The calls, events and constants an API object has, which the server sends a remote client. */
export interface ApiShape {
  constants: Record<string, Record<string, unknown>>;
  events: string[];
  methods: string[];
}

/** `runtime.Port`, as either end holds it. */
export interface FakePort {
  disconnect(): void;
  name: string;
  onDisconnect: FakeEvent;
  onMessage: FakeEvent;
  postMessage(message: unknown): void;
  sender?: MessageSender;
}

/** What `runtime` answers without a round trip: the extension's identity and its own ports. */
export interface RuntimeLocals {
  connect(info?: { name?: string } | string, maybeInfo?: { name?: string }): FakePort;
  getManifest(): Record<string, unknown>;
  getURL(path: string): string;
  id: string;
}

export interface ApiParts {
  call(method: string, args: unknown[]): Promise<unknown>;
  event(name: string): FakeEvent;
  runtime: RuntimeLocals;
  shape: ApiShape;
}

/** The `browser` object: namespaces of calls, events and constants, as `chrome` lays them out. */
export type FakeBrowserApi = Record<string, any>;

/** Builds the nested `browser` object from a flat shape of `namespace.member` names. */
export function buildApi(parts: ApiParts): FakeBrowserApi {
  const api: FakeBrowserApi = {};
  const at = (path: string[]) => path.reduce<Record<string, any>>((node, key) => (node[key] ??= {}), api);
  const place = (name: string, value: unknown) => {
    const path = name.split('.');
    at(path.slice(0, -1))[path.at(-1)!] = value;
  };
  for (const method of parts.shape.methods) place(method, (...args: unknown[]) => parts.call(method, args));
  for (const event of parts.shape.events) place(event, parts.event(event));
  for (const [namespace, values] of Object.entries(parts.shape.constants)) Object.assign(at(namespace.split('.')), values);
  Object.assign(at(['runtime']), {
    connect: parts.runtime.connect,
    getManifest: parts.runtime.getManifest,
    getURL: parts.runtime.getURL,
    id: parts.runtime.id,
    lastError: undefined,
  });
  return api;
}

/** Normalises `runtime.connect`'s optional extension id. */
export function connectName(info?: { name?: string } | string, maybeInfo?: { name?: string }): string {
  return (typeof info === 'string' ? maybeInfo?.name : info?.name) ?? '';
}

/** Normalises `runtime.sendMessage(extensionId?, message, options?)` to the message. */
export function sentMessage(args: unknown[]): unknown {
  return args.length >= 2 && (typeof args[0] === 'string' || args[0] == null) ? args[1] : args[0];
}

/** Port messages travel as JSON, as Chromium sends them. */
export function jsonClone(value: unknown): unknown {
  const text = JSON.stringify(value);
  return text === undefined ? null : JSON.parse(text);
}

/** Resolves a path the way `runtime.getURL` does, against the extension's root. */
export function extensionUrl(base: string, path: string): string {
  return /^[a-z][a-z0-9+.-]*:/i.test(path) ? path : `${base}${path.replace(/^\//, '')}`;
}

/** The origin of an extension root, including schemes the URL parser treats as opaque. */
export function originOf(base: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\/[^/]+/i.exec(base)?.[0] ?? base;
}
