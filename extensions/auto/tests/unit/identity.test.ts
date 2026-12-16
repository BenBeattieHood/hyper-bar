import { describe, expect, it } from 'vitest';
import { preserveIdentity } from '../../entrypoints/lib/identity';

describe('preserveIdentity', () => {
  it('returns the previous value when nothing changed', () => {
    const previous = { draft: { inputFiles: [{ fileName: 'a.csv' }] }, revision: 1 };

    expect(preserveIdentity(previous, structuredClone(previous))).toBe(previous);
  });

  it('keeps unchanged parts while taking the changed ones', () => {
    const previous = { draft: { code: 'a', inputFiles: [{ fileName: 'a.csv' }] }, recorder: { status: 'idle' }, revision: 1 };
    const next = { draft: { code: 'a', inputFiles: [{ fileName: 'a.csv' }] }, recorder: { status: 'recording' }, revision: 2 };

    const merged = preserveIdentity(previous, next);

    expect(merged).toEqual(next);
    expect(merged.draft).toBe(previous.draft);
    expect(merged.recorder).not.toBe(previous.recorder);
  });

  it('takes a shorter or longer array and keeps the entries that are still equal', () => {
    const previous = [{ id: 'a' }, { id: 'b' }];

    const shorter = preserveIdentity(previous, [{ id: 'a' }]);
    const longer = preserveIdentity(previous, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);

    expect(shorter).toEqual([{ id: 'a' }]);
    expect(shorter[0]).toBe(previous[0]);
    expect(longer).toHaveLength(3);
    expect(longer[1]).toBe(previous[1]);
  });

  it('does not treat a removed or added key as unchanged', () => {
    const previous: { id: string; error?: string } = { id: 'a', error: 'Bad file' };

    expect(preserveIdentity(previous, { id: 'a' })).toEqual({ id: 'a' });
    expect(preserveIdentity({ id: 'a' }, previous)).toEqual(previous);
  });

  it('keeps a __proto__ key as data', () => {
    const previous = JSON.parse('{"__proto__": {"count": 1}, "id": "a"}') as Record<string, unknown>;
    const next = JSON.parse('{"__proto__": {"count": 2}, "id": "a"}') as Record<string, unknown>;

    const merged = preserveIdentity(previous, next);

    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(merged, '__proto__')?.value).toEqual({ count: 2 });
  });

  it('takes the next value when the kinds differ or are not JSON', () => {
    const map = new Map([['a', 1]]);

    expect(preserveIdentity<unknown>({ 0: 'a' }, ['a'])).toEqual(['a']);
    expect(preserveIdentity<unknown>({ id: 'a' }, null)).toBeNull();
    expect(preserveIdentity(new Map([['a', 1]]), map)).toBe(map);
    expect(preserveIdentity(undefined, map)).toBe(map);
  });
});
