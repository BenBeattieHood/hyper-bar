import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AutoProjection } from '../../entrypoints/lib/model';
import { emptyModel } from '../../entrypoints/lib/model';
import { ModelClient } from '../../entrypoints/lib/modelClient';

const port = vi.hoisted(() => {
  const listeners: ((message: unknown) => void)[] = [];
  return {
    listeners,
    port: {
      onMessage: { addListener: (listener: (message: unknown) => void) => listeners.push(listener) },
      onDisconnect: { addListener: () => undefined },
      postMessage: () => undefined,
      disconnect: () => undefined,
    },
  };
});

vi.mock('wxt/browser', () => ({ browser: { runtime: { connect: () => port.port } } }));

/** Delivers a projection as the port would: as a fresh copy. */
const deliver = (projection: AutoProjection) => {
  for (const listener of port.listeners) listener(structuredClone({ type: 'projection', projection }));
};

describe('ModelClient', () => {
  afterEach(() => {
    port.listeners.length = 0;
  });

  it('hands the view the same objects for the parts of a projection that did not change', () => {
    const received: AutoProjection[] = [];
    const client = new ModelClient(1, (projection) => received.push(projection));
    client.connect();
    const inputFiles = [{ functionName: 'readTodosInputFile', fileName: 'todos.csv', columns: [{ header: 'Title', key: 'title' }] }];
    const draft = { title: 'Todos', mode: 'code' as const, code: '', diagnostics: [], inputFiles, breakpoints: [], windowId: 1 };
    const first = { ...emptyModel(), draft, revision: 1 };

    deliver(first);
    deliver({ ...first, recorder: { status: 'recording', connectToken: 1 }, revision: 2 });
    client.close();

    const [before, after] = received;
    expect(after!.recorder.status).toBe('recording');
    expect(after!.draft).toBe(before!.draft);
    expect(after!.draft!.inputFiles).toBe(before!.draft!.inputFiles);
  });
});
