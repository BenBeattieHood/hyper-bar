/**
 * Rebuilds `next` reusing every part of `previous` that is equal to it, at
 * every depth, so an unchanged part keeps its reference even when a sibling
 * changed, and an unchanged whole is `previous` itself.
 *
 * A projection crosses the model port as JSON, so each one arrives as all-new
 * objects and arrays even where nothing changed. The view caches work by
 * identity (parsing the flowchart, declaring input files to Monaco); this
 * makes identity mean what those caches assume: the same value as last time.
 *
 * It compares JSON values: plain objects, arrays and primitives. Array entries
 * are matched by index. Anything else counts as changed and is taken from `next`.
 */
export function preserveIdentity<T>(previous: T | undefined, next: T): T {
  if (Object.is(previous, next)) return next;
  if (Array.isArray(previous) && Array.isArray(next)) return preserveArray(previous, next) as T;
  if (isPlainObject(previous) && isPlainObject(next)) return preserveObject(previous, next) as T;
  return next;
}

/** `next` with each entry reused from the same index of `previous` where equal; `previous` itself when every entry is. */
function preserveArray(previous: readonly unknown[], next: readonly unknown[]): readonly unknown[] {
  const merged = next.map((entry, index) => preserveIdentity(previous[index], entry));
  const same = merged.length === previous.length && merged.every((entry, index) => Object.is(entry, previous[index]));
  return same ? previous : merged;
}

/** `next` with each value reused from the same key of `previous` where equal; `previous` itself when every key is. */
function preserveObject(previous: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  const keys = Object.keys(next);
  let same = keys.length === Object.keys(previous).length;
  const merged: Record<string, unknown> = {};
  for (const key of keys) {
    const had = Object.hasOwn(previous, key);
    const value = had ? preserveIdentity(previous[key], next[key]) : next[key];
    if (!had || !Object.is(value, previous[key])) same = false;
    // JSON can carry an own `__proto__` key; defining it keeps it data rather than setting the prototype.
    Object.defineProperty(merged, key, { value, enumerable: true, writable: true, configurable: true });
  }
  return same ? previous : merged;
}

/** Whether a value is an object as JSON builds it, rather than an array, a class instance or null. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}
