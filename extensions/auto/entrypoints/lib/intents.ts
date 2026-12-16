import { STEP_SWITCHES, STEP_WRAPPERS, type StepSwitch, type StepWrapper, type TextPart } from './flow';
import { DRAFT_MODES, type DraftMode } from './model';

/** One user choice is one intent. The background validates each before acting on it. */
export type Intent =
  | { kind: 'draft.create'; windowId: number }
  | { kind: 'draft.open'; windowId: number; automationId: string }
  | { kind: 'draft.setTitle'; title: string }
  | { kind: 'draft.setMode'; mode: DraftMode }
  | { kind: 'draft.setCode'; code: string; base: string; seq: number }
  | { kind: 'draft.setRecordPoint'; line: number }
  // Opens a web page in the draft window's tab and puts `await page.goto(url)` at the record point.
  | { kind: 'draft.goto'; url: string }
  // Flowchart edits. Each names steps as the chart parsed them from `base`, the code it showed.
  | { kind: 'draft.setStepField'; base: string; stepId: string; field: number; value: string | TextPart[] }
  | { kind: 'draft.switchStep'; base: string; stepId: string; to: StepSwitch }
  | { kind: 'draft.insertStep'; base: string; listId: string; index: number; templateId: string }
  | { kind: 'draft.deleteSteps'; base: string; stepIds: string[] }
  | { kind: 'draft.moveSteps'; base: string; stepIds: string[]; listId: string; index: number }
  | { kind: 'draft.wrapSteps'; base: string; stepIds: string[]; wrapper: StepWrapper }
  | { kind: 'draft.addInputFile'; fileName: string; text: string; functionName: string }
  | { kind: 'draft.removeInputFile'; functionName: string }
  // Clears the breakpoint on `line`, or sets one on the innermost statement holding it, or the next a run can pause at.
  | { kind: 'draft.toggleBreakpoint'; line: number }
  | { kind: 'draft.save' }
  | { kind: 'draft.cancel' }
  | { kind: 'recorder.retry'; windowId: number }
  | { kind: 'automation.run'; windowId: number; automationId: string }
  | { kind: 'automation.delete'; automationId: string }
  | { kind: 'automation.move'; automationId: string; folderId?: string }
  | { kind: 'run.dismiss'; automationId: string }
  | { kind: 'run.provideInput'; automationId: string; requestId: string; text: string }
  | { kind: 'run.stop'; automationId: string }
  | { kind: 'run.pause'; automationId: string }
  | { kind: 'run.continue'; automationId: string }
  | { kind: 'run.step'; automationId: string }
  // Sets a variable where the run paused to a value written as code, such as `'Ann'` or `3`.
  | { kind: 'run.setVariable'; automationId: string; name: string; value: string }
  | { kind: 'folder.create' }
  | { kind: 'folder.rename'; folderId: string; title: string }
  | { kind: 'folder.toggle'; folderId: string }
  | { kind: 'folder.delete'; folderId: string }
  | { kind: 'undo.act'; undoId: string }
  | { kind: 'undo.dismiss'; undoId: string };

export type IntentKind = Intent['kind'];

export type IntentOf<Kind extends IntentKind> = Extract<Intent, { kind: Kind }>;

/** An edit the flowchart makes to the code it showed. */
export type FlowIntent = IntentOf<
  'draft.setStepField' | 'draft.switchStep' | 'draft.insertStep' | 'draft.deleteSteps' | 'draft.moveSteps' | 'draft.wrapSteps'
>;

/** The value an intent's handler resolves with, which the view may use to follow up. */
export interface IntentResults {
  'folder.create': { folderId: string };
}

export type IntentResult<Kind extends IntentKind> = Kind extends keyof IntentResults
  ? IntentResults[Kind]
  : void;

/** A field's type, or the only strings it may hold. `text` is a string, or text parts with variables. */
type FieldSpec = 'string' | 'number' | 'string?' | 'string[]' | 'text' | readonly string[];

const intentFields: { [Kind in IntentKind]: Record<string, FieldSpec> } = {
  'draft.create': { windowId: 'number' },
  'draft.open': { windowId: 'number', automationId: 'string' },
  'draft.setTitle': { title: 'string' },
  'draft.setMode': { mode: DRAFT_MODES },
  'draft.setCode': { code: 'string', base: 'string', seq: 'number' },
  'draft.setRecordPoint': { line: 'number' },
  'draft.goto': { url: 'string' },
  'draft.setStepField': { base: 'string', stepId: 'string', field: 'number', value: 'text' },
  'draft.switchStep': { base: 'string', stepId: 'string', to: STEP_SWITCHES },
  'draft.insertStep': { base: 'string', listId: 'string', index: 'number', templateId: 'string' },
  'draft.deleteSteps': { base: 'string', stepIds: 'string[]' },
  'draft.moveSteps': { base: 'string', stepIds: 'string[]', listId: 'string', index: 'number' },
  'draft.wrapSteps': { base: 'string', stepIds: 'string[]', wrapper: STEP_WRAPPERS },
  'draft.addInputFile': { fileName: 'string', text: 'string', functionName: 'string' },
  'draft.removeInputFile': { functionName: 'string' },
  'draft.toggleBreakpoint': { line: 'number' },
  'draft.save': {},
  'draft.cancel': {},
  'recorder.retry': { windowId: 'number' },
  'automation.run': { windowId: 'number', automationId: 'string' },
  'automation.delete': { automationId: 'string' },
  'automation.move': { automationId: 'string', folderId: 'string?' },
  'run.dismiss': { automationId: 'string' },
  'run.provideInput': { automationId: 'string', requestId: 'string', text: 'string' },
  'run.stop': { automationId: 'string' },
  'run.pause': { automationId: 'string' },
  'run.continue': { automationId: 'string' },
  'run.step': { automationId: 'string' },
  'run.setVariable': { automationId: 'string', name: 'string', value: 'string' },
  'folder.create': {},
  'folder.rename': { folderId: 'string', title: 'string' },
  'folder.toggle': { folderId: 'string' },
  'folder.delete': { folderId: 'string' },
  'undo.act': { undoId: 'string' },
  'undo.dismiss': { undoId: 'string' },
};

export const INTENT_KINDS = Object.keys(intentFields) as IntentKind[];

/** Whether the value is a plain object whose fields can be read, as messages and intents arrive. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a value is a text part: some text, or a variable's name. */
function isTextPart(value: unknown): value is TextPart {
  if (!isRecord(value)) return false;
  if (value.type === 'text') return typeof value.text === 'string';
  return value.type === 'variable' && typeof value.name === 'string';
}

/** Whether a field's value has the type, or is one of the strings, that its spec allows. */
function fieldMatches(value: unknown, spec: FieldSpec): boolean {
  if (typeof spec !== 'string') return typeof value === 'string' && spec.includes(value);
  if (spec === 'string?') return value === undefined || typeof value === 'string';
  if (spec === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (spec === 'string[]') return Array.isArray(value) && value.every((item) => typeof item === 'string');
  if (spec === 'text') return typeof value === 'string' || (Array.isArray(value) && value.every(isTextPart));
  return typeof value === 'string';
}

/** Returns the intent when the value is a well-formed one, keeping only its known fields. */
export function parseIntent(value: unknown): Intent | undefined {
  if (!isRecord(value) || typeof value.kind !== 'string' || !Object.hasOwn(intentFields, value.kind)) return undefined;
  const fields = intentFields[value.kind as IntentKind];
  const intent: Record<string, unknown> = { kind: value.kind };
  for (const [name, spec] of Object.entries(fields)) {
    if (!fieldMatches(value[name], spec)) return undefined;
    if (value[name] !== undefined) intent[name] = value[name];
  }
  return intent as Intent;
}
