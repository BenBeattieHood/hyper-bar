import { describe, expect, it } from 'vitest';
import { parseCsv, writeCsv } from '../../entrypoints/lib/csv';
import {
  columnsOf,
  inputFileDeclarations,
  inputFileFromCsv,
  inputFileFunctionProblem,
  inputFileVariable,
  readInputFile,
} from '../../entrypoints/lib/inputFiles';

describe('csv', () => {
  it('parses quoted fields holding commas, quotes and line breaks, with any line ending', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\n"two\nlines",\r"",z\n\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['two\nlines', ''],
      ['', 'z'],
    ]);
  });

  it('keeps a lone quoted empty field, which is not a blank line', () => {
    expect(parseCsv('a\n""\n')).toEqual([['a'], ['']]);
  });

  it('writes a header of every key in the order first seen, quoting where needed', () => {
    const date = new Date(Date.UTC(2026, 0, 2));
    expect(writeCsv([{ name: 'a, b', count: 1 }, { name: 'say "hi"', when: date, gone: null }])).toBe(
      '\uFEFFname,count,when,gone\r\n"a, b",1,,\r\n"say ""hi""",,2026-01-02T00:00:00.000Z,\r\n',
    );
  });

  it('reads back what it writes', () => {
    const rows = [{ a: 'x\ny', b: ' padded ' }];
    expect(parseCsv(writeCsv(rows))).toEqual([['a', 'b'], ['x\ny', ' padded ']]);
  });
});

describe('input files', () => {
  it('keys columns in camelCase that destructuring accepts, keeping keys unique', () => {
    expect(columnsOf(['Order ID', 'first_name', 'EMAIL', '2nd place', 'class', '', 'Order-ID']).map((column) => column.key))
      .toEqual(['orderId', 'firstName', 'email', '_2ndPlace', 'class_', 'column6', 'orderId2']);
  });

  it('names the read function after the example file unless the user names it', () => {
    const file = inputFileFromCsv('customer orders.csv', 'Order ID,Name\n1,Ann\n');
    expect(file).toEqual({
      functionName: 'readCustomerOrdersInputFile',
      fileName: 'customer orders.csv',
      columns: [{ header: 'Order ID', key: 'orderId' }, { header: 'Name', key: 'name' }],
    });
    expect(inputFileFromCsv('orders.csv', 'Name\n', 'loadOrders').functionName).toBe('loadOrders');
  });

  it('refuses a read function name that is not an identifier, is reserved, or is already in scope', () => {
    expect(inputFileFunctionProblem('readOrders')).toBeUndefined();
    expect(inputFileFunctionProblem('')).toBe('Enter a function name.');
    expect(inputFileFunctionProblem('read orders')).toMatch(/^Use only letters/);
    expect(inputFileFunctionProblem('2read')).toMatch(/^Use only letters/);
    expect(inputFileFunctionProblem('delete')).toBe('delete is a reserved word.');
    expect(inputFileFunctionProblem('page')).toBe('Automations already have page.');
    expect(() => inputFileFromCsv('orders.csv', 'Name\n', 'writeOutputFile')).toThrow('Automations already have writeOutputFile.');
  });

  it('names the variable a read line assigns after the read function, never the function itself', () => {
    expect(inputFileVariable({ functionName: 'readCustomerOrdersInputFile' })).toBe('customerOrders');
    expect(inputFileVariable({ functionName: 'readOrders' })).toBe('orders');
    expect(inputFileVariable({ functionName: 'loadOrders' })).toBe('loadOrdersFile');
    expect(inputFileVariable({ functionName: 'readPageInputFile' })).toBe('pageFile');
    expect(inputFileVariable({ functionName: 'read2024SalesInputFile' })).toBe('input2024Sales');
    expect(inputFileVariable({ functionName: 'readInputFile' })).toBe('inputFile');
  });

  it('refuses an example without a header row', () => {
    expect(() => inputFileFromCsv('empty.csv', '\n\n')).toThrow('empty.csv has no header row.');
  });

  it('reads a run\'s file by column key, whatever the column order, leaving out columns the example lacks', () => {
    const file = inputFileFromCsv('orders.csv', 'Order ID,Name\n');
    expect(readInputFile(file, 'name,extra,order_id\nAnn,x,7\nBob\n')).toEqual({
      columns: file.columns,
      rows: [{ orderId: '7', name: 'Ann' }, { orderId: '', name: 'Bob' }],
    });
  });

  it('names the columns a run\'s file is missing', () => {
    const file = inputFileFromCsv('orders.csv', 'Order ID,Name,Total\n');
    expect(() => readInputFile(file, 'Name\nAnn\n')).toThrow('The file has no "Order ID", "Total" columns, which orders.csv has.');
  });

  it('declares a typed read function per file', () => {
    const declarations = inputFileDeclarations([inputFileFromCsv('orders.csv', 'Order ID,Name\n', 'loadOrders')]);
    expect(declarations).toContain('type LoadOrdersRow = {\n    /** Order ID */\n    readonly orderId: string;');
    expect(declarations).toContain('function loadOrders(): Promise<InputFile<LoadOrdersRow>>;');
  });
});
