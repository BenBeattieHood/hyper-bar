import { describe, expect, it } from 'vitest';
import type { InputFile } from '../../entrypoints/lib/model';
import {
  deleteSteps,
  insertStep,
  moveSteps,
  parseFlow,
  recordSlot,
  setField,
  slotRecordLine,
  stepTemplates,
  wrapSteps,
  type Flow,
  type TextPart,
} from '../../entrypoints/lib/flow';
import { renameVariable, switchStep } from '../../entrypoints/lib/flowVariables';

const TODOS: InputFile = { functionName: 'readTodosInputFile', fileName: 'todos.csv', columns: [{ header: 'Title', key: 'title' }] };

function flowOf(code: string): Flow {
  const result = parseFlow(code, { inputFiles: [TODOS] });
  if (!result.ok) throw new Error(result.message);
  return result.flow;
}

const SAMPLE = [
  'const todos = await readTodosInputFile();',
  '// Add each todo',
  'for (const { title } of todos.rows) {',
  `  await page.getByLabel('New todo').fill(title);`,
  `  await page.getByRole('button', { name: 'Add todo' }).click();`,
  '}',
  `if (await page.getByText('Done').isVisible()) {`,
  `  await expect(page.locator('#count')).not.toHaveText("0 todos");`,
  '}',
  `await writeOutputFile('added', todos.rows);`,
].join('\n');

describe('parseFlow', () => {
  it('makes a step of each statement and comment line, with loops and ifs holding theirs', () => {
    const flow = flowOf(SAMPLE);
    expect(flow.root.steps.map((step) => [step.kind, step.title, step.detail])).toEqual([
      ['readInput', 'Read input file', 'todos.csv'],
      ['note', 'Note', undefined],
      ['loop', 'For each', undefined],
      ['branch', 'If', undefined],
      ['writeOutput', 'Write output file', 'added.csv'],
    ]);
    const loop = flow.root.steps[2]!;
    expect(loop.fields.map((field) => [field.label, field.value])).toEqual([['Item', '{ title }'], ['In', 'todos.rows']]);
    expect(loop.lists[0]!.steps.map((step) => [step.title, step.detail, step.fields.map((field) => `${field.label}=${field.value}`)])).toEqual([
      ['Fill', 'label "New todo"', ['Label=New todo', 'Text={title}']],
      ['Click', 'button "Add todo"', ['Role=button', 'Name=Add todo']],
    ]);
    const branch = flow.root.steps[3]!;
    expect(branch.lists.map((list) => [list.label, list.steps.map((step) => step.title)])).toEqual([
      ['Then', ['Expect not text']],
      ['Else', []],
    ]);
    expect(loop.startLine).toBe(3);
    expect(loop.endLine).toBe(6);
  });

  it('reports where code that does not parse fails', () => {
    expect(parseFlow('await page.click(\n')).toMatchObject({ ok: false, line: 2 });
  });
});

describe('flowchart edits', () => {
  it('writes a text field back in its own quotes, escaped', () => {
    const flow = flowOf(SAMPLE);
    const name = flow.steps.get('root/2/body/1')!.fields[1]!;
    expect(setField(flow.code, name, `Add 'it'`)).toContain(`{ name: 'Add \\'it\\'' }`);
    const expected = flow.steps.get('root/3/then/0')!.fields.at(-1)!;
    expect(setField(flow.code, expected, '1 todo')).toContain(`.not.toHaveText("1 todo");`);
    const note = flow.steps.get('root/1')!.fields[0]!;
    expect(setField(flow.code, note, 'Add\nall')).toContain('// Add all\n');
  });

  it('deletes whole lines, with everything inside a loop', () => {
    const flow = flowOf(SAMPLE);
    expect(deleteSteps(flow, ['root/2', 'root/2/body/0', 'root/1'])).toBe([
      'const todos = await readTodosInputFile();',
      `if (await page.getByText('Done').isVisible()) {`,
      `  await expect(page.locator('#count')).not.toHaveText("0 todos");`,
      '}',
      `await writeOutputFile('added', todos.rows);`,
    ].join('\n'));
  });

  it('inserts at the indent of the list, into an empty block, and into an else the if does not have yet', () => {
    const code = 'for (let i = 0; i < 3; i++) {\n}\nif (ok) {\n  a();\n}';
    const flow = flowOf(code);
    expect(insertStep(flow, { listId: 'root/0/body', index: 0 }, ['b();'])).toBe('for (let i = 0; i < 3; i++) {\n  b();\n}\nif (ok) {\n  a();\n}');
    expect(insertStep(flow, { listId: 'root/1/else', index: 0 }, ['c();'])).toBe('for (let i = 0; i < 3; i++) {\n}\nif (ok) {\n  a();\n} else {\n  c();\n}');
    expect(insertStep(flow, { listId: 'root', index: 2 }, ['for (;;) {', '}'])).toBe(`${code}\nfor (;;) {\n}`);
    expect(insertStep(flowOf(''), { listId: 'root', index: 0 }, ['a();'])).toBe('a();\n');
  });

  it('moves steps into and out of blocks, re-indenting them', () => {
    const flow = flowOf(SAMPLE);
    const out = moveSteps(flow, ['root/2/body/1'], { listId: 'root', index: 5 })!;
    expect(out.split('\n').slice(2, 5)).toEqual(['for (const { title } of todos.rows) {', `  await page.getByLabel('New todo').fill(title);`, '}']);
    expect(out.endsWith(`await writeOutputFile('added', todos.rows);\nawait page.getByRole('button', { name: 'Add todo' }).click();`)).toBe(true);

    const into = moveSteps(flow, ['root/4'], { listId: 'root/3/else', index: 0 })!;
    expect(into.split('\n').slice(-5)).toEqual([
      `if (await page.getByText('Done').isVisible()) {`,
      `  await expect(page.locator('#count')).not.toHaveText("0 todos");`,
      '} else {',
      `  await writeOutputFile('added', todos.rows);`,
      '}',
    ]);
    expect(parseFlow(into).ok).toBe(true);
    expect(deleteSteps(flowOf('a();\nb();'), ['root/1'])).toBe('a();');
  });

  it('refuses moves into a moved step and moves that change nothing', () => {
    const flow = flowOf(SAMPLE);
    expect(moveSteps(flow, ['root/2'], { listId: 'root/2/body', index: 0 })).toBeUndefined();
    expect(moveSteps(flow, ['root/1'], { listId: 'root', index: 2 })).toBeUndefined();
  });

  it('wraps adjacent steps in a loop, and only adjacent ones', () => {
    const flow = flowOf('a();\nb();\nc();');
    expect(wrapSteps(flow, ['root/0', 'root/1'], 'for (let i = 0; i < 3; i++)')).toBe('for (let i = 0; i < 3; i++) {\n  a();\n  b();\n}\nc();');
    expect(wrapSteps(flow, ['root/0', 'root/2'], 'if (true)')).toBeUndefined();
  });
});

describe('record point', () => {
  it('finds the slot recorded steps go to, and the line that puts them in a slot', () => {
    const flow = flowOf(SAMPLE);
    expect(recordSlot(flow, undefined)).toEqual({ listId: 'root', index: 5 });
    expect(recordSlot(flow, 0)).toEqual({ listId: 'root', index: 0 });
    expect(recordSlot(flow, 3)).toEqual({ listId: 'root/2/body', index: 0 });
    expect(recordSlot(flow, 4)).toEqual({ listId: 'root/2/body', index: 1 });
    expect(recordSlot(flow, 6)).toEqual({ listId: 'root', index: 3 });
    expect(slotRecordLine(flow, { listId: 'root/2/body', index: 0 })).toBe(3);
    expect(slotRecordLine(flow, { listId: 'root/2/body', index: 2 })).toBe(5);
    expect(slotRecordLine(flow, { listId: 'root', index: 0 })).toBe(0);
  });
});

describe('stepTemplates', () => {
  it('offers loops over the rows read and reads of the files not read yet', () => {
    const ids = (code: string) => stepTemplates(flowOf(code), [TODOS]).map((template) => template.id);
    expect(ids(SAMPLE)).toContain('rows:todos');
    expect(ids(SAMPLE)).not.toContain('read:readTodosInputFile');
    expect(ids('')).toContain('read:readTodosInputFile');
  });
});

describe('variables', () => {
  const SAVED = [
    `await page.getByRole('heading', { name: 'Order total' }).click();`,
    `const total = await page.getByRole('cell').innerText();`,
    'const todos = await readTodosInputFile();',
    'for (const row of todos.rows) {',
    '  const note = `${row.title} costs`;',
    `  await page.getByLabel('Note').fill(\`\${note} \${total}!\`);`,
    '}',
    `await page.getByRole('textbox', { name: 'Search' }).click();`,
  ].join('\n');

  it('offers each step the text variables set before it, a row\'s columns inside its loop, and nothing a block keeps to itself', () => {
    const flow = flowOf(SAVED);
    const names = (id: string) => flow.steps.get(id)!.variables.map((variable) => variable.name);
    expect(names('root/1')).toEqual([]);
    expect(names('root/3/body/1')).toEqual(['total', 'row.title', 'note']);
    expect(flow.steps.get('root/3/body/1')!.variables[1]!.detail).toBe('Title column of todos.csv');
    expect(names('root/4')).toEqual(['total']);
    expect(flowOf('for (const { title } of todos.rows) {}\nconst todos = 1;').steps.get('root/0')!.variables).toEqual([]);
    const destructured = flowOf('const todos = await readTodosInputFile();\nfor (const { title: name } of todos.rows) {\n  await page.getByLabel(\'A\').fill(name);\n}');
    expect(destructured.steps.get('root/1/body/0')!.variables).toEqual([{ name: 'name', detail: 'Title column of todos.csv' }]);
  });

  it('reads a save of what an element shows, and text that holds variables as parts', () => {
    const flow = flowOf(SAVED);
    const save = flow.steps.get('root/1')!;
    expect([save.kind, save.title, save.detail, save.fields.map((field) => `${field.label}:${field.kind}=${field.value}`)])
      .toEqual(['save', 'Save total', 'cell', ['Variable:name=total', 'Role:text=cell']]);
    const fill = flow.steps.get('root/3/body/1')!.fields[1]!;
    expect([fill.value, fill.parts]).toEqual(['{note} {total}!', [
      { type: 'variable', name: 'note' }, { type: 'text', text: ' ' }, { type: 'variable', name: 'total' }, { type: 'text', text: '!' },
    ]]);
  });

  it('writes parts as a string, the variable alone, or an escaped template', () => {
    const field = flowOf(`await page.getByLabel('A').fill('x');`).root.steps[0]!.fields[1]!;
    const write = (parts: TextPart[]) => setField(`await page.getByLabel('A').fill('x');`, field, parts).slice(32, -2);
    expect(write([{ type: 'text', text: "it's" }])).toBe(`'it\\'s'`);
    expect(write([{ type: 'variable', name: 'row.title' }])).toBe('row.title');
    expect(write([{ type: 'text', text: '`${a}` ' }, { type: 'variable', name: 'total' }])).toBe('`\\`\\${a}\\` ${total}`');
    expect(flowOf(`const total = '1';\nawait page.getByLabel('A').fill(${write([{ type: 'text', text: '`${a}` ' }, { type: 'variable', name: 'total' }])});`)
      .steps.get('root/1')!.fields[1]!.parts).toEqual([{ type: 'text', text: '`${a}` ' }, { type: 'variable', name: 'total' }]);
  });

  it('switches a click to saving its text, or a form field\'s value, under a name nothing uses, and back', () => {
    const flow = flowOf(SAVED);
    const heading = switchStep(flow, flow.steps.get('root/0')!, 'save', [TODOS]);
    expect(heading.ok && heading.code.split('\n')[0]).toBe(`const orderTotal = await page.getByRole('heading', { name: 'Order total' }).innerText();`);
    const search = switchStep(flow, flow.steps.get('root/4')!, 'save', [TODOS]);
    expect(search.ok && search.code.split('\n')[7]).toBe(`const search = await page.getByRole('textbox', { name: 'Search' }).inputValue();`);
    const unnamed = flowOf(`const text = 1;\nawait page.locator('p').click();`);
    const fallback = switchStep(unnamed, unnamed.steps.get('root/1')!, 'save');
    expect(fallback.ok && fallback.code).toContain(`const text2 = await page.locator('p').innerText();`);
    const back = flowOf(`const total = await page.getByRole('cell').innerText();`);
    const clicked = switchStep(back, back.root.steps[0]!, 'click');
    expect(clicked.ok && clicked.code).toBe(`await page.getByRole('cell').click();`);
  });

  it('refuses to switch a save back to a click while lines use its variable', () => {
    const flow = flowOf(SAVED);
    expect(switchStep(flow, flow.steps.get('root/1')!, 'click')).toEqual({
      ok: false,
      problem: 'total is used on line 6. Change that line first, then switch to Click.',
    });
  });

  it('renames a variable with its uses, and refuses names that clash', () => {
    const code = `const total = await page.getByRole('cell').innerText();\nconst copy = { total };\nawait page.getByLabel('A').fill(\`\${total}!\`);`;
    const at = code.indexOf('total');
    expect(renameVariable(code, at, 'sum')).toEqual({
      ok: true,
      code: `const sum = await page.getByRole('cell').innerText();\nconst copy = { total: sum };\nawait page.getByLabel('A').fill(\`\${sum}!\`);`,
    });
    expect(renameVariable(code, at, 'copy')).toEqual({ ok: false, problem: 'copy is already used here.' });
    expect(renameVariable(code, at, 'page')).toEqual({ ok: false, problem: 'Automations already have page.' });
    expect(renameVariable(code, at, '2x')).toMatchObject({ ok: false });
    const outer = `const total = '1';\nfor (const x of []) {\n  const inner = total;\n}`;
    expect(renameVariable(outer, outer.indexOf('inner'), 'total')).toEqual({ ok: false, problem: 'total is already used here.' });
    expect(renameVariable(outer, outer.indexOf('total'), 'inner')).toEqual({ ok: false, problem: 'inner is already used here.' });
  });
});
