import { describe, expect, it } from 'vitest';
import { DEFAULT_TITLE, NEW_AUTOMATION_CODE, emptyModel, type AutoModel } from '../../entrypoints/lib/model';
import {
  addInputFile,
  createDraft,
  createFolder,
  deleteAutomation,
  deleteFolder,
  discardDraft,
  followBreakpoints,
  moveAutomation,
  openDraft,
  placeLineAtRecordPoint,
  saveDraft,
  setDraftCode,
  setDraftTitle,
  setRun,
  toggleBreakpoint,
  undoDeletion,
  updateRun,
} from '../../entrypoints/lib/modelChanges';
import { statementLines } from '../../entrypoints/lib/script';

const WINDOW = 7;
const undo = (id = 'u1') => ({ id, windowId: WINDOW, durationMs: 7000, expiresAt: 7000 });

function withAutomation(): AutoModel {
  return saveDraft(setDraftTitle(createDraft(emptyModel(), WINDOW), 'Log in'), 'a1', 100);
}

describe('drafts', () => {
  it('saves a new draft as an automation with a default title when blank', () => {
    const saved = saveDraft(createDraft(emptyModel(), WINDOW), 'a1', 100);
    expect(saved.draft).toBeUndefined();
    expect(saved.automations).toEqual([
      { id: 'a1', title: DEFAULT_TITLE, code: NEW_AUTOMATION_CODE, createdAt: 100, updatedAt: 100 },
    ]);
  });

  it('updates the original automation when saving an opened draft', () => {
    const opened = openDraft(withAutomation(), 'a1', WINDOW);
    const edited = setDraftCode(setDraftTitle(opened, 'Log out'), 'await page.click("x");', { viewEdit: { clientId: 'c', seq: 1 } });
    const saved = saveDraft(edited, 'ignored', 200);
    expect(saved.automations).toHaveLength(1);
    expect(saved.automations[0]).toMatchObject({ id: 'a1', title: 'Log out', code: 'await page.click("x");', createdAt: 100, updatedAt: 200 });
  });

  it('treats a recorder echo of the current code as no change', () => {
    const model = createDraft(emptyModel(), WINDOW);
    expect(setDraftCode(model, NEW_AUTOMATION_CODE)).toBe(model);
    expect(setDraftCode(model, NEW_AUTOMATION_CODE, { diagnostics: [{ line: 2, message: 'bad' }] })).not.toBe(model);
  });
});

describe('input files', () => {
  const file = (name: string, functionName = `read${name}InputFile`) => ({ functionName, fileName: `${name.toLowerCase()}.csv`, columns: [{ header: 'Name', key: 'name' }] });

  it('reads a new file after the read lines at the top, in a variable the code does not use yet, and loops over its rows around the rest', () => {
    let model = setDraftCode(createDraft(emptyModel(), WINDOW), 'const orders = 1;\n\nawait page.reload();\n');
    model = addInputFile(model, file('Orders'));
    model = addInputFile(model, file('Items', 'loadItems'));
    expect(model.draft?.code).toBe([
      'const orders2 = await readOrdersInputFile();',
      'const loadItemsFile = await loadItems();',
      'for (const row2 of loadItemsFile.rows) {',
      '  for (const row of orders2.rows) {',
      '    const orders = 1;',
      '',
      '    await page.reload();',
      '  }',
      '}',
      '',
    ].join('\n'));
    // Recording continues at the end of the new loop.
    expect(model.draft?.recordAt).toBe(8);
  });

  it('records into the loop over the rows of a file added to an empty draft', () => {
    const model = addInputFile(createDraft(emptyModel(), WINDOW), file('Orders'));
    expect(model.draft?.code).toBe('const orders = await readOrdersInputFile();\nfor (const row of orders.rows) {\n}');
    expect(placeLineAtRecordPoint(model, `await page.click('a');`).draft?.code)
      .toBe(`const orders = await readOrdersInputFile();\nfor (const row of orders.rows) {\n  await page.click('a');\n}`);
  });

  it('replaces a file with the same read function without reading it twice, and saves the files with the automation', () => {
    const model = addInputFile(addInputFile(createDraft(emptyModel(), WINDOW), file('Orders')), { ...file('Orders'), fileName: 'new.csv' });
    expect(model.draft?.inputFiles.map(({ fileName }) => fileName)).toEqual(['new.csv']);
    expect(model.draft?.code).toBe('const orders = await readOrdersInputFile();\nfor (const row of orders.rows) {\n}');
    const saved = saveDraft(model, 'a1', 100);
    expect(saved.automations[0]?.inputFiles).toEqual(model.draft?.inputFiles);
    expect(openDraft(saved, 'a1', WINDOW).draft?.inputFiles).toEqual(model.draft?.inputFiles);
  });
});

describe('breakpoints', () => {
  const body = [
    'await page.goto(url);',
    '',
    'await page.fill(',
    "  'Ann',",
    ');',
    'function plain() {',
    '  return 1;',
    '}',
  ].join('\n');
  const statements = statementLines(body);
  const draftOf = (code: string) => setDraftCode(createDraft(emptyModel(), WINDOW), code);
  const toggle = (model: AutoModel, line: number) => toggleBreakpoint(model, line, statementLines(model.draft!.code));

  it('sets a breakpoint on the statement clicked, or the next one, and clears it only from its statement', () => {
    const model = toggleBreakpoint(draftOf(body), 4, statements);
    expect(model.draft?.breakpoints).toEqual([3]);
    // A click on the blank line before it offers a breakpoint the next statement has already.
    expect(toggleBreakpoint(model, 2, statements)).toBe(model);
    expect(toggleBreakpoint(model, 5, statements).draft?.breakpoints).toEqual([]);
    expect(() => toggleBreakpoint(model, 7, statements)).toThrow('A run can only pause in async code.');
    expect(toggleBreakpoint(model, 9, undefined).draft?.breakpoints).toEqual([3, 9]);
    expect(saveDraft(model, 'a1', 100).automations[0]?.breakpoints).toEqual([3]);
  });

  it('keeps breakpoints set on a saved automation, even when the draft is not saved', () => {
    const saved = saveDraft(draftOf(body), 'a1', 100);
    const model = toggleBreakpoint(openDraft(saved, 'a1', WINDOW), 1, statements);
    expect(model.automations[0]?.breakpoints).toEqual([1]);
    // Code edited and dropped keeps the breakpoints set meanwhile, on the saved code's lines.
    const edited = toggle(followBreakpoints(setDraftCode(model, `await page.reload();\n${body}`), body), 4);
    expect(edited.draft?.breakpoints).toEqual([2, 4]);
    expect(edited.automations[0]?.breakpoints).toEqual([1]);
    expect(discardDraft(edited).automations[0]?.breakpoints).toEqual([1, 3]);
  });

  it('moves breakpoints with their lines when lines are added, deleted, wrapped or moved', () => {
    const before = 'a();\nb();\nc();\nd();';
    const model = toggle(toggle(draftOf(before), 2), 4);
    const follow = (after: string) => followBreakpoints(setDraftCode(model, after), before).draft?.breakpoints;
    expect(follow('x();\na();\nb();\nc();\nd();')).toEqual([3, 5]);
    expect(follow('a();\nc();\nd();')).toEqual([3]);
    expect(follow('a();\nif (x) {\n  b();\n  c();\n  d();\n}')).toEqual([3, 5]);
    expect(follow('d();\na();\nb();\nc();')).toEqual([1, 3]);
    expect(follow('a();\nb(1);\nc();\nd();')).toEqual([2, 4]);
  });
});

describe('runs', () => {
  it('merges fields into a run, removing undefined ones, and changes nothing when nothing differs', () => {
    const model = setRun(emptyModel(), 'a1', { status: 'running', line: 3, pausing: true });
    expect(updateRun(model, 'a1', { line: 4, pausing: undefined }).runs.a1).toEqual({ status: 'running', line: 4 });
    expect(updateRun(model, 'a1', { line: 3 })).toBe(model);
    expect(updateRun(model, 'missing', { line: 1 })).toBe(model);
  });
});

describe('folders', () => {
  it('moves automations to a folder and back to the root when the folder is deleted', () => {
    const model = createFolder(withAutomation(), 'f1', 100);
    const moved = moveAutomation(model, 'a1', 'f1');
    expect(moved.automations[0]?.folderId).toBe('f1');
    const deleted = deleteFolder(moved, 'f1', undo());
    expect(deleted.folders).toEqual([]);
    expect(deleted.automations[0]?.folderId).toBeUndefined();
  });

  it('refuses to move an automation into a missing folder', () => {
    expect(() => moveAutomation(withAutomation(), 'a1', 'missing')).toThrow();
  });
});

describe('undoing a deletion', () => {
  function threeAutomations(): AutoModel {
    let model = createFolder(emptyModel(), 'f1', 100);
    for (const id of ['a1', 'a2', 'a3']) model = saveDraft(setDraftTitle(createDraft(model, WINDOW), id), id, 100);
    return moveAutomation(moveAutomation(model, 'a1', 'f1'), 'a3', 'f1');
  }
  const ids = (model: AutoModel) => model.automations.map(({ id, folderId }) => `${id}:${folderId ?? ''}`);

  it('puts a deleted automation back where it was', () => {
    const model = threeAutomations();
    const deleted = deleteAutomation(model, 'a1', undo());
    expect(ids(deleted)).toEqual(['a2:', 'a3:f1']);
    const restored = undoDeletion(deleted, 'u1');
    expect(ids(restored)).toEqual(ids(model));
    expect(restored.undo).toBeUndefined();
  });

  it('puts a deleted folder back with the automations it held, leaving ones moved since', () => {
    const model = threeAutomations();
    const deleted = deleteFolder(model, 'f1', undo());
    const restored = undoDeletion(createFolder(moveAutomation(deleted, 'a3', undefined), 'f2', 200), 'u1');
    expect(restored.folders.map(({ id }) => id)).toEqual(['f1', 'f2']);
    expect(ids(restored)).toEqual(['a2:', 'a1:f1', 'a3:f1']);
    const refiledElsewhere = undoDeletion(moveAutomation(createFolder(deleted, 'f2', 200), 'a3', 'f2'), 'u1');
    expect(ids(refiledElsewhere)).toEqual(['a2:', 'a1:f1', 'a3:f2']);
  });

  it('returns an automation to the top level when its folder is gone', () => {
    const deleted = deleteAutomation(threeAutomations(), 'a1', undo('u1'));
    const folderGone = { ...deleted, folders: [] };
    expect(ids(undoDeletion(folderGone, 'u1'))).toEqual(['a2:', 'a1:', 'a3:f1']);
  });

  it('only undoes the latest deletion', () => {
    const first = deleteAutomation(threeAutomations(), 'a1', undo('u1'));
    const second = deleteAutomation(first, 'a2', undo('u2'));
    expect(() => undoDeletion(second, 'u1')).toThrow('too late');
    expect(ids(undoDeletion(second, 'u2'))).toEqual(['a2:', 'a3:f1']);
  });
});
