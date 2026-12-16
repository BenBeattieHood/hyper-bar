import type { Atom } from 'jotai/vanilla';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createModelStore, identityModelAtom, modelAtom, modelSource } from './modelStore';

afterEach(() => vi.restoreAllMocks());

describe('model store', () => {
  it('runs reactions after the write, in the order they were registered', () => {
    const count = modelSource(0);
    const doubled = modelAtom((get) => get(count) * 2);
    const store = createModelStore();
    const writer = store.writer(count);
    const log: string[] = [];
    store.react(doubled, (value) => log.push(`doubled ${value} sees ${store.read(count)}`));
    store.react(count, (value) => log.push(`count ${value}`));

    writer.set(1);

    expect(log).toEqual(['doubled 2 sees 1', 'count 1']);
  });

  it('runs the reactions a reaction wakes after it, never inside it, in the same write', () => {
    const first = modelSource(0);
    const second = modelSource(0);
    const store = createModelStore();
    const firstWriter = store.writer(first);
    const secondWriter = store.writer(second);
    const log: string[] = [];
    store.react(second, (value) => log.push(`second ${value}`));
    store.react(first, (value) => {
      log.push(`first ${value} starts`);
      secondWriter.set(value * 10);
      log.push(`first ${value} ends`);
    });

    firstWriter.set(1);

    expect(log).toEqual(['first 1 starts', 'first 1 ends', 'second 10']);
  });

  it('skips a reaction whose slice kept its identity', () => {
    const items = modelSource<readonly string[]>(['a']);
    const kept = identityModelAtom((get) => [...get(items)]);
    const store = createModelStore();
    const writer = store.writer(items);
    const runs = vi.fn();
    store.react(kept, runs);

    writer.set(['a']);
    expect(runs).not.toHaveBeenCalled();

    writer.set(['b']);
    expect(runs).toHaveBeenCalledExactlyOnceWith(['b']);
  });

  it('skips a reaction whose source an earlier reaction changed and restored', () => {
    const trigger = modelSource(0);
    const flag = modelSource(false);
    const store = createModelStore();
    const triggerWriter = store.writer(trigger);
    const flagWriter = store.writer(flag);
    store.react(trigger, () => {
      flagWriter.set(true);
      flagWriter.set(false);
    });
    const flagRuns = vi.fn();
    store.react(flag, flagRuns);

    triggerWriter.set(1);

    expect(flagRuns).not.toHaveBeenCalled();
  });

  it('logs a reaction that throws and still runs the rest and finishes the write', () => {
    const count = modelSource(0);
    const store = createModelStore();
    const writer = store.writer(count);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const later = vi.fn();
    store.react(count, () => {
      throw new Error('boom');
    });
    store.react(count, later);

    expect(() => writer.set(1)).not.toThrow();

    expect(store.read(count)).toBe(1);
    expect(later).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledWith('A Hyper model reaction failed.', expect.any(Error));
  });

  it('calls an observer inside the write, before any reaction', () => {
    const count = modelSource(0);
    const store = createModelStore();
    const writer = store.writer(count);
    const log: string[] = [];
    store.react(count, (value) => log.push(`reaction ${value}`));
    store.observe(count, (value) => log.push(`observer ${value}`));

    writer.set(1);

    expect(log).toEqual(['observer 1', 'reaction 1']);
  });

  it('still runs reactions when an observer throws', () => {
    const count = modelSource(0);
    const store = createModelStore();
    const writer = store.writer(count);
    const reaction = vi.fn();
    store.react(count, reaction);
    store.observe(count, () => {
      throw new Error('boom');
    });

    expect(() => writer.set(1)).toThrow();

    expect(reaction).toHaveBeenCalledWith(1);
  });

  it('stops a reaction once it unsubscribes, even mid-write', () => {
    const count = modelSource(0);
    const store = createModelStore();
    const writer = store.writer(count);
    const later = vi.fn();
    let stopLater: () => void = () => undefined;
    store.react(count, () => stopLater());
    stopLater = store.react(count, later);

    writer.set(1);

    expect(later).not.toHaveBeenCalled();
  });

  it('mints one writer per source in each store', () => {
    const count = modelSource(0);
    const store = createModelStore();
    store.writer(count);

    expect(() => store.writer(count)).toThrow('exactly one writer');
    expect(() => createModelStore().writer(count)).not.toThrow();
  });

  it('keeps model slices opaque to Jotai', () => {
    const slice = modelAtom(() => 1);
    // @ts-expect-error A model slice is not a Jotai atom, so no Jotai hook or store can read it.
    const asJotai: Atom<number> = slice;
    // @ts-expect-error A derived slice has no writer to mint.
    createModelStore().writer(slice);
    expect(asJotai).toBe(slice);
  });
});
