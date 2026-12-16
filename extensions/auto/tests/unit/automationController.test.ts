import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutomationController, UNDO_OFFER_MS, type ControllerEnvironment } from '../../entrypoints/lib/automationController';
import { ModelStore, type ModelStorage } from '../../entrypoints/lib/modelStore';
import type { PlaywrightDriver, RecordingHooks } from '../../entrypoints/lib/playwrightDriver';
import { ScriptError, runBody, type RunDebugger } from '../../entrypoints/lib/script';

vi.mock('../../entrypoints/lib/playwrightDriver', () => ({
  errorText: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));
vi.mock('wxt/browser', () => ({ browser: {} }));

const WINDOW = 1;
const TAB = 7;
const client = { clientId: 'view', windowId: WINDOW };
const code = (...body: string[]) => body.join('\n');

const memoryStorage: ModelStorage = {
  loadLibrary: async () => undefined,
  saveLibrary: async () => undefined,
  loadDraft: async () => undefined,
  saveDraft: async () => undefined,
};

class FakeDriver {
  hooks?: RecordingHooks;
  starts = 0;
  recordingTabId?: number;
  isRunning = false;
  aborts = 0;
  /** What a run does with the scope it is given, instead of running the automation's code. */
  script?: (scope: Record<string, unknown>) => Promise<void>;
  /** Called when the run lets go of its tab, as a Playwright action in progress then fails. */
  onAbort?: () => void;

  async startRecording(tabId: number, hooks: RecordingHooks) {
    this.hooks = hooks;
    this.recordingTabId = tabId;
    this.starts += 1;
  }

  async stopRecording() {
    this.hooks = undefined;
    this.recordingTabId = undefined;
  }

  async run(_tabId: number, body: string, scope: Record<string, unknown>, debug?: RunDebugger) {
    if (this.script) await this.script(scope);
    else await runBody(body, scope, debug);
  }

  async abortRun() {
    this.aborts += 1;
    this.onAbort?.();
  }
}

/** A controller over a fresh store and a fake driver, whose window's current tab is a web page. */
function setUp(storage = memoryStorage, environment: Partial<ControllerEnvironment> = {}) {
  const store = new ModelStore(storage);
  const driver = new FakeDriver();
  let ids = 0;
  const controller = new AutomationController(store, driver as unknown as PlaywrightDriver, {
    currentTab: async () => ({ id: TAB, title: 'Todo', url: 'https://auto.test/todo' }),
    openInTab: async () => undefined,
    openBlankPage: async () => undefined,
    hasSidebar: () => true,
    newId: () => `id${++ids}`,
    now: () => 0,
    download: async () => undefined,
    ...environment,
  });
  return { store, driver, controller };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AutomationController recording', () => {
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;
  const draftCode = () => store.state.draft?.code;
  const record = (next: string) => driver.hooks?.onSource(next);
  const setCode = (next: string, seq = 1) =>
    controller.handle({ kind: 'draft.setCode', code: next, base: draftCode()!, seq }, client);

  beforeEach(async () => {
    ({ store, driver, controller } = setUp());
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await vi.runAllTimersAsync();
    expect(store.state.recorder.status).toBe('recording');
  });

  it('adds recorded actions at the end of the code, each after the last', () => {
    record(code('await a();'));
    record(code('await a();', 'await b();'));
    expect(draftCode()).toBe(code('await a();', 'await b();'));
    expect(store.state.draft?.recordAt).toBe(2);
  });

  it('adds recorded actions at the record point, inside a loop', async () => {
    await setCode(code('for (const row of rows) {', '}', 'await done();'));
    await controller.handle({ kind: 'draft.setRecordPoint', line: 1 }, client);
    record(code('await a();'));
    record(code('await a();', 'await b();'));
    expect(draftCode()).toBe(code('for (const row of rows) {', '  await a();', '  await b();', '}', 'await done();'));
  });

  it('replaces an action the recorder rewrote, such as a click that became a fill', async () => {
    await setCode(code('await typed();'));
    record(code('await page.click();'));
    record(code('await page.fill(\'milk\');'));
    expect(draftCode()).toBe(code('await typed();', 'await page.fill(\'milk\');'));
  });

  it('rebases keystrokes that were in flight when a recorded action arrived', async () => {
    await controller.handle({ kind: 'draft.setCode', code: code('await ex'), base: code(), seq: 1 }, client);
    record(code('await clicked();'));
    await controller.handle({ kind: 'draft.setCode', code: code('await exp', ''), base: code('await ex'), seq: 2 }, client);
    expect(draftCode()).toBe(code('await exp', '', 'await clicked();'));
    expect(store.state.draft?.viewEdit).toEqual({ clientId: 'view', seq: 2 });
  });

  it('applies a flowchart edit to the code the chart showed, keeping what was recorded since', async () => {
    await setCode(code(`await page.getByRole('heading', { name: 'Total' }).click();`));
    const shown = draftCode()!;
    record(code('await clicked();'));
    await controller.handle({ kind: 'draft.switchStep', base: shown, stepId: 'root/0', to: 'save' }, client);
    expect(draftCode()).toBe(code(`const total = await page.getByRole('heading', { name: 'Total' }).innerText();`, 'await clicked();'));
  });

  it('starts each recording session from empty output', async () => {
    record(code('await a();'));
    await controller.handle({ kind: 'draft.setMode', mode: 'code' }, client);
    await controller.handle({ kind: 'draft.setMode', mode: 'record' }, client);
    await vi.runAllTimersAsync();
    expect(driver.starts).toBe(2);
    record(code('await b();'));
    expect(draftCode()).toBe(code('await a();', 'await b();'));
  });

  it('detaches the recorder when the last sidebar in its window disconnects', async () => {
    let connected = true;
    ({ store, driver, controller } = setUp(memoryStorage, { hasSidebar: () => connected }));
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await vi.runAllTimersAsync();
    expect(store.state.recorder.status).toBe('recording');

    connected = false;
    controller.sidebarDisconnected(WINDOW);
    await vi.runAllTimersAsync();

    expect(driver.recordingTabId).toBeUndefined();
    expect(store.state.recorder.status).toBe('idle');
  });
});

describe('AutomationController edit modes', () => {
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;

  beforeEach(async () => {
    ({ store, driver, controller } = setUp({
      ...memoryStorage,
      loadLibrary: async () => ({ automations: [{ id: 'a1', title: 'Saved', code: '', createdAt: 0, updatedAt: 0 }], folders: [] }),
    }));
    await store.ready;
  });

  it('records a new automation at once', async () => {
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await vi.runAllTimersAsync();
    expect(store.state.draft?.mode).toBe('record');
    expect(store.state.recorder.status).toBe('recording');
    expect(driver.recordingTabId).toBe(TAB);
  });

  it('opens a saved automation in code mode without recording, even when the tab changes', async () => {
    await controller.handle({ kind: 'draft.open', windowId: WINDOW, automationId: 'a1' }, client);
    controller.tabChanged(WINDOW);
    await vi.runAllTimersAsync();
    expect(store.state.draft?.mode).toBe('code');
    expect(store.state.recorder.status).toBe('idle');
    expect(driver.starts).toBe(0);
  });

  it('stops recording when switched to code, and records again when switched back', async () => {
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await vi.runAllTimersAsync();
    const hooks = driver.hooks;
    await controller.handle({ kind: 'draft.setMode', mode: 'code' }, client);
    await vi.runAllTimersAsync();
    expect(store.state.recorder.status).toBe('idle');
    expect(driver.recordingTabId).toBeUndefined();

    // Anything the recorder sends after it was told to stop is ignored.
    hooks?.onSource(code('await clicked();'));
    expect(store.state.draft?.code).toBe('');

    await controller.handle({ kind: 'draft.setMode', mode: 'record' }, client);
    await vi.runAllTimersAsync();
    expect(store.state.recorder.status).toBe('recording');
    expect(driver.starts).toBe(2);
  });

  it('reports the first line that cannot run as the code changes, in either mode', async () => {
    await controller.handle({ kind: 'draft.open', windowId: WINDOW, automationId: 'a1' }, client);
    await controller.handle({ kind: 'draft.setCode', code: code('await page.reload();', 'await browser.close();'), base: code(), seq: 1 }, client);
    expect(store.state.draft?.diagnostics).toEqual([expect.objectContaining({ line: 2 })]);
    await controller.handle({ kind: 'draft.setMode', mode: 'record' }, client);
    expect(store.state.draft?.diagnostics).toHaveLength(1);
    await controller.handle({ kind: 'draft.setCode', code: code('await page.reload();'), base: store.state.draft!.code, seq: 2 }, client);
    expect(store.state.draft?.diagnostics).toEqual([]);
  });
});

describe('AutomationController flowchart edits', () => {
  let store: ModelStore;
  let controller: AutomationController;
  const shown = code(
    `const total = await page.getByRole('heading', { name: 'Total' }).innerText();`,
    `await page.getByLabel('Note').fill('hi');`,
  );

  beforeEach(async () => {
    ({ store, controller } = setUp());
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await controller.handle({ kind: 'draft.setCode', code: shown, base: store.state.draft!.code, seq: 1 }, client);
  });

  it('writes a field with a variable in it as a template', async () => {
    const value = [{ type: 'text' as const, text: 'Total: ' }, { type: 'variable' as const, name: 'total' }];
    await controller.handle({ kind: 'draft.setStepField', base: shown, stepId: 'root/1', field: 1, value }, client);
    expect(store.state.draft?.code).toBe(code(shown.split('\n')[0]!, 'await page.getByLabel(\'Note\').fill(`Total: ${total}`);'));
  });

  it('refuses an edit the code does not allow, or to a step that is gone, and leaves the code', async () => {
    const used = code(shown.split('\n')[0]!, `await page.getByLabel('Note').fill(total);`);
    await controller.handle({ kind: 'draft.setCode', code: used, base: shown, seq: 2 }, client);
    await expect(controller.handle({ kind: 'draft.switchStep', base: used, stepId: 'root/0', to: 'click' }, client))
      .rejects.toThrow('total is used on line 2');
    await expect(controller.handle({ kind: 'draft.deleteSteps', base: used, stepIds: ['root/5'] }, client))
      .rejects.toThrow('The flowchart changed');
    expect(store.state.draft?.code).toBe(used);
  });
});

describe('AutomationController input files', () => {
  let store: ModelStore;
  let controller: AutomationController;

  beforeEach(async () => {
    ({ store, controller } = setUp());
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
  });

  it('adds an example file read by the function the user named, and a line calling it at the top of the code', async () => {
    await controller.handle({ kind: 'draft.setCode', code: code('await page.reload();'), base: '', seq: 1 }, client);
    await controller.handle({ kind: 'draft.addInputFile', fileName: 'orders.csv', text: 'Order ID,Name\n1,Milk\n', functionName: 'readOrders' }, client);
    expect(store.state.draft?.inputFiles).toEqual([{
      functionName: 'readOrders',
      fileName: 'orders.csv',
      columns: [{ header: 'Order ID', key: 'orderId' }, { header: 'Name', key: 'name' }],
    }]);
    expect(store.state.draft?.code).toBe(code('const orders = await readOrders();', 'for (const row of orders.rows) {', '  await page.reload();', '}'));
    await controller.handle({ kind: 'draft.removeInputFile', functionName: 'readOrders' }, client);
    expect(store.state.draft?.inputFiles).toEqual([]);
  });

  it('refuses a file without a header row, or a function name that cannot be called', async () => {
    await expect(controller.handle({ kind: 'draft.addInputFile', fileName: 'empty.csv', text: '', functionName: 'readEmpty' }, client))
      .rejects.toThrow('no header row');
    await expect(controller.handle({ kind: 'draft.addInputFile', fileName: 'a.csv', text: 'Name\n', functionName: 'read orders' }, client))
      .rejects.toThrow('Use only letters');
    expect(store.state.draft?.inputFiles).toEqual([]);
  });
});

describe('AutomationController runs', () => {
  const orders = { functionName: 'readOrdersInputFile', fileName: 'orders.csv', columns: [{ header: 'Name', key: 'name' }] };
  const downloads: Array<[string, string]> = [];
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;
  const run = () => store.state.runs.a1;

  beforeEach(async () => {
    downloads.length = 0;
    ({ store, driver, controller } = setUp({
      ...memoryStorage,
      loadLibrary: async () => ({
        automations: [{ id: 'a1', title: 'Orders', code: '', inputFiles: [orders], createdAt: 0, updatedAt: 0 }],
        folders: [],
      }),
    }, { download: async (fileName, text) => void downloads.push([fileName, text]) }));
    await store.ready;
  });

  it('asks for each input file once and writes output files to downloads', async () => {
    driver.script = async (scope) => {
      const read = scope.readOrdersInputFile as () => Promise<{ rows: Array<{ name: string }> }>;
      const { rows } = await read();
      await read();
      await (scope.writeOutputFile as (name: string, rows: unknown[]) => Promise<void>)('done', rows.map(({ name }) => ({ name, ok: true })));
    };
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    const requestId = run()?.input?.requestId;
    expect(run()?.input).toEqual({ requestId, functionName: 'readOrdersInputFile', fileName: 'orders.csv' });

    await controller.handle({ kind: 'run.provideInput', automationId: 'a1', requestId: requestId!, text: 'Total\n3\n' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(run()?.input).toMatchObject({ error: 'The file has no "Name" column, which orders.csv has.' });

    await controller.handle({ kind: 'run.provideInput', automationId: 'a1', requestId: run()!.input!.requestId, text: 'Name\nMilk\n' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(run()?.status).toBe('passed');
    expect(downloads).toEqual([['done.csv', '\uFEFFname,ok\r\nMilk,true\r\n']]);
  });

  it('clears the run when the user stops it while it waits for a file', async () => {
    driver.script = async (scope) => void await (scope.readOrdersInputFile as () => Promise<unknown>)();
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(run()?.input).toBeDefined();
    await controller.handle({ kind: 'run.stop', automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(run()).toBeUndefined();
  });

  it('stops a run in the middle of a Playwright action by letting go of its tab', async () => {
    driver.script = () => new Promise((_resolve, reject) => {
      driver.onAbort = () => reject(new Error('Target page, context or browser has been closed'));
    });
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    await controller.handle({ kind: 'run.stop', automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(driver.aborts).toBe(1);
    expect(run()).toBeUndefined();
    // A second click on stop, landing as the run ends, finds nothing to stop.
    await controller.handle({ kind: 'run.stop', automationId: 'a1' }, client);
  });

  it('names the line a run failed on', async () => {
    driver.script = async () => {
      throw new ScriptError('Timeout 5000ms exceeded.', 3);
    };
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(run()).toMatchObject({ status: 'failed', message: 'Line 3: Timeout 5000ms exceeded.', line: 3 });
  });
});

describe('AutomationController debugging runs', () => {
  const script = code(
    'const names = ["Ann", "Cy"];',
    'for (const name of names) {',
    '  await fill(name);',
    '}',
    'await done();',
  );
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;
  let filled: string[];
  let finish: () => void;
  const run = () => store.state.runs.a1;
  const act = (intent: Parameters<AutomationController['handle']>[0]) => controller.handle(intent, client);
  const settle = () => vi.advanceTimersByTimeAsync(0);

  /** Runs the code with a breakpoint on each of `breakpoints`; `done()` waits until the test calls `finish`. */
  async function start(breakpoints: number[] = [], body = script) {
    ({ store, driver, controller } = setUp({
      ...memoryStorage,
      loadLibrary: async () => ({
        automations: [{ id: 'a1', title: 'Names', code: body, breakpoints, createdAt: 0, updatedAt: 0 }],
        folders: [],
      }),
    }));
    filled = [];
    const fill = async (name: string) => void filled.push(name);
    const done = () => new Promise<void>((resolve) => (finish = resolve));
    const realRun = driver.run.bind(driver);
    driver.run = (tabId, body, scope, debug) => realRun(tabId, body, { ...scope, fill, done }, debug);
    await store.ready;
    await act({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' });
    await settle();
  }

  it('pauses at a breakpoint with the variables in scope, runs on with a value the user set, and steps', async () => {
    await start([3]);
    expect(run()).toEqual({
      status: 'running',
      line: 3,
      paused: { variables: [{ name: 'names', value: "['Ann', 'Cy']" }, { name: 'name', value: "'Ann'" }] },
    });
    await act({ kind: 'run.setVariable', automationId: 'a1', name: 'name', value: "'Bea'" });
    expect(run()?.paused?.variables[1]).toEqual({ name: 'name', value: "'Bea'" });
    await expect(act({ kind: 'run.setVariable', automationId: 'a1', name: 'name', value: 'Bea' }))
      .rejects.toThrow("That is not a value. Put text in quotes, such as 'Bea'.");

    await act({ kind: 'run.step', automationId: 'a1' });
    await settle();
    expect(filled).toEqual(['Bea']);
    expect(run()).toMatchObject({ line: 3, paused: { variables: [{ name: 'names' }, { name: 'name', value: "'Cy'" }] } });

    await act({ kind: 'run.step', automationId: 'a1' });
    await settle();
    expect(run()).toMatchObject({ line: 5, paused: { variables: [{ name: 'names' }] } });
    await act({ kind: 'run.continue', automationId: 'a1' });
    await settle();
    expect(run()?.paused).toBeUndefined();
    finish();
    await settle();
    expect(filled).toEqual(['Bea', 'Cy']);
    expect(run()?.status).toBe('passed');
  });

  it('pauses before the next statement when the user asks, and stops a paused run', async () => {
    await start();
    await vi.advanceTimersByTimeAsync(200);
    expect(run()).toEqual({ status: 'running', line: 5 });
    await act({ kind: 'run.pause', automationId: 'a1' });
    expect(run()?.pausing).toBe(true);
    await expect(act({ kind: 'run.continue', automationId: 'a1' })).rejects.toThrow('The run is not paused.');
    await act({ kind: 'run.stop', automationId: 'a1' });
    finish();
    await settle();
    expect(run()).toBeUndefined();
  });

  it('shows pauses in callbacks running side by side one at a time, and stops them all', async () => {
    await start([2], code('await Promise.all(["Ann", "Cy"].map(async (name) => {', '  await fill(name);', '})); ', 'await done();'));
    expect(run()).toMatchObject({ line: 2, paused: { variables: [{ name: 'name', value: "'Ann'" }] } });
    await act({ kind: 'run.continue', automationId: 'a1' });
    await settle();
    expect(run()).toMatchObject({ line: 2, paused: { variables: [{ name: 'name', value: "'Cy'" }] } });
    await act({ kind: 'run.stop', automationId: 'a1' });
    await settle();
    expect(filled).toEqual(['Ann']);
    expect(run()).toBeUndefined();
    await act({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' });
    await settle();
    expect(run()).toMatchObject({ status: 'running', line: 2, paused: {} });
  });

  it('starts a run once however fast the clicks, and keeps a running automation from being deleted', async () => {
    await start([3]);
    await act({ kind: 'run.continue', automationId: 'a1' });
    await act({ kind: 'automation.run', windowId: WINDOW, automationId: 'a1' });
    await settle();
    expect(filled).toEqual(['Ann']);
    await expect(act({ kind: 'automation.delete', automationId: 'a1' })).rejects.toThrow('Stop the run before deleting this automation.');
    await act({ kind: 'run.stop', automationId: 'a1' });
    await settle();
    await act({ kind: 'automation.delete', automationId: 'a1' });
    expect(store.state.automations).toEqual([]);
  });

  it('opens a running automation read-only, whose breakpoints the run follows at once', async () => {
    await start([3]);
    await act({ kind: 'draft.open', windowId: WINDOW, automationId: 'a1' });
    await expect(act({ kind: 'draft.setCode', code: '', base: script, seq: 1 })).rejects.toThrow('Stop the run to edit this automation.');
    await expect(act({ kind: 'draft.save' })).rejects.toThrow('Stop the run to edit this automation.');

    await act({ kind: 'draft.toggleBreakpoint', line: 3 });
    await act({ kind: 'draft.toggleBreakpoint', line: 5 });
    expect(store.state.automations[0]?.breakpoints).toEqual([5]);
    await act({ kind: 'run.continue', automationId: 'a1' });
    await settle();
    expect(filled).toEqual(['Ann', 'Cy']);
    expect(run()).toMatchObject({ line: 5, paused: { variables: [{ name: 'names' }] } });

    await act({ kind: 'run.continue', automationId: 'a1' });
    finish();
    await settle();
    await act({ kind: 'draft.setCode', code: 'await done();', base: script, seq: 1 });
    expect(store.state.draft?.breakpoints).toEqual([1]);
  });
});

describe('AutomationController going to a page', () => {
  const NEW_TAB = { id: TAB, title: 'My Custom Tab', url: 'chrome://newtab/' };
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;
  let tab: { id: number; title: string; url: string };
  const opened: string[] = [];

  beforeEach(async () => {
    tab = NEW_TAB;
    opened.length = 0;
    ({ store, driver, controller } = setUp(memoryStorage, {
      currentTab: async () => tab,
      openInTab: async (_tabId, url) => void opened.push(url),
    }));
    await controller.handle({ kind: 'draft.create', windowId: WINDOW }, client);
    await vi.runAllTimersAsync();
  });

  it('says why it cannot record on the New Tab page, even one another extension replaced', () => {
    expect(store.state.recorder).toMatchObject({
      status: 'unavailable',
      message: 'Browsers do not let extensions record on the New Tab page.',
    });
  });

  it('opens a typed address, writes the step that goes there, and records on the page after it', async () => {
    await controller.handle({ kind: 'draft.goto', url: ' example.com/it\'s ' }, client);
    expect(opened).toEqual(['https://example.com/it\'s']);
    const goto = `await page.goto('https://example.com/it\\'s');`;
    expect(store.state.draft?.code).toBe(goto);

    tab = { id: TAB, title: 'Example', url: opened[0]! };
    controller.tabChanged(WINDOW);
    await vi.runAllTimersAsync();
    expect(store.state.recorder.status).toBe('recording');
    driver.hooks?.onSource(code('await clicked();'));
    expect(store.state.draft?.code).toBe(code(goto, 'await clicked();'));
  });

  it('refuses an address that is not a web page the browser lets it drive', async () => {
    await expect(controller.handle({ kind: 'draft.goto', url: 'chrome://settings' }, client))
      .rejects.toThrow('Browsers do not let extensions record on browser pages.');
    await expect(controller.handle({ kind: 'draft.goto', url: 'not an address' }, client)).rejects.toThrow('is not a web address');
    expect(opened).toEqual([]);
    expect(store.state.draft?.code).toBe('');
  });
});

describe('AutomationController runs from a page extensions cannot drive', () => {
  const automation = (id: string, body: string) => ({ id, title: id, code: body, createdAt: 0, updatedAt: 0 });
  const steps: string[] = [];
  let store: ModelStore;
  let driver: FakeDriver;
  let controller: AutomationController;

  beforeEach(async () => {
    steps.length = 0;
    ({ store, driver, controller } = setUp({
      ...memoryStorage,
      loadLibrary: async () => ({
        automations: [
          automation('goes', code('const orders = await readOrders();', `await page.goto('https://auto.test/');`, 'await page.reload();')),
          automation('stays', code('await page.reload();')),
        ],
        folders: [],
      }),
    }, {
      currentTab: async () => ({ id: TAB, url: 'chrome://newtab/' }),
      openBlankPage: async () => void steps.push('blank'),
    }));
    driver.script = async () => void steps.push('run');
    await store.ready;
  });

  it('leaves it for a blank page when the automation starts by going to a page', async () => {
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'goes' }, client);
    await vi.advanceTimersByTimeAsync(0);
    expect(steps).toEqual(['blank', 'run']);
    expect(store.state.runs.goes?.status).toBe('passed');
  });

  it('says why, and what to add, when the automation does not start by going to a page', async () => {
    await controller.handle({ kind: 'automation.run', windowId: WINDOW, automationId: 'stays' }, client);
    expect(steps).toEqual([]);
    expect(store.state.runs.stays).toMatchObject({
      status: 'failed',
      message: 'Browsers do not let extensions run on the New Tab page. Start the automation with a Go to step to run it from here.',
    });
  });
});

describe('AutomationController deletion', () => {
  let store: ModelStore;
  let controller: AutomationController;
  let ids = 0;

  beforeEach(async () => {
    ({ store, controller } = setUp({
      ...memoryStorage,
      loadLibrary: async () => ({
        automations: [{ id: 'a1', title: 'Log in', code: '', createdAt: 0, updatedAt: 0 }],
        folders: [],
      }),
    }, { newId: () => `id${++ids}`, now: () => 1000 }));
    await store.ready;
  });

  it('offers the deleting window an undo until it expires', async () => {
    await controller.handle({ kind: 'automation.delete', automationId: 'a1' }, client);
    const undo = store.state.undo;
    expect(undo).toMatchObject({ windowId: WINDOW, durationMs: UNDO_OFFER_MS, expiresAt: 1000 + UNDO_OFFER_MS });
    vi.advanceTimersByTime(UNDO_OFFER_MS);
    expect(store.state.undo).toBeUndefined();
    await expect(controller.handle({ kind: 'undo.act', undoId: undo!.id }, client)).rejects.toThrow('too late');
    expect(store.state.automations).toEqual([]);
  });

  it('restores the automation when undone in time', async () => {
    await controller.handle({ kind: 'automation.delete', automationId: 'a1' }, client);
    vi.advanceTimersByTime(UNDO_OFFER_MS - 1);
    await controller.handle({ kind: 'undo.act', undoId: store.state.undo!.id }, client);
    expect(store.state.automations.map(({ id }) => id)).toEqual(['a1']);
    expect(store.state.undo).toBeUndefined();
  });

  it('lets the deletion stand when the offer is dismissed', async () => {
    await controller.handle({ kind: 'automation.delete', automationId: 'a1' }, client);
    const undoId = store.state.undo!.id;
    await controller.handle({ kind: 'undo.dismiss', undoId }, client);
    expect(store.state.undo).toBeUndefined();
    expect(store.state.automations).toEqual([]);
    await expect(controller.handle({ kind: 'undo.act', undoId }, client)).rejects.toThrow('too late');
  });
});
