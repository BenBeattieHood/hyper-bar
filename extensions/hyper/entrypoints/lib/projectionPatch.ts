/**
 * Turns the projection a view already holds into the next one by sending only
 * what changed (decision 77).
 *
 * Values follow what JSON keeps, as the port carries them: a member whose value
 * is `undefined` is absent, and anything that is not a plain record or an array
 * is replaced whole rather than compared inside.
 */

export type PatchPath = readonly (number | string)[];

/** Where each element of a rebuilt array comes from: an index into the array it replaces, or a new value. */
export type PatchArrayEntry = number | { value: unknown };

export type ProjectionPatchOp =
  | { op: 'items'; entries: readonly PatchArrayEntry[]; path: PatchPath }
  | { op: 'remove'; path: PatchPath }
  | { op: 'set'; path: PatchPath; value: unknown };

type PlainRecord = Record<string, unknown>;

/** Whether `value` is a record made by an object literal or JSON, the only kind compared member by member. */
function isPlainRecord(value: unknown): value is PlainRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** A record's own member, never one it inherits. */
const member = (record: PlainRecord, key: string): unknown =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/** An element's identity across revisions, when it is a record with a string or number `id`. */
function elementKey(value: unknown): string | undefined {
  if (!isPlainRecord(value)) return undefined;
  const id = member(value, 'id');
  return typeof id === 'string' || typeof id === 'number' ? `${typeof id}:${id}` : undefined;
}

/** Each element's index by its key, or undefined unless every element has a key no other shares. */
function indexByKey(items: readonly unknown[]): Map<string, number> | undefined {
  const indexes = new Map<string, number>();
  for (const [index, item] of items.entries()) {
    const key = elementKey(item);
    if (key === undefined || indexes.has(key)) return undefined;
    indexes.set(key, index);
  }
  return indexes;
}

/** Adds the steps that turn one array into the next: in place when elements line up, by identity when every element has an id, or whole. */
function diffArray(
  previous: readonly unknown[],
  next: readonly unknown[],
  path: PatchPath,
  ops: ProjectionPatchOp[],
): void {
  const alignedByPosition = previous.length === next.length && next.every((item, index) =>
    Object.is(item, previous[index]) || elementKey(item) === elementKey(previous[index]));
  if (alignedByPosition) {
    for (const [index, item] of next.entries()) diffInto(previous[index], item, [...path, index], ops);
    return;
  }
  const previousIndexes = indexByKey(previous);
  if (!previousIndexes || !indexByKey(next)) {
    ops.push({ op: 'set', path, value: next });
    return;
  }
  // Records keep their identity when others are added, removed or reordered,
  // so a tab opening sends that tab rather than the whole list.
  const entries = next.map((item): PatchArrayEntry =>
    previousIndexes.get(elementKey(item) as string) ?? { value: item });
  ops.push({ entries, op: 'items', path });
  for (const [index, entry] of entries.entries()) {
    if (typeof entry === 'number') diffInto(previous[entry], next[index], [...path, index], ops);
  }
}

/** Adds to `ops` the steps that turn `previous` into `next` at `path`. */
function diffInto(previous: unknown, next: unknown, path: PatchPath, ops: ProjectionPatchOp[]): void {
  if (Object.is(previous, next)) return;
  if (Array.isArray(previous) && Array.isArray(next)) {
    diffArray(previous, next, path, ops);
    return;
  }
  if (!isPlainRecord(previous) || !isPlainRecord(next)) {
    ops.push({ op: 'set', path, value: next });
    return;
  }
  for (const key of Object.keys(previous)) {
    if (member(previous, key) !== undefined && member(next, key) === undefined) ops.push({ op: 'remove', path: [...path, key] });
  }
  for (const key of Object.keys(next)) {
    const value = member(next, key);
    if (value === undefined) continue;
    const before = member(previous, key);
    if (before === undefined) ops.push({ op: 'set', path: [...path, key], value });
    else diffInto(before, value, [...path, key], ops);
  }
}

/** The steps that turn `previous` into `next`; none when they are equal. */
export function diffProjection(previous: unknown, next: unknown): ProjectionPatchOp[] {
  const ops: ProjectionPatchOp[] = [];
  diffInto(previous, next, [], ops);
  return ops;
}

/** The element or own member of `container` at `key`. */
function childOf(container: PlainRecord | unknown[], key: number | string): unknown {
  return Array.isArray(container) ? container[key as number] : member(container, String(key));
}

/** Sets `container`'s element or own member at `key`, refusing an index the array does not have. */
function assign(container: PlainRecord | unknown[], key: number | string, value: unknown): void {
  if (Array.isArray(container)) {
    if (typeof key !== 'number' || !Number.isInteger(key) || key < 0 || key >= container.length) {
      throw new Error(`A projection patch addressed array index ${String(key)} of ${container.length}.`);
    }
    container[key] = value;
    return;
  }
  // Defined as data, so an own `__proto__` key stays an ordinary member.
  Object.defineProperty(container, String(key), { configurable: true, enumerable: true, value, writable: true });
}

/**
 * `base` with `ops` applied. Nothing in `base` is changed: only the records and
 * arrays on a changed path are copied, so everything else keeps its identity
 * and a view can trust identity to mean no change.
 */
export function applyProjectionPatch<Value>(base: Value, ops: readonly ProjectionPatchOp[]): Value {
  const copies = new WeakSet<object>();
  const ownCopy = (value: unknown): PlainRecord | unknown[] => {
    if (Array.isArray(value)) {
      if (copies.has(value)) return value;
      const copy = [...value];
      copies.add(copy);
      return copy;
    }
    if (isPlainRecord(value)) {
      if (copies.has(value)) return value;
      const copy = { ...value };
      copies.add(copy);
      return copy;
    }
    throw new Error('A projection patch addressed a member of something that is not a record or array.');
  };
  let root: unknown = base;
  for (const step of ops) {
    if (step.path.length === 0) {
      if (step.op !== 'set') throw new Error(`A projection patch cannot ${step.op} the whole projection.`);
      root = step.value;
      continue;
    }
    root = ownCopy(root);
    let parent = root as PlainRecord | unknown[];
    for (const key of step.path.slice(0, -1)) {
      const child = ownCopy(childOf(parent, key));
      assign(parent, key, child);
      parent = child;
    }
    const last = step.path[step.path.length - 1] as number | string;
    if (step.op === 'set') {
      assign(parent, last, step.value);
    } else if (step.op === 'remove') {
      if (Array.isArray(parent)) throw new Error('A projection patch cannot remove an array element by index.');
      delete parent[String(last)];
    } else {
      const replaced = childOf(parent, last);
      if (!Array.isArray(replaced)) throw new Error('A projection patch rearranged something that is not an array.');
      const rebuilt = step.entries.map((entry) => {
        if (typeof entry !== 'number') return entry.value;
        if (!Number.isInteger(entry) || entry < 0 || entry >= replaced.length) {
          throw new Error(`A projection patch kept index ${entry} of an array of ${replaced.length}.`);
        }
        return replaced[entry];
      });
      copies.add(rebuilt);
      assign(parent, last, rebuilt);
    }
  }
  return root as Value;
}

/**
 * Freezes `value` and everything in it, stopping at anything already frozen.
 * A view patches the projection it holds, so a view that changed it would
 * silently disagree with the background from then on; frozen, the change
 * fails where it is made. After a patch only its new parts are walked.
 */
export function freezeProjection<Value>(value: Value): Value {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) freezeProjection(child);
  return value;
}
