/**
 * Comma-separated values as RFC 4180 describes them: fields may be quoted, a quoted field may hold commas, line
 * breaks and doubled quotes, and records end with CRLF, LF or CR.
 */

/** Splits CSV text into records of fields, dropping a byte order mark and blank lines. */
export function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  let fieldStarted = false;
  /** Whether the record has a quoted field, so `""` alone is an empty field rather than a blank line. */
  let recordQuoted = false;
  const source = text.startsWith('\uFEFF') ? text.slice(1) : text;

  const endField = () => {
    record.push(field);
    field = '';
    fieldStarted = false;
  };
  const endRecord = () => {
    endField();
    if (record.length > 1 || record[0] !== '' || recordQuoted) records.push(record);
    record = [];
    recordQuoted = false;
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && !fieldStarted) {
      quoted = true;
      fieldStarted = true;
      recordQuoted = true;
    } else if (char === ',') endField();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      endRecord();
    } else {
      field += char;
      fieldStarted = true;
    }
  }
  if (fieldStarted || field !== '' || record.length > 0) endRecord();
  return records;
}

/** A value an automation may write into an output file's cell. */
export type CsvValue = string | number | boolean | bigint | Date | null | undefined;

/** The text a value takes in a cell: dates as ISO timestamps, and nothing for null or undefined. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Quotes a field when it holds a comma, quote or line break, or starts or ends with a space. */
function quoteField(text: string): string {
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Writes objects as CSV: a header row of every key in the order first seen, then one record per object.
 * The byte order mark lets spreadsheet apps read the file as UTF-8.
 */
export function writeCsv(rows: readonly Readonly<Record<string, unknown>>[]): string {
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  const lines = [headers, ...rows.map((row) => headers.map((header) => cellText(row[header])))]
    .map((fields) => fields.map(quoteField).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
