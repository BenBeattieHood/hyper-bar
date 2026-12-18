import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlaywrightDriver, recordedLocator } from '../../entrypoints/lib/playwrightDriver';

/** Makes a minimal event target whose listeners the CDP test can trigger. */
function eventListeners() {
  const listeners = new Set<(...args: any[]) => void>();
  return {
    listeners,
    addListener(listener: (...args: any[]) => void) { listeners.add(listener); },
    removeListener(listener: (...args: any[]) => void) { listeners.delete(listener); },
  };
}

describe('recordedLocator', () => {
  it('prefers an accessible role and name when available', () => {
    expect(recordedLocator({ tag: 'input', role: 'textbox', name: 'New todo', label: 'New todo', placeholder: 'Type a todo' }))
      .toBe(`page.getByRole('textbox', { name: 'New todo' })`);
  });

  it('uses the best available semantic locator before falling back to CSS', () => {
    expect(recordedLocator({ tag: 'input', placeholder: 'Email' })).toBe(`page.getByPlaceholder('Email')`);
    expect(recordedLocator({ tag: 'input', label: 'Email' })).toBe(`page.getByLabel('Email')`);
    expect(recordedLocator({ tag: 'button', testId: 'save' })).toBe(`page.getByTestId('save')`);
    expect(recordedLocator({ tag: 'button', id: 'save' })).toBe(`page.locator('#save')`);
    expect(recordedLocator({ tag: 'button' })).toBe(`page.locator('button')`);
  });

  it('quotes ids and names that a CSS selector could not take as they are', () => {
    expect(recordedLocator({ tag: 'input', id: 'opt:1' })).toBe(`page.locator('[id="opt:1"]')`);
    expect(recordedLocator({ tag: 'input', id: '1st' })).toBe(`page.locator('[id="1st"]')`);
    const selector = (code: string) => new Function(`return ${code.slice('page.locator('.length, -1)}`)() as string;
    expect(selector(recordedLocator({ tag: 'input', nameAttribute: 'it\'s a "b\\c' }))).toBe('input[name="it\'s a \\"b\\\\c"]');
  });
});

describe('PlaywrightDriver recording', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('attaches through CDP, turns binding actions into source, and detaches cleanly', async () => {
    const onEvent = eventListeners();
    const onDetach = eventListeners();
    const sendCommand = vi.fn((_target: unknown, method: string, _params: unknown, callback: (result: unknown) => void) => {
      callback(method === 'Page.addScriptToEvaluateOnNewDocument' ? { identifier: 'script-1' } : { result: {} });
    });
    const fakeChrome = {
      runtime: { lastError: undefined },
      debugger: {
        onEvent,
        onDetach,
        attach: vi.fn((_target: unknown, _version: string, callback: () => void) => callback()),
        sendCommand,
        detach: vi.fn((_target: unknown, callback: () => void) => callback()),
      },
    };
    vi.stubGlobal('chrome', fakeChrome);

    const sources: string[] = [];
    const ended: string[] = [];
    const driver = new PlaywrightDriver();
    await driver.startRecording(42, { onSource: (source) => sources.push(source), onEnded: (reason) => ended.push(reason) });
    for (const listener of onEvent.listeners) {
      listener({ tabId: 42 }, 'Runtime.bindingCalled', {
        name: '__autoRecord',
        payload: JSON.stringify({ action: 'click', target: { tag: 'button', role: 'button', name: 'Add todo' } }),
      });
    }

    expect(sources).toEqual([`await page.getByRole('button', { name: 'Add todo' }).click();`]);
    expect(driver.recordingTabId).toBe(42);
    await driver.stopRecording();
    expect(driver.recordingTabId).toBeUndefined();
    expect(fakeChrome.debugger.attach).toHaveBeenCalledOnce();
    expect(fakeChrome.debugger.detach).toHaveBeenCalledOnce();
    expect(onEvent.listeners.size).toBe(0);
    expect(onDetach.listeners.size).toBe(0);
    expect(ended).toEqual([]);
  });
});
