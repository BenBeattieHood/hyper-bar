import { crx, type CrxApplication, type Page } from 'playwright-crx';
import { expect } from 'playwright-crx/test';
import { runBody, type RunDebugger } from './script';
import { unwrapTestBody, wrapTestBody } from './testSource';

/** A message the Playwright CRX recorder posts to the window it believes it is talking to. */
export interface RecorderWindowMessage {
  type: 'recorder';
  method: string;
  sources?: Array<{ id?: string; text?: string }>;
}

/** Whether `value` is a message Playwright's recorder posts to its window. */
export function isRecorderWindowMessage(value: unknown): value is RecorderWindowMessage {
  return typeof value === 'object' && value !== null &&
    (value as { type?: unknown }).type === 'recorder' &&
    typeof (value as { method?: unknown }).method === 'string';
}

export interface RecordingHooks {
  /** The recorder is waiting for its window, so the view should open a recorder port. */
  requestConnection(): void;
  /** The recorder produced a new test body. It starts from an empty one each session and never sees the user's code. */
  onSource(body: string): void;
  /** Recording ended without being asked to, for example because the sidebar closed. */
  onEnded(reason: string): void;
}

const RECORDER_LANGUAGE = 'playwright-test';
const CONNECT_TIMEOUT_MS = 2500;
const CONNECT_ATTEMPTS = 4;
const OVERLAY_TIMEOUT_MS = 5000;
const OVERLAY_POLL_MS = 50;

/** Resolves after `ms` milliseconds. */
function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** The message of a thrown value, for showing to the user. */
export function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Playwright appends a call log and ANSI colours meant for a terminal.
  return message
    // eslint-disable-next-line no-control-regex
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\nCall log:')[0]!
    .trim();
}

interface Session {
  tabId: number;
  hooks: RecordingHooks;
  stopping: boolean;
  /** The recorder only reports this session's window closing once it has connected. */
  connected: boolean;
  /** Whether the recorder has echoed the empty test it was loaded with; anything it sent before is from an earlier session. */
  synced: boolean;
}

/**
 * Drives the current tab with Playwright over chrome.debugger. It records one
 * tab at a time and plays one automation at a time.
 */
export class PlaywrightDriver {
  private appPromise?: Promise<CrxApplication>;
  private session?: Session;
  private runningTabId?: number;
  /** Detaches the running automation's tab, once however often it is called. */
  private releaseRun?: () => Promise<void>;

  private application(): Promise<CrxApplication> {
    this.appPromise ??= (async () => {
      const app = (await crx.get()) ?? (await crx.start());
      app.recorder.on('hide', () => this.onRecorderHidden());
      app.on('detached', (tabId) => {
        if (this.session?.tabId === tabId && !this.session.stopping) this.endSession('The recorded tab closed or was detached.');
      });
      return app;
    })().catch((error: unknown) => {
      this.appPromise = undefined;
      throw error;
    });
    return this.appPromise;
  }

  /** The tab being recorded, if any. */
  get recordingTabId(): number | undefined {
    return this.session?.tabId;
  }

  /** Attaches the recorder to `tabId`, starting from an empty test, and reports the code it records through `hooks`. */
  async startRecording(tabId: number, hooks: RecordingHooks): Promise<void> {
    if (this.runningTabId !== undefined) throw new Error('Wait for the running automation to finish.');
    await this.stopRecording();
    const app = await this.application();
    const page = await app.attach(tabId);
    const session: Session = { tabId, hooks, stopping: false, connected: false, synced: false };
    this.session = session;
    try {
      const shown = app.recorder.show({
        mode: 'recording',
        language: RECORDER_LANGUAGE,
        window: { type: 'sidepanel', url: 'sidepanel.html' },
      });
      let connected = false;
      for (let attempt = 0; attempt < CONNECT_ATTEMPTS && !connected; attempt += 1) {
        hooks.requestConnection();
        connected = await Promise.race([shown.then(() => true), delay(CONNECT_TIMEOUT_MS).then(() => false)]);
      }
      if (!connected) throw new Error('The sidebar did not connect to the recorder.');
      if (this.session !== session) return;
      session.connected = true;
      await app.recorder.load(wrapTestBody(''));
      await this.waitForRecorderInPage(page);
    } catch (error) {
      if (this.session === session) await this.stopRecording();
      throw error;
    }
  }

  /**
   * Waits until the page shows the recorder's overlay, which it adds once its script records. The page learns the mode
   * after `show` returns, so a click before then would be lost.
   */
  private async waitForRecorderInPage(page: Page): Promise<void> {
    const deadline = Date.now() + OVERLAY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const shown = await page.evaluate(() => document.querySelector('x-pw-glass') !== null).catch(() => false);
      if (shown) return;
      await delay(OVERLAY_POLL_MS);
    }
  }

  /** Ends the recording session, if any, and detaches the recorder from its tab. */
  async stopRecording(): Promise<void> {
    const session = this.session;
    if (!session) return;
    session.stopping = true;
    this.session = undefined;
    const app = await this.application().catch(() => undefined);
    if (!app) return;
    await app.recorder.hide().catch(() => undefined);
    await app.detach(session.tabId).catch(() => undefined);
  }

  /**
   * Runs an automation's test body on a tab with `page`, `context` and `expect` in scope besides `scope`, then hands
   * the tab back to the user. A failure rejects with a `ScriptError` naming the line that was running.
   */
  async run(tabId: number, body: string, scope: Record<string, unknown>, debug?: RunDebugger): Promise<void> {
    if (this.session) throw new Error('Finish editing before running an automation.');
    if (this.runningTabId !== undefined) throw new Error('Another automation is already running.');
    this.runningTabId = tabId;
    try {
      const app = await this.application();
      const page = await app.attach(tabId);
      let released: Promise<void> | undefined;
      // A second detach while the first is under way never settles, so stopping and finishing share one.
      this.releaseRun = () => (released ??= app.detach(tabId).catch(() => undefined));
      try {
        await runBody(body, { ...scope, page, context: app.context(), expect }, debug);
      } finally {
        await this.releaseRun();
      }
    } finally {
      this.runningTabId = undefined;
      this.releaseRun = undefined;
    }
  }

  /** Lets go of the running automation's tab, so that the Playwright action it is waiting on fails at once. */
  async abortRun(): Promise<void> {
    await this.releaseRun?.();
  }

  /** Whether an automation is playing. */
  get isRunning(): boolean {
    return this.runningTabId !== undefined;
  }

  /** Passes the recorder's new code to the session's `onSource` hook, once the recorder holds this session's empty test. */
  receiveRecorderMessage(message: RecorderWindowMessage): void {
    const session = this.session;
    if (!session || session.stopping || message.method !== 'setSources') return;
    const source = message.sources?.find((candidate) => candidate.id === RECORDER_LANGUAGE);
    if (typeof source?.text !== 'string') return;
    const test = unwrapTestBody(source.text);
    if (!test) return;
    if (!session.synced) {
      session.synced = test.body.trim() === '';
      return;
    }
    session.hooks.onSource(test.body);
  }

  private onRecorderHidden() {
    const session = this.session;
    if (session?.connected && !session.stopping) this.endSession('Recording stopped because the sidebar closed.');
  }

  private endSession(reason: string) {
    const session = this.session;
    if (!session) return;
    void this.stopRecording();
    session.hooks.onEnded(reason);
  }
}
