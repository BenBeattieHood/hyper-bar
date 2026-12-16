/** A listener as the extension registers it; its return value matters only to `runtime.onMessage`. */
export type Listener = (...args: never[]) => unknown;

/** `chrome.events.Event`, as one context sees it. */
export interface FakeEvent {
  addListener(listener: Listener): void;
  removeListener(listener: Listener): void;
  hasListener(listener: Listener): boolean;
  hasListeners(): boolean;
}

export interface ListenerSet extends FakeEvent {
  /** The listeners as they stand now, so a listener added during dispatch waits for the next event. */
  listeners(): Listener[];
}

/** Makes one context's listeners for an event, telling `onListening` when the first arrives and the last leaves. */
export function createEvent(onListening?: (listening: boolean) => void): ListenerSet {
  const listeners = new Set<Listener>();
  return {
    addListener(listener) {
      const was = listeners.size > 0;
      listeners.add(listener);
      if (!was) onListening?.(true);
    },
    removeListener(listener) {
      if (listeners.delete(listener) && listeners.size === 0) onListening?.(false);
    },
    hasListener: (listener) => listeners.has(listener),
    hasListeners: () => listeners.size > 0,
    listeners: () => [...listeners],
  };
}
