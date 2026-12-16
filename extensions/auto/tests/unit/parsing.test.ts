import { describe, expect, it } from 'vitest';
import { parseIntent } from '../../entrypoints/lib/intents';
import { PROTOCOL_VERSION, parseClientMessage } from '../../entrypoints/lib/protocol';
import { startsWithGoto } from '../../entrypoints/lib/script';
import { isRecordableUrl, unplayableMessage, unrecordableMessage, webAddress } from '../../entrypoints/lib/tabs';

describe('parseIntent', () => {
  it('accepts well-formed intents and drops unknown fields', () => {
    expect(parseIntent({ kind: 'automation.move', automationId: 'a1', extra: true })).toEqual({ kind: 'automation.move', automationId: 'a1' });
    expect(parseIntent({ kind: 'draft.setCode', code: 'x', base: '', seq: 3 })).toEqual({ kind: 'draft.setCode', code: 'x', base: '', seq: 3 });
    expect(parseIntent({ kind: 'draft.setMode', mode: 'record' })).toEqual({ kind: 'draft.setMode', mode: 'record' });
    const field = { kind: 'draft.setStepField', base: '', stepId: 'root/0', field: 1 };
    expect(parseIntent({ ...field, value: 'hi' })).toEqual({ ...field, value: 'hi' });
    const parts = [{ type: 'text', text: 'Hi ' }, { type: 'variable', name: 'row.name' }];
    expect(parseIntent({ ...field, value: parts })).toEqual({ ...field, value: parts });
    expect(parseIntent({ kind: 'draft.deleteSteps', base: '', stepIds: ['root/0'] })).toEqual({ kind: 'draft.deleteSteps', base: '', stepIds: ['root/0'] });
  });

  it('rejects unknown kinds and wrongly typed fields', () => {
    expect(parseIntent({ kind: 'nope' })).toBeUndefined();
    expect(parseIntent({ kind: 'draft.setCode', code: 1, base: '', seq: 3 })).toBeUndefined();
    expect(parseIntent({ kind: 'draft.create' })).toBeUndefined();
    expect(parseIntent({ kind: 'draft.setMode', mode: 'play' })).toBeUndefined();
    const field = { kind: 'draft.setStepField', base: '', stepId: 'root/0', field: 1 };
    expect(parseIntent({ ...field, value: [{ type: 'variable', name: 1 }] })).toBeUndefined();
    expect(parseIntent({ ...field, value: [{ type: 'code', text: 'x' }] })).toBeUndefined();
    expect(parseIntent({ kind: 'draft.deleteSteps', base: '', stepIds: 'root/0' })).toBeUndefined();
    expect(parseIntent({ kind: 'draft.wrapSteps', base: '', stepIds: [], wrapper: 'while' })).toBeUndefined();
  });

  it('rejects kinds that only exist on every object', () => {
    for (const kind of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) expect(parseIntent({ kind })).toBeUndefined();
  });
});

describe('parseClientMessage', () => {
  it('validates hello and intent envelopes', () => {
    expect(parseClientMessage({ type: 'hello', protocolVersion: PROTOCOL_VERSION, clientId: 'c', windowId: 1 })).toBeDefined();
    expect(parseClientMessage({ type: 'intent', id: 1, intent: { kind: 'draft.save' } })).toBeDefined();
    expect(parseClientMessage({ type: 'intent', id: 1, intent: { kind: 'bad' } })).toBeUndefined();
    expect(parseClientMessage('ping')).toBeUndefined();
  });
});

describe('isRecordableUrl', () => {
  it('allows web pages but not browser or store pages', () => {
    expect(isRecordableUrl('https://example.com/')).toBe(true);
    expect(isRecordableUrl('file:///tmp/a.html')).toBe(true);
    expect(isRecordableUrl('chrome://settings')).toBe(false);
    expect(isRecordableUrl('https://chromewebstore.google.com/detail/x')).toBe(false);
    expect(isRecordableUrl('https://microsoftedge.microsoft.com/addons/detail/x')).toBe(false);
    expect(isRecordableUrl(undefined)).toBe(false);
  });
});

describe('unrecordableMessage and unplayableMessage', () => {
  it('name the page the browser keeps extensions from, counting a replaced New Tab page as the New Tab page', () => {
    expect(unrecordableMessage('chrome://newtab/')).toBe('Browsers do not let extensions record on the New Tab page.');
    expect(unrecordableMessage('edge://newtab/')).toBe('Browsers do not let extensions record on the New Tab page.');
    expect(unrecordableMessage('chrome://settings/')).toBe('Browsers do not let extensions record on browser pages.');
    expect(unrecordableMessage('chrome-extension://abc/page.html')).toBe("Browsers do not let extensions record on other extensions' pages.");
    expect(unrecordableMessage('https://chromewebstore.google.com/detail/x')).toBe('Browsers do not let extensions record on the extension store.');
    expect(unrecordableMessage('about:blank')).toBe('Open a web page in this window to record on it.');
    expect(unplayableMessage('chrome://newtab/')).toBe(
      'Browsers do not let extensions run on the New Tab page. Start the automation with a Go to step to run it from here.',
    );
  });
});

describe('webAddress', () => {
  it('reads a typed address as the web page it names', () => {
    expect(webAddress('example.com')).toBe('https://example.com/');
    expect(webAddress('  http://example.com/a b ')).toBe('http://example.com/a%20b');
    expect(webAddress('localhost:3000/todo')).toBe('http://localhost:3000/todo');
    expect(webAddress('example.com:8080')).toBe('https://example.com:8080/');
    expect(webAddress('file:///tmp/a.html')).toBe('file:///tmp/a.html');
  });

  it('refuses what is not a web page the browser lets extensions drive', () => {
    expect(() => webAddress(' ')).toThrow('Type a web address');
    expect(() => webAddress('milk')).toThrow('milk is not a web address');
    expect(() => webAddress('about:blank')).toThrow('about:blank is not a web address');
    expect(() => webAddress('javascript:alert(1)')).toThrow('is not a web address');
    expect(() => webAddress('chrome://newtab')).toThrow('the New Tab page');
    expect(() => webAddress('chromewebstore.google.com')).toThrow('the extension store');
  });
});

describe('startsWithGoto', () => {
  it('is true when going to a page is the first thing the body does with the browser', () => {
    expect(startsWithGoto(`await page.goto('https://example.com');`)).toBe(true);
    expect(startsWithGoto([
      'const rows = await readRows();',
      'async function open() { await page.reload(); }',
      `await page.goto(rows.page);`,
    ].join('\n'))).toBe(true);
    expect(startsWithGoto(`for (const row of rows) { await page.goto(row.url); await page.reload(); }`)).toBe(true);
    expect(startsWithGoto(`for (const row of rows) { await page.goto(row.url); }\nawait page.goto(done);\nawait page.reload();`)).toBe(true);
  });

  it('is false when the body uses the page first, goes to a page only inside a block that may skip it, or does not parse', () => {
    expect(startsWithGoto(`await page.reload();\nawait page.goto('https://example.com');`)).toBe(false);
    expect(startsWithGoto(`if (go) { await page.goto(url); }`)).toBe(false);
    expect(startsWithGoto(`for (const row of rows) { await page.goto(row.url); }\nawait page.reload();`)).toBe(false);
    expect(startsWithGoto(`for (const row of await page.title()) { await page.goto(row); }`)).toBe(false);
    expect(startsWithGoto(`await expect(page).toHaveTitle('x');`)).toBe(false);
    expect(startsWithGoto('')).toBe(false);
    expect(startsWithGoto(`await page.goto(`)).toBe(false);
  });
});
