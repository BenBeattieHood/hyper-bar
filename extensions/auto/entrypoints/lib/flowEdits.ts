/** The flowchart's edits as pure changes to code: each turns the code the chart showed into the code after the edit. */

import {
  deleteSteps,
  insertStep,
  moveSteps,
  parseFlow,
  setField,
  stepTemplates,
  wrapSteps,
  WRAPPER_HEADERS,
  type Flow,
  type Step,
} from './flow';
import { renameVariable, switchStep, type CodeEdit } from './flowVariables';
import type { FlowIntent } from './intents';
import type { InputFile } from './model';

const STALE = 'The flowchart changed. Try again.';

/**
 * The code after a flowchart edit to `intent.base`, or why the edit cannot be made. An edit that would leave code that
 * does not parse is refused, so the chart never leaves a step half-written.
 */
export function editFlow(intent: FlowIntent, inputFiles: readonly InputFile[]): CodeEdit {
  const parsed = parseFlow(intent.base, { inputFiles });
  if (!parsed.ok) return { ok: false, problem: `Line ${parsed.line} does not parse: ${parsed.message}` };
  const edit = flowChange(parsed.flow, intent, inputFiles);
  if (!edit.ok || edit.code === intent.base) return edit;
  const check = parseFlow(edit.code, { inputFiles });
  return check.ok ? edit : { ok: false, problem: `This would not run: ${check.message}` };
}

/** The code edit an intent makes to the flow it was made on, before it is checked. */
function flowChange(flow: Flow, intent: FlowIntent, inputFiles: readonly InputFile[]): CodeEdit {
  const unchanged: CodeEdit = { ok: true, code: flow.code };
  const done = (code: string | undefined): CodeEdit => (code === undefined ? unchanged : { ok: true, code });
  const steps = (ids: readonly string[]): boolean => ids.every((id) => flow.steps.has(id));
  switch (intent.kind) {
    case 'draft.setStepField': {
      const field = flow.steps.get(intent.stepId)?.fields[intent.field];
      if (!field) return { ok: false, problem: STALE };
      if (field.kind === 'name') {
        if (typeof intent.value !== 'string') return { ok: false, problem: 'A variable name is plain text.' };
        return renameVariable(flow.code, field.start, intent.value.trim(), inputFiles);
      }
      return done(setField(flow.code, field, intent.value));
    }
    case 'draft.switchStep': {
      const step: Step | undefined = flow.steps.get(intent.stepId);
      return step ? switchStep(flow, step, intent.to, inputFiles) : { ok: false, problem: STALE };
    }
    case 'draft.insertStep': {
      const template = stepTemplates(flow, inputFiles).find((candidate) => candidate.id === intent.templateId);
      if (!template || !flow.lists.has(intent.listId)) return { ok: false, problem: STALE };
      return done(insertStep(flow, { listId: intent.listId, index: intent.index }, template.lines));
    }
    case 'draft.deleteSteps':
      return steps(intent.stepIds) ? done(deleteSteps(flow, intent.stepIds)) : { ok: false, problem: STALE };
    case 'draft.moveSteps':
      if (!steps(intent.stepIds) || !flow.lists.has(intent.listId)) return { ok: false, problem: STALE };
      return done(moveSteps(flow, intent.stepIds, { listId: intent.listId, index: intent.index }));
    case 'draft.wrapSteps':
      if (!steps(intent.stepIds)) return { ok: false, problem: STALE };
      return done(wrapSteps(flow, intent.stepIds, WRAPPER_HEADERS[intent.wrapper]));
  }
}
