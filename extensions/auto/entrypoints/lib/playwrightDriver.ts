/// <reference types="chrome" />

import { accessibleName, BrowserContext, DetachedError, elementRole, expect, Page, type CdpCommand } from './pageAutomation';
import { runBody, type RunDebugger } from './script';

/** An action emitted by the in-page recording bridge. */
interface RecordedAction {
  action: 'click' | 'fill';
  target: {
    tag: string;
    role?: string;
    name?: string;
    label?: string;
    placeholder?: string;
    testId?: string;
    id?: string;
    nameAttribute?: string;
    value?: string;
  };
}

/** Whether `value` is a well-formed action emitted by the in-page recorder. */
function isRecordedAction(value: unknown): value is RecordedAction {
  if (!value || typeof value !== 'object') return false;
  const action = value as Partial<RecordedAction>;
  return (action.action === 'click' || action.action === 'fill') && !!action.target && typeof action.target.tag === 'string';
}

/** A string as a JavaScript literal, for recorded source code. */
function codeString(value: string): string {
  // A double quote needs no escape between single quotes.
  return `'${JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
}

/** A CSS attribute value in double quotes. */
function cssString(value: string): string {
  return `"${value.replace(/["\\]/g, (character) => `\\${character}`).replace(/\n/g, '\\a ')}"`;
}

/** A readable, stable locator expression for the element the recorder observed. */
export function recordedLocator(target: RecordedAction['target']): string {
  if (target.role && target.name) return `page.getByRole(${codeString(target.role)}, { name: ${codeString(target.name)} })`;
  if (target.placeholder) return `page.getByPlaceholder(${codeString(target.placeholder)})`;
  if (target.label) return `page.getByLabel(${codeString(target.label)})`;
  if (target.testId) return `page.getByTestId(${codeString(target.testId)})`;
  if (target.nameAttribute) return `page.locator(${codeString(`${target.tag}[name=${cssString(target.nameAttribute)}]`)})`;
  // An id such as `opt:1` would not be an id selector after `#`.
  if (target.id) return `page.locator(${codeString(/^[A-Za-z_][\w-]*$/.test(target.id) ? `#${target.id}` : `[id=${cssString(target.id)}]`)})`;
  if (target.name) return `page.getByText(${codeString(target.name)})`;
  return `page.locator(${codeString(target.tag)})`;
}

/**
 * The page-side listener forwards user clicks and completed form edits through the debugger binding. It finds roles
 * and names with the same code playback does, so what it records finds the same element again.
 */
const RECORDING_SCRIPT = `(() => {
  if (window.__autoRecordingCleanup) return;
  const roleFor = ${elementRole};
  const nameFor = ${accessibleName};
  let pending;
  const send = (action, element) => {
    if (typeof window.__autoRecord !== 'function') return;
    const labels = element.labels ? Array.from(element.labels).map(label => label.innerText).filter(Boolean) : [];
    const tag = element.tagName.toLowerCase();
    window.__autoRecord(JSON.stringify({ action, target: {
      tag, role: roleFor(element) || undefined,
      name: nameFor(element).slice(0, 160) || undefined,
      label: labels[0] && labels[0].replace(/\\s+/g, ' ').trim(),
      placeholder: element.getAttribute('placeholder') || undefined,
      testId: element.getAttribute('data-testid') || undefined,
      id: element.id || undefined,
      nameAttribute: element.getAttribute('name') || undefined,
      value: action === 'fill' ? String(element.value ?? '') : undefined,
    } }));
  };
  // A fill waits for typing to pause, but goes out before anything that follows it, so steps stay in order.
  const flush = () => {
    if (!pending) return;
    const { element, timer } = pending;
    pending = undefined;
    clearTimeout(timer);
    send('fill', element);
  };
  const click = event => {
    flush();
    const element = event.target instanceof Element ? event.target.closest('button,a[href],input,textarea,select,[role],[data-testid],[aria-label]') : null;
    if (!element || element.matches('input[type="hidden"]')) return;
    // As in Playwright codegen, clicking into a text field is a step; a select records the choice it changes to.
    if (element.matches('select')) return;
    send('click', element);
  };
  const input = event => {
    const element = event.target;
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)) return;
    if (element instanceof HTMLInputElement && ['checkbox', 'radio', 'button', 'submit', 'reset', 'hidden'].includes(element.type)) return;
    if (pending && pending.element !== element) flush();
    clearTimeout(pending?.timer);
    pending = { element, timer: setTimeout(flush, 350) };
  };
  document.addEventListener('click', click, true);
  document.addEventListener('input', input, true);
  document.addEventListener('change', input, true);
  window.addEventListener('pagehide', flush, true);
  window.__autoRecordingCleanup = () => {
    flush();
    document.removeEventListener('click', click, true);
    document.removeEventListener('input', input, true);
    document.removeEventListener('change', input, true);
    window.removeEventListener('pagehide', flush, true);
    delete window.__autoRecordingCleanup;
  };
})();`;

type DebuggerListener = (source: chrome.debugger.Debuggee, method: string, params?: Record<string, unknown>) => void;
type DetachListener = (source: chrome.debugger.Debuggee, reason: string) => void;

/** Wraps Chrome's callback-based extension debugger API in a Promise. */
function chromeDebuggerCall<T>(call: (done: (value: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    call((value) => {
      const message = chrome.runtime.lastError?.message;
      if (message) reject(new Error(message));
      else resolve(value);
    });
  });
}

/** One attached tab and the commands/events it exposes. */
class DebuggerSession implements CdpCommand {
  private detached = false;
  private closing?: Promise<void>;
  onEvent?: (method: string, params: Record<string, unknown>) => void;
  onDetach?: (reason: string) => void;
  private readonly eventListener: DebuggerListener;
  private readonly detachListener: DetachListener;

  constructor(readonly tabId: number) {
    this.eventListener = (source, method, params) => { if (source.tabId === tabId) this.onEvent?.(method, params ?? {}); };
    this.detachListener = (source, reason) => {
      if (source.tabId !== tabId || this.detached) return;
      this.detached = true;
      this.removeListeners();
      this.onDetach?.(reason);
    };
  }

  /** Whether the tab is detached, by Auto or the browser, so every command fails. */
  get closed(): boolean { return this.detached; }

  private removeListeners(): void {
    chrome.debugger.onEvent.removeListener(this.eventListener);
    chrome.debugger.onDetach.removeListener(this.detachListener);
  }

  /** Attaches to the tab and enables the CDP Page and Runtime domains. */
  async attach(): Promise<void> {
    chrome.debugger.onEvent.addListener(this.eventListener);
    chrome.debugger.onDetach.addListener(this.detachListener);
    try {
      await chromeDebuggerCall<void>((done) => chrome.debugger.attach({ tabId: this.tabId }, '1.3', () => done(undefined)));
      await this.send('Page.enable');
      await this.send('Runtime.enable');
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  /** Sends a CDP command to the attached tab. */
  send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
    if (this.detached) return Promise.reject(new DetachedError());
    return chromeDebuggerCall<T>((done) => chrome.debugger.sendCommand({ tabId: this.tabId }, method, params, (result) => done(result as T)));
  }

  /** Evaluates an expression in the inspected page and returns its value. */
  async evaluate<T = unknown>(expression: string): Promise<T> {
    const response = await this.send<{
      result?: { value?: T; description?: string };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text ?? 'The page script failed.');
    }
    return response.result?.value as T;
  }

  /** Removes listeners and detaches from Chrome once. */
  close(): Promise<void> {
    this.closing ??= (async () => {
      this.removeListeners();
      if (this.detached) return;
      this.detached = true;
      await chromeDebuggerCall<void>((done) => chrome.debugger.detach({ tabId: this.tabId }, () => done(undefined))).catch(() => undefined);
    })();
    return this.closing;
  }
}

export interface RecordingHooks {
  /** The recorder produced the current test body. */
  onSource(body: string): void;
  /** Recording ended without being asked to, for example because the tab was detached. */
  onEnded(reason: string): void;
}

interface RecordingSession {
  tabId: number;
  cdp: DebuggerSession;
  hooks: RecordingHooks;
  actions: Array<{ key: string; code: string }>;
  scriptIdentifier?: string;
  stopping: boolean;
  /** Settles once recording has let go of the tab; every call to stop waits for the same one. */
  stopped?: Promise<void>;
}

/** The message of a thrown value, without terminal formatting. */
export function errorText(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).replace(/\u001b\[[0-9;]*m/g, '').trim();
}

/**
 * Drives tabs directly over Chrome's DevTools Protocol. Recording is a small
 * in-page event bridge; playback uses the Playwright-shaped API in pageAutomation.ts.
 */
export class PlaywrightDriver {
  private recording?: RecordingSession;
  private running = false;
  private readonly runSessions = new Set<DebuggerSession>();

  /** The tab being recorded, if any. */
  get recordingTabId(): number | undefined { return this.recording?.tabId; }

  /** Starts recording clicks and completed text-entry gestures in the selected tab. */
  async startRecording(tabId: number, hooks: RecordingHooks): Promise<void> {
    if (this.running) throw new Error('Wait for the running automation to finish.');
    await this.stopRecording();
    const cdp = new DebuggerSession(tabId);
    await cdp.attach();
    const session: RecordingSession = { tabId, cdp, hooks, actions: [], stopping: false };
    this.recording = session;
    cdp.onEvent = (method, params) => {
      if (method === 'Runtime.bindingCalled' && params.name === '__autoRecord' && typeof params.payload === 'string') {
        this.receiveRecordedAction(session, params.payload);
      }
    };
    cdp.onDetach = (reason) => {
      if (this.recording !== session || session.stopping) return;
      this.recording = undefined;
      hooks.onEnded(`Recording stopped because Chrome detached from the tab: ${reason}.`);
    };
    try {
      await cdp.send('Runtime.addBinding', { name: '__autoRecord' });
      const { identifier } = await cdp.send<{ identifier: string }>('Page.addScriptToEvaluateOnNewDocument', { source: RECORDING_SCRIPT });
      session.scriptIdentifier = identifier;
      await cdp.evaluate(RECORDING_SCRIPT);
    } catch (error) {
      this.recording = undefined;
      session.stopping = true;
      await cdp.close();
      throw error;
    }
  }

  /** Stops recording and releases Chrome's debugger attachment. */
  async stopRecording(): Promise<void> {
    const session = this.recording;
    if (!session) return;
    session.stopped ??= this.finishRecording(session);
    await session.stopped;
  }

  private async finishRecording(session: RecordingSession): Promise<void> {
    // Cleaning up sends any fill still waiting for typing to pause, so it is recorded before recording ends.
    await session.cdp.evaluate('window.__autoRecordingCleanup?.()').catch(() => undefined);
    session.stopping = true;
    if (this.recording === session) this.recording = undefined;
    await session.cdp.send('Runtime.removeBinding', { name: '__autoRecord' }).catch(() => undefined);
    if (session.scriptIdentifier) {
      await session.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: session.scriptIdentifier }).catch(() => undefined);
    }
    await session.cdp.close();
  }

  private receiveRecordedAction(session: RecordingSession, payload: string): void {
    if (this.recording !== session || session.stopping) return;
    let action: unknown;
    try { action = JSON.parse(payload); } catch { return; }
    if (!isRecordedAction(action)) return;
    const locator = recordedLocator(action.target);
    const key = `${action.action}:${locator}`;
    const code = action.action === 'fill'
      ? `await ${locator}.fill(${codeString(action.target.value ?? '')});`
      : `await ${locator}.click();`;
    const previous = session.actions.at(-1);
    if (action.action === 'fill' && previous?.key === key) previous.code = code;
    else session.actions.push({ key, code });
    session.hooks.onSource(session.actions.map((entry) => entry.code).join('\n'));
  }

  /** Runs the test body with `page`, `context` and `expect` in scope. */
  async run(tabId: number, body: string, scope: Record<string, unknown>, debug?: RunDebugger): Promise<void> {
    if (this.recording) throw new Error('Finish editing before running an automation.');
    if (this.running) throw new Error('Another automation is already running.');
    this.running = true;
    const sessions = this.runSessions;
    const connect = async (id: number) => {
      const cdp = new DebuggerSession(id);
      await cdp.attach();
      sessions.add(cdp);
      return cdp;
    };
    try {
      const first = await connect(tabId);
      const pageFor = (cdp: DebuggerSession, id: number, removeOnClose: boolean) => new Page(cdp, async () => {
        await cdp.close();
        sessions.delete(cdp);
        if (removeOnClose) await chromeDebuggerCall<void>((done) => chrome.tabs.remove(id, () => done(undefined))).catch(() => undefined);
      });
      const firstPage = pageFor(first, tabId, false);
      const context = new BrowserContext(firstPage, async () => {
        const tab = await chromeDebuggerCall<chrome.tabs.Tab>((done) => chrome.tabs.create({ url: 'about:blank', active: false }, (created) => done(created)));
        if (tab.id === undefined) throw new Error('Chrome could not open another tab.');
        const cdp = await connect(tab.id);
        return pageFor(cdp, tab.id, true);
      }, async () => {
        await Promise.all([...sessions].map((cdp) => cdp.close()));
        sessions.clear();
      });
      try {
        await runBody(body, { ...scope, page: firstPage, context, expect }, debug);
      } finally {
        await context.close();
      }
    } finally {
      this.running = false;
    }
  }

  /** Detaches from every tab used by the current run, causing any pending operation to fail. */
  async abortRun(): Promise<void> {
    await Promise.all([...this.runSessions].map((cdp) => cdp.close()));
    this.runSessions.clear();
  }

  /** Whether an automation run currently owns a debugger session. */
  get isRunning(): boolean { return this.running; }
}
