/**
 * Input files: CSV files an automation reads when it runs. Editing derives a file's shape from an example; each run
 * reads the current file of that shape, and the editor declares a typed read function for it.
 */
import { parseCsv, writeCsv } from './csv';
import { camelCase, capitalised, identifier, identifierProblem, RESERVED_WORDS, SCOPE_NAMES, words } from './identifiers';
import type { InputFile, InputFileColumn } from './model';

/** The keys rows use for a CSV's headers: camelCase, unique, and usable in destructuring. */
export function columnsOf(headers: readonly string[]): InputFileColumn[] {
  const used = new Set<string>();
  return headers.map((header, index) => {
    const base = identifier(camelCase(header) ?? `column${index + 1}`);
    let key = base;
    for (let suffix = 2; used.has(key); suffix += 1) key = `${base}${suffix}`;
    used.add(key);
    return { header, key };
  });
}

/** The read function a file gets unless the user names it, such as `readOrdersInputFile` for `orders.csv`. */
export function defaultInputFileFunction(fileName: string): string {
  const stem = fileName.replace(/\.[^.]*$/, '');
  return `read${words(stem).map(capitalised).join('') || 'Input'}InputFile`;
}

/** Why a name cannot be an input file's read function, or undefined when it can. */
export function inputFileFunctionProblem(functionName: string): string | undefined {
  return identifierProblem(functionName, 'function name');
}

/**
 * The variable the inserted read line assigns, such as `orders` for `readOrdersInputFile`: the function name without a
 * leading `read` or a trailing `InputFile`, and never the function itself or a name the editor already provides.
 */
export function inputFileVariable(file: Pick<InputFile, 'functionName'>): string {
  const stem = file.functionName.replace(/^read(?=[\p{Lu}\p{N}_$])/u, '').replace(/(?<=.)InputFile$/, '');
  const name = stem[0]!.toLowerCase() + stem.slice(1);
  if (/^\p{N}/u.test(name)) return `input${stem}`;
  return RESERVED_WORDS.has(name) || SCOPE_NAMES.has(name) || name === file.functionName ? `${name}File` : name;
}

/**
 * The shape of an example CSV: its columns, and the function the code reads it with, which defaults to one named after
 * the file. Throws when it has no header row or the function name is not usable.
 */
export function inputFileFromCsv(fileName: string, text: string, functionName = defaultInputFileFunction(fileName)): InputFile {
  const [headers] = parseCsv(text);
  if (!headers || headers.every((header) => header.trim() === '')) throw new Error(`${fileName} has no header row.`);
  const problem = inputFileFunctionProblem(functionName);
  if (problem !== undefined) throw new Error(problem);
  return { functionName, fileName, columns: columnsOf(headers.map((header) => header.trim())) };
}

/** What a read function resolves with: the file's columns, and its rows keyed by column. */
export interface InputFileData {
  columns: InputFileColumn[];
  rows: Record<string, string>[];
}

/**
 * Reads a CSV a run was given against the shape of the example. Its columns are matched by key, so their order and
 * spelling may differ; columns the example lacks are left out and missing ones are an error.
 */
export function readInputFile(file: InputFile, text: string): InputFileData {
  const [headers, ...records] = parseCsv(text);
  const found = new Map(columnsOf((headers ?? []).map((header) => header.trim())).map((column, index) => [column.key, index]));
  const missing = file.columns.filter((column) => !found.has(column.key));
  if (missing.length > 0) {
    const names = missing.map((column) => `"${column.header}"`).join(', ');
    throw new Error(`The file has no ${names} column${missing.length === 1 ? '' : 's'}, which ${file.fileName} has.`);
  }
  const rows = records.map((record) => Object.fromEntries(file.columns.map((column) => [column.key, record[found.get(column.key)!] ?? ''])));
  return { columns: file.columns.map((column) => ({ ...column })), rows };
}

/** How a run reaches the user for its files. */
export interface RunFileIO {
  /** Asks for the current file of an input file, saying why the one chosen before could not be read; resolves with its text. */
  chooseFile(file: InputFile, error: string | undefined): Promise<string>;
  /** Saves a file in the Downloads folder. */
  download(fileName: string, text: string): Promise<void>;
}

/** The file name `writeOutputFile` saves under: `.csv` is added when the name has no extension. Throws when it is blank. */
export function outputFileName(fileName: unknown): string {
  if (typeof fileName !== 'string' || fileName.trim() === '') throw new Error('writeOutputFile needs a file name.');
  const name = fileName.trim();
  return /\.[^./\\]+$/.test(name) ? name : `${name}.csv`;
}

/**
 * The functions a run puts in scope for its files: a read function per input file, which asks for the file once per
 * run and asks again while the chosen file lacks columns, and `writeOutputFile`.
 */
export function runFileScope(files: readonly InputFile[], io: RunFileIO): Record<string, unknown> {
  const scope: Record<string, unknown> = {};
  for (const file of files) {
    let data: Promise<InputFileData> | undefined;
    scope[file.functionName] = () => data ??= (async () => {
      let error: string | undefined;
      for (;;) {
        const text = await io.chooseFile(file, error);
        try {
          return readInputFile(file, text);
        } catch (readError) {
          error = readError instanceof Error ? readError.message : String(readError);
        }
      }
    })();
  }
  scope.writeOutputFile = async (fileName: unknown, rows: unknown) => {
    const name = outputFileName(fileName);
    if (!Array.isArray(rows) || rows.some((row) => typeof row !== 'object' || row === null)) {
      throw new Error('writeOutputFile needs an array of objects, one per row.');
    }
    await io.download(name, writeCsv(rows as Record<string, unknown>[]));
  };
  return scope;
}

/** A comment's text, safe to put inside a JSDoc block. */
function docText(text: string): string {
  return text.replace(/\*\//g, '*\\/');
}

/** Declarations every automation can use: the input file types and `writeOutputFile`. */
export const INPUT_OUTPUT_DECLARATIONS = `
declare global {
  /** A column of an input file: its header as written in the CSV, and the key its rows use. */
  interface InputFileColumn<Key extends string = string> {
    readonly header: string;
    readonly key: Key;
  }
  /** A CSV file the user chose when the automation ran. */
  interface InputFile<Row extends Readonly<Record<string, string>>> {
    readonly columns: readonly InputFileColumn<Extract<keyof Row, string>>[];
    readonly rows: readonly Row[];
  }
  /** A value \`writeOutputFile\` can put in a cell. Dates are written as ISO timestamps, null and undefined as nothing. */
  type OutputValue = string | number | boolean | bigint | Date | null | undefined;
  /**
   * Saves rows as a CSV file in the Downloads folder: a header of every key, then a line per row.
   * \`.csv\` is added when the name has no extension.
   */
  function writeOutputFile<Row extends { readonly [Key in keyof Row]: OutputValue }>(fileName: string, rows: readonly Row[]): Promise<void>;
}
export {};
`;

/** Declares the typed read function of each input file, for the editor. */
export function inputFileDeclarations(files: readonly InputFile[]): string {
  const declarations = files.map((file) => {
    const row = `${file.functionName[0]!.toUpperCase()}${file.functionName.slice(1)}Row`;
    const fields = file.columns.map((column) => `    /** ${docText(column.header)} */\n    readonly ${column.key}: string;`).join('\n');
    return [
      `  type ${row} = {\n${fields}\n  };`,
      `  /** Asks for the current ${docText(file.fileName)} when the automation runs, and reads its rows. Columns: ${docText(file.columns.map((column) => column.header).join(', '))}. */`,
      `  function ${file.functionName}(): Promise<InputFile<${row}>>;`,
    ].join('\n');
  });
  return `declare global {\n${declarations.join('\n')}\n}\nexport {};\n`;
}
