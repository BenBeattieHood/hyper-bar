import { describe, expect, it } from 'vitest';
import {
  ScriptError,
  compileBody,
  describeValue,
  functionSource,
  evaluateValue,
  runBody,
  scriptDiagnostics,
  statementLines,
  type PausedScope,
  type RunDebugger,
} from '../../entrypoints/lib/script';

const code = (...lines: string[]) => lines.join('\n');

describe('script', () => {
  it('runs TypeScript with loops, destructuring and awaited calls into its scope', async () => {
    const clicks: string[] = [];
    const page = { click: async (selector: string) => { clicks.push(selector); } };
    const readOrders = async () => ({ rows: [{ id: '1', name: 'Ann' }, { id: '2', name: 'Bob' }] });
    await runBody(code(
      'type Row = { id: string };',
      'const orders = await readOrders();',
      'for (const row of orders.rows) {',
      '  const { id, name }: Row & { name: string } = row;',
      '  if (name !== "Bob") await page.click(`#order-${id}`);',
      '}',
      'await page.click(orders.rows.at(-1)?.name ?? "none");',
    ), { page, readOrders });
    expect(clicks).toEqual(['#order-1', 'Bob']);
  });

  it('reports each statement\'s line as it starts', async () => {
    const lines: number[] = [];
    const debug: RunDebugger = {
      line(line) {
        lines.push(line);
        return false;
      },
      pause: async () => undefined,
    };
    await runBody(code('const a = 1', 'for (const x of [a, 2]) {', '  void x;', '}'), {}, debug);
    expect(lines).toEqual([1, 2, 3, 3]);
  });

  it('pauses where asked with the variables in scope, and runs on with the values the user set, even a const', async () => {
    const seen: Array<{ line: number; variables: Record<string, unknown> }> = [];
    const typed: string[] = [];
    const page = { fill: async (text: string) => void typed.push(text) };
    const debug: RunDebugger = {
      line: (line, canPause) => canPause && line === 4,
      pause: async (line, scope: PausedScope) => {
        seen.push({ line, variables: Object.fromEntries(scope.read().map(({ name, value }) => [name, value])) });
        if (seen.length === 1) scope.write('name', 'Bea');
        expect(() => scope.write('later', 1)).toThrow('There is no variable later here.');
      },
    };
    await runBody(code(
      'const names = ["Ann", "Cy"];',
      'let count = 0;',
      'for (const name of names) {',
      '  await page.fill(name);',
      '  count += 1;',
      '}',
      'const later = count;',
    ), { page }, debug);
    expect(seen).toEqual([
      { line: 4, variables: { names: ['Ann', 'Cy'], count: 0, name: 'Ann' } },
      { line: 4, variables: { names: ['Ann', 'Cy'], count: 1, name: 'Cy' } },
    ]);
    expect(typed).toEqual(['Bea', 'Cy']);
  });

  it('runs on through statements in functions that cannot await, and stops when the debugger throws', async () => {
    const asked: Array<[number, boolean]> = [];
    const debug: RunDebugger = {
      line(line, canPause) {
        asked.push([line, canPause]);
        if (line === 5) throw new Error('The run was stopped.');
        return false;
      },
      pause: async () => undefined,
    };
    const body = code('function twice(n: number) {', '  return n * 2;', '}', 'twice(1);', 'twice(2);');
    expect(statementLines(body)).toEqual([
      { line: 1, endLine: 3, canPause: true },
      { line: 2, endLine: 2, canPause: false },
      { line: 4, endLine: 4, canPause: true },
      { line: 5, endLine: 5, canPause: true },
    ]);
    await expect(runBody(body, {}, debug)).rejects.toMatchObject({ message: 'The run was stopped.', line: 5 });
    expect(asked).toEqual([[1, true], [4, true], [2, false], [5, true]]);
  });

  it('knows the JavaScript each function in the body was written as, nested or not', async () => {
    const seen: unknown[] = [];
    await runBody(code(
      'const add = (n: number) => (m: number) => n + m;',
      'keep(add, add(1), async function () { return [1, 2].map((x) => x * 2); });',
    ), { keep: (...values: unknown[]) => seen.push(...values) });

    expect(seen.map(functionSource)).toEqual([
      '((n) => (m) => n + m)',
      '((m) => n + m)',
      '(async function () { return [1, 2].map((x) => x * 2); })',
    ]);
    // The functions still run as written.
    expect((seen[1] as (m: number) => number)(2)).toBe(3);
    expect(functionSource(() => 1)).toBeUndefined();
  });

  it('fails with the line that was running', async () => {
    const page = { click: async () => { throw new Error('Timeout 30000ms exceeded.'); } };
    const error = await runBody(code('const ok = 1;', 'await page.click();'), { page }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ScriptError);
    expect(error).toMatchObject({ message: 'Timeout 30000ms exceeded.', line: 2 });
  });

  it('keeps line numbers when the user leaves out semicolons', () => {
    const lines = compileBody(code('const a = 1', 'void a')).split('\n').slice(1, 3);
    expect(lines[0]).toMatch(/^;if \(__autoLine\(1, true, true\)\) await __autoPause\(1, \[\].*\);let a = 1$/);
    expect(lines[1]).toMatch(/^;if \(__autoLine\(2, true, true\)\) await __autoPause\(2, \[\["a", \(\) => a\]\].*\);void a$/);
  });

  it('describes values as code, and reads values typed as code', () => {
    class Locator {
      toString() {
        return "getByRole('button')";
      }
    }
    const row: Record<string, unknown> = { name: "Ann's", 'first name': 'A', tags: [1, true, null, undefined] };
    row.self = row;
    expect(describeValue(row)).toBe("{ name: 'Ann\\'s', 'first name': 'A', tags: [1, true, null, undefined], self: [Circular] }");
    expect(describeValue(new Locator())).toBe("Locator getByRole('button')");
    expect(describeValue(new (class Page {})())).toBe('Page');
    expect(describeValue('x'.repeat(400))).toHaveLength(300);
    expect(evaluateValue(" { name: 'Bea', 'n': -2, tags: [`a`, null, undefined], due: new Date('2025-01-31') } ")).toEqual(
      { name: 'Bea', n: -2, tags: ['a', null, undefined], due: new Date('2025-01-31') },
    );
    expect(Object.getPrototypeOf(evaluateValue('{ __proto__: { admin: true } }'))).toBe(Object.prototype);
    expect(() => evaluateValue('Bea')).toThrow("That is not a value. Put text in quotes, such as 'Bea'.");
    expect(() => evaluateValue('Buy eggs')).toThrow("That is not a value. Put text in quotes, such as 'Buy eggs'.");
    expect(() => evaluateValue("{ name: 'Bea' ")).toThrow('That is not a value. Write text in quotes, a number,');
  });

  it('reads typed values without running them', () => {
    for (const code of ['chrome.storage.local.clear()', '(() => { while (true); })()', '`${secret}`', '[...items]', '{ name }', "new Function('x')"]) {
      expect(() => evaluateValue(code), code).toThrow('That is not a value.');
    }
  });

  it('pauses at a breakpoint or step once per line, at its first statement that can pause', async () => {
    const paused: number[] = [];
    const debug: RunDebugger = {
      line: (line, canPause, firstOnLine) => canPause && firstOnLine && line !== 3,
      pause: async (line) => void paused.push(line),
    };
    const page = { click: async () => undefined };
    const body = code('await page.click(); await page.click();', 'if (page) { await page.click(); }', 'await page.click();');
    await runBody(body, { page }, debug);
    expect(paused).toEqual([1, 2]);
  });

  it('reports syntax errors and syntax the interpreter cannot run', () => {
    expect(scriptDiagnostics(code('await page.click(', ''))).toEqual([{ line: 2, message: 'Unexpected token' }]);
    expect(scriptDiagnostics(code('class A {', '  x = 1;', '}'))).toEqual([
      { line: 2, message: 'Class fields cannot run in an automation; assign them in the constructor' },
    ]);
    expect(scriptDiagnostics('await browser.close();')[0]?.message).toContain('Runs cannot use browser.close()');
    expect(scriptDiagnostics('return;')).toEqual([]);
  });
});
