import { diff_match_patch } from 'diff-match-patch';
import type { Node } from '@babel/types';
import { parseBody, walk } from './syntax';

const differ = new diff_match_patch();
const INDENT = '  ';

/**
 * Applies a view's edit, made to `base`, onto the draft's `current` code.
 * They differ when recorded actions reached the draft while the user's keystrokes were in flight.
 */
export function rebaseEdit(base: string, edited: string, current: string): string {
  if (base === current) return edited;
  const [rebased] = differ.patch_apply(differ.patch_make(base, edited), current);
  return rebased;
}

/** The lines of code the recorder produced, without the trailing blank lines it adds as it likes. */
function recorderLines(code: string): string[] {
  const trimmed = code.trimEnd();
  return trimmed === '' ? [] : trimmed.split('\n');
}

/** The whitespace a line starts with. */
function indentOf(line: string): string {
  return /^\s*/.exec(line)![0];
}

/** Whether a line opens a block, so lines after it belong inside. */
function opensBlock(line: string): boolean {
  return line.replace(/\/\/.*$/, '').trimEnd().endsWith('{');
}

/** The lines indented to sit at `indent`, keeping their indentation relative to each other. */
function indented(lines: readonly string[], indent: string): string[] {
  return lines.map((line) => (line.trim() === '' ? '' : indent + line));
}

/** Where every run of lines matching `wanted`, ignoring indentation, starts in `lines`. */
function occurrences(lines: readonly string[], wanted: readonly string[]): number[] {
  const starts: number[] = [];
  for (let start = 0; start + wanted.length <= lines.length; start += 1) {
    if (wanted.every((line, offset) => lines[start + offset]!.trim() === line.trim())) starts.push(start);
  }
  return starts;
}

/**
 * The line recording should continue after when the record point is `line`. A line in the middle of a statement that
 * spans several lines, such as a call with its arguments on their own lines, moves to the statement's last line so
 * recorded actions never split it. Code that does not parse is taken as it is.
 */
export function statementEnd(code: string, line: number): number {
  const text = code.split('\n')[line - 1];
  if (text === undefined || text.trim() === '' || opensBlock(text)) return line;
  let program;
  try {
    program = parseBody(code).program;
  } catch {
    return line;
  }
  let innermost: Node | undefined;
  walk(program, (node, parent) => {
    const listed = parent && (parent.type === 'Program' || parent.type === 'BlockStatement' || parent.type === 'SwitchCase');
    if (!listed && node.type !== 'BlockStatement') return;
    if (node.loc && node.loc.start.line <= line && line <= node.loc.end.line) innermost = node;
  });
  if (!innermost?.loc || innermost.type === 'BlockStatement') return line;
  return innermost.loc.end.line;
}

/** Code with recorded lines placed in it, and the line recording continues from. */
export interface Placement {
  code: string;
  recordAt: number;
}

/**
 * Places what the recorder changed into the user's code at the record point.
 *
 * The recorder only ever saw its own output, so its change is found by comparing `recorded` with the `previous`
 * output: lines it added after the common start are new actions, and lines it took away are actions it rewrote, such
 * as a click that became a fill once the user typed. Rewritten lines are replaced where they sit just before the
 * record point, or wherever they appear once in the code; otherwise the new lines are inserted at the record point.
 *
 * `recordAt` is a 1-based line, or undefined for the end of the code. A blank line there is filled; otherwise the
 * lines go after it, indented like it, or one level deeper when it opens a block. Returns undefined when nothing changed.
 */
export function placeRecorded(previous: string, recorded: string, code: string, recordAt: number | undefined): Placement | undefined {
  const before = recorderLines(previous);
  const after = recorderLines(recorded);
  let common = 0;
  while (common < before.length && common < after.length && before[common] === after[common]) common += 1;
  const removed = before.slice(common);
  const added = after.slice(common);
  if (removed.length === 0 && added.length === 0) return undefined;

  const lines = code.split('\n');
  const at = Math.max(0, Math.min(lines.length, recordAt ?? lines.length));
  if (removed.length > 0) {
    const justBefore = occurrences(lines.slice(0, at), removed).filter((start) => start + removed.length === at);
    const anywhere = occurrences(lines, removed);
    const start = justBefore[0] ?? (anywhere.length === 1 ? anywhere[0] : undefined);
    if (start !== undefined) {
      const end = start + removed.length;
      const placed = indented(added, indentOf(lines[start]!));
      lines.splice(start, removed.length, ...placed);
      const shift = placed.length - removed.length;
      const nextAt = at >= end ? at + shift : at > start ? start + placed.length : at;
      return { code: lines.join('\n'), recordAt: nextAt };
    }
  }
  if (added.length === 0) return undefined;

  const target = at === 0 ? 0 : statementEnd(code, at);
  const current = target === 0 ? undefined : lines[target - 1];
  if (current !== undefined && current.trim() === '') {
    lines.splice(target - 1, 1, ...indented(added, current));
    return { code: lines.join('\n'), recordAt: target - 1 + added.length };
  }
  const indent = current === undefined ? '' : indentOf(current) + (opensBlock(current) ? INDENT : '');
  lines.splice(target, 0, ...indented(added, indent));
  return { code: lines.join('\n'), recordAt: target + added.length };
}

/** How `after` differs from `before` by lines: how many lines at the start and at the end they share. */
function changedLines(before: string, after: string) {
  const old = before.split('\n');
  const next = after.split('\n');
  let prefix = 0;
  while (prefix < old.length && prefix < next.length && old[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < old.length - prefix && suffix < next.length - prefix &&
    old[old.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix += 1;
  return { prefix, suffix, oldLength: old.length, newLength: next.length };
}

/**
 * Where a line of `before` is in `after`: lines above and below the changed lines keep their place, and a line in the
 * changed lines moves to the last line that replaced them.
 */
export function mapLine(before: string, after: string, line: number): number {
  if (before === after) return line;
  const { prefix, suffix, oldLength, newLength } = changedLines(before, after);
  if (line <= prefix) return line;
  if (line > oldLength - suffix) return line + newLength - oldLength;
  return Math.max(prefix, newLength - suffix);
}

/** Beyond this many line pairs, changed lines are matched by place alone, since matching them takes quadratic time. */
const MAX_MATCHED_CELLS = 1_000_000;

/** Pairs of indexes of equal items in the longest common subsequence of `a` and `b`, in order. */
function commonLines(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  if (a.length * b.length > MAX_MATCHED_CELLS) return [];
  const lengths = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] = a[i] === b[j] ? lengths[i + 1]![j + 1]! + 1 : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) i += 1;
    else j += 1;
  }
  return pairs;
}

/**
 * Where each line of `before` is in `after`, 0-based, or undefined for a line that went. Changed lines follow their
 * text, ignoring indentation, so a line that was indented, wrapped in a block or moved keeps its place; a line edited
 * where it stands takes the place of the line that replaced it.
 */
function followLines(before: string, after: string): Array<number | undefined> {
  const { prefix, suffix, oldLength, newLength } = changedLines(before, after);
  const old = before.split('\n').slice(prefix, oldLength - suffix).map((line) => line.trim());
  const next = after.split('\n').slice(prefix, newLength - suffix).map((line) => line.trim());
  const matched = new Map<number, number>(commonLines(old, next));
  // A line moved past others is left out of the common lines; it is found again when its text is unique.
  const taken = new Set(matched.values());
  const unmatchedOld = old.map((_line, index) => index).filter((index) => !matched.has(index));
  const unmatchedNew = next.map((_line, index) => index).filter((index) => !taken.has(index));
  for (const index of unmatchedOld) {
    const text = old[index]!;
    if (text === '' || unmatchedOld.filter((other) => old[other] === text).length > 1) continue;
    const found = unmatchedNew.filter((other) => next[other] === text);
    if (found.length === 1) {
      matched.set(index, found[0]!);
      taken.add(found[0]!);
    }
  }
  const middle: Array<number | undefined> = [];
  // An unmatched line takes the same place among the unmatched new lines after the last matched line before it.
  let gapStart = 0;
  let newGapStart = 0;
  for (let index = 0; index < old.length; index += 1) {
    const to = matched.get(index);
    if (to !== undefined) {
      middle.push(to);
      gapStart = index + 1;
      newGapStart = to + 1;
      continue;
    }
    let newGapEnd = newGapStart;
    while (newGapEnd < next.length && !taken.has(newGapEnd)) newGapEnd += 1;
    middle.push(newGapEnd > newGapStart ? Math.min(newGapStart + index - gapStart, newGapEnd - 1) : undefined);
  }
  return [
    ...Array.from({ length: prefix }, (_line, index) => index),
    ...middle.map((index) => (index === undefined ? undefined : prefix + index)),
    ...Array.from({ length: suffix }, (_line, index) => newLength - suffix + index),
  ];
}

/** Moves breakpoints with their lines from `before` to `after`, dropping those whose lines went; sorted, without repeats. */
export function mapBreakpoints(lines: readonly number[], before: string, after: string): number[] {
  if (before === after || lines.length === 0) return [...lines];
  const to = followLines(before, after);
  const moved = lines.map((line) => to[line - 1]).filter((index) => index !== undefined).map((index) => index + 1);
  return [...new Set(moved)].sort((a, b) => a - b);
}
