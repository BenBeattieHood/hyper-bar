import type { Browser } from 'wxt/browser';
import type { AutomationController, IntentClient } from './automationController';
import type { ModelStore } from './modelStore';
import { PROTOCOL_VERSION, parseClientMessage, type ServerMessage } from './protocol';
import { errorText } from './playwrightDriver';

type Port = Browser.runtime.Port;

interface Connection extends IntentClient {
  port: Port;
}

/**
 * Serves the model to sidebar views over long-lived ports. A view says hello
 * with its window, then receives every projection and sends intents.
 */
export class ModelServer {
  private readonly connections = new Set<Connection>();

  constructor(
    private readonly store: ModelStore,
    private readonly controller: AutomationController,
    private readonly sidebarUrl: string,
  ) {
    store.subscribe((projection) => {
      for (const connection of this.connections) this.send(connection.port, { type: 'projection', projection });
    });
  }

  /** Whether a sidebar in the window is connected. */
  hasSidebar(windowId: number): boolean {
    return [...this.connections].some((connection) => connection.windowId === windowId);
  }

  /** Serves a new port. Only the sidebar page may connect, and only after a hello with this protocol version are its intents handled. */
  accept(port: Port): void {
    if (!this.fromSidebar(port)) {
      port.disconnect();
      return;
    }
    let connection: Connection | undefined;
    let disconnected = false;
    port.onDisconnect.addListener(() => {
      disconnected = true;
      if (!connection) return;
      this.connections.delete(connection);
      if (!this.hasSidebar(connection.windowId)) this.controller.sidebarDisconnected(connection.windowId);
    });
    port.onMessage.addListener((raw: unknown) => {
      const message = parseClientMessage(raw);
      if (!message) return;
      if (message.type === 'hello') {
        if (connection || message.protocolVersion !== PROTOCOL_VERSION) {
          port.disconnect();
          return;
        }
        const accepted: Connection = { port, clientId: message.clientId, windowId: message.windowId };
        connection = accepted;
        void this.store.ready.then(() => {
          if (!disconnected && !this.connections.has(accepted) && connection === accepted) {
            this.connections.add(accepted);
            this.send(port, { type: 'projection', projection: this.store.projection() });
            this.controller.sidebarConnected(accepted.windowId);
          }
        });
        return;
      }
      if (message.type === 'intent' && connection) {
        const { id, intent } = message;
        this.controller.handle(intent, connection).then(
          (value) => this.send(port, { type: 'result', id, ok: true, value }),
          (error: unknown) => this.send(port, { type: 'result', id, ok: false, error: errorText(error) }),
        );
      }
    });
  }

  private fromSidebar(port: Port): boolean {
    try {
      const sender = new URL(port.sender?.url ?? '');
      const expected = new URL(this.sidebarUrl);
      return sender.origin === expected.origin && sender.pathname === expected.pathname;
    } catch {
      return false;
    }
  }

  private send(port: Port, message: ServerMessage) {
    try {
      port.postMessage(message);
    } catch {
      // The view went away; its disconnect listener removes it.
    }
  }
}
