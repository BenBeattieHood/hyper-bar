/** Names the code gives things: what makes one usable, and turning words such as a header into one. */

export const RESERVED_WORDS = new Set(`
  break case catch class const continue debugger default delete do else enum export extends false finally for function
  if import in instanceof new null return super switch this throw true try typeof var void while with yield let static
  implements interface package private protected public await async
`.split(/\s+/).filter(Boolean));

/** Names the editor gives every automation, which the automation's own names must not shadow. */
export const SCOPE_NAMES = new Set(['page', 'context', 'browser', 'expect', 'writeOutputFile']);

const IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;

/** Whether `name` is a plain identifier, such as `total` or `_row2`. */
export function isIdentifier(name: string): boolean {
  return IDENTIFIER.test(name);
}

/** The words of a header or file name, split at anything that is not a letter or digit. */
export function words(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** A word with its first letter capitalised; an all-capitals word such as `ID` becomes `Id`. */
export function capitalised(word: string): string {
  const rest = word === word.toUpperCase() ? word.slice(1).toLowerCase() : word.slice(1);
  return word[0]!.toUpperCase() + rest;
}

/** A name in camelCase, such as `orderId` for `Order ID`, or undefined when it has no letters or digits. */
export function camelCase(text: string): string | undefined {
  const pascal = words(text).map(capitalised).join('');
  return pascal === '' ? undefined : pascal[0]!.toLowerCase() + pascal.slice(1);
}

/** Makes a camelCase name a usable identifier: a leading digit gets an underscore and a reserved word a trailing one. */
export function identifier(name: string): string {
  if (/^\p{N}/u.test(name)) return `_${name}`;
  return RESERVED_WORDS.has(name) ? `${name}_` : name;
}

/** Why `name` cannot name something of the automation's, such as a variable, or undefined when it can. */
export function identifierProblem(name: string, what: string): string | undefined {
  if (name === '') return `Enter a ${what}.`;
  if (!isIdentifier(name)) return 'Use only letters, digits, _ and $, and do not start with a digit.';
  if (RESERVED_WORDS.has(name)) return `${name} is a reserved word.`;
  if (SCOPE_NAMES.has(name)) return `Automations already have ${name}.`;
  return undefined;
}
