import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { INTENT_KINDS } from '../../entrypoints/lib/intents';

/**
 * Executable architecture rules; see docs/decisions/.
 *
 * Every budget is a ratchet, not a ceiling: a count above it is a regression,
 * and a count below it fails too, so an improvement is banked here rather than
 * left as headroom for the next regression (docs/decisions/09).
 */

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

const readSource = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

/** Every TypeScript source file under a folder, as repository paths. */
const sourceFilesUnder = (path: string): string[] =>
  readdirSync(join(repoRoot, path), { withFileTypes: true })
    .flatMap((entry) => {
      const child = `${path}/${entry.name}`;
      if (entry.isDirectory()) return sourceFilesUnder(child);
      return /\.tsx?$/.test(entry.name) ? [child] : [];
    })
    .sort();

const viewFiles = sourceFilesUnder('entrypoints/sidepanel');
const backgroundFiles = ['entrypoints/background.ts', ...sourceFilesUnder('entrypoints/lib')];

/** The modules a file imports, as written. */
const importsOf = (path: string) =>
  [...readSource(path).matchAll(/\bfrom\s+'([^']+)'/g)].map((match) => match[1]!);

/**
 * Compares per-file counts with banked budgets in both directions and reports
 * every discrepancy at once, so one run shows everything a change moved.
 */
const expectBudgets = (
  actual: ReadonlyMap<string, number>,
  budgets: Readonly<Record<string, number>>,
  advice: string,
) => {
  const problems: string[] = [];
  for (const [file, count] of [...actual].sort()) {
    const budget = budgets[file];
    if (budget === undefined) problems.push(`${file}: ${count} new (no budget). ${advice}`);
    else if (count > budget) problems.push(`${file}: ${count} exceeds the budget of ${budget}. ${advice}`);
    else if (count < budget) problems.push(`${file}: ${count} is under the budget of ${budget}. Tighten the budget to ${count}.`);
  }
  for (const file of Object.keys(budgets)) {
    if (!actual.has(file)) problems.push(`${file}: clear. Remove its budget entry.`);
  }
  expect(problems).toEqual([]);
};

const countAcrossViews = (pattern: RegExp) => {
  const counts = new Map<string, number>();
  for (const file of viewFiles) {
    const count = readSource(file).match(pattern)?.length ?? 0;
    if (count > 0) counts.set(file, count);
  }
  return counts;
};

describe('layering', () => {
  // The background owns the model; the view only renders it (decision 01).
  it('keeps the background from importing the view', () => {
    const offenders = backgroundFiles.filter((file) =>
      importsOf(file).some((path) => path.startsWith('.') && posix.join(posix.dirname(file), path).startsWith('entrypoints/sidepanel/')));
    expect(offenders).toEqual([]);
  });

  // A view that imported the store, controller or driver could change state, or drive a tab, behind the model's back.
  it('lets the view import only types and pure helpers from entrypoints/lib', () => {
    const allowed = ['model', 'intents', 'modelClient', 'protocol', 'search', 'inputFiles', 'syntax', 'identifiers', 'flow'].map((name) => `entrypoints/lib/${name}`);
    const offenders = viewFiles.flatMap((file) =>
      importsOf(file)
        .filter((path) => path.startsWith('.'))
        .map((path) => posix.join(posix.dirname(file), path))
        .filter((path) => path.startsWith('entrypoints/lib/') && !allowed.includes(path))
        .map((path) => `${file} imports ${path}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe('view browser access', () => {
  // Every direct call is a second authority over state the background already owns.
  it('holds the line on direct browser domain calls', () => {
    expectBudgets(
      countAcrossViews(/\b(?:browser|chrome)\.(?:tabs|windows|storage|debugger|sidePanel|scripting|runtime)\b/g),
      {
        // The sidebar's own window and model port; the recorder has no view connection.
        'entrypoints/sidepanel/hooks/useModel.ts': 1,
      },
      'Send an intent and let the background make the call.',
    );
  });

  it('adds no browser event listeners in views', () => {
    expectBudgets(countAcrossViews(/\.on[A-Z]\w*\.addListener\(/g), {}, 'Listen in the background and project the result.');
  });
});

describe('intents', () => {
  // One user choice is one intent (decision 02). The controller's handler map is typed to need a handler for every
  // kind, so what is left to check is that the view sends each one; an intent nothing sends is dead code.
  it('has a view caller for every intent kind', () => {
    const viewSource = viewFiles.map(readSource).join('\n');
    expect(INTENT_KINDS.filter((kind) => !viewSource.includes(`'${kind}'`))).toEqual([]);
  });
});

describe('model changes', () => {
  // Every change is a pure, tested function in modelChanges.ts (decision 03); one spelled out inline elsewhere is neither.
  it('builds no model inline outside modelChanges.ts', () => {
    const counts = new Map<string, number>();
    for (const file of backgroundFiles.filter((path) => path !== 'entrypoints/lib/modelChanges.ts')) {
      const count = readSource(file).match(/\.\.\.model\b/g)?.length ?? 0;
      if (count > 0) counts.set(file, count);
    }
    expectBudgets(counts, {}, 'Add a change to modelChanges.ts and call it through ModelStore.update.');
  });
});

describe('line budgets', () => {
  // These files have no unit tests, so growth there is where risk compounds; move logic into tested modules instead.
  it('holds untested wiring files to their exact length', () => {
    const budgets = {
      'entrypoints/background.ts': 38,
      'entrypoints/sidepanel/App.tsx': 98,
      'entrypoints/sidepanel/hooks/useModel.ts': 54,
    };
    const actual = new Map(Object.keys(budgets).map((file) => [file, readSource(file).split('\n').length]));
    expectBudgets(actual, budgets, 'Move logic into a tested module in entrypoints/lib or entrypoints/sidepanel/lib.');
  });
});
