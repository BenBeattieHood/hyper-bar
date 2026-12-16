import { browser, type Browser } from 'wxt/browser';
import { preserveIdentity } from './identity';
import type { IntentKind, IntentOf, IntentResult } from './intents';
import type { AutoProjection } from './model';
import {
  MODEL_PORT_NAME,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  isServerMessage,
  type ClientMessage,
} from './protocol';

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
}

const RECONNECT_DELAYS_MS = [50, 250, 1000, 2000];

/**
 * A view's connection to the background model. It reconnects when the
 * service worker restarts and keeps the worker awake while the view is open.
 */
export class ModelClient {
  readonly clientId = crypto.randomUUID();
  private port?: Browser.runtime.Port;
  private nextIntentId = 1;
  private readonly pending = new Map<number, Pending>();
  private pingTimer?: ReturnType<typeof setInterval>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempt = 0;
  private closed = false;
  /** The last projection delivered; the next one reuses its unchanged parts (decision 18). */
  private projection?: AutoProjection;

  constructor(
    private readonly windowId: number,
    private readonly onProjection: (projection: AutoProjection) => void,
  ) {}

  /** Opens the port and says hello for this window; a lost port reconnects with backoff until `close`. */
  connect(): void {
    if (this.closed) return;
    const port = browser.runtime.connect({ name: MODEL_PORT_NAME });
    this.port = port;
    port.onMessage.addListener((message: unknown) => {
      if (!isServerMessage(message)) return;
      this.reconnectAttempt = 0;
      if (message.type === 'projection') {
        this.projection = preserveIdentity(this.projection, message.projection);
        this.onProjection(this.projection);
        return;
      }
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.ok) pending.resolve(message.value);
      else pending.reject(new Error(message.error));
    });
    port.onDisconnect.addListener(() => {
      if (this.port !== port) return;
      this.port = undefined;
      clearInterval(this.pingTimer);
      this.failPending('The connection to Auto was lost. Try again.');
      if (this.closed) return;
      const delay = RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
      this.reconnectAttempt += 1;
      this.reconnectTimer = setTimeout(() => this.connect(), delay);
    });
    this.post({ type: 'hello', protocolVersion: PROTOCOL_VERSION, clientId: this.clientId, windowId: this.windowId });
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => this.post({ type: 'ping' }), PING_INTERVAL_MS);
  }

  /** Sends an intent; resolves with its handler's result, or rejects with the background's error message. */
  submit<Kind extends IntentKind>(intent: IntentOf<Kind>): Promise<IntentResult<Kind>> {
    const id = this.nextIntentId++;
    return new Promise<IntentResult<Kind>>((resolve, reject) => {
      if (!this.port) {
        reject(new Error('Auto is reconnecting. Try again in a moment.'));
        return;
      }
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.post({ type: 'intent', id, intent });
    });
  }

  /** Disconnects for good, failing any intent still waiting for its result. */
  close(): void {
    this.closed = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.reconnectTimer);
    this.failPending('The sidebar closed.');
    this.port?.disconnect();
    this.port = undefined;
  }

  private post(message: ClientMessage) {
    try {
      this.port?.postMessage(message);
    } catch {
      // A disconnect is on its way and will reconnect.
    }
  }

  private failPending(message: string) {
    for (const pending of this.pending.values()) pending.reject(new Error(message));
    this.pending.clear();
  }
}
