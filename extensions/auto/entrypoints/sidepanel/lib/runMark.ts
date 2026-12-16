import type { Automation, Draft, RunState } from '../../lib/model';

/** A line of the code a run is on, marked in the editor and the flowchart by how the run stands there. */
export interface RunMark {
  line: number;
  state: 'running' | 'paused' | 'failed';
}

/** Where a run is, or where it failed, if it says. */
export function runMarkOf(run: RunState | undefined): RunMark | undefined {
  if (run?.line === undefined) return undefined;
  if (run.status === 'failed') return { line: run.line, state: 'failed' };
  if (run.status === 'running') return { line: run.line, state: run.paused ? 'paused' : 'running' };
  return undefined;
}

/**
 * The run of the automation a draft edits, and the line to mark for it. A failed run's line is marked only while the
 * draft's code is the code that ran, since after an edit it may name another line.
 */
export function draftRun(
  model: { automations: readonly Automation[]; runs: Readonly<Record<string, RunState>> } | undefined,
  draft: Draft,
): { run?: RunState; runMark?: RunMark } {
  const run = draft.automationId === undefined ? undefined : model?.runs[draft.automationId];
  const ran = model?.automations.find((automation) => automation.id === draft.automationId)?.code;
  const runMark = runMarkOf(run);
  return { run, runMark: runMark?.state === 'failed' && ran !== draft.code ? undefined : runMark };
}
