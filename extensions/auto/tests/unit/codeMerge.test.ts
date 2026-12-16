import { describe, expect, it } from 'vitest';
import { mapLine, placeRecorded, rebaseEdit } from '../../entrypoints/lib/codeMerge';

const lines = (...body: string[]) => body.join('\n');

describe('placeRecorded', () => {
  it('fills an empty draft, then continues after what it placed', () => {
    const first = placeRecorded('', lines('await a();'), '', undefined);
    expect(first).toEqual({ code: lines('await a();'), recordAt: 1 });
    expect(placeRecorded(lines('await a();'), lines('await a();', 'await b();'), first!.code, first!.recordAt))
      .toEqual({ code: lines('await a();', 'await b();'), recordAt: 2 });
  });

  it('inserts at the record point, one level deeper after a line that opens a block', () => {
    const code = lines('for (const row of orders.rows) {', '}', 'await done();');
    expect(placeRecorded('', lines('await a();', 'await b();'), code, 1)).toEqual({
      code: lines('for (const row of orders.rows) {', '  await a();', '  await b();', '}', 'await done();'),
      recordAt: 3,
    });
  });

  it('fills a blank line with its own indentation', () => {
    const code = lines('if (x) {', '    ', '}');
    expect(placeRecorded('', 'await a();', code, 2)).toEqual({ code: lines('if (x) {', '    await a();', '}'), recordAt: 2 });
  });

  it('replaces an action the recorder rewrote just before the record point', () => {
    const code = lines('  await page.click();', '  await other();');
    const placed = placeRecorded(lines('await page.click();'), lines('await page.fill(\'milk\');'), code, 1);
    expect(placed).toEqual({ code: lines('  await page.fill(\'milk\');', '  await other();'), recordAt: 1 });
  });

  it('replaces a rewritten action that appears once elsewhere, keeping the record point', () => {
    const code = lines('await page.click();', 'await typed();', '');
    const placed = placeRecorded(lines('await page.click();'), lines('const popup = waitForPopup;', 'await page.click();', 'const page1 = await popup;'), code, 3);
    expect(placed).toEqual({
      code: lines('const popup = waitForPopup;', 'await page.click();', 'const page1 = await popup;', 'await typed();', ''),
      recordAt: 5,
    });
  });

  it('inserts the new version when the rewritten action is gone', () => {
    expect(placeRecorded('await page.click();', 'await page.fill(\'x\');', 'await typed();', undefined))
      .toEqual({ code: lines('await typed();', 'await page.fill(\'x\');'), recordAt: 2 });
  });

  it('goes after a statement that spans several lines rather than splitting it', () => {
    const code = lines('await page.fill(', '  \'#name\',', '  \'milk\',', ');', 'await b();');
    expect(placeRecorded('', 'await a();', code, 2)?.code).toBe(lines('await page.fill(', '  \'#name\',', '  \'milk\',', ');', 'await a();', 'await b();'));
  });

  it('keeps a comment line inside a block as the record point', () => {
    const code = lines('for (;;) {', '  // steps', '}');
    expect(placeRecorded('', 'await a();', code, 2)?.code).toBe(lines('for (;;) {', '  // steps', '  await a();', '}'));
  });

  it('changes nothing for an echo of the previous output', () => {
    expect(placeRecorded('await a();\n', 'await a();', 'await a();', 1)).toBeUndefined();
  });
});

describe('mapLine', () => {
  it('keeps lines above a change, shifts lines below it and moves changed lines to its end', () => {
    const before = lines('a', 'b', 'c', 'd');
    const after = lines('a', 'x', 'y', 'z', 'c', 'd');
    expect(mapLine(before, after, 1)).toBe(1);
    expect(mapLine(before, after, 2)).toBe(4);
    expect(mapLine(before, after, 4)).toBe(6);
    expect(mapLine(lines('a', 'b', 'c'), lines('a', 'c'), 2)).toBe(1);
  });
});

describe('rebaseEdit', () => {
  it('keeps a recorded action that landed while the user was typing', () => {
    const base = lines('await a();', 'await ex');
    const edited = lines('await a();', 'await exp');
    const current = lines('await a();', 'await ex', 'await clicked();');
    expect(rebaseEdit(base, edited, current)).toBe(lines('await a();', 'await exp', 'await clicked();'));
  });
});
