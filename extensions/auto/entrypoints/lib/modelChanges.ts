/** Pure changes to the model. Each returns the same object when nothing changed. */

import { mapBreakpoints, mapLine, placeRecorded } from './codeMerge';
import { inputFileVariable } from './inputFiles';
import {
  DEFAULT_FOLDER_TITLE,
  DEFAULT_TITLE,
  NEW_AUTOMATION_CODE,
  type AutoModel,
  type Automation,
  type CodeDiagnostic,
  type DraftMode,
  type InputFile,
  type RecorderState,
  type RunState,
  type UndoTiming,
  type ViewEdit,
} from './model';
import type { StatementLines } from './script';

/** Starts a new, empty automation in the window, recording the current tab. */
export function createDraft(model: AutoModel, windowId: number): AutoModel {
  return {
    ...model,
    draft: {
      title: '',
      mode: 'record',
      code: NEW_AUTOMATION_CODE,
      diagnostics: [],
      inputFiles: [],
      breakpoints: [],
      windowId,
    },
  };
}

/** Starts editing a saved automation in the window; throws when it no longer exists. */
export function openDraft(model: AutoModel, automationId: string, windowId: number): AutoModel {
  const automation = model.automations.find((candidate) => candidate.id === automationId);
  if (!automation) throw new Error('That automation no longer exists.');
  return {
    ...model,
    draft: {
      automationId,
      title: automation.title,
      mode: 'code',
      code: automation.code,
      diagnostics: [],
      inputFiles: automation.inputFiles ?? [],
      breakpoints: automation.breakpoints ?? [],
      folderId: automation.folderId,
      windowId,
    },
  };
}

/** Sets the draft's title as typed; saving trims it and falls back to the default title. */
export function setDraftTitle(model: AutoModel, title: string): AutoModel {
  if (!model.draft || model.draft.title === title) return model;
  return { ...model, draft: { ...model.draft, title } };
}

/** Hands the draft to another window's sidebar. */
export function moveDraft(model: AutoModel, windowId: number): AutoModel {
  if (!model.draft || model.draft.windowId === windowId) return model;
  return { ...model, draft: { ...model.draft, windowId } };
}

/** Switches the draft between recording and editing code only. */
export function setDraftMode(model: AutoModel, mode: DraftMode): AutoModel {
  if (!model.draft || model.draft.mode === mode) return model;
  return { ...model, draft: { ...model.draft, mode } };
}

/** Sets the draft's code, and optionally its diagnostics and the view edit it came from, so that view keeps its cursor. */
export function setDraftCode(
  model: AutoModel,
  code: string,
  { diagnostics, viewEdit }: { diagnostics?: CodeDiagnostic[]; viewEdit?: ViewEdit } = {},
): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const sameDiagnostics = diagnostics === undefined ||
    JSON.stringify(diagnostics) === JSON.stringify(draft.diagnostics);
  if (draft.code === code && sameDiagnostics && viewEdit === undefined) return model;
  return {
    ...model,
    draft: {
      ...draft,
      code,
      recordAt: draft.recordAt === undefined ? undefined : mapLine(draft.code, code, draft.recordAt),
      viewEdit: viewEdit ?? draft.viewEdit,
      diagnostics: diagnostics ?? draft.diagnostics,
    },
  };
}

/** Moves the line recording continues from, which follows the user's cursor. */
export function setRecordPoint(model: AutoModel, line: number): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const recordAt = Math.max(0, Math.min(Math.floor(line), draft.code.split('\n').length));
  return draft.recordAt === recordAt ? model : { ...model, draft: { ...draft, recordAt } };
}

/**
 * Places what the recorder changed between its `previous` and `recorded` output at the draft's record point, and moves
 * the record point past it.
 */
export function placeRecordedCode(model: AutoModel, previous: string, recorded: string): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const placement = placeRecorded(previous, recorded, draft.code, draft.recordAt);
  if (!placement) return model;
  return { ...model, draft: { ...draft, code: placement.code, recordAt: placement.recordAt } };
}

/** Puts a line at the draft's record point as if the recorder had recorded it, and moves the record point past it. */
export function placeLineAtRecordPoint(model: AutoModel, line: string): AutoModel {
  return placeRecordedCode(model, '', line);
}

/** Whether a line reads one of the input files, as the read lines at the top of the code do. */
function isReadLine(line: string, files: readonly InputFile[]): boolean {
  const call = /^const [\p{L}\p{N}_$]+ = await ([\p{L}\p{N}_$]+)\(\);\s*$/u.exec(line)?.[1];
  return call !== undefined && files.some((file) => file.functionName === call);
}

/** `base`, or `base` with the lowest number after it, such that the code does not already use it. */
function unusedVariable(code: string, base: string): string {
  const used = (name: string) => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(code);
  let name = base;
  for (let suffix = 2; used(name); suffix += 1) name = `${base}${suffix}`;
  return name;
}

/**
 * The code with a line reading the file after the read lines at the top, then a loop over its rows around every line
 * below them; and the line recording continues from, the last line of the loop's body. Blank lines around the wrapped
 * lines stay outside the loop.
 */
function readInLoop(code: string, file: InputFile, files: readonly InputFile[]): { code: string; recordAt: number } {
  const lines = code === '' ? [] : code.split('\n');
  let at = 0;
  while (at < lines.length && isReadLine(lines[at]!, files)) at += 1;
  let start = at;
  while (start < lines.length && lines[start]!.trim() === '') start += 1;
  let end = lines.length;
  while (end > start && lines[end - 1]!.trim() === '') end -= 1;
  const variable = unusedVariable(code, inputFileVariable(file));
  const row = unusedVariable(`${code}\n${variable}`, 'row');
  const body = lines.slice(start, end).map((line) => (line.trim() === '' ? '' : `  ${line}`));
  return {
    code: [
      ...lines.slice(0, at),
      `const ${variable} = await ${file.functionName}();`,
      ...lines.slice(at, start),
      `for (const ${row} of ${variable}.rows) {`,
      ...body,
      '}',
      ...lines.slice(end),
    ].join('\n'),
    recordAt: start + 2 + body.length,
  };
}

/**
 * Adds an input file to the draft, replacing one with the same read function. Unless the code already reads it, a line
 * reading it goes after any read lines at the top of the code, and a loop over its rows wraps every line below them,
 * with recording continuing at the end of the loop.
 */
export function addInputFile(model: AutoModel, file: InputFile): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const index = draft.inputFiles.findIndex((candidate) => candidate.functionName === file.functionName);
  const inputFiles = index < 0 ? [...draft.inputFiles, file] : draft.inputFiles.map((candidate, at) => (at === index ? file : candidate));
  if (draft.code.includes(`${file.functionName}(`)) return { ...model, draft: { ...draft, inputFiles } };
  const { code, recordAt } = readInLoop(draft.code, file, inputFiles);
  return { ...model, draft: { ...draft, inputFiles, code, recordAt } };
}

/** Removes an input file from the draft; code that still reads it reports the missing function. */
export function removeInputFile(model: AutoModel, functionName: string): AutoModel {
  const draft = model.draft;
  if (!draft?.inputFiles.some((file) => file.functionName === functionName)) return model;
  return { ...model, draft: { ...draft, inputFiles: draft.inputFiles.filter((file) => file.functionName !== functionName) } };
}

/** Turns the draft into a saved automation, keeping the original's id and creation time when editing one. */
export function saveDraft(model: AutoModel, id: string, now: number): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const title = draft.title.trim() || DEFAULT_TITLE;
  const existing = draft.automationId
    ? model.automations.find((automation) => automation.id === draft.automationId)
    : undefined;
  const inputFiles = draft.inputFiles.length > 0 ? { inputFiles: draft.inputFiles } : {};
  const breakpoints = draft.breakpoints.length > 0 ? { breakpoints: draft.breakpoints } : {};
  const automations = existing
    ? model.automations.map((automation) => {
      if (automation !== existing) return automation;
      const { inputFiles: _previous, breakpoints: _previousBreakpoints, ...rest } = automation;
      return { ...rest, title, code: draft.code, ...inputFiles, ...breakpoints, updatedAt: now };
    })
    : [
      ...model.automations,
      {
        id,
        title,
        code: draft.code,
        ...inputFiles,
        ...breakpoints,
        ...(draft.folderId ? { folderId: draft.folderId } : {}),
        createdAt: now,
        updatedAt: now,
      },
    ];
  return { ...model, automations, draft: undefined };
}

/** An automation with these breakpoints. */
function withBreakpoints(automation: Automation, breakpoints: readonly number[]): Automation {
  const { breakpoints: _previous, ...rest } = automation;
  return breakpoints.length > 0 ? { ...rest, breakpoints: [...breakpoints] } : rest;
}

/** Whether two sorted lists of lines are the same. */
function sameLines(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/**
 * Drops the draft without saving it. Breakpoints are not part of the code, so a saved automation keeps the draft's,
 * moved onto its saved code.
 */
export function discardDraft(model: AutoModel): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  const automation = model.automations.find((candidate) => candidate.id === draft.automationId);
  const breakpoints = automation && mapBreakpoints(draft.breakpoints, draft.code, automation.code);
  if (!automation || !breakpoints || sameLines(breakpoints, automation.breakpoints ?? [])) return { ...model, draft: undefined };
  return {
    ...model,
    automations: model.automations.map((candidate) => (candidate === automation ? withBreakpoints(automation, breakpoints) : candidate)),
    draft: undefined,
  };
}

/** Merges fields into the recorder state. */
export function setRecorder(model: AutoModel, recorder: Partial<RecorderState>): AutoModel {
  const next = { ...model.recorder, ...recorder };
  const keys = new Set([...Object.keys(model.recorder), ...Object.keys(next)]) as Set<keyof RecorderState>;
  if ([...keys].every((key) => model.recorder[key] === next[key])) return model;
  return { ...model, recorder: next };
}

/** Returns the recorder to idle with no tab, optionally saying why it stopped. */
export function resetRecorder(model: AutoModel, message?: string): AutoModel {
  return setRecorder(model, {
    status: 'idle',
    message,
    tabId: undefined,
    tabTitle: undefined,
    tabUrl: undefined,
  });
}

/** Removes an automation and its run, keeping it and its place in an undo offer. */
export function deleteAutomation(model: AutoModel, automationId: string, undo: UndoTiming): AutoModel {
  const index = model.automations.findIndex((automation) => automation.id === automationId);
  const automation = model.automations[index];
  if (!automation) return model;
  const { [automationId]: _removed, ...runs } = model.runs;
  return {
    ...model,
    automations: model.automations.filter((candidate) => candidate !== automation),
    runs,
    undo: { ...undo, deleted: { kind: 'automation', automation, index } },
  };
}

/** Files an automation in a folder, or at the top level without one; throws when either no longer exists. */
export function moveAutomation(model: AutoModel, automationId: string, folderId: string | undefined): AutoModel {
  if (folderId && !model.folders.some((folder) => folder.id === folderId)) {
    throw new Error('That folder no longer exists.');
  }
  const automation = model.automations.find((candidate) => candidate.id === automationId);
  if (!automation) throw new Error('That automation no longer exists.');
  if (automation.folderId === folderId) return model;
  const { folderId: _previous, ...rest } = automation;
  const moved = folderId ? { ...rest, folderId } : rest;
  // A moved automation goes to the end of its new place.
  return {
    ...model,
    automations: [...model.automations.filter((candidate) => candidate !== automation), moved],
  };
}

/** Sets an automation's latest run, or clears it. */
export function setRun(model: AutoModel, automationId: string, run: RunState | undefined): AutoModel {
  if (!run) {
    if (!(automationId in model.runs)) return model;
    const { [automationId]: _removed, ...runs } = model.runs;
    return { ...model, runs };
  }
  return { ...model, runs: { ...model.runs, [automationId]: run } };
}

/** Merges fields into a run, where an undefined field is removed; nothing changes when the automation has no run. */
export function updateRun(model: AutoModel, automationId: string, fields: Partial<RunState>): AutoModel {
  const run = model.runs[automationId];
  if (!run) return model;
  const next: RunState = { ...run, ...fields };
  for (const key of Object.keys(fields) as Array<keyof RunState>) {
    if (next[key] === undefined) delete next[key];
  }
  const keys = new Set([...Object.keys(run), ...Object.keys(next)]) as Set<keyof RunState>;
  if ([...keys].every((key) => run[key] === next[key])) return model;
  return { ...model, runs: { ...model.runs, [automationId]: next } };
}

/**
 * Sets or clears a breakpoint on the draft from a click beside `line`, given the code's `statements`. A click on a
 * breakpoint clears it. A click in a statement sets or clears the breakpoint on its first line, and a click between
 * statements sets one on the next statement; with no `statements`, as when the code does not parse, on `line` itself.
 * A saved automation whose code is the draft's takes the breakpoints at once, so a run already going follows them.
 * Throws for a statement where a run cannot pause.
 */
export function toggleBreakpoint(model: AutoModel, line: number, statements: readonly StatementLines[] | undefined): AutoModel {
  const draft = model.draft;
  if (!draft) return model;
  let target = line;
  let canClear = true;
  if (!draft.breakpoints.includes(line) && statements) {
    const inner = statements.filter((statement) => statement.line <= line && line <= statement.endLine).at(-1);
    if (inner && !inner.canPause) throw new Error('A run can only pause in async code. Make this function async to stop in it.');
    const next = inner ?? statements.find((statement) => statement.line > line && statement.canPause);
    if (!next) return model;
    target = next.line;
    canClear = inner !== undefined;
  }
  const isSet = draft.breakpoints.includes(target);
  if (isSet && !canClear) return model;
  const breakpoints = isSet
    ? draft.breakpoints.filter((candidate) => candidate !== target)
    : [...draft.breakpoints, target].sort((a, b) => a - b);
  const next = { ...model, draft: { ...draft, breakpoints } };
  const automation = model.automations.find((candidate) => candidate.id === draft.automationId);
  if (automation?.code !== draft.code) return next;
  return {
    ...next,
    automations: model.automations.map((candidate) => (candidate === automation ? withBreakpoints(automation, breakpoints) : candidate)),
  };
}

/** Moves the draft's breakpoints with their lines from `before` to the draft's code, dropping those whose lines went. */
export function followBreakpoints(model: AutoModel, before: string): AutoModel {
  const draft = model.draft;
  if (!draft || draft.code === before || draft.breakpoints.length === 0) return model;
  const breakpoints = mapBreakpoints(draft.breakpoints, before, draft.code);
  if (sameLines(breakpoints, draft.breakpoints)) return model;
  return { ...model, draft: { ...draft, breakpoints } };
}

/** Adds an expanded folder with the default title. */
export function createFolder(model: AutoModel, id: string, now: number): AutoModel {
  return {
    ...model,
    folders: [...model.folders, { id, title: DEFAULT_FOLDER_TITLE, collapsed: false, createdAt: now }],
  };
}

/** Renames a folder, trimming the title and falling back to the default when it is blank. */
export function renameFolder(model: AutoModel, folderId: string, title: string): AutoModel {
  const trimmed = title.trim() || DEFAULT_FOLDER_TITLE;
  const folder = model.folders.find((candidate) => candidate.id === folderId);
  if (!folder) throw new Error('That folder no longer exists.');
  if (folder.title === trimmed) return model;
  return {
    ...model,
    folders: model.folders.map((candidate) => candidate === folder ? { ...candidate, title: trimmed } : candidate),
  };
}

/** Collapses an expanded folder, or expands a collapsed one. */
export function toggleFolder(model: AutoModel, folderId: string): AutoModel {
  if (!model.folders.some((folder) => folder.id === folderId)) return model;
  return {
    ...model,
    folders: model.folders.map((folder) => folder.id === folderId ? { ...folder, collapsed: !folder.collapsed } : folder),
  };
}

/** Deleting a folder keeps its automations; they move to the top level. */
export function deleteFolder(model: AutoModel, folderId: string, undo: UndoTiming): AutoModel {
  const index = model.folders.findIndex((folder) => folder.id === folderId);
  const folder = model.folders[index];
  if (!folder) return model;
  const draftFolder = model.draft?.folderId === folderId;
  return {
    ...model,
    folders: model.folders.filter((candidate) => candidate !== folder),
    automations: model.automations.map((automation) => {
      if (automation.folderId !== folderId) return automation;
      const { folderId: _removed, ...rest } = automation;
      return rest;
    }),
    draft: draftFolder && model.draft ? { ...model.draft, folderId: undefined } : model.draft,
    undo: {
      ...undo,
      deleted: {
        kind: 'folder',
        folder,
        index,
        automationIds: model.automations.filter((automation) => automation.folderId === folderId).map(({ id }) => id),
        draftFolder,
      },
    },
  };
}

/** A copy of the list with the item inserted at the index. */
function insertAt<Item>(items: Item[], index: number, item: Item): Item[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

/**
 * Puts back what the offered deletion removed, where it was. Changes made since win:
 * an automation moved elsewhere stays there, and one whose folder is gone returns to the top level.
 */
export function undoDeletion(model: AutoModel, undoId: string): AutoModel {
  const undo = model.undo;
  if (undo?.id !== undoId) throw new Error('It is too late to undo that.');
  const { undo: _undone, ...rest } = model;
  const deleted = undo.deleted;
  if (deleted.kind === 'automation') {
    if (rest.automations.some((automation) => automation.id === deleted.automation.id)) return rest;
    const { folderId, ...automation } = deleted.automation;
    const restored = folderId && rest.folders.some((folder) => folder.id === folderId)
      ? { ...automation, folderId }
      : automation;
    return { ...rest, automations: insertAt(rest.automations, deleted.index, restored) };
  }
  const { folder } = deleted;
  if (rest.folders.some((candidate) => candidate.id === folder.id)) return rest;
  const refiled = new Set(deleted.automationIds);
  return {
    ...rest,
    folders: insertAt(rest.folders, deleted.index, folder),
    automations: rest.automations.map((automation) =>
      refiled.has(automation.id) && automation.folderId === undefined ? { ...automation, folderId: folder.id } : automation),
    draft: deleted.draftFolder && rest.draft && rest.draft.folderId === undefined
      ? { ...rest.draft, folderId: folder.id }
      : rest.draft,
  };
}

/** Lets an undo offer lapse; a newer one stays. */
export function forgetUndo(model: AutoModel, undoId: string): AutoModel {
  if (model.undo?.id !== undoId) return model;
  const { undo: _forgotten, ...rest } = model;
  return rest;
}
