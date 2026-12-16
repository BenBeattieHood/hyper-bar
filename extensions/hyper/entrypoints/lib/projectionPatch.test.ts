import { describe, expect, it } from 'vitest';
import { applyProjectionPatch, diffProjection, type ProjectionPatchOp } from './projectionPatch';

/** What a port delivers: the value as JSON keeps it. */
const overPort = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value)) as Value;

/** Diffs on the sending side, applies to the receiving side's copy, as the port does. */
function roundTrip<Value>(previous: Value, next: Value) {
  const ops = diffProjection(previous, next);
  const held = overPort(previous);
  return { applied: applyProjectionPatch(held, overPort(ops)), held, ops };
}

const tab = (id: number, title: string) => ({ active: false, id, title, url: `https://example.com/${id}` });

describe('projection patches', () => {
  it('sends one retitled tab as one small step', () => {
    const tabs = [tab(1, 'One'), tab(2, 'Two'), tab(3, 'Three')];
    const next = [tabs[0], { ...tabs[1]!, title: 'Two, renamed' }, tabs[2]];
    const { applied, ops } = roundTrip({ revision: 4, tabs }, { revision: 5, tabs: next });

    expect(ops).toEqual([
      { op: 'set', path: ['revision'], value: 5 },
      { op: 'set', path: ['tabs', 1, 'title'], value: 'Two, renamed' },
    ]);
    expect(applied).toEqual({ revision: 5, tabs: next });
  });

  it('sends an opened, closed or moved tab without resending the others', () => {
    const tabs = [tab(1, 'One'), tab(2, 'Two'), tab(3, 'Three')];
    const next = [tabs[2], { ...tabs[0]!, active: true }, tab(4, 'Four')];
    const { applied, held, ops } = roundTrip({ tabs }, { tabs: next });

    expect(ops).toEqual([
      { entries: [2, 0, { value: tab(4, 'Four') }], op: 'items', path: ['tabs'] },
      { op: 'set', path: ['tabs', 1, 'active'], value: true },
    ]);
    expect(applied).toEqual({ tabs: next });
    expect(applied.tabs[0]).toBe(held.tabs[2]);
  });

  it('adds and removes members, treating an undefined member as absent', () => {
    const { applied, ops } = roundTrip(
      { mediaTarget: { tabId: 3 }, records: { 1: 'a', 2: 'b' }, timedMessage: undefined },
      { mediaTarget: undefined, records: { 2: 'b', 3: 'c' }, timedMessage: { text: 'Hi' } },
    );

    expect(ops).toEqual([
      { op: 'remove', path: ['mediaTarget'] },
      { op: 'remove', path: ['records', '1'] },
      { op: 'set', path: ['records', '3'], value: 'c' },
      { op: 'set', path: ['timedMessage'], value: { text: 'Hi' } },
    ]);
    expect(applied).toEqual({ records: { 2: 'b', 3: 'c' }, timedMessage: { text: 'Hi' } });
  });

  it('replaces whole an array whose elements have no ids, and anything that is not a record', () => {
    const backings = new Map([['b', 1]]);
    const { applied, ops } = roundTrip(
      { backings: new Map(), ids: [1, 2] },
      { backings, ids: [1, 2, 3] },
    );

    expect(ops).toEqual([
      { op: 'set', path: ['backings'], value: backings },
      { op: 'set', path: ['ids'], value: [1, 2, 3] },
    ]);
    expect(applied).toEqual({ backings: {}, ids: [1, 2, 3] });
  });

  it('sends nothing when nothing changed, and copies only the changed path', () => {
    const base = { bookmarks: [{ children: [{ id: 'a', title: 'A' }], id: 'root' }], window: { focused: false } };
    expect(diffProjection(base, overPort(base))).toEqual([]);

    const applied = applyProjectionPatch(base, [{ op: 'set', path: ['window', 'focused'], value: true }]);

    expect(applied.window).toEqual({ focused: true });
    expect(base.window).toEqual({ focused: false });
    expect(applied.bookmarks).toBe(base.bookmarks);
  });

  it('keeps an own __proto__ member an ordinary member', () => {
    const next = JSON.parse('{"__proto__": {"polluted": true}}') as Record<string, unknown>;
    const applied = applyProjectionPatch<Record<string, unknown>>({}, overPort(diffProjection({}, next)));

    expect(Object.hasOwn(applied, '__proto__')).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refuses a patch that does not fit what the view holds', () => {
    const outOfRange: ProjectionPatchOp[] = [{ entries: [5], op: 'items', path: ['tabs'] }];
    const intoNothing: ProjectionPatchOp[] = [{ op: 'set', path: ['missing', 'title'], value: 'x' }];

    expect(() => applyProjectionPatch({ tabs: [] }, outOfRange)).toThrow();
    expect(() => applyProjectionPatch({}, intoNothing)).toThrow();
  });
});
