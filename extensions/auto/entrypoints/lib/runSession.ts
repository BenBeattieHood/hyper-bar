/**
 * One run's debugger: it follows the line the run is on, pauses the run at breakpoints and when the user asks, and lets
 * the user read and set the variables in scope where it paused, or stop it.
 */
import type { RunState, RunVariable } from './model';
import { describeValue, evaluateValue, type PausedScope, type RunDebugger } from './script';

/** The user stopped the run. */
export class RunStopped extends Error {
  constructor() {
    super('The run was stopped.');
  }
}

/** How often the line a run is on is reported, since each report sends the model to every view. */
export const RUN_LINE_INTERVAL_MS = 100;

interface Pause {
  line: number;
  scope: PausedScope;
  resolve(): void;
  reject(error: Error): void;
}

/** The variables in scope where a run paused, with their values written as code. */
function variablesOf(scope: PausedScope): RunVariable[] {
  return scope.read().map(({ name, value }) => ({ name, value: describeValue(value) }));
}

export class RunSession implements RunDebugger {
  private stopped = false;
  private ended = false;
  private stepping = false;
  private pausing = false;
  private breakpoints: Set<number>;
  private currentLine?: number;
  private reportedLine?: number;
  private lineTimer?: ReturnType<typeof setTimeout>;
  /** Pauses waiting for the user, oldest first; the first is the one shown. Async callbacks running side by side can each pause. */
  private readonly waiting: Pause[] = [];

  /** `report` merges fields into the run's state, where an undefined field is removed. */
  constructor(breakpoints: readonly number[], private readonly report: (fields: Partial<RunState>) => void) {
    this.breakpoints = new Set(breakpoints);
  }

  /** Whether the user stopped the run, so that however it ends, it ended because of that. */
  get isStopped(): boolean {
    return this.stopped;
  }

  /** Takes the breakpoints the user set or cleared while the run goes on. */
  setBreakpoints(lines: readonly number[]): void {
    this.breakpoints = new Set(lines);
  }

  /**
   * The run reached a statement: it stops here if the user stopped it or the run ended, and pauses if it can and
   * should. A breakpoint or a step pauses only at the first statement on a line that can pause, so one line pauses once.
   */
  line(line: number, canPause: boolean, firstOnLine: boolean): boolean {
    if (this.stopped || this.ended) throw new RunStopped();
    this.currentLine = line;
    if (this.lineTimer === undefined && this.waiting.length === 0) this.reportLine();
    return canPause && (this.pausing || (firstOnLine && (this.stepping || this.breakpoints.has(line))));
  }

  /** Waits before the statement on `line` until the user continues, steps or stops the run. */
  pause(line: number, scope: PausedScope): Promise<void> {
    if (this.stopped || this.ended) return Promise.reject(new RunStopped());
    this.stepping = false;
    this.pausing = false;
    return new Promise<void>((resolve, reject) => {
      this.waiting.push({ line, scope, resolve, reject });
      if (this.waiting.length === 1) this.show(this.waiting[0]!);
    });
  }

  /** Pauses the run before its next statement that can pause. */
  requestPause(): void {
    if (this.stopped || this.waiting.length > 0 || this.pausing) return;
    this.pausing = true;
    this.report({ pausing: true });
  }

  /**
   * Runs on from where the run paused, to the next breakpoint, or when `step` is set to the next line. Another pause
   * that is waiting shows next, as if the run had stepped to it.
   */
  resume(step: boolean): void {
    const pause = this.requirePause();
    this.waiting.shift();
    const next = this.waiting[0];
    if (next) this.show(next);
    else {
      this.stepping = step;
      this.report({ paused: undefined });
    }
    pause.resolve();
  }

  /** Sets a variable where the run paused to a value written as code. */
  setVariable(name: string, source: string): void {
    const pause = this.requirePause();
    pause.scope.write(name, evaluateValue(source));
    this.report({ paused: { variables: variablesOf(pause.scope) } });
  }

  /** Stops the run before its next statement, or now if it is paused. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.rejectWaiting();
  }

  /** The run ended: no more reports follow, and a callback the run left behind stops at its next statement. */
  dispose(): void {
    this.ended = true;
    this.rejectWaiting();
  }

  private rejectWaiting() {
    this.clearLineTimer();
    for (const pause of this.waiting.splice(0)) pause.reject(new RunStopped());
  }

  private requirePause(): Pause {
    const pause = this.waiting[0];
    if (!pause) throw new Error('The run is not paused.');
    return pause;
  }

  /** Shows a pause: the run's line there and its variables. */
  private show(pause: Pause) {
    this.clearLineTimer();
    this.currentLine = pause.line;
    this.reportedLine = pause.line;
    this.report({ line: pause.line, pausing: undefined, paused: { variables: variablesOf(pause.scope) } });
  }

  /** Reports the line now, then at most once an interval while the run moves on. */
  private reportLine() {
    if (this.currentLine === this.reportedLine) return;
    this.reportedLine = this.currentLine;
    this.report({ line: this.currentLine });
    this.lineTimer = setTimeout(() => {
      this.lineTimer = undefined;
      this.reportLine();
    }, RUN_LINE_INTERVAL_MS);
  }

  private clearLineTimer() {
    clearTimeout(this.lineTimer);
    this.lineTimer = undefined;
  }
}
