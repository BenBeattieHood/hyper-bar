/**
 * The flowchart's view of a test body: a step per statement or comment line, where loops and ifs hold lists of steps
 * of their own. The code stays the only source of truth; every flowchart edit is a pure change to the code's text.
 */
import type * as t from '@babel/types';
import { RESERVED_WORDS, SCOPE_NAMES } from './identifiers';
import { inputFileVariable, outputFileName } from './inputFiles';
import type { InputFile, InputFileColumn } from './model';
import { parseBody, walk } from './syntax';

export type StepKind = 'action' | 'expect' | 'readInput' | 'writeOutput' | 'variable' | 'save' | 'loop' | 'branch' | 'note' | 'code';

/** The picture a step shows, which names what it does more closely than its kind. */
export type StepIcon =
  | 'click' | 'fill' | 'press' | 'goto' | 'check' | 'select' | 'hover' | 'upload' | 'wait' | 'page' | 'action'
  | 'expect' | 'readInput' | 'writeOutput' | 'variable' | 'save' | 'loop' | 'branch' | 'note' | 'code';

/** How a field's value is written back into the code. */
export type FieldFormat = 'single' | 'double' | 'backtick' | 'line-comment' | 'block-comment' | 'code';

/** A piece of a string field: text as typed, or a variable whose value the code puts there. */
export type TextPart = { type: 'text'; text: string } | { type: 'variable'; name: string };

/** A value the steps after the line that sets it can use in their text. */
export interface FlowVariable {
  /** The code that reads it, such as `total` or `row.firstName`. */
  name: string;
  /** Where its value comes from, such as `Text of heading "Total"`. */
  detail: string;
}

/** A part of a step the flowchart edits in place: a string, a comment, a variable's name, or code such as a condition. */
export interface StepField {
  label: string;
  /**
   * Text fields hold plain text that is quoted when written; code fields hold code as written; name fields hold the
   * name a step gives a variable, and writing one renames the variable's uses too.
   */
  kind: 'text' | 'code' | 'name';
  /** For a text field, its text with variables as `{name}`. */
  value: string;
  /** A string's text and the variables in it; comments have none, as they cannot hold variables. */
  parts?: TextPart[];
  format: FieldFormat;
  /** The range of the code the value replaces. */
  start: number;
  end: number;
}

export interface Step {
  /** The step's path, such as `root/2/body/0`; it changes when steps before it move. */
  id: string;
  kind: StepKind;
  icon: StepIcon;
  title: string;
  /** What the step acts on, such as `button "Save"`. */
  detail?: string;
  fields: StepField[];
  /** The lists of steps a loop or if runs: a loop's body, or an if's then and else. */
  lists: StepList[];
  /** The variables its fields can use: those set before it in its list and in the lists around it. */
  variables: FlowVariable[];
  /** The method an action calls, such as `click`. */
  action?: string;
  /** For a click or a save: the locator it acts on, which switching between the two keeps. */
  target?: StepTarget;
  listId: string;
  index: number;
  /** The lines the step covers, 1-based. */
  startLine: number;
  endLine: number;
  /** The step's own code, from its first character to its last. */
  start: number;
  end: number;
  /** The code the step owns: whole lines when nothing else shares them. */
  span: { start: number; end: number };
  startsLine: boolean;
  endsLine: boolean;
  /** The whitespace its first line starts with. */
  indent: string;
}

/** What a step can switch to: a click to a save, and a save back to a click. */
export const STEP_SWITCHES = ['click', 'save'] as const;
export type StepSwitch = (typeof STEP_SWITCHES)[number];

/** What a step is in terms of switching, or undefined when it cannot switch. */
export function switchable(step: Step): StepSwitch | undefined {
  if (!step.target) return undefined;
  if (step.kind === 'save') return 'save';
  return step.kind === 'action' && step.action === 'click' ? 'click' : undefined;
}

/** The code of the element a step acts on. */
export interface StepTarget {
  start: number;
  end: number;
  /** Whether it finds a form field, whose value is what saving it keeps rather than its text. */
  formField: boolean;
}

/** Where a list's steps go when it has none: an empty program, an empty block, or an else the if does not have yet. */
type EmptyInsertion =
  | { type: 'program' }
  | { type: 'block'; start: number; end: number; closingIndent: string }
  | { type: 'else'; at: number; closingIndent: string };

export interface StepList {
  id: string;
  /** Names a branch's lists. */
  label?: 'Then' | 'Else';
  steps: Step[];
  /** The indent of the list's steps. */
  indent: string;
  /** A list that holds an `else if`, which takes no other steps. */
  locked: boolean;
  /** The lines of its braces, so a line can be placed in it; undefined for the program and a missing else. */
  openLine?: number;
  closeLine?: number;
  empty: EmptyInsertion;
}

export interface Flow {
  code: string;
  root: StepList;
  steps: Map<string, Step>;
  lists: Map<string, StepList>;
}

export type FlowResult = { ok: true; flow: Flow } | { ok: false; line: number; message: string };

/** A place in a list: before its step at `index`, or after its last step when `index` is its length. */
export interface Slot {
  listId: string;
  index: number;
}

export const INDENT = '  ';
export const ROOT_LIST = 'root';

type Comment = t.Comment & { start: number; end: number; loc: t.SourceLocation };
type Item = { type: 'statement'; node: t.Statement } | { type: 'comment'; node: Comment };

/** The context the parser and templates use besides the code. */
export interface FlowContext {
  inputFiles?: readonly InputFile[];
}

/** Reads a test body as a flowchart, or says why it cannot. */
export function parseFlow(code: string, context: FlowContext = {}): FlowResult {
  let program: t.Program;
  let comments: Comment[];
  try {
    const file = parseBody(code);
    program = file.program;
    comments = (file.comments ?? []) as Comment[];
  } catch (error) {
    const loc = (error as { loc?: { line?: number } }).loc;
    const message = (error instanceof Error ? error.message : String(error)).replace(/\s*\(\d+:\d+\)$/, '');
    return { ok: false, line: loc?.line ?? 1, message };
  }
  const builder = new FlowBuilder(code, comments.filter((comment) => ownLine(code, comment.start)), context);
  const root = builder.list(ROOT_LIST, program.body, 0, code.length, { indent: '', empty: { type: 'program' } });
  return { ok: true, flow: { code, root, steps: builder.steps, lists: builder.lists } };
}

/** Whether only whitespace comes before `offset` on its line. */
function ownLine(code: string, offset: number): boolean {
  return code.slice(lineStart(code, offset), offset).trim() === '';
}

/** The offset where the line holding `offset` starts. */
function lineStart(code: string, offset: number): number {
  return code.lastIndexOf('\n', offset - 1) + 1;
}

/** The whitespace a line starts with. */
function indentAt(code: string, offset: number): string {
  return /^[ \t]*/.exec(code.slice(lineStart(code, offset)))![0];
}

/** Whether nothing but whitespace or a comment follows `offset` on its line. */
function restIsBlank(code: string, offset: number): boolean {
  const newline = code.indexOf('\n', offset);
  const rest = code.slice(offset, newline === -1 ? code.length : newline).trim();
  return rest === '' || rest.startsWith('//') || /^\/\*.*\*\/$/.test(rest);
}

/** The offset after the newline that ends `offset`'s line, or the end of the code. */
function afterLine(code: string, offset: number): number {
  const newline = code.indexOf('\n', offset);
  return newline === -1 ? code.length : newline + 1;
}

/** A name the code sets, as the steps after it see it. */
interface Binding extends FlowVariable {
  /** For the variable a read of an input file sets: the file, whose columns a loop over its rows gives each row. */
  file?: InputFile;
  /** Whether text can use it; the rows of a file or a list cannot. */
  text: boolean;
}

/** `scope` with `added` set after it, each hiding an earlier name it shares and that name's columns. */
function withBindings(scope: readonly Binding[], added: readonly Binding[]): readonly Binding[] {
  return added.reduce<readonly Binding[]>(
    (current, binding) => [...current.filter((other) => other.name !== binding.name && !other.name.startsWith(`${binding.name}.`)), binding],
    scope,
  );
}

/** The names a declaration pattern such as `{ title, done }` or `[first, ...rest]` sets. */
function patternNames(node: t.Node | null | undefined): string[] {
  switch (node?.type) {
    case 'Identifier':
      return [node.name];
    case 'ObjectPattern':
      return node.properties.flatMap((property) => patternNames(property.type === 'ObjectProperty' ? property.value : property));
    case 'ArrayPattern':
      return node.elements.flatMap((element) => patternNames(element));
    case 'RestElement':
      return patternNames(node.argument);
    case 'AssignmentPattern':
      return patternNames(node.left);
    default:
      return [];
  }
}

/** Values a variable can hold that are not text. */
const NOT_TEXT = new Set<t.Node['type']>([
  'ArrayExpression', 'ObjectExpression', 'ArrowFunctionExpression', 'FunctionExpression', 'ClassExpression', 'NewExpression',
]);

/** The code of a plain variable or a property of one, such as `total` or `row.firstName`; undefined for anything else. */
function referenceName(node: t.Node): string | undefined {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
    const object = referenceName(node.object);
    return object === undefined ? undefined : `${object}.${node.property.name}`;
  }
  return undefined;
}

/** `text` cut to `max` characters, with an ellipsis when it was longer. */
function short(text: string, max = 40): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

class FlowBuilder {
  readonly steps = new Map<string, Step>();
  readonly lists = new Map<string, StepList>();
  /** The names set so far that the step being built can see, latest last. */
  private scope: readonly Binding[] = [];

  constructor(private readonly code: string, private readonly comments: Comment[], private readonly context: FlowContext) {}

  /** Builds the list of the statements and comment lines between `start` and `end`. */
  list(
    id: string,
    statements: readonly t.Statement[],
    start: number,
    end: number,
    options: {
      indent: string;
      empty: EmptyInsertion;
      label?: StepList['label'];
      locked?: boolean;
      openLine?: number;
      closeLine?: number;
      /** The names its steps can use besides those around it, such as a loop's item. */
      provides?: readonly Binding[];
    },
  ): StepList {
    const inside = (offset: number) => statements.some((statement) => statement.start! <= offset && offset < statement.end!);
    const items: Item[] = [
      ...statements.map((node): Item => ({ type: 'statement', node })),
      ...this.comments
        .filter((comment) => start <= comment.start && comment.end <= end && !inside(comment.start))
        .map((node): Item => ({ type: 'comment', node })),
    ].sort((a, b) => a.node.start! - b.node.start!);
    const list: StepList = {
      id,
      label: options.label,
      steps: [],
      indent: options.indent,
      locked: options.locked ?? false,
      openLine: options.openLine,
      closeLine: options.closeLine,
      empty: options.empty,
    };
    this.lists.set(id, list);
    const outer = this.scope;
    this.scope = withBindings(outer, options.provides ?? []);
    list.steps = items.map((item, index) => this.step(item, id, index));
    this.scope = outer;
    if (list.steps[0]) list.indent = list.steps[0].indent;
    return list;
  }

  private step(item: Item, listId: string, index: number): Step {
    const { code } = this;
    const node = item.node;
    const start = node.start!;
    const end = node.end!;
    const startsLine = ownLine(code, start);
    const endsLine = restIsBlank(code, end);
    const step: Step = {
      id: `${listId}/${index}`,
      kind: 'code',
      icon: 'code',
      title: 'Code',
      fields: [],
      lists: [],
      variables: this.scope.filter((binding) => binding.text).map(({ name, detail }) => ({ name, detail })),
      listId,
      index,
      startLine: node.loc!.start.line,
      endLine: node.loc!.end.line,
      start,
      end,
      span: { start: startsLine ? lineStart(code, start) : start, end: endsLine ? afterLine(code, end) : end },
      startsLine,
      endsLine,
      indent: indentAt(code, start),
    };
    this.steps.set(step.id, step);
    if (item.type === 'comment') {
      Object.assign(step, noteStep(item.node));
      return step;
    }
    Object.assign(step, this.describe(item.node, step));
    this.scope = withBindings(this.scope, this.declared(item.node, step));
    return step;
  }

  /** The names a statement sets for the steps after it. */
  private declared(node: t.Statement, step: Step): Binding[] {
    if (node.type !== 'VariableDeclaration') return [];
    return node.declarations.flatMap((declarator): Binding[] => {
      if (step.kind === 'readInput' && declarator.id.type === 'Identifier') {
        const init = declarator.init?.type === 'AwaitExpression' ? declarator.init.argument : declarator.init;
        const name = init?.type === 'CallExpression' && init.callee.type === 'Identifier' ? init.callee.name : undefined;
        const file = this.context.inputFiles?.find((candidate) => candidate.functionName === name);
        return [{ name: declarator.id.name, detail: `Rows of ${step.detail}`, file, text: false }];
      }
      if (step.kind === 'save') {
        const detail = `${step.action === 'inputValue' ? 'Value' : 'Text'} of ${step.detail ?? 'the page'}`;
        return patternNames(declarator.id).map((name) => ({ name, detail, text: true }));
      }
      const text = !declarator.init || !NOT_TEXT.has(declarator.init.type);
      const detail = `Set on line ${declarator.loc!.start.line}`;
      return patternNames(declarator.id).map((name) => ({ name, detail, text }));
    });
  }

  /** What a loop's body can use besides what the loop can: its item, or each column of a row of an input file. */
  private loopBindings(node: t.ForOfStatement | t.ForInStatement | t.ForStatement): Binding[] {
    if (node.type === 'ForStatement') {
      if (node.init?.type !== 'VariableDeclaration') return [];
      return node.init.declarations.flatMap((declarator) => patternNames(declarator.id).map((name) => ({ name, detail: 'Loop counter', text: true })));
    }
    if (node.left.type !== 'VariableDeclaration') return [];
    const id = node.left.declarations[0]?.id;
    const over = short(this.source(node.right), 32);
    if (node.type === 'ForInStatement') return patternNames(id).map((name) => ({ name, detail: `Each key of ${over}`, text: true }));
    const file = this.rowsFile(node.right);
    const column = (key: string | undefined) => file?.columns.find((candidate) => candidate.key === key);
    const columnDetail = (found: InputFileColumn) => `${found.header} column of ${file!.fileName}`;
    if (file && id?.type === 'Identifier') {
      return [
        { name: id.name, detail: `A row of ${file.fileName}`, text: false },
        ...file.columns.map((found) => ({ name: `${id.name}.${found.key}`, detail: columnDetail(found), text: true })),
      ];
    }
    if (file && id?.type === 'ObjectPattern') {
      return id.properties.flatMap((property) => {
        const key = property.type === 'ObjectProperty' && !property.computed && property.key.type === 'Identifier' ? property.key.name : undefined;
        const found = column(key);
        const detail = found ? columnDetail(found) : `Each item of ${over}`;
        return patternNames(property.type === 'ObjectProperty' ? property.value : property).map((name) => ({ name, detail, text: true }));
      });
    }
    return patternNames(id).map((name) => ({ name, detail: `Each item of ${over}`, text: true }));
  }

  /** The input file whose rows `node` is, as in `todos.rows`. */
  private rowsFile(node: t.Node): InputFile | undefined {
    if (node.type !== 'MemberExpression' || node.computed || node.object.type !== 'Identifier') return undefined;
    if (node.property.type !== 'Identifier' || node.property.name !== 'rows') return undefined;
    const name = node.object.name;
    return this.scope.find((binding) => binding.name === name)?.file;
  }

  /** What a statement does, as the flowchart shows it; anything it does not recognise is a code step. */
  private describe(node: t.Statement, step: Step): Partial<Step> {
    switch (node.type) {
      case 'ExpressionStatement':
        return this.expression(node.expression) ?? this.codeStep(node);
      case 'VariableDeclaration':
        return this.variable(node) ?? this.codeStep(node);
      case 'ForOfStatement':
      case 'ForInStatement': {
        if (node.body.type !== 'BlockStatement') return this.codeStep(node);
        const left = node.left.type === 'VariableDeclaration' ? node.left.declarations[0]?.id : node.left;
        if (!left) return this.codeStep(node);
        return {
          kind: 'loop',
          icon: 'loop',
          title: node.type === 'ForOfStatement' ? 'For each' : 'For each key',
          fields: [this.codeField(node.type === 'ForOfStatement' ? 'Item' : 'Key', left), this.codeField('In', node.right)],
          lists: [this.block(`${step.id}/body`, node.body, step, undefined, this.loopBindings(node))],
        };
      }
      case 'ForStatement': {
        if (node.body.type !== 'BlockStatement') return this.codeStep(node);
        const times = repeatCount(node);
        const header = this.forHeader(node);
        return {
          kind: 'loop',
          icon: 'loop',
          title: 'Repeat',
          fields: times ? [this.codeField('Times', times)] : header ? [header] : [],
          lists: [this.block(`${step.id}/body`, node.body, step, undefined, this.loopBindings(node))],
        };
      }
      case 'WhileStatement':
        if (node.body.type !== 'BlockStatement') return this.codeStep(node);
        return {
          kind: 'loop',
          icon: 'loop',
          title: 'While',
          fields: [this.codeField('Condition', node.test)],
          lists: [this.block(`${step.id}/body`, node.body, step)],
        };
      case 'IfStatement':
        return this.branch(node, step) ?? this.codeStep(node);
      default:
        return this.codeStep(node);
    }
  }

  private branch(node: t.IfStatement, step: Step): Partial<Step> | undefined {
    if (node.consequent.type !== 'BlockStatement') return undefined;
    const then = this.block(`${step.id}/then`, node.consequent, step, 'Then');
    const elseId = `${step.id}/else`;
    let otherwise: StepList;
    const alternate = node.alternate;
    if (!alternate) {
      otherwise = this.list(elseId, [], 0, 0, {
        label: 'Else',
        indent: step.indent + INDENT,
        empty: { type: 'else', at: node.consequent.end!, closingIndent: step.indent },
      });
    } else if (alternate.type === 'BlockStatement') {
      otherwise = this.block(elseId, alternate, step, 'Else');
    } else if (alternate.type === 'IfStatement') {
      // An `else if` is the else's only step; steps beside it would need braces the code does not have.
      otherwise = this.list(elseId, [alternate], alternate.start!, alternate.end!, {
        label: 'Else',
        indent: step.indent,
        locked: true,
        empty: { type: 'program' },
      });
    } else {
      return undefined;
    }
    return { kind: 'branch', icon: 'branch', title: 'If', fields: [this.codeField('Condition', node.test)], lists: [then, otherwise] };
  }

  /** The list of a block's statements. */
  private block(id: string, block: t.BlockStatement, owner: Step, label?: StepList['label'], provides?: readonly Binding[]): StepList {
    const { code } = this;
    const open = block.start! + 1;
    const close = block.end! - 1;
    return this.list(id, block.body, open, close, {
      label,
      provides,
      indent: owner.indent + INDENT,
      openLine: block.loc!.start.line,
      closeLine: block.loc!.end.line,
      empty: { type: 'block', start: open, end: close, closingIndent: code.slice(open, close).trim() === '' ? owner.indent : indentAt(code, close) },
    });
  }

  private expression(expression: t.Expression): Partial<Step> | undefined {
    const awaited = expression.type === 'AwaitExpression' ? expression.argument : expression;
    const calls = chainOf(awaited);
    if (!calls) return undefined;
    const { root, segments } = calls;
    if (root.type === 'CallExpression' && root.callee.type === 'Identifier' && root.callee.name === 'expect') {
      return this.expectStep(root, segments);
    }
    if (root.type === 'CallExpression' && root.callee.type === 'Identifier' && root.callee.name === 'writeOutputFile' && segments.length === 0) {
      const [name, rows] = root.arguments;
      return {
        kind: 'writeOutput',
        icon: 'writeOutput',
        title: 'Write output file',
        detail: name?.type === 'StringLiteral' && name.value.trim() !== '' ? outputFileName(name.value) : undefined,
        fields: [
          ...(name ? [this.valueField('File name', name)] : []),
          ...(rows ? [this.valueField('Rows', rows)] : []),
        ],
      };
    }
    if (root.type !== 'Identifier' || segments.length === 0) return undefined;
    const last = segments[segments.length - 1]!;
    if (!last.args) return undefined;
    const action = ACTIONS[last.name];
    const target = segments.slice(0, -1);
    const title = action?.title ?? humanise(last.name);
    const keyboard = target.length === 1 && target[0]!.name === 'keyboard' && !target[0]!.args;
    return {
      kind: 'action',
      icon: action?.icon ?? 'action',
      title: keyboard && last.name === 'press' ? 'Press key' : title,
      detail: describeTarget(target),
      action: last.name,
      target: this.target(awaited, target),
      fields: [...this.locatorFields(target), ...this.argumentFields(last.args, action?.args ?? [])],
    };
  }

  /** The locator a call such as `page.getByRole('button').click()` acts on, when it acts on an element. */
  private target(call: t.Node, segments: Segment[]): StepTarget | undefined {
    if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') return undefined;
    if (!segments.some((segment) => segment.args && LOCATORS.has(segment.name))) return undefined;
    const { object } = call.callee;
    return { start: object.start!, end: object.end!, formField: isFormField(segments) };
  }

  /** `const total = await page.getByRole('cell').innerText();`, which saves what the page shows. */
  private saveStep(declarator: t.VariableDeclarator): Partial<Step> | undefined {
    if (declarator.id.type !== 'Identifier' || declarator.init?.type !== 'AwaitExpression') return undefined;
    const call = declarator.init.argument;
    const calls = chainOf(call);
    const last = calls?.segments[calls.segments.length - 1];
    if (!calls || calls.root.type !== 'Identifier' || !last?.args || last.args.length > 0 || !SAVES.has(last.name)) return undefined;
    const segments = calls.segments.slice(0, -1);
    const target = this.target(call, segments);
    if (!target) return undefined;
    return {
      kind: 'save',
      icon: 'save',
      title: `Save ${declarator.id.name}`,
      detail: describeTarget(segments),
      action: last.name,
      target,
      fields: [this.nameField(declarator.id, 'Variable'), ...this.locatorFields(segments)],
    };
  }

  private expectStep(call: t.CallExpression, segments: Segment[]): Partial<Step> | undefined {
    const matcher = segments[segments.length - 1];
    if (!matcher?.args) return undefined;
    const negated = segments.some((segment) => segment.name === 'not' && !segment.args);
    const [subject] = call.arguments;
    const locator = subject && subject.type !== 'SpreadElement' && subject.type !== 'ArgumentPlaceholder' ? chainOf(subject) : undefined;
    const target = locator && locator.root.type === 'Identifier' ? locator.segments : undefined;
    return {
      kind: 'expect',
      icon: 'expect',
      title: `Expect ${negated ? 'not ' : ''}${matcherText(matcher.name)}`,
      detail: target ? describeTarget(target) : subject ? this.source(subject) : undefined,
      fields: [
        ...(target ? this.locatorFields(target) : subject ? [this.valueField('Subject', subject)] : []),
        ...this.argumentFields(matcher.args, [MATCHER_ARGS[matcher.name] ?? 'Expected']),
      ],
    };
  }

  private variable(node: t.VariableDeclaration): Partial<Step> | undefined {
    const [declarator] = node.declarations;
    if (node.declarations.length !== 1 || !declarator?.init) return undefined;
    const save = this.saveStep(declarator);
    if (save) return save;
    const init = declarator.init.type === 'AwaitExpression' ? declarator.init.argument : declarator.init;
    if (init.type === 'CallExpression' && init.callee.type === 'Identifier' && init.arguments.length === 0) {
      const name = init.callee.name;
      const file = this.context.inputFiles?.find((candidate) => candidate.functionName === name);
      if (file || /^read\w+InputFile$/.test(name)) {
        return {
          kind: 'readInput',
          icon: 'readInput',
          title: 'Read input file',
          detail: file?.fileName ?? name,
          fields: [this.nameField(declarator.id, 'Variable')],
        };
      }
    }
    return {
      kind: 'variable',
      icon: 'variable',
      title: `Set ${this.source(declarator.id)}`,
      fields: [this.nameField(declarator.id), this.codeField('Value', declarator.init)],
    };
  }

  /** The fields of a locator chain's string arguments, such as a role's name or a label. */
  private locatorFields(segments: Segment[]): StepField[] {
    // A role is a keyword such as `button`, never a value the automation finds.
    return segments.flatMap((segment) => segment.args ? this.argumentFields(segment.args, LOCATOR_ARGS[segment.name] ?? [], segment.name === 'getByRole' ? 1 : 0) : []);
  }

  /**
   * A field per argument, labelled from `labels` by position; an object argument gives a field per property. The first
   * `plain` arguments take no variables.
   */
  private argumentFields(args: readonly t.Node[], labels: readonly string[], plain = 0): StepField[] {
    return args.flatMap((arg, index) => {
      if (arg.type === 'ObjectExpression') {
        return arg.properties.flatMap((property) => {
          if (property.type !== 'ObjectProperty' || property.computed) return [];
          const key = property.key.type === 'Identifier' ? property.key.name : property.key.type === 'StringLiteral' ? property.key.value : undefined;
          return key === undefined ? [] : [this.valueField(humanise(key), property.value)];
        });
      }
      return [this.valueField(labels[index] ?? (args.length === 1 ? 'Value' : `Argument ${index + 1}`), arg, index >= plain)];
    });
  }

  /**
   * A text field for a string, a template that only puts variables in text, or a text variable on its own; and a code
   * field for anything else. Without `variables`, only a plain string is text, and its field takes no variables.
   */
  private valueField(label: string, node: t.Node, variables = true): StepField {
    const text = (format: FieldFormat, parts: TextPart[]): StepField => {
      const field: StepField = { label, kind: 'text', value: partsValue(parts), format, start: node.start!, end: node.end! };
      if (variables) field.parts = parts;
      else if (parts.some((part) => part.type === 'variable')) return this.codeField(label, node);
      return field;
    };
    if (node.type === 'StringLiteral') return text(this.code[node.start!] === '"' ? 'double' : 'single', [{ type: 'text', text: node.value }]);
    if (node.type === 'TemplateLiteral') {
      const names = node.expressions.map(referenceName);
      if (node.quasis.every((quasi) => quasi.value.cooked !== null && quasi.value.cooked !== undefined) && names.every((name) => name !== undefined)) {
        const parts = node.quasis.flatMap((quasi, index): TextPart[] => [
          { type: 'text', text: quasi.value.cooked! },
          ...(index < names.length ? [{ type: 'variable' as const, name: names[index]! }] : []),
        ]);
        return text(names.length === 0 ? 'backtick' : 'single', mergeParts(parts));
      }
    }
    const name = referenceName(node);
    if (name !== undefined && this.scope.some((binding) => binding.text && binding.name === name)) return text('single', [{ type: 'variable', name }]);
    return this.codeField(label, node);
  }

  /** The field of the name a declaration gives a variable, which renames its uses when edited; a pattern is code. */
  private nameField(id: t.Node, label = 'Name'): StepField {
    if (id.type !== 'Identifier') return this.codeField(label, id);
    return { label, kind: 'name', value: id.name, format: 'code', start: id.start!, end: id.end! };
  }

  private codeField(label: string, node: t.Node): StepField {
    return { label, kind: 'code', value: this.source(node), format: 'code', start: node.start!, end: node.end! };
  }

  /** The field of a `for` loop's header, between its parentheses. */
  private forHeader(node: t.ForStatement): StepField | undefined {
    const open = this.code.indexOf('(', node.start!);
    const close = this.code.lastIndexOf(')', node.body.start!);
    if (open === -1 || close <= open) return undefined;
    return { label: 'Loop', kind: 'code', value: this.code.slice(open + 1, close), format: 'code', start: open + 1, end: close };
  }

  private codeStep(node: t.Node): Partial<Step> {
    return { kind: 'code', icon: 'code', title: 'Code', fields: [this.codeField('Code', node)] };
  }

  private source(node: t.Node): string {
    return this.code.slice(node.start!, node.end!);
  }
}

/** A note step for a comment, whose field is the text inside the comment markers. */
function noteStep(comment: Comment): Partial<Step> {
  const line = comment.type === 'CommentLine';
  const spaced = comment.value.startsWith(' ');
  const start = comment.start + 2 + (line && spaced ? 1 : 0);
  const end = line ? comment.end : comment.end - 2;
  const value = line ? comment.value.slice(spaced ? 1 : 0) : comment.value;
  return {
    kind: 'note',
    icon: 'note',
    title: 'Note',
    fields: [{ label: 'Note', kind: 'text', value, format: line ? 'line-comment' : 'block-comment', start, end }],
  };
}

/** A call or property in a chain such as `page.getByRole('button').click()`; properties have no arguments. */
interface Segment {
  name: string;
  args?: t.Node[];
}

/** The chain of calls and properties an expression ends with, and what the chain starts from. */
function chainOf(expression: t.Node): { root: t.Node; segments: Segment[] } | undefined {
  const segments: Segment[] = [];
  let node = expression;
  for (;;) {
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed && node.callee.property.type === 'Identifier') {
      segments.unshift({ name: node.callee.property.name, args: node.arguments });
      node = node.callee.object;
    } else if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
      segments.unshift({ name: node.property.name });
      node = node.object;
    } else {
      break;
    }
  }
  if (node.type === 'Identifier' || (node.type === 'CallExpression' && node.callee.type === 'Identifier')) return { root: node, segments };
  return undefined;
}

/** The calls that find elements. */
const LOCATORS = new Set([
  'getByRole', 'getByLabel', 'getByText', 'getByPlaceholder', 'getByTestId', 'getByAltText', 'getByTitle', 'locator', 'nth', 'first', 'last', 'filter',
]);

/** The calls a save step reads the page with. */
const SAVES = new Set(['innerText', 'textContent', 'inputValue']);

/** The roles of elements whose value, rather than text, is what someone typed or chose. */
const FORM_ROLES = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton', 'slider']);

/** Whether a locator chain finds a form field, from the last call that says what it finds. */
function isFormField(segments: Segment[]): boolean {
  const finder = [...segments].reverse().find((segment) => segment.args && LOCATORS.has(segment.name) && !['nth', 'first', 'last', 'filter'].includes(segment.name));
  const [first] = finder?.args ?? [];
  const text = first?.type === 'StringLiteral' ? first.value : undefined;
  switch (finder?.name) {
    case 'getByLabel':
    case 'getByPlaceholder':
      return true;
    case 'getByRole':
      return text !== undefined && FORM_ROLES.has(text);
    case 'locator':
      return text !== undefined && /^(?:input|textarea|select)\b/i.test(text.trim());
    default:
      return false;
  }
}

const ACTIONS: Record<string, { title: string; icon: StepIcon; args?: string[] }> = {
  click: { title: 'Click', icon: 'click' },
  dblclick: { title: 'Double-click', icon: 'click' },
  tap: { title: 'Tap', icon: 'click' },
  fill: { title: 'Fill', icon: 'fill', args: ['Text'] },
  type: { title: 'Type', icon: 'fill', args: ['Text'] },
  pressSequentially: { title: 'Type', icon: 'fill', args: ['Text'] },
  clear: { title: 'Clear', icon: 'fill' },
  press: { title: 'Press', icon: 'press', args: ['Key'] },
  check: { title: 'Check', icon: 'check' },
  uncheck: { title: 'Uncheck', icon: 'check' },
  setChecked: { title: 'Set checked', icon: 'check', args: ['Checked'] },
  selectOption: { title: 'Select', icon: 'select', args: ['Option'] },
  hover: { title: 'Hover', icon: 'hover' },
  focus: { title: 'Focus', icon: 'click' },
  setInputFiles: { title: 'Upload file', icon: 'upload', args: ['Files'] },
  goto: { title: 'Go to', icon: 'goto', args: ['URL'] },
  reload: { title: 'Reload', icon: 'goto' },
  goBack: { title: 'Go back', icon: 'goto' },
  goForward: { title: 'Go forward', icon: 'goto' },
  waitForTimeout: { title: 'Wait', icon: 'wait', args: ['Milliseconds'] },
  waitForURL: { title: 'Wait for URL', icon: 'wait', args: ['URL'] },
  waitForLoadState: { title: 'Wait for load', icon: 'wait', args: ['State'] },
  waitFor: { title: 'Wait for', icon: 'wait' },
  close: { title: 'Close', icon: 'page' },
  bringToFront: { title: 'Bring to front', icon: 'page' },
};

const LOCATOR_ARGS: Record<string, string[]> = {
  getByRole: ['Role'],
  getByLabel: ['Label'],
  getByText: ['Text'],
  getByPlaceholder: ['Placeholder'],
  getByTestId: ['Test ID'],
  getByAltText: ['Alt text'],
  getByTitle: ['Title'],
  locator: ['Selector'],
  frameLocator: ['Frame'],
  nth: ['Index'],
};

const MATCHER_ARGS: Record<string, string> = {
  toHaveText: 'Text',
  toContainText: 'Text',
  toHaveValue: 'Value',
  toHaveURL: 'URL',
  toHaveTitle: 'Title',
  toHaveCount: 'Count',
  toHaveAttribute: 'Attribute',
  toHaveClass: 'Class',
};

const MATCHERS: Record<string, string> = {
  toBeVisible: 'visible',
  toBeHidden: 'hidden',
  toHaveText: 'text',
  toContainText: 'contains text',
  toHaveValue: 'value',
  toHaveURL: 'URL',
  toHaveTitle: 'title',
  toBeChecked: 'checked',
  toBeEnabled: 'enabled',
  toBeDisabled: 'disabled',
  toHaveCount: 'count',
  toBeEmpty: 'empty',
  toBeFocused: 'focused',
};

/** An assertion matcher in words, such as `toBeVisible` as `visible`. */
function matcherText(name: string): string {
  return MATCHERS[name] ?? humanise(name.replace(/^to(?:Be|Have)?/, '')).toLowerCase();
}

/** `waitForTimeout` as `Wait for timeout`. */
function humanise(name: string): string {
  const words = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A short description of what a locator chain finds, such as `button "Save"` or `keyboard`. */
function describeTarget(segments: Segment[]): string | undefined {
  const parts = segments.map((segment) => {
    const [first, second] = segment.args ?? [];
    const text = first?.type === 'StringLiteral' ? first.value : undefined;
    switch (segment.name) {
      case 'getByRole': {
        const name = second?.type === 'ObjectExpression'
          ? second.properties.find((property): property is t.ObjectProperty =>
            property.type === 'ObjectProperty' && property.key.type === 'Identifier' && property.key.name === 'name')
          : undefined;
        return name?.value.type === 'StringLiteral' ? `${text ?? 'element'} "${name.value.value}"` : text ?? 'element';
      }
      case 'getByLabel':
        return `label "${text}"`;
      case 'getByText':
        return `text "${text}"`;
      case 'getByPlaceholder':
        return `placeholder "${text}"`;
      case 'getByTestId':
        return `test id "${text}"`;
      case 'getByAltText':
        return `alt text "${text}"`;
      case 'getByTitle':
        return `title "${text}"`;
      case 'locator':
        return text;
      case 'nth':
        return first?.type === 'NumericLiteral' ? `#${first.value}` : 'nth';
      default:
        return segment.name;
    }
  });
  const shown = parts.filter((part): part is string => part !== undefined);
  return shown.length === 0 ? undefined : shown.join(' › ');
}

/** The count of `for (let i = 0; i < count; i++)`, the loop a Repeat step writes. */
function repeatCount(node: t.ForStatement): t.Node | undefined {
  const { init, test, update } = node;
  if (init?.type !== 'VariableDeclaration' || init.declarations.length !== 1) return undefined;
  const [declarator] = init.declarations;
  if (declarator?.id.type !== 'Identifier' || declarator.init?.type !== 'NumericLiteral' || declarator.init.value !== 0) return undefined;
  const name = declarator.id.name;
  if (test?.type !== 'BinaryExpression' || test.operator !== '<' || test.left.type !== 'Identifier' || test.left.name !== name) return undefined;
  const counts = update?.type === 'UpdateExpression' && update.operator === '++' && update.argument.type === 'Identifier' && update.argument.name === name;
  return counts ? test.right : undefined;
}

/** A change to the code's text. */
interface TextEdit {
  start: number;
  end: number;
  text: string;
}

/** Applies edits that do not overlap, latest first, so earlier offsets stay valid; a removal goes before an insertion at its start. */
function applyEdits(code: string, edits: TextEdit[]): string {
  const ordered = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  return ordered.reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), code);
}

/** Moves lines from one indent to another, keeping blank lines blank. */
function reindent(lines: readonly string[], from: string, to: string): string[] {
  return lines.map((line) => line.trim() === '' ? '' : to + (line.startsWith(from) ? line.slice(from.length) : line.trimStart()));
}

/** The edit that puts `lines`, indented from column zero, at `slot`. */
function insertion(flow: Flow, slot: Slot, lines: readonly string[]): TextEdit | undefined {
  const list = flow.lists.get(slot.listId);
  if (!list || list.locked || slot.index < 0 || slot.index > list.steps.length) return undefined;
  const { code } = flow;
  const block = reindent(lines, '', list.indent).join('\n');
  const before = list.steps[slot.index];
  if (before) {
    if (before.startsLine) return { start: before.span.start, end: before.span.start, text: `${block}\n` };
    return { start: before.start, end: before.start, text: `\n${block}\n${list.indent}` };
  }
  const last = list.steps[list.steps.length - 1];
  if (last) {
    if (!last.endsLine) return { start: last.end, end: last.end, text: `\n${block}` };
    const at = last.span.end;
    return { start: at, end: at, text: at > 0 && code[at - 1] !== '\n' ? `\n${block}` : `${block}\n` };
  }
  const empty = list.empty;
  switch (empty.type) {
    case 'program':
      return { start: 0, end: code.length, text: `${block}\n` };
    case 'block':
      return { start: empty.start, end: empty.end, text: `\n${block}\n${empty.closingIndent}` };
    case 'else':
      return { start: empty.at, end: empty.at, text: ` else {\n${block}\n${empty.closingIndent}}` };
  }
}

/** The removal of a step's code: its whole lines, or the step and the spaces after it when it shares a line. */
function removal(flow: Flow, step: Step): TextEdit {
  if (step.startsLine && step.endsLine) return { start: step.span.start, end: step.span.end, text: '' };
  const spaces = /^[ \t]*/.exec(flow.code.slice(step.span.end))![0].length;
  return { start: step.span.start, end: step.span.end + spaces, text: '' };
}

/** A step's code as lines indented from column zero. */
function stepLines(flow: Flow, step: Step): string[] {
  const text = flow.code.slice(step.start, step.end);
  const [first = '', ...rest] = text.split('\n');
  const trailing = step.endsLine ? flow.code.slice(step.end, step.span.end).replace(/\n$/, '').trimEnd() : '';
  const lines = [step.indent + first, ...rest];
  lines[lines.length - 1] += trailing;
  return reindent(lines, step.indent, '');
}

/** The steps among `ids`, without those inside another of them, in the order of the code. */
function outermost(flow: Flow, ids: Iterable<string>): Step[] {
  const chosen = [...new Set(ids)].filter((id) => flow.steps.has(id));
  return chosen
    .filter((id) => !chosen.some((other) => other !== id && id.startsWith(`${other}/`)))
    .map((id) => flow.steps.get(id)!)
    .sort((a, b) => a.start - b.start);
}

/**
 * Replaces a field's value. A text value is quoted or kept on one comment line as its format needs; text with
 * variables is a template literal, or the variable alone when there is no text around it.
 */
export function setField(code: string, field: StepField, value: string | readonly TextPart[]): string {
  const text = typeof value === 'string' ? fieldText(field.format, value) : partsText(field.format, value);
  return code.slice(0, field.start) + text + code.slice(field.end);
}

/** Parts with adjacent text joined and empty text dropped. */
export function mergeParts(parts: readonly TextPart[]): TextPart[] {
  return parts.reduce<TextPart[]>((merged, part) => {
    const previous = merged[merged.length - 1];
    if (part.type === 'text' && part.text === '') return merged;
    if (part.type === 'text' && previous?.type === 'text') return [...merged.slice(0, -1), { type: 'text', text: previous.text + part.text }];
    return [...merged, part];
  }, []);
}

/** How a field shows parts as one string: text as typed, with each variable as `{name}`. */
export function partsValue(parts: readonly TextPart[]): string {
  return parts.map((part) => part.type === 'text' ? part.text : `{${part.name}}`).join('');
}

/** Parts as source: a string in `format` when they are only text, the variable when one is all there is, and a template otherwise. */
function partsText(format: FieldFormat, parts: readonly TextPart[]): string {
  const merged = mergeParts(parts);
  if (merged.every((part) => part.type === 'text')) return fieldText(format, merged.map((part) => part.text).join(''));
  if (merged.length === 1) return (merged[0] as { name: string }).name;
  return `\`${merged.map((part) => part.type === 'text' ? escapeTemplate(part.text) : `\${${part.name}}`).join('')}\``;
}

/** Escapes text for a template literal. */
function escapeTemplate(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

/** A field value as source in its format: quoted and escaped for strings, marked for comments, as is for code. */
function fieldText(format: FieldFormat, value: string): string {
  switch (format) {
    case 'single':
      return `'${escapeString(value, "'")}'`;
    case 'double':
      return `"${escapeString(value, '"')}"`;
    case 'backtick':
      return `\`${escapeTemplate(value)}\``;
    case 'line-comment':
      return value.replace(/\s*[\r\n]+\s*/g, ' ');
    case 'block-comment':
      return value.replace(/\*\//g, '* /');
    case 'code':
      return value;
  }
}

/** Escapes a value for a string literal between `quote`s. */
function escapeString(value: string, quote: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(new RegExp(quote, 'g'), `\\${quote}`)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/** Applies edits that remove lines, keeping the code without a final line break when it had none. */
function removeLines(flow: Flow, edits: TextEdit[]): string {
  const edited = applyEdits(flow.code, edits);
  return !flow.code.endsWith('\n') && edited.endsWith('\n') ? edited.slice(0, -1) : edited;
}

/** Removes steps, with everything inside them. */
export function deleteSteps(flow: Flow, ids: Iterable<string>): string {
  return removeLines(flow, outermost(flow, ids).map((step) => removal(flow, step)));
}

/** Puts new lines at a slot, such as a template's; undefined when the slot does not exist or takes no steps. */
export function insertStep(flow: Flow, slot: Slot, lines: readonly string[]): string | undefined {
  const edit = insertion(flow, slot, lines);
  return edit && applyEdits(flow.code, [edit]);
}

/** Whether `slot` is inside one of `steps`, where they cannot move. */
function slotInside(slot: Slot, steps: readonly Step[]): boolean {
  return steps.some((step) => slot.listId.startsWith(`${step.id}/`));
}

/**
 * Moves steps to a slot, keeping their order and re-indenting them for their new list. Undefined when the move is
 * not possible, such as into one of the steps, or changes nothing.
 */
export function moveSteps(flow: Flow, ids: Iterable<string>, slot: Slot): string | undefined {
  const steps = outermost(flow, ids);
  if (steps.length === 0 || slotInside(slot, steps)) return undefined;
  const add = insertion(flow, slot, steps.flatMap((step) => stepLines(flow, step)));
  if (!add) return undefined;
  const moved = removeLines(flow, [...steps.map((step) => removal(flow, step)), add]);
  return moved === flow.code ? undefined : moved;
}

/** The steps among `ids` when they are next to each other in one list, which is what a loop or if can wrap. */
export function wrappable(flow: Flow, ids: Iterable<string>): Step[] | undefined {
  const steps = outermost(flow, ids);
  const [first] = steps;
  if (!first) return undefined;
  const list = flow.lists.get(first.listId)!;
  const adjacent = steps.every((step, offset) => step.listId === first.listId && step.index === first.index + offset);
  const whole = first.startsLine && steps[steps.length - 1]!.endsLine;
  return adjacent && whole && !list.locked ? steps : undefined;
}

/** The blocks the chart wraps selected steps in. */
export const STEP_WRAPPERS = ['loop', 'if'] as const;
export type StepWrapper = (typeof STEP_WRAPPERS)[number];

/** The header of the block each wrapper adds. */
export const WRAPPER_HEADERS: Record<StepWrapper, string> = {
  loop: 'for (let i = 0; i < 3; i++)',
  if: `if (await page.getByText('Welcome').isVisible())`,
};

/** Wraps adjacent steps of a list in a block with `header`, such as `for (let i = 0; i < 3; i++)`. */
export function wrapSteps(flow: Flow, ids: Iterable<string>, header: string): string | undefined {
  const steps = wrappable(flow, ids);
  if (!steps) return undefined;
  const first = steps[0]!;
  const last = steps[steps.length - 1]!;
  const inner = steps.flatMap((step) => stepLines(flow, step));
  const lines = [`${header} {`, ...reindent(inner, '', INDENT), '}'];
  const ends = flow.code.slice(last.span.start, last.span.end).endsWith('\n');
  const text = reindent(lines, '', first.indent).join('\n') + (ends ? '\n' : '');
  return applyEdits(flow.code, [{ start: first.span.start, end: last.span.end, text }]);
}

/**
 * The slot recorded steps go to for a record point (see `placeRecorded`): after the step ending on the line, at the start
 * of the block a line opens, or before the next step after a blank line. Undefined means after the last line.
 */
export function recordSlot(flow: Flow, recordAt: number | undefined): Slot {
  if (recordAt === undefined) return { listId: ROOT_LIST, index: flow.root.steps.length };
  const find = (list: StepList): Slot => {
    for (const step of list.steps) {
      if (step.startLine > recordAt || step.endLine <= recordAt) continue;
      const inner = step.lists.find((sub) => sub.openLine !== undefined && sub.closeLine !== undefined && sub.openLine <= recordAt && recordAt < sub.closeLine);
      if (inner && !inner.locked) return find(inner);
      return { listId: list.id, index: step.index + 1 };
    }
    return { listId: list.id, index: list.steps.filter((step) => step.endLine <= recordAt).length };
  };
  return find(flow.root);
}

/** The line to put the record point on so recorded steps go to `slot`. */
export function slotRecordLine(flow: Flow, slot: Slot): number {
  const list = flow.lists.get(slot.listId);
  if (!list) return flow.code.split('\n').length;
  const previous = list.steps[slot.index - 1];
  if (previous) return previous.endLine;
  return list.openLine ?? 0;
}

/** A step the flowchart offers to add. */
export interface StepTemplate {
  id: string;
  label: string;
  icon: StepIcon;
  group: 'Page' | 'Check' | 'Flow' | 'Files';
  lines: string[];
}

/** The steps the flowchart offers, including reading each input file the code does not read yet and looping over the rows of those it does. */
export function stepTemplates(flow: Flow | undefined, inputFiles: readonly InputFile[]): StepTemplate[] {
  const reads = flow ? [...flow.steps.values()].filter((step) => step.kind === 'readInput') : [];
  const readVariables = reads.map((step) => step.fields[0]?.value).filter((name): name is string => !!name && /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name));
  const unread = inputFiles.filter((file) => !flow?.code.includes(`${file.functionName}(`));
  return [
    { id: 'click', label: 'Click', icon: 'click', group: 'Page', lines: [`await page.getByRole('button', { name: 'Submit' }).click();`] },
    { id: 'fill', label: 'Fill', icon: 'fill', group: 'Page', lines: [`await page.getByLabel('Name').fill('text');`] },
    { id: 'save', label: 'Save variable', icon: 'save', group: 'Page', lines: [`const ${unusedName(flow?.code ?? '', 'text')} = await page.getByRole('heading').innerText();`] },
    { id: 'press', label: 'Press key', icon: 'press', group: 'Page', lines: [`await page.keyboard.press('Enter');`] },
    { id: 'goto', label: 'Go to', icon: 'goto', group: 'Page', lines: [`await page.goto('https://example.com');`] },
    { id: 'wait', label: 'Wait', icon: 'wait', group: 'Page', lines: ['await page.waitForTimeout(1000);'] },
    { id: 'expectVisible', label: 'Expect visible', icon: 'expect', group: 'Check', lines: [`await expect(page.getByText('Welcome')).toBeVisible();`] },
    { id: 'expectText', label: 'Expect text', icon: 'expect', group: 'Check', lines: [`await expect(page.locator('h1')).toHaveText('Title');`] },
    ...readVariables.map((name): StepTemplate => ({
      id: `rows:${name}`, label: `For each row of ${name}`, icon: 'loop', group: 'Flow', lines: [`for (const row of ${name}.rows) {`, '}'],
    })),
    { id: 'repeat', label: 'Repeat', icon: 'loop', group: 'Flow', lines: ['for (let i = 0; i < 3; i++) {', '}'] },
    { id: 'if', label: 'If', icon: 'branch', group: 'Flow', lines: [`if (await page.getByText('Welcome').isVisible()) {`, '}'] },
    { id: 'note', label: 'Note', icon: 'note', group: 'Flow', lines: ['// Note'] },
    ...unread.map((file): StepTemplate => ({
      id: `read:${file.functionName}`, label: `Read ${file.fileName}`, icon: 'readInput', group: 'Files',
      lines: [`const ${inputFileVariable(file)} = await ${file.functionName}();`],
    })),
    { id: 'writeOutput', label: 'Write output file', icon: 'writeOutput', group: 'Files', lines: [`await writeOutputFile('output', []);`] },
  ];
}

/**
 * `base`, or `base` with the lowest number after it, such that the code names nothing so and it is not a reserved word
 * or a name the editor provides. Property names such as the `name` of `{ name: 'Save' }` do not count. `taken` adds
 * names that are not in the code, such as input files' read functions.
 */
export function unusedName(code: string, base: string, taken: Iterable<string> = []): string {
  const used = new Set([...codeNames(code), ...taken, ...SCOPE_NAMES, ...RESERVED_WORDS]);
  let name = base;
  for (let suffix = 2; used.has(name); suffix += 1) name = `${base}${suffix}`;
  return name;
}

/** The names code declares or uses, or every word in it when it does not parse. */
function codeNames(code: string): string[] {
  let program: t.Program;
  try {
    program = parseBody(code).program;
  } catch {
    return code.match(/[\p{L}_$][\p{L}\p{N}_$]*/gu) ?? [];
  }
  const names: string[] = [];
  walk(program, (node, parent) => {
    if (node.type !== 'Identifier') return;
    const property = (parent?.type === 'MemberExpression' || parent?.type === 'OptionalMemberExpression') && parent.property === node && !parent.computed;
    const key = (parent?.type === 'ObjectProperty' || parent?.type === 'ObjectMethod' || parent?.type === 'ClassProperty' || parent?.type === 'ClassMethod')
      && parent.key === node && !parent.computed && !(parent.type === 'ObjectProperty' && parent.shorthand);
    if (!property && !key) names.push(node.name);
  });
  return names;
}
