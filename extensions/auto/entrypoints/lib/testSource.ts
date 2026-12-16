/**
 * Automations store only the body of a Playwright test. The recorder works on whole test files, so the driver wraps
 * a body in this boilerplate on the way in and unwraps the recorder's files on the way out.
 */

const INDENT = '  ';
const HEADER = `import { test, expect } from '@playwright/test';\n\ntest('test', async ({ page, context }) => {`;
const FOOTER = '});';
const OPENER = /^test\(.*=>\s*\{\s*$/;
const CLOSER = /^\}\);\s*$/;

/** A single-test file whose test runs `body`, the inverse of `unwrapTestBody`. */
export function wrapTestBody(body: string): string {
  const lines = body.split('\n').map((line) => (line.trim() === '' ? '' : INDENT + line));
  return `${HEADER}\n${body === '' ? '' : `${lines.join('\n')}\n`}${FOOTER}\n`;
}

export interface UnwrappedTest {
  body: string;
  /** The line of the file that holds the body's first line. */
  firstLine: number;
}

/** The body of a single-test file, or undefined when `source` is not one. */
export function unwrapTestBody(source: string): UnwrappedTest | undefined {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const opener = lines.findIndex((line) => OPENER.test(line));
  let closer = lines.length - 1;
  while (closer > opener && !CLOSER.test(lines[closer]!)) closer -= 1;
  if (opener < 0 || closer <= opener) return undefined;
  const body = lines.slice(opener + 1, closer).map((line) => (line.startsWith(INDENT) ? line.slice(INDENT.length) : line.trimStart()));
  return { body: body.join('\n'), firstLine: opener + 2 };
}

const BROWSER_CALL = /(?<![\w$.'"`])browser\s*\.\s*([A-Za-z_$][\w$]*)/;

/**
 * The editor offers `browser` like a Playwright test does, but a run only has `page` and `context`, so every
 * `browser` call is reported here with a pointer to the call that runs.
 */
export function browserCallError(body: string): string | undefined {
  const lines = body.split('\n');
  for (const [index, line] of lines.entries()) {
    const call = BROWSER_CALL.exec(line.replace(/\/\/.*$/, ''));
    if (call) return `Runs cannot use browser.${call[1]}(); use context.newPage() to open another page (${index + 1}:${call.index})`;
  }
  return undefined;
}
