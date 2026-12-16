/**
 * Edits to the variables a flowchart's steps set: switching a click to a step that saves what it clicks and back, and
 * renaming a variable with its uses. Like every flowchart edit, each is a pure change to the code's text.
 */
import babelTraverse, { type Binding, type NodePath } from '@babel/traverse';
import type * as t from '@babel/types';
import { camelCase, identifier, identifierProblem } from './identifiers';
import type { InputFile } from './model';
import { parseBody } from './syntax';
import { switchable, unusedName, type Flow, type Step, type StepSwitch } from './flow';

// The package is CommonJS: bundlers hand over its default export, Node the whole module.
const traverse = (babelTraverse as unknown as { default?: typeof babelTraverse }).default ?? babelTraverse;

/** The code after an edit, or why it cannot be made. */
export type CodeEdit = { ok: true; code: string } | { ok: false; problem: string };

/**
 * Switches a click to saving the clicked element's text, or a form field's value, as a new variable; or a save back to
 * a click, which it refuses while later lines use the variable.
 */
export function switchStep(flow: Flow, step: Step, to: StepSwitch, inputFiles: readonly InputFile[] = []): CodeEdit {
  const from = switchable(step);
  const target = step.target;
  if (!from || !target || from === to) return { ok: true, code: flow.code };
  const locator = flow.code.slice(target.start, target.end);
  if (to === 'click') {
    const name = step.fields.find((field) => field.kind === 'name');
    const lines = name ? variableUses(flow.code, name.start) : [];
    if (lines.length > 0) {
      return { ok: false, problem: `${name!.value} is used on ${linesText(lines)}. Change ${lines.length === 1 ? 'that line' : 'those lines'} first, then switch to Click.` };
    }
    return { ok: true, code: replace(flow.code, step, `await ${locator}.click();`) };
  }
  const name = unusedName(flow.code, defaultVariableName(step), inputFiles.map((file) => file.functionName));
  return { ok: true, code: replace(flow.code, step, `const ${name} = await ${locator}.${target.formField ? 'inputValue' : 'innerText'}();`) };
}

/** The name a save gets from what it reads, such as `total` for the button "Total", or `text` or `value` without one. */
export function defaultVariableName(step: Step): string {
  const quoted = [...(step.detail ?? '').matchAll(/"([^"]*)"/g)].map((match) => match[1]!);
  const label = quoted[quoted.length - 1];
  const name = label === undefined ? undefined : camelCase(label.split(/\s+/).slice(0, 3).join(' '));
  return name ? identifier(name) : step.target?.formField ? 'value' : 'text';
}

/** The lines, 1-based and in order, that read or change the variable whose declaration names it at `at`. */
export function variableUses(code: string, at: number): number[] {
  const binding = bindingAt(code, at)?.binding;
  if (!binding) return [];
  const paths = [...binding.referencePaths, ...binding.constantViolations];
  return [...new Set(paths.map((path) => path.node.loc!.start.line))].sort((a, b) => a - b);
}

/**
 * Renames the variable whose declaration names it at `at`, with every use. Refuses a name that is not usable, or that
 * would mix it up with another name its uses or the lines that can see it already have.
 */
export function renameVariable(code: string, at: number, name: string, inputFiles: readonly InputFile[] = []): CodeEdit {
  const problem = identifierProblem(name, 'variable name');
  if (problem) return { ok: false, problem };
  if (inputFiles.some((file) => file.functionName === name)) return { ok: false, problem: `${name} reads an input file.` };
  const found = bindingAt(code, at);
  if (!found) return { ok: false, problem: 'This name cannot be changed here.' };
  const { binding, file } = found;
  const old = binding.identifier.name;
  if (name === old) return { ok: true, code };
  if (clashes(binding, name, file)) return { ok: false, problem: `${name} is already used here.` };

  const shorthand = shorthandValues(file);
  const identifiers = [
    binding.identifier,
    ...binding.referencePaths.map((path) => path.node),
    ...binding.constantViolations.flatMap((path) => assigned(path, binding)),
  ].filter((node): node is t.Identifier => node.type === 'Identifier' && node.name === old);
  const edits = [...new Map(identifiers.map((node) => [node.start!, node])).values()]
    .sort((a, b) => b.start! - a.start!);
  return {
    ok: true,
    code: edits.reduce((text, node) => {
      const replacement = shorthand.has(node.start!) ? `${old}: ${name}` : name;
      return text.slice(0, node.start!) + replacement + text.slice(node.end!);
    }, code),
  };
}

/** Whether naming `binding` `name` would redeclare a name, hide one its uses need, or capture a use of another. */
function clashes(binding: Binding, name: string, file: t.File): boolean {
  const own = binding.scope;
  if (own.hasOwnBinding(name)) return true;
  const inside = (scope: Binding['scope'] | undefined) => {
    for (let current = scope; current; current = current.parent) if (current === own) return true;
    return false;
  };
  // A use inside a scope that declares the new name would read that declaration instead.
  if (binding.referencePaths.some((path) => {
    const other = path.scope.getBinding(name);
    return other !== undefined && other.scope !== own && inside(other.scope);
  })) return true;
  // A use of the new name the variable's scope can see would read the renamed variable instead.
  let captured = false;
  traverse(file, {
    ReferencedIdentifier(path: NodePath<t.Identifier | t.JSXIdentifier>) {
      if (path.node.name !== name || !inside(path.scope)) return;
      const other = path.scope.getBinding(name);
      if (!other || !inside(other.scope)) {
        captured = true;
        path.stop();
      }
    },
  });
  return captured;
}

/** The binding whose declaration names it at `at`, with the parsed code it belongs to. */
function bindingAt(code: string, at: number): { binding: Binding; file: t.File } | undefined {
  let file: t.File;
  try {
    file = parseBody(code);
  } catch {
    return undefined;
  }
  let binding: Binding | undefined;
  traverse(file, {
    Identifier(path) {
      if (path.node.start !== at || !path.isBindingIdentifier()) return;
      binding = path.scope.getBinding(path.node.name);
      path.stop();
    },
  });
  return binding && binding.identifier.start === at ? { binding, file } : undefined;
}

/** The names of `binding` a line that changes it holds, such as the `total` of `total += 1`. */
function assigned(path: NodePath, binding: Binding): t.Identifier[] {
  const found: t.Identifier[] = [];
  const name = binding.identifier.name;
  if (path.isIdentifier({ name })) found.push(path.node);
  path.traverse({
    Identifier(inner) {
      if (inner.node.name === name && inner.scope.getBinding(name) === binding) found.push(inner.node);
    },
  });
  return found;
}

/** Where shorthand properties such as `{ total }` start, whose one name is both the key and the variable. */
function shorthandValues(file: t.File): Set<number> {
  const starts = new Set<number>();
  traverse(file, {
    ObjectProperty(path) {
      if (!path.node.shorthand) return;
      const value = path.node.value.type === 'AssignmentPattern' ? path.node.value.left : path.node.value;
      starts.add(value.start!);
    },
  });
  return starts;
}

/** Replaces a step's own code. */
function replace(code: string, step: Step, text: string): string {
  return code.slice(0, step.start) + text + code.slice(step.end);
}

/** Lines in words, such as `line 4` or `lines 4, 6 and 9`. */
function linesText(lines: readonly number[]): string {
  if (lines.length === 1) return `line ${lines[0]}`;
  return `lines ${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}`;
}
