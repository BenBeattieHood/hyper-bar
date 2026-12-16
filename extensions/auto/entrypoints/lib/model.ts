/**
 * The domain model. The background owns the only live copy; views receive it
 * as a projection and change it only through intents.
 */

/** A column of an input file: its header as written in the CSV, and the camelCase key rows use for it. */
export interface InputFileColumn {
  header: string;
  key: string;
}

/**
 * A CSV file an automation reads when it runs, described by the example the user chose while editing.
 * The code reads it with its read function, and each run asks for the current file of that shape.
 */
export interface InputFile {
  /** The function the code calls to read the file, such as `readOrdersInputFile`, which also identifies the file. */
  functionName: string;
  /** The example's file name, which a run shows when it asks for the current file. */
  fileName: string;
  columns: InputFileColumn[];
}

export interface Automation {
  id: string;
  title: string;
  /** The body of a Playwright test, run with `page`, `context` and `expect` in scope. */
  code: string;
  /** Absent on automations saved before input files existed. */
  inputFiles?: InputFile[];
  /** The lines a run pauses before; absent when there are none. */
  breakpoints?: number[];
  folderId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  title: string;
  collapsed: boolean;
  createdAt: number;
}

/** The latest edit from a view that the draft's code includes, so that view knows when its typing has landed. */
export interface ViewEdit {
  clientId: string;
  seq: number;
}

export interface CodeDiagnostic {
  line: number;
  message: string;
}

/** Whether the draft records the user's clicks on the current tab or is only edited as code. */
export type DraftMode = 'code' | 'record';

export const DRAFT_MODES: readonly DraftMode[] = ['code', 'record'];

export interface Draft {
  /** Set when the draft edits a saved automation rather than creating one. */
  automationId?: string;
  title: string;
  mode: DraftMode;
  /** The test body being edited, as in `Automation.code`. */
  code: string;
  viewEdit?: ViewEdit;
  /** Lines of the test body that cannot run. */
  diagnostics: CodeDiagnostic[];
  /** The CSV files the code reads, saved with it. */
  inputFiles: InputFile[];
  /** The lines a run pauses before, in order, saved with the code. */
  breakpoints: number[];
  /**
   * The line recording continues from: recorded actions fill it when it is blank and go after it otherwise.
   * Undefined means the end of the code.
   */
  recordAt?: number;
  folderId?: string;
  /** The window whose current tab the draft records. */
  windowId: number;
}

export type RecorderStatus =
  | 'idle'
  | 'starting'
  | 'recording'
  | 'unavailable'
  | 'error';

export interface RecorderState {
  status: RecorderStatus;
  /** Bumped whenever the recorder needs a fresh connection from the view. */
  connectToken: number;
  message?: string;
  tabId?: number;
  tabTitle?: string;
  tabUrl?: string;
}

export type RunStatus = 'running' | 'passed' | 'failed';

/** A running automation waiting for the user to choose the current file of one of its input files. */
export interface RunInputRequest {
  requestId: string;
  /** The input file's read function, as in `InputFile.functionName`. */
  functionName: string;
  /** The example's file name, so the user knows which file to choose. */
  fileName: string;
  /** Why the file chosen last could not be read. */
  error?: string;
}

/** A variable in scope where a run paused, with its value written as code, such as `'Ann'` or `{ name: 'Ann' }`. */
export interface RunVariable {
  name: string;
  value: string;
}

/** A run waiting before the statement on its line for the user to continue, step or stop it. */
export interface RunPause {
  variables: RunVariable[];
}

export interface RunState {
  status: RunStatus;
  message?: string;
  input?: RunInputRequest;
  /** The line of the automation's code running now, or the line a failed run stopped at. */
  line?: number;
  /** Set while the run waits before `line`. */
  paused?: RunPause;
  /** The user asked to pause, and the run will before its next statement that can. */
  pausing?: boolean;
  finishedAt?: number;
}

/** What a deletion removed, with where it was so undoing puts it back in place. */
export type DeletedItem =
  | { kind: 'automation'; automation: Automation; index: number }
  | {
    kind: 'folder';
    folder: Folder;
    index: number;
    /** The automations the deletion moved out of the folder. */
    automationIds: string[];
    /** Whether the deletion took the folder off the draft. */
    draftFolder: boolean;
  };

/**
 * The latest deletion, which the window that made it may undo until it expires.
 * A newer deletion replaces it, so an undo never outlives the message offering it.
 */
export interface UndoOffer {
  id: string;
  windowId: number;
  durationMs: number;
  expiresAt: number;
  deleted: DeletedItem;
}

export type UndoTiming = Omit<UndoOffer, 'deleted'>;

export interface AutoModel {
  automations: Automation[];
  folders: Folder[];
  draft?: Draft;
  recorder: RecorderState;
  runs: Record<string, RunState>;
  undo?: UndoOffer;
}

export interface AutoProjection extends AutoModel {
  revision: number;
}

/** Whether the draft is a saved automation that is running, which the user can watch but not change until it ends. */
export function isDraftRunning(model: Pick<AutoModel, 'draft' | 'runs'>): boolean {
  const id = model.draft?.automationId;
  return id !== undefined && model.runs[id]?.status === 'running';
}

export const DEFAULT_TITLE = 'Untitled automation';
export const DEFAULT_FOLDER_TITLE = 'New folder';

export const NEW_AUTOMATION_CODE = '';

/** The model before storage has loaded: no automations, folders, draft or runs, and an idle recorder. */
export function emptyModel(): AutoModel {
  return {
    automations: [],
    folders: [],
    recorder: { status: 'idle', connectToken: 0 },
    runs: {},
  };
}
