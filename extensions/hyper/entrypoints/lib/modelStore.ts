import { atom, createStore, type Atom, type PrimitiveAtom } from 'jotai/vanilla';
import { identityAtom } from './modelIdentity';

declare const readsAs: unique symbol;
declare const writesAs: unique symbol;

/**
 * A slice of a model store. It is opaque on purpose: only the store that holds it
 * can read it, so no caller reaches for a store Hyper did not create, and no
 * view can hand a background slice to a Jotai hook.
 */
export interface ModelAtom<Value> {
  readonly [readsAs]: () => Value;
}

/** A primitive input a store holds, which only the one writer minted for it can change. */
export interface ModelSource<Value> extends ModelAtom<Value> {
  readonly [writesAs]: (value: Value) => void;
}

export type ModelGet = <Value>(source: ModelAtom<Value>) => Value;

/** The value a model atom holds, for a type named after the atom that defines it. */
export type ModelValue<Source> = Source extends ModelAtom<infer Value> ? Value : never;

/** The Jotai atom a model atom is at runtime, for the store that holds it. */
const jotaiAtom = <Value>(source: ModelAtom<Value>) => source as unknown as Atom<Value>;

/** A slice derived from other slices, recomputed only when one it read changed. */
export function modelAtom<Value>(read: (get: ModelGet) => Value): ModelAtom<Value> {
  return atom((get) => read(get as unknown as ModelGet)) as unknown as ModelAtom<Value>;
}

/**
 * A derived slice that keeps its previous value, piece by piece, wherever the new
 * one is equal (`preserveIdentity`). A slice that keeps its identity wakes
 * neither the slices derived from it nor a reaction that reads it.
 */
export function identityModelAtom<Value>(read: (get: ModelGet) => Value): ModelAtom<Value> {
  return identityAtom((get) => read(get as unknown as ModelGet)) as unknown as ModelAtom<Value>;
}

/** An input slice, which a store changes only through the writer it mints for it. */
export function modelSource<Value>(initial: Value): ModelSource<Value> {
  return atom(initial) as unknown as ModelSource<Value>;
}

export interface ModelWriter<Value> {
  get(): Value;
  set(value: Value): void;
}

export interface ModelReader {
  read<Value>(source: ModelAtom<Value>): Value;
  /**
   * Runs `run` with `source`'s new value after each write that changed it.
   *
   * Reactions run once the write has finished, in the order they were
   * registered, and each sees the store as it is when its turn comes. A write a
   * reaction makes is not nested inside it: the reactions it wakes join the same
   * run, so no reaction ever observes another one half done, and registration
   * order is the only order there is.
   */
  react<Value>(source: ModelAtom<Value>, run: (value: Value) => void): () => void;
}

export interface ModelObserver extends ModelReader {
  /**
   * Calls `listener` synchronously, inside the write, before any reaction runs.
   * It is for delivery that must keep the order of writes, such as a port that
   * forwards each revision, so a listener must never write to the store.
   */
  observe<Value>(source: ModelAtom<Value>, listener: (value: Value) => void): () => void;
}

export interface ModelStore extends ModelObserver {
  /** Mints the only writer `source` will have in this store; a second request throws. */
  writer<Value>(source: ModelSource<Value>): ModelWriter<Value>;
}

interface Reaction {
  dirty: boolean;
  last: unknown;
  run(value: unknown): void;
  source: Atom<unknown>;
}

/** A model store over a fresh Jotai store, with no writer minted and no reaction registered yet. */
export function createModelStore(): ModelStore {
  const store = createStore();
  const minted = new Set<object>();
  const reactions: Reaction[] = [];
  let flushing = false;
  const flush = () => {
    if (flushing) return;
    flushing = true;
    try {
      for (let next = reactions.find((reaction) => reaction.dirty); next; next = reactions.find((reaction) => reaction.dirty)) {
        next.dirty = false;
        const value = store.get(next.source);
        if (Object.is(value, next.last)) continue;
        next.last = value;
        try {
          next.run(value);
        } catch (error) {
          console.error('A Hyper model reaction failed.', error);
        }
      }
    } finally {
      flushing = false;
    }
  };
  return {
    observe: (source, listener) => {
      const target = jotaiAtom(source);
      return store.sub(target, () => listener(store.get(target)));
    },
    react: (source, run) => {
      const target = jotaiAtom(source);
      const reaction: Reaction = { dirty: false, last: undefined, run: run as Reaction['run'], source: target };
      const unsubscribe = store.sub(target, () => void (reaction.dirty = true));
      reaction.last = store.get(target);
      reactions.push(reaction);
      return () => {
        unsubscribe();
        const index = reactions.indexOf(reaction);
        if (index >= 0) reactions.splice(index, 1);
      };
    },
    read: (source) => store.get(jotaiAtom(source)),
    writer: <Value>(source: ModelSource<Value>): ModelWriter<Value> => {
      if (minted.has(source)) throw new Error('A model source has exactly one writer, and this one already has it.');
      minted.add(source);
      const target = source as unknown as PrimitiveAtom<Value>;
      return {
        get: () => store.get(target),
        set: (value) => {
          try {
            store.set(target, value);
          } finally {
            // An observer that throws must not strand the reactions this write woke.
            flush();
          }
        },
      };
    },
  };
}
