import { describe, expect, it } from 'vitest';
import { gateConnectListeners, type ConnectEvent } from '../../entrypoints/lib/connectGate';

interface FakePort { name: string }

function fakeEvent() {
  const listeners = new Set<(port: FakePort) => void>();
  const event: ConnectEvent<FakePort> = {
    addListener: (listener) => listeners.add(listener),
    removeListener: (listener) => listeners.delete(listener),
    hasListener: (listener) => listeners.has(listener),
  };
  const connect = (name: string) => [...listeners].forEach((listener) => listener({ name }));
  return { event, connect };
}

describe('gateConnectListeners', () => {
  it('shows later listeners only admitted ports, while the returned adder sees all', () => {
    const { event, connect } = fakeEvent();
    const addOwn = gateConnectListeners(event, (port) => port.name === 'recorder');
    const own: string[] = [];
    const library: string[] = [];
    addOwn((port) => own.push(port.name));
    const libraryListener = (port: FakePort) => library.push(port.name);
    event.addListener(libraryListener);

    connect('model');
    connect('recorder');
    expect(own).toEqual(['model', 'recorder']);
    expect(library).toEqual(['recorder']);

    expect(event.hasListener(libraryListener)).toBe(true);
    event.removeListener(libraryListener);
    expect(event.hasListener(libraryListener)).toBe(false);
    connect('recorder');
    expect(library).toEqual(['recorder']);
  });
});
