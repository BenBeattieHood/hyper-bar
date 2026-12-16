import { browser } from 'wxt/browser';
import { editFlow } from './flowEdits';
import type { FlowIntent, Intent, IntentKind, IntentOf } from './intents';
import { inputFileFromCsv, runFileScope, type RunFileIO } from './inputFiles';
import {
  addInputFile,
  createDraft,
  createFolder,
  deleteAutomation,
  deleteFolder,
  discardDraft,
  followBreakpoints,
  forgetUndo,
  moveAutomation,
  moveDraft,
  openDraft,
  placeLineAtRecordPoint,
  placeRecordedCode,
  removeInputFile,
  renameFolder,
  resetRecorder,
  saveDraft,
  setDraftCode,
  setDraftMode,
  setDraftTitle,
  setRecordPoint,
  setRecorder,
  setRun,
  toggleBreakpoint,
  toggleFolder,
  undoDeletion,
  updateRun,
} from './modelChanges';
import { isDraftRunning, type AutoModel, type Draft, type UndoTiming, type ViewEdit } from './model';
import type { ModelStore } from './modelStore';
import { rebaseEdit } from './codeMerge';
import { errorText, type PlaywrightDriver } from './playwrightDriver';
import { RunSession, RunStopped } from './runSession';
import { ScriptError, statementLines, scriptDiagnostics, startsWithGoto } from './script';
import {
  currentTab,
  isRecordableUrl,
  openBlankPage,
  openInTab,
  unplayableMessage,
  unrecordableMessage,
  webAddress,
  type CurrentTab,
} from './tabs';

export interface IntentClient {
  clientId: string;
  windowId: number;
}

export interface ControllerEnvironment {
  currentTab(windowId: number): Promise<CurrentTab | undefined>;
  /** Opens a web page in the tab, as if the user typed its address. */
  openInTab(tabId: number, url: string): Promise<void>;
  /** Replaces the tab's page with `about:blank`, which a run may drive, and resolves once it has loaded. */
  openBlankPage(tabId: number): Promise<void>;
  hasSidebar(windowId: number): boolean;
  newId(): string;
  now(): number;
  /** Saves a file a run wrote in the Downloads folder. */
  download(fileName: string, text: string): Promise<void>;
}

/** A run waiting for the user to choose a file. */
interface InputRequest {
  automationId: string;
  resolve(text: string): void;
  reject(error: Error): void;
}

/** What a run failed with, naming the line that was running. */
function runErrorText(error: unknown): string {
  const message = errorText(error);
  return error instanceof ScriptError && error.line !== undefined ? `Line ${error.line}: ${message}` : message;
}

/** The line that goes to a web page, quoted as the recorder quotes strings. */
function gotoLine(url: string): string {
  return `await page.goto('${url.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}');`;
}

const PASSED_RUN_VISIBLE_MS = 2500;
/** How long a deletion can be undone, matching hyper's timed messages. */
export const UNDO_OFFER_MS = 7000;

type Handler<Kind extends IntentKind> = (intent: IntentOf<Kind>, client: IntentClient) => unknown;

/**
 * The background's controller: it turns intents into model changes, places what the Playwright recorder records at
 * the draft's record point, and runs automations.
 */
export class AutomationController {
  private recordingWork: Promise<void> = Promise.resolve();
  /** What the recorder has produced this session; each new output is compared with it to find the new actions. */
  private recorded = '';
  private readonly inputRequests = new Map<string, InputRequest>();
  private readonly runTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly runSessions = new Map<string, RunSession>();
  private undoTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly store: ModelStore,
    private readonly driver: PlaywrightDriver,
    private readonly environment: ControllerEnvironment,
  ) {}

  private readonly handlers: { [Kind in IntentKind]: Handler<Kind> } = {
    'draft.create': ({ windowId }) => {
      this.requireNoDraft();
      this.changeCode((model) => createDraft(model, windowId));
      this.reconcileRecording();
    },
    'draft.open': ({ windowId, automationId }) => {
      this.requireNoDraft();
      this.changeCode((model) => openDraft(model, automationId, windowId));
      this.reconcileRecording();
    },
    'draft.setTitle': ({ title }) => {
      this.requireEditable();
      this.store.update((model) => setDraftTitle(model, title));
    },
    'draft.setMode': ({ mode }) => {
      this.requireEditable();
      this.store.update((model) => setDraftMode(model, mode));
      this.reconcileRecording();
    },
    'draft.setCode': ({ code, base, seq }, client) => {
      this.editCode(base, code, { clientId: client.clientId, seq });
    },
    'draft.setRecordPoint': ({ line }) => {
      this.store.update((model) => setRecordPoint(model, line));
    },
    'draft.goto': async ({ url }) => {
      const draft = this.requireEditable();
      if (draft.mode !== 'record') throw new Error('Switch to Record to go to a page.');
      const address = webAddress(url);
      const tab = await this.environment.currentTab(draft.windowId);
      if (!tab) throw new Error('Open a tab in this window to go to a page.');
      await this.environment.openInTab(tab.id, address);
      // Recording follows the tab to the new page, but the recorder does not record going there.
      this.changeCode((model) => placeLineAtRecordPoint(model, gotoLine(address)));
    },
    'draft.setStepField': (intent) => this.editFlow(intent),
    'draft.switchStep': (intent) => this.editFlow(intent),
    'draft.insertStep': (intent) => this.editFlow(intent),
    'draft.deleteSteps': (intent) => this.editFlow(intent),
    'draft.moveSteps': (intent) => this.editFlow(intent),
    'draft.wrapSteps': (intent) => this.editFlow(intent),
    'draft.addInputFile': ({ fileName, text, functionName }) => {
      this.requireEditable();
      const file = inputFileFromCsv(fileName, text, functionName);
      this.changeCode((model) => addInputFile(model, file));
    },
    'draft.removeInputFile': ({ functionName }) => {
      this.requireEditable();
      this.store.update((model) => removeInputFile(model, functionName));
    },
    'draft.toggleBreakpoint': ({ line }) => {
      const draft = this.requireDraft();
      this.store.update((model) => toggleBreakpoint(model, line, statementLines(draft.code)));
      const breakpoints = this.store.state.draft?.breakpoints ?? [];
      if (draft.automationId !== undefined) this.runSessions.get(draft.automationId)?.setBreakpoints(breakpoints);
    },
    'draft.save': async () => {
      this.requireEditable();
      await this.finishDraft();
      this.store.update((model) => saveDraft(model, this.environment.newId(), this.environment.now()));
    },
    'draft.cancel': async () => {
      await this.finishDraft();
      this.store.update(discardDraft);
    },
    'recorder.retry': ({ windowId }) => {
      this.store.update((model) => moveDraft(model, windowId));
      this.reconcileRecording();
    },
    'automation.run': ({ windowId, automationId }) => {
      void this.run(automationId, windowId);
    },
    'automation.delete': ({ automationId }, client) => {
      // The run would go on with no row to show it or stop it.
      if (this.runSessions.has(automationId)) throw new Error('Stop the run before deleting this automation.');
      this.offerUndo(client, (model, undo) => deleteAutomation(model, automationId, undo));
    },
    'automation.move': ({ automationId, folderId }) => {
      this.store.update((model) => moveAutomation(model, automationId, folderId));
    },
    'run.dismiss': ({ automationId }) => {
      this.store.update((model) => setRun(model, automationId, undefined));
    },
    'run.provideInput': ({ automationId, requestId, text }) => {
      const request = this.takeInputRequest(automationId, requestId);
      this.store.update((model) => updateRun(model, automationId, { input: undefined }));
      request.resolve(text);
    },
    'run.stop': ({ automationId }) => {
      // A second click, or one as the run ends, finds nothing left to stop.
      const session = this.runSessions.get(automationId);
      if (!session) return;
      session.stop();
      for (const [requestId, request] of this.inputRequests) {
        if (request.automationId !== automationId) continue;
        this.inputRequests.delete(requestId);
        request.reject(new RunStopped());
      }
      // A Playwright action in progress, such as waiting for an element, ends when the run lets go of its tab.
      void this.driver.abortRun();
    },
    'run.pause': ({ automationId }) => {
      this.requireRunSession(automationId).requestPause();
    },
    'run.continue': ({ automationId }) => {
      this.requireRunSession(automationId).resume(false);
    },
    'run.step': ({ automationId }) => {
      this.requireRunSession(automationId).resume(true);
    },
    'run.setVariable': ({ automationId, name, value }) => {
      this.requireRunSession(automationId).setVariable(name, value);
    },
    'folder.create': () => {
      const folderId = this.environment.newId();
      this.store.update((model) => createFolder(model, folderId, this.environment.now()));
      return { folderId };
    },
    'folder.rename': ({ folderId, title }) => {
      this.store.update((model) => renameFolder(model, folderId, title));
    },
    'folder.toggle': ({ folderId }) => {
      this.store.update((model) => toggleFolder(model, folderId));
    },
    'folder.delete': ({ folderId }, client) => {
      this.offerUndo(client, (model, undo) => deleteFolder(model, folderId, undo));
    },
    'undo.act': ({ undoId }) => {
      this.store.update((model) => undoDeletion(model, undoId));
      clearTimeout(this.undoTimer);
    },
    'undo.dismiss': ({ undoId }) => {
      if (this.store.state.undo?.id !== undoId) return;
      this.store.update((model) => forgetUndo(model, undoId));
      clearTimeout(this.undoTimer);
    },
  };

  /** Runs an intent's handler once the model has loaded, resolving with what the handler returns for the view. */
  async handle(intent: Intent, client: IntentClient): Promise<unknown> {
    await this.store.ready;
    const handler = this.handlers[intent.kind] as Handler<IntentKind>;
    return await handler(intent, client);
  }

  /** A sidebar opened: an unsaved draft resumes in that window if its own window has no sidebar. */
  sidebarConnected(windowId: number): void {
    const draft = this.store.state.draft;
    if (!draft) return;
    if (draft.windowId !== windowId && this.environment.hasSidebar(draft.windowId)) return;
    this.store.update((model) => moveDraft(model, windowId));
    if (draft.mode === 'record' && this.store.state.recorder.status !== 'recording') this.reconcileRecording();
  }

  /** A sidebar closed: stop its in-page recorder when no view remains in that window. */
  sidebarDisconnected(windowId: number): void {
    void this.queueRecordingWork(async () => {
      const draft = this.store.state.draft;
      if (this.environment.hasSidebar(windowId) || draft?.windowId !== windowId || draft.mode !== 'record') return;
      await this.driver.stopRecording();
      this.store.update((model) => resetRecorder(model));
    });
  }

  /** The user moved to another tab or page, which recording follows. */
  tabChanged(windowId: number): void {
    const draft = this.store.state.draft;
    if (draft?.windowId === windowId && draft.mode === 'record') this.reconcileRecording();
  }

  /**
   * Applies a change that may change the draft's code, reports the lines of the new code that cannot run, and moves
   * the breakpoints with their lines.
   */
  private changeCode(change: (model: AutoModel) => AutoModel) {
    this.store.update((model) => {
      const next = change(model);
      const code = next.draft?.code;
      if (code === undefined || code === model.draft?.code) return next;
      const checked = setDraftCode(next, code, { diagnostics: scriptDiagnostics(code) });
      return model.draft ? followBreakpoints(checked, model.draft.code) : checked;
    });
  }

  /** Applies a view's edit, made to `base`, onto the draft's code as it is now, which recording may have moved on. */
  private editCode(base: string, edited: string, viewEdit?: ViewEdit) {
    this.requireEditable();
    this.changeCode((model) => model.draft
      ? setDraftCode(model, rebaseEdit(base, edited, model.draft.code), viewEdit && { viewEdit })
      : model);
  }

  /** Makes a flowchart edit to the code the chart showed, or rejects with why it cannot be made. */
  private editFlow(intent: FlowIntent) {
    const edit = editFlow(intent, this.requireDraft().inputFiles);
    if (!edit.ok) throw new Error(edit.problem);
    this.editCode(intent.base, edit.code);
  }

  private takeInputRequest(automationId: string, requestId: string): InputRequest {
    const request = this.inputRequests.get(requestId);
    if (request?.automationId !== automationId) throw new Error('That automation is no longer waiting for a file.');
    this.inputRequests.delete(requestId);
    return request;
  }

  private requireDraft(): Draft {
    const draft = this.store.state.draft;
    if (!draft) throw new Error('There is no automation being edited.');
    return draft;
  }

  /** The draft, which the user may change unless its automation is running. */
  private requireEditable(): Draft {
    const draft = this.requireDraft();
    if (isDraftRunning(this.store.state)) throw new Error('Stop the run to edit this automation.');
    return draft;
  }

  private requireRunSession(automationId: string): RunSession {
    const session = this.runSessions.get(automationId);
    if (!session) throw new Error('That automation is not running.');
    return session;
  }

  private requireNoDraft() {
    if (this.store.state.draft) throw new Error('Finish editing the current automation first.');
  }

  /** Makes a deletion undoable from the deleting window for a short while. */
  private offerUndo(client: IntentClient, change: (model: AutoModel, undo: UndoTiming) => AutoModel) {
    const undo: UndoTiming = {
      id: this.environment.newId(),
      windowId: client.windowId,
      durationMs: UNDO_OFFER_MS,
      expiresAt: this.environment.now() + UNDO_OFFER_MS,
    };
    this.store.update((model) => change(model, undo));
    if (this.store.state.undo?.id !== undo.id) return;
    clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => this.store.update((model) => forgetUndo(model, undo.id)), UNDO_OFFER_MS);
  }

  private async finishDraft() {
    await this.queueRecordingWork(async () => {
      await this.driver.stopRecording();
      this.store.update((model) => resetRecorder(model));
    });
  }

  private queueRecordingWork(work: () => Promise<void>): Promise<void> {
    const next = this.recordingWork.then(work);
    this.recordingWork = next.catch((error: unknown) => console.error('Auto recording failed', error));
    return next;
  }

  /** Records the draft window's current tab when the draft is in record mode, or explains why it cannot. */
  private reconcileRecording(): void {
    void this.queueRecordingWork(async () => {
      await this.store.ready;
      const draft = this.store.state.draft;
      if (draft?.mode !== 'record') {
        await this.driver.stopRecording();
        this.store.update((model) => resetRecorder(model));
        return;
      }
      if (!this.environment.hasSidebar(draft.windowId)) return;
      const tab = await this.environment.currentTab(draft.windowId);
      const { recorder } = this.store.state;
      if (tab && recorder.status === 'recording' && this.driver.recordingTabId === tab.id) {
        this.store.update((model) => setRecorder(model, { tabTitle: tab.title, tabUrl: tab.url }));
        return;
      }
      if (!tab || !isRecordableUrl(tab.url)) {
        await this.driver.stopRecording();
        this.store.update((model) => setRecorder(model, {
          status: 'unavailable',
          message: unrecordableMessage(tab?.url),
          tabId: tab?.id,
          tabTitle: tab?.title,
          tabUrl: tab?.url,
        }));
        return;
      }
      this.store.update((model) => setRecorder(model, {
        status: 'starting',
        message: undefined,
        tabId: tab.id,
        tabTitle: tab.title,
        tabUrl: tab.url,
      }));
      this.recorded = '';
      try {
        await this.driver.startRecording(tab.id, {
          onSource: (code) => this.receiveRecordedCode(code),
          onEnded: (reason) => this.store.update((model) => model.draft
            ? setRecorder(model, { status: 'idle', message: reason })
            : resetRecorder(model)),
        });
        this.store.update((model) => setRecorder(model, { status: 'recording' }));
      } catch (error) {
        this.store.update((model) => setRecorder(model, { status: 'error', message: errorText(error) }));
      }
    });
  }

  /** Places the actions the recorder added or rewrote since its previous output at the record point. */
  private receiveRecordedCode(code: string) {
    if (this.store.state.draft?.mode !== 'record') return;
    const previous = this.recorded;
    this.recorded = code;
    this.changeCode((model) => placeRecordedCode(model, previous, code));
  }

  /** Asks the user for the current file of an input file through the run's row in the library. */
  private chooseFile(automationId: string): RunFileIO['chooseFile'] {
    return (file, error) => new Promise<string>((resolve, reject) => {
      const requestId = this.environment.newId();
      this.inputRequests.set(requestId, { automationId, resolve, reject });
      this.store.update((model) => updateRun(model, automationId, {
        input: { requestId, functionName: file.functionName, fileName: file.fileName, ...(error === undefined ? {} : { error }) },
      }));
    });
  }

  private async run(automationId: string, windowId: number) {
    const automation = this.store.state.automations.find((candidate) => candidate.id === automationId);
    if (!automation || this.runSessions.has(automationId)) return;
    clearTimeout(this.runTimers.get(automationId));
    const fail = (message: string) => this.store.update((model) => setRun(model, automationId, {
      status: 'failed',
      message,
      finishedAt: this.environment.now(),
    }));
    if (this.store.state.draft) {
      fail('Finish editing before running an automation.');
      return;
    }
    // The run takes its place before it awaits anything, so a second click cannot start it twice.
    const session = new RunSession(automation.breakpoints ?? [], (fields) => {
      this.store.update((model) => updateRun(model, automationId, fields));
    });
    this.runSessions.set(automationId, session);
    const tab = await this.environment.currentTab(windowId).catch(() => undefined);
    if (!tab) {
      this.runSessions.delete(automationId);
      fail('Open a tab in this window to run an automation in it.');
      return;
    }
    // A page the browser keeps extensions from, such as the New Tab page, is left for a blank one first.
    const leavePage = !isRecordableUrl(tab.url);
    if (leavePage && !startsWithGoto(automation.code)) {
      this.runSessions.delete(automationId);
      fail(unplayableMessage(tab.url));
      return;
    }
    this.store.update((model) => setRun(model, automationId, { status: 'running' }));
    try {
      if (session.isStopped) throw new RunStopped();
      if (leavePage) await this.environment.openBlankPage(tab.id);
      if (session.isStopped) throw new RunStopped();
      await this.driver.run(tab.id, automation.code, runFileScope(automation.inputFiles ?? [], {
        chooseFile: this.chooseFile(automationId),
        download: (fileName, text) => this.environment.download(fileName, text),
      }), session);
      if (session.isStopped) throw new RunStopped();
      session.dispose();
      this.store.update((model) => setRun(model, automationId, {
        status: 'passed',
        finishedAt: this.environment.now(),
      }));
      this.runTimers.set(automationId, setTimeout(() => {
        this.runTimers.delete(automationId);
        this.store.update((model) => model.runs[automationId]?.status === 'passed'
          ? setRun(model, automationId, undefined)
          : model);
      }, PASSED_RUN_VISIBLE_MS));
    } catch (error) {
      const stopped = session.isStopped;
      session.dispose();
      if (stopped) this.store.update((model) => setRun(model, automationId, undefined));
      else {
        const line = error instanceof ScriptError ? error.line : undefined;
        this.store.update((model) => setRun(model, automationId, {
          status: 'failed',
          message: runErrorText(error),
          ...(line === undefined ? {} : { line }),
          finishedAt: this.environment.now(),
        }));
      }
    } finally {
      this.runSessions.delete(automationId);
      for (const [requestId, request] of this.inputRequests) {
        if (request.automationId === automationId) this.inputRequests.delete(requestId);
      }
    }
  }
}

/** Saves text as a file in the Downloads folder. The service worker has no object URLs, so the file is a data URL. */
async function downloadText(fileName: string, text: string): Promise<void> {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  await browser.downloads.download({
    url: `data:text/csv;charset=utf-8;base64,${btoa(binary)}`,
    filename: fileName,
    conflictAction: 'uniquify',
    saveAs: false,
  });
}

/** The controller's view of the real browser: a window's current tab and its page, fresh ids, the wall clock and downloads. */
export function browserControllerEnvironment(hasSidebar: (windowId: number) => boolean): ControllerEnvironment {
  return {
    currentTab,
    openInTab,
    openBlankPage,
    hasSidebar,
    newId: () => crypto.randomUUID(),
    now: () => Date.now(),
    download: downloadText,
  };
}
