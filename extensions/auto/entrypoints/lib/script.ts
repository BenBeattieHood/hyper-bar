/**
 * Runs an automation's test body as real TypeScript. Extension pages may not evaluate code, so the body is stripped of
 * its types with sucrase and run by sval, an interpreter written in JavaScript, against the scope it is given.
 * Every statement first reports its line, so a failure names the line that was running, and a run can pause there
 * with the variables in scope.
 */
import { parseExpression } from '@babel/parser';
import type { File, Node, Statement } from '@babel/types';
import Sval from 'sval';
import { transform } from 'sucrase';
import type { CodeDiagnostic } from './model';
import { parseBody, statementLists, walk } from './syntax';
import { browserCallError } from './testSource';

/** Syntax the interpreter cannot run, with what to write instead. */
const UNSUPPORTED: Partial<Record<Node['type'], string>> = {
  ClassProperty: 'Class fields cannot run in an automation; assign them in the constructor',
  ClassPrivateProperty: 'Private class members cannot run in an automation; use an ordinary property',
  ClassPrivateMethod: 'Private class members cannot run in an automation; use an ordinary method',
  ClassAccessorProperty: 'Class accessors cannot run in an automation; use a getter and setter',
  StaticBlock: 'Static blocks cannot run in an automation; assign static members after the class',
  ImportDeclaration: 'Automations cannot import modules; page, context and expect are already in scope',
  ExportNamedDeclaration: 'Automations cannot export',
  ExportDefaultDeclaration: 'Automations cannot export',
};

/** The first line of a test body that cannot run, and why; empty when it can run. */
export function scriptDiagnostics(body: string): CodeDiagnostic[] {
  const browserError = browserCallError(body);
  if (browserError !== undefined) {
    const position = /\((\d+):\d+\)$/.exec(browserError);
    return [{ line: position ? Number(position[1]) : 1, message: browserError }];
  }
  let file: File;
  try {
    file = parseBody(body);
  } catch (error) {
    const loc = (error as { loc?: { line: number } }).loc;
    const message = error instanceof Error ? error.message.replace(/\s*\(\d+:\d+\)$/, '') : String(error);
    return [{ line: loc?.line ?? 1, message }];
  }
  let unsupported: CodeDiagnostic | undefined;
  walk(file.program, (node) => {
    const message = UNSUPPORTED[node.type];
    if (message !== undefined && unsupported === undefined) unsupported = { line: node.loc?.start.line ?? 1, message };
  });
  return unsupported ? [unsupported] : [];
}

const BROWSER_NAMES = new Set(['page', 'context', 'expect']);

/** Whether a statement uses the page, the context or `expect`, other than as a property name such as `row.page`. */
function usesBrowser(statement: Node): boolean {
  let uses = false;
  walk(statement, (node, parent) => {
    if (node.type !== 'Identifier' || !BROWSER_NAMES.has(node.name)) return;
    const propertyName = (parent?.type === 'MemberExpression' || parent?.type === 'OptionalMemberExpression')
      && parent.property === node && !parent.computed;
    const key = (parent?.type === 'ObjectProperty' || parent?.type === 'ObjectMethod') && parent.key === node && !parent.computed;
    if (!propertyName && !key) uses = true;
  });
  return uses;
}

/** Whether a statement is `await page.goto(...)`. */
function isGoto(statement: Node): boolean {
  if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'AwaitExpression') return false;
  const call = statement.expression.argument;
  if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression' || call.callee.computed) return false;
  const { object, property } = call.callee;
  return object.type === 'Identifier' && object.name === 'page' && property.type === 'Identifier' && property.name === 'goto';
}

/**
 * Whether a test body goes to a page before it does anything else with the browser, so it can start from a page the
 * browser keeps extensions from, such as the New Tab page. Lines before it may read input files, and it may be the
 * first line of a `for...of` loop, such as the loop over an input file's rows. False when it does not parse.
 */
export function startsWithGoto(body: string): boolean {
  let file: File;
  try {
    file = parseBody(body);
  } catch {
    return false;
  }
  return goesToPageFirst(file.program.body);
}

/**
 * Whether the first of `statements` that uses the browser goes to a page, or is a `for...of` loop whose body does. A loop
 * may run no times, so the statements after it must then go to a page first too, or leave the browser alone.
 */
function goesToPageFirst(statements: readonly Statement[]): boolean {
  const usesIt = (statement: Statement) => statement.type !== 'FunctionDeclaration' && usesBrowser(statement);
  const index = statements.findIndex(usesIt);
  const first = statements[index];
  if (!first) return false;
  if (isGoto(first)) return true;
  if (first.type !== 'ForOfStatement' || usesBrowser(first.left) || usesBrowser(first.right)) return false;
  const rest = statements.slice(index + 1);
  return goesToPageFirst(first.body.type === 'BlockStatement' ? first.body.body : [first.body])
    && (!rest.some(usesIt) || goesToPageFirst(rest));
}

const LINE_HOOK = '__autoLine';
const PAUSE_HOOK = '__autoPause';
const MAIN_HOOK = '__autoMain';
const SOURCE_HOOK = '__autoSource';
const NAME_PARAM = '__autoName';
const VALUE_PARAM = '__autoValue';
const HOOK_PREFIX = '__auto';

/** Statements that only declare types, which leave nothing to run. */
const TYPE_ONLY = new Set<Node['type']>(['TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'TSDeclareFunction']);

/** A statement a run reports as it starts: its line, whether it may await, and the variables in scope there. */
interface StatementHook {
  offset: number;
  line: number;
  endLine: number;
  canPause: boolean;
  /** Whether it is the first statement on its line that can pause, where a breakpoint or a step pauses. */
  firstOnLine: boolean;
  names: readonly string[];
}

interface Instrumentation {
  hooks: StatementHook[];
  /** Where each `const` keyword starts, which a run declares with `let` so a paused run can change the variable. */
  consts: number[];
}

/** The names a binding pattern declares, such as `a` and `b` in `{ a, b: [c] }`, which also declares `c`. */
function bindingNames(node: Node | null | undefined, into: string[] = []): string[] {
  switch (node?.type) {
    case 'Identifier':
      if (node.name !== 'this') into.push(node.name);
      break;
    case 'ObjectPattern':
      for (const property of node.properties) bindingNames(property.type === 'RestElement' ? property : property.value, into);
      break;
    case 'ArrayPattern':
      for (const element of node.elements) bindingNames(element, into);
      break;
    case 'AssignmentPattern':
      bindingNames(node.left, into);
      break;
    case 'RestElement':
      bindingNames(node.argument, into);
      break;
    case 'TSParameterProperty':
      bindingNames(node.parameter, into);
      break;
    default:
  }
  return into;
}

/** The variables a statement declares for the statements after it. */
function declaredNames(statement: Node): string[] {
  if (statement.type !== 'VariableDeclaration' || statement.declare) return [];
  return statement.declarations.flatMap((declarator) => bindingNames(declarator.id));
}

/** Whether a node starts a function, whose body may await only when it is async. */
function isFunction(node: Node): node is Extract<Node, { params: unknown; async: boolean }> {
  return node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression'
    || node.type === 'ObjectMethod' || node.type === 'ClassMethod' || node.type === 'ClassPrivateMethod';
}

/** The variables a node adds for its children: a function's parameters, a for loop's variables and a catch's error. */
function scopeNames(node: Node): string[] {
  if (isFunction(node)) return node.params.flatMap((param) => bindingNames(param));
  if (node.type === 'ForStatement') return node.init ? declaredNames(node.init) : [];
  if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') return declaredNames(node.left);
  if (node.type === 'CatchClause') return bindingNames(node.param);
  return [];
}

/** Collects every statement's hook and every `const` under a node, given the variables and pausing of its scope. */
function instrument(node: Node, names: readonly string[], canPause: boolean, into: Instrumentation): void {
  if (node.type === 'VariableDeclaration' && node.kind === 'const' && !node.declare && node.start != null) into.consts.push(node.start);
  const inner = [...names, ...scopeNames(node)];
  const innerCanPause = isFunction(node) ? node.async : canPause;
  const lists = statementLists(node);
  for (const list of lists) {
    let visible = inner;
    for (const statement of list) {
      if (!TYPE_ONLY.has(statement.type) && !('declare' in statement && statement.declare) && statement.start != null && statement.loc) {
        into.hooks.push({
          offset: statement.start,
          line: statement.loc.start.line,
          endLine: statement.loc.end.line,
          canPause: innerCanPause,
          firstOnLine: false,
          names: visible,
        });
      }
      const declared = declaredNames(statement);
      instrument(statement, [...visible, ...declared], innerCanPause, into);
      visible = [...visible, ...declared];
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments') || key === 'extra' || lists.includes(value as Node[])) continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (typeof child === 'object' && child !== null && typeof (child as Node).type === 'string') {
        instrument(child as Node, inner, innerCanPause, into);
      }
    }
  }
}

/** The hooks and `const` keywords of a parsed test body, whose top level runs in an async function. */
function instrumentation(file: File): Instrumentation {
  const into: Instrumentation = { hooks: [], consts: [] };
  instrument(file.program, [], true, into);
  const marked = new Set<number>();
  for (const hook of [...into.hooks].sort((a, b) => a.offset - b.offset)) {
    if (!hook.canPause || marked.has(hook.line)) continue;
    marked.add(hook.line);
    hook.firstOnLine = true;
  }
  return into;
}

/** Where a statement is, and whether a run can pause before it. */
export interface StatementLines {
  line: number;
  endLine: number;
  canPause: boolean;
}

/** Every statement a run reports, in the order they start; undefined when the body does not parse. */
export function statementLines(body: string): StatementLines[] | undefined {
  let file: File;
  try {
    file = parseBody(body);
  } catch {
    return undefined;
  }
  return instrumentation(file).hooks
    .sort((a, b) => a.offset - b.offset)
    .map(({ line, endLine, canPause }) => ({ line, endLine, canPause }));
}

/**
 * The code a hook puts before its statement. A statement that may await asks the line hook whether to pause, and only
 * then makes the closures that read and write the variables in scope, so running on costs one call per statement.
 */
function hookCode({ line, canPause, firstOnLine, names }: StatementHook): string {
  if (!canPause) return `;${LINE_HOOK}(${line}, false, false);`;
  const unique = [...new Set(names)].filter((name) => !name.startsWith(HOOK_PREFIX));
  const reads = unique.map((name) => `[${JSON.stringify(name)}, () => ${name}]`).join(', ');
  const writes = unique.map((name) => `case ${JSON.stringify(name)}: ${name} = ${VALUE_PARAM}; break; `).join('');
  return `;if (${LINE_HOOK}(${line}, true, ${firstOnLine})) await ${PAUSE_HOOK}(${line}, [${reads}], (${NAME_PARAM}, ${VALUE_PARAM}) => { switch (${NAME_PARAM}) { ${writes}} });`;
}

/**
 * Turns a test body into JavaScript the interpreter runs: each statement in a block first calls the line hook with
 * its line, which may pause it, and the body becomes an async function handed to the main hook. Variables are declared
 * with `let`, so a paused run can change any of them; the editor still reports assigning a `const`. Throws on a syntax error.
 */
export function compileBody(body: string): string {
  const file = parseBody(body);
  const { hooks, consts } = instrumentation(file);
  const functions = inlineFunctions(file, body);
  // Edits at one offset apply in `order`, each going in front of those before it: `const` is replaced, a function
  // opens, the hook goes in front of its statement, and a function closes. Where functions end together, the outer
  // one has the smaller order, so the inner one closes in front of it.
  const edits = [
    ...consts.map((offset) => ({ offset, remove: 'const'.length, text: 'let', order: 0 })),
    ...functions.map(({ start }) => ({ offset: start, remove: 0, text: `${SOURCE_HOOK}(`, order: 1 })),
    ...hooks.map((hook) => ({ offset: hook.offset, remove: 0, text: hookCode(hook), order: 2 })),
    ...functions.map(({ start, end, source }) => ({ offset: end, remove: 0, text: `, ${JSON.stringify(source)})`, order: 3 + 1 / (end - start + 2) })),
  ].sort((a, b) => b.offset - a.offset || a.order - b.order);
  let source = body;
  // The leading semicolon ends a statement the user left without one; the hook stays on the statement's line.
  for (const { offset, remove, text } of edits) source = `${source.slice(0, offset)}${text}${source.slice(offset + remove)}`;
  return transform(`${MAIN_HOOK}(async function () {\n${source}\n});`, {
    transforms: ['typescript'],
    disableESTransforms: true,
  }).code;
}

/** Every function expression in the body, with its source as JavaScript, so a page can run it. */
function inlineFunctions(file: File, body: string): Array<{ start: number; end: number; source: string }> {
  const found: Array<{ start: number; end: number; source: string }> = [];
  walk(file.program, (node) => {
    if ((node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') || node.start == null || node.end == null) return;
    const code = transform(`(${body.slice(node.start, node.end)})`, { transforms: ['typescript'], disableESTransforms: true }).code;
    found.push({ start: node.start, end: node.end, source: code.trim().replace(/;$/, '') });
  });
  return found;
}

const functionSources = new WeakMap<object, string>();

/**
 * The JavaScript a function written in a test body was made from. The interpreter's functions are its own closures,
 * so their `toString` cannot give it; `page.evaluate` sends this to the page instead.
 */
export function functionSource(fn: unknown): string | undefined {
  return typeof fn === 'function' ? functionSources.get(fn) : undefined;
}

/** A failure while running a test body, with the body line that was running. */
export class ScriptError extends Error {
  constructor(message: string, readonly line: number | undefined, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ScriptError';
  }
}

/** A variable in scope where a run paused. */
export interface ScopeVariable {
  name: string;
  value: unknown;
}

/** The variables in scope where a run paused, which it reads and writes as the code would. */
export interface PausedScope {
  /** Their current values, leaving out any the code cannot read yet. */
  read(): ScopeVariable[];
  /** Sets one of them; throws when it is not in scope. */
  write(name: string, value: unknown): void;
}

/** What a run tells whoever runs it, and how they hold it at a line. */
export interface RunDebugger {
  /**
   * Hears each statement's line as it starts, and returns whether to pause there. Only a statement that may await, as
   * `canPause` says, can pause; one in a function that is not async runs on. `firstOnLine` marks the first statement
   * on its line that can pause. Throwing stops the run at that statement.
   */
  line(line: number, canPause: boolean, firstOnLine: boolean): boolean;
  /** Holds the run before a line's statement until it resolves; rejecting stops the run there. */
  pause(line: number, scope: PausedScope): Promise<void>;
}

/** The scope a pause hook hands over: a reader per variable, and a writer that sets one by name. */
function pausedScope(reads: ReadonlyArray<[string, () => unknown]>, write: (name: string, value: unknown) => void): PausedScope {
  return {
    read: () => reads.flatMap(([name, get]) => {
      try {
        return [{ name, value: get() }];
      } catch {
        return [];
      }
    }),
    write(name, value) {
      if (!reads.some(([candidate]) => candidate === name)) throw new Error(`There is no variable ${name} here.`);
      write(name, value);
    },
  };
}

/**
 * Runs a test body with the given names in scope. `debug` hears each statement's line as it starts and can pause the
 * run there. A failure rejects with a `ScriptError` naming the line that was running.
 */
export async function runBody(body: string, scope: Record<string, unknown>, debug?: RunDebugger): Promise<void> {
  const diagnostic = scriptDiagnostics(body)[0];
  if (diagnostic) throw new ScriptError(diagnostic.message, diagnostic.line);
  let line: number | undefined;
  let main: (() => Promise<void>) | undefined;
  const interpreter = new Sval({ ecmaVer: 'latest', sourceType: 'script', sandBox: true });
  interpreter.import({
    ...scope,
    [LINE_HOOK]: (next: number, canPause: boolean, firstOnLine: boolean) => {
      line = next;
      return debug?.line(next, canPause, firstOnLine) ?? false;
    },
    [PAUSE_HOOK]: (at: number, reads: Array<[string, () => unknown]>, write: (name: string, value: unknown) => void) =>
      debug?.pause(at, pausedScope(reads, write)),
    [MAIN_HOOK]: (fn: () => Promise<void>) => {
      main = fn;
    },
    [SOURCE_HOOK]: <T extends object>(fn: T, source: string): T => {
      functionSources.set(fn, source);
      return fn;
    },
  });
  try {
    interpreter.run(compileBody(body));
    await main?.();
  } catch (error) {
    if (error instanceof ScriptError) throw error;
    throw new ScriptError(error instanceof Error ? error.message : String(error), line, { cause: error });
  }
}

const PREVIEW_LENGTH = 300;
const PREVIEW_ITEMS = 20;
const PREVIEW_DEPTH = 3;

/** A string as a single-quoted literal, as the recorder writes them. */
function quote(text: string): string {
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

/** An object key as code: bare when it is a name, quoted otherwise. */
function keyCode(key: string): string {
  return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(key) ? key : quote(key);
}

/** Code for a value, as far as `depth` allows; objects that are not plain show as their class. */
function valueCode(value: unknown, depth: number, seen: Set<object>): string {
  switch (typeof value) {
    case 'string':
      return quote(value);
    case 'bigint':
      return `${value}n`;
    case 'symbol':
      return value.toString();
    case 'function':
      return `function ${value.name || 'anonymous'}()`;
    case 'object':
      break;
    default:
      return String(value);
  }
  if (value === null) return 'null';
  if (seen.has(value)) return '[Circular]';
  if (value instanceof Date) return `new Date(${quote(Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString())})`;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  const prototype = Object.getPrototypeOf(value) as object | null;
  const plain = Array.isArray(value) || prototype === Object.prototype || prototype === null;
  if (!plain) {
    const name = (value as { constructor?: { name?: string } }).constructor?.name || 'Object';
    const text = (value as { toString(): string }).toString;
    return typeof text === 'function' && text !== Object.prototype.toString ? `${name} ${String(value)}` : name;
  }
  if (depth >= PREVIEW_DEPTH) return Array.isArray(value) ? '[…]' : '{…}';
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const items = value.slice(0, PREVIEW_ITEMS).map((item) => valueCode(item, depth + 1, seen));
      if (value.length > PREVIEW_ITEMS) items.push('…');
      return `[${items.join(', ')}]`;
    }
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    const items = entries.slice(0, PREVIEW_ITEMS).map(([key, item]) => `${keyCode(key)}: ${valueCode(item, depth + 1, seen)}`);
    if (entries.length > PREVIEW_ITEMS) items.push('…');
    return `{ ${items.join(', ')} }`;
  } finally {
    seen.delete(value);
  }
}

/** A variable's value as code the user can read and edit, such as `'Ann'` or `{ name: 'Ann' }`, shortened when long. */
export function describeValue(value: unknown): string {
  const code = valueCode(value, 0, new Set());
  return code.length > PREVIEW_LENGTH ? `${code.slice(0, PREVIEW_LENGTH - 1)}…` : code;
}

const VALUE_HELP = "Write text in quotes, a number, true, false, null, an array, an object such as { name: 'Ann' }, or new Date('2025-01-31').";

/** The value a literal expression writes, such as `'Ann'`, `-1` or `{ name: 'Ann', tags: [] }`; throws on anything else. */
function literalValue(node: Node, text: string): unknown {
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return node.value;
    case 'NullLiteral':
      return null;
    case 'BigIntLiteral':
      return BigInt(node.value);
    case 'TemplateLiteral':
      if (node.expressions.length > 0) break;
      return node.quasis[0]?.value.cooked ?? '';
    case 'Identifier':
      if (node.name === 'undefined') return undefined;
      if (node.name === 'NaN') return NaN;
      if (node.name === 'Infinity') return Infinity;
      throw new Error(`That is not a value. Put text in quotes, such as ${quote(text)}.`);
    case 'UnaryExpression': {
      if (node.operator !== '-' && node.operator !== '+') break;
      const operand = literalValue(node.argument, text);
      if (typeof operand === 'number') return node.operator === '-' ? -operand : operand;
      if (typeof operand === 'bigint' && node.operator === '-') return -operand;
      break;
    }
    case 'ArrayExpression':
      return node.elements.map((element) => {
        if (element === null || element.type === 'SpreadElement') throw new Error(`That is not a value. ${VALUE_HELP}`);
        return literalValue(element, text);
      });
    case 'ObjectExpression':
      // Entries become own properties, so a `__proto__` key cannot change the object's prototype.
      return Object.fromEntries(node.properties.map((property) => {
        if (property.type !== 'ObjectProperty' || property.computed || property.shorthand) throw new Error(`That is not a value. ${VALUE_HELP}`);
        const { key } = property;
        const name = key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' || key.type === 'NumericLiteral' ? String(key.value) : undefined;
        if (name === undefined) throw new Error(`That is not a value. ${VALUE_HELP}`);
        return [name, literalValue(property.value, text)];
      }));
    case 'NewExpression': {
      const [argument, ...rest] = node.arguments;
      if (node.callee.type !== 'Identifier' || node.callee.name !== 'Date' || rest.length > 0) break;
      const date = argument === undefined ? new Date() : new Date(literalValue(argument, text) as string | number);
      if (Number.isNaN(date.getTime())) throw new Error("That is not a date. Write one such as new Date('2025-01-31').");
      return date;
    }
    default:
  }
  throw new Error(`That is not a value. ${VALUE_HELP}`);
}

/**
 * The value of an expression the user typed for a variable, such as `'Ann'`, `42` or `{ name: 'Ann' }`. Only literal
 * values are read, never run, since the code would run with the extension's privileges.
 */
export function evaluateValue(source: string): unknown {
  const text = source.trim();
  if (text === '') throw new Error(`Enter a value. ${VALUE_HELP}`);
  let node: Node;
  try {
    node = parseExpression(text);
  } catch {
    // Text typed without quotes is the usual mistake; anything with quotes or brackets is code gone wrong.
    if (/^[^'"`{}[\]()]+$/.test(text)) throw new Error(`That is not a value. Put text in quotes, such as ${quote(text)}.`);
    throw new Error(`That is not a value. ${VALUE_HELP}`);
  }
  return literalValue(node, text);
}
