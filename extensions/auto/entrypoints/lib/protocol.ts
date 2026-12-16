import type { AutoProjection } from './model';
import { isRecord, parseIntent, type Intent } from './intents';

export const MODEL_PORT_NAME = 'auto-model';
/** The view opens this port only so the Playwright recorder has a window to talk to. */
export const RECORDER_PORT_NAME = 'auto-recorder';
export const PROTOCOL_VERSION = 1;
export const PING_INTERVAL_MS = 20_000;

export type ClientMessage =
  | { type: 'hello'; protocolVersion: number; clientId: string; windowId: number }
  | { type: 'intent'; id: number; intent: Intent }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'projection'; projection: AutoProjection }
  | { type: 'result'; id: number; ok: true; value?: unknown }
  | { type: 'result'; id: number; ok: false; error: string };

/** Returns the message when it is a well-formed one from a view, its intent validated with `parseIntent`. */
export function parseClientMessage(value: unknown): ClientMessage | undefined {
  if (!isRecord(value)) return undefined;
  if (value.type === 'ping') return { type: 'ping' };
  if (value.type === 'hello') {
    const { protocolVersion, clientId, windowId } = value;
    if (typeof protocolVersion !== 'number' || typeof clientId !== 'string' || typeof windowId !== 'number') {
      return undefined;
    }
    return { type: 'hello', protocolVersion, clientId, windowId };
  }
  if (value.type === 'intent' && typeof value.id === 'number') {
    const intent = parseIntent(value.intent);
    return intent ? { type: 'intent', id: value.id, intent } : undefined;
  }
  return undefined;
}

/** Whether a message from the background is a projection or an intent result. */
export function isServerMessage(value: unknown): value is ServerMessage {
  return isRecord(value) && (value.type === 'projection' || value.type === 'result');
}
