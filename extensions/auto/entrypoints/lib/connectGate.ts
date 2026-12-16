type Listener<Port> = (port: Port) => void;

export interface ConnectEvent<Port> {
  addListener(listener: Listener<Port>): void;
  removeListener(listener: Listener<Port>): void;
  hasListener(listener: Listener<Port>): boolean;
}

/**
 * Restricts every listener added to `event` from now on to the ports `admits`
 * accepts, and returns the original `addListener` for unrestricted listeners.
 *
 * Playwright's recorder claims whichever port connects next while it waits for
 * its window; gating keeps it to the recorder ports the sidebar opens for it.
 */
export function gateConnectListeners<Port>(
  event: ConnectEvent<Port>,
  admits: (port: Port) => boolean,
): (listener: Listener<Port>) => void {
  const add = event.addListener.bind(event);
  const remove = event.removeListener.bind(event);
  const has = event.hasListener.bind(event);
  const gated = new Map<Listener<Port>, Listener<Port>>();
  event.addListener = (listener) => {
    if (gated.has(listener)) return;
    const gate: Listener<Port> = (port) => {
      if (admits(port)) listener(port);
    };
    gated.set(listener, gate);
    add(gate);
  };
  event.removeListener = (listener) => {
    remove(gated.get(listener) ?? listener);
    gated.delete(listener);
  };
  event.hasListener = (listener) => has(gated.get(listener) ?? listener);
  return add;
}
