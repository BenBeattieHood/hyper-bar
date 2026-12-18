/** The small Playwright-shaped API Auto runs over Chrome's DevTools Protocol. */
import { functionSource } from './script';

export interface CdpCommand {
  send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  evaluate<T = unknown>(expression: string): Promise<T>;
  /** Whether Auto has let go of the tab, so every command from now on fails. */
  readonly closed: boolean;
}

/** The tab is no longer attached, because the run was stopped or the browser detached it. */
export class DetachedError extends Error {
  constructor() {
    super('The browser detached Auto from this tab.');
    this.name = 'DetachedError';
  }
}

type Matcher = string | { source: string; flags: string };
type Filter = { hasText: Matcher } | { nth: number };
type Step = { engine: string; value: Matcher; options?: Record<string, unknown>; filters?: Filter[] };
type Query = { steps: Step[] };
/** What one locator operation found in the page: no element yet, an element that is not ready, a value, or an error. */
type Outcome = { found: boolean; value?: unknown; error?: string; waiting?: string };

const TIMEOUT = 5000;

/** Makes string or regular-expression matchers safe to send over CDP. */
function matcher(value: unknown): Matcher {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'source' in value && typeof value.source === 'string') {
    const regex = value as { source: string; flags?: unknown };
    return { source: regex.source, flags: typeof regex.flags === 'string' ? regex.flags : '' };
  }
  return String(value);
}

/** Sleeps, failing once the tab is let go so a stopped run ends at once. */
async function delay(cdp: CdpCommand, ms: number): Promise<void> {
  const end = Date.now() + ms;
  for (;;) {
    if (cdp.closed) throw new DetachedError();
    const left = end - Date.now();
    if (left <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, Math.min(left, 50)));
  }
}

/**
 * An element's ARIA role, implicit or explicit. It runs in the page, in the recorder and in playback alike, so it
 * uses nothing from outside itself.
 */
export function elementRole(element: Element): string {
  const explicit = element.getAttribute('role');
  if (explicit) return explicit.trim().split(/\s+/)[0] ?? '';
  const tag = element.tagName.toLowerCase();
  if (tag === 'input') {
    const input = element as HTMLInputElement;
    const type = input.type;
    if (type === 'button' || type === 'submit' || type === 'reset' || type === 'image') return 'button';
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'range') return 'slider';
    if (type === 'number') return 'spinbutton';
    if (type === 'search') return input.hasAttribute('list') ? 'combobox' : 'searchbox';
    if (type === 'hidden' || type === 'file' || type === 'color' || type === 'date' || type === 'datetime-local'
      || type === 'month' || type === 'time' || type === 'week' || type === 'password') return '';
    return input.hasAttribute('list') ? 'combobox' : 'textbox';
  }
  if (tag === 'select') return element.hasAttribute('multiple') || Number(element.getAttribute('size')) > 1 ? 'listbox' : 'combobox';
  if (/^h[1-6]$/.test(tag)) return 'heading';
  const roles: Record<string, string> = {
    button: 'button', textarea: 'textbox', img: 'img', nav: 'navigation', main: 'main', form: 'form', ul: 'list', ol: 'list',
    li: 'listitem', table: 'table', tr: 'row', td: 'cell', th: 'columnheader', dialog: 'dialog', option: 'option',
    article: 'article', aside: 'complementary', hr: 'separator', progress: 'progressbar', summary: 'button',
  };
  if (tag === 'a' || tag === 'area') return element.hasAttribute('href') ? 'link' : '';
  return roles[tag] ?? '';
}

/**
 * An element's accessible name, in the order browsers look for one: what labels it, then its own words, then its
 * title or placeholder. It runs in the page, so it uses nothing from outside itself.
 */
export function accessibleName(element: Element): string {
  const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = normalise(labelledBy.trim().split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
    if (text) return text;
  }
  const aria = normalise(element.getAttribute('aria-label') ?? '');
  if (aria) return aria;
  const tag = element.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const control = element as HTMLInputElement;
    const label = normalise(Array.from(control.labels ?? []).map((each) => each.innerText).join(' '));
    if (label) return label;
    if (tag === 'input' && ['button', 'submit', 'reset'].includes(control.type)) {
      const value = normalise(control.value || (control.type === 'submit' ? 'Submit' : control.type === 'reset' ? 'Reset' : ''));
      if (value) return value;
    }
    if (tag === 'input' && control.type === 'image' && control.alt) return normalise(control.alt);
  } else if (tag === 'img') {
    const alt = normalise(element.getAttribute('alt') ?? '');
    if (alt) return alt;
  } else {
    const text = normalise((element as HTMLElement).innerText ?? element.textContent ?? '');
    if (text) return text;
  }
  return normalise(element.getAttribute('title') ?? '') || normalise(element.getAttribute('placeholder') ?? '');
}

/**
 * Resolves a serialisable Playwright locator query inside the inspected page and runs one operation on what it
 * finds. It is sent to the page as source, so it uses only its parameters; `roleFor` and `nameFor` are
 * {@link elementRole} and {@link accessibleName}.
 */
function locateInPage(
  query: Query,
  operation: string,
  argument: unknown,
  roleFor: (element: Element) => string,
  nameFor: (element: Element) => string,
): Outcome {
  const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();
  // As in Playwright, a string matches case-insensitively anywhere in the text unless it must be exact.
  const matches = (text: string, expected: Matcher, exact: boolean) => {
    if (typeof expected !== 'string') {
      try { return new RegExp(expected.source, expected.flags).test(normalise(text)); } catch { return false; }
    }
    return exact ? normalise(text) === normalise(expected) : normalise(text).toLowerCase().includes(normalise(expected).toLowerCase());
  };
  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse'
      && Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
  };
  const search = (root: ParentNode, step: Step): Element[] => {
    const options = step.options ?? {};
    const exact = options.exact === true;
    if (step.engine === 'css') {
      try { return Array.from(root.querySelectorAll(String(step.value))); } catch { return []; }
    }
    const candidates = Array.from(root.querySelectorAll('*'));
    if (step.engine === 'role') {
      return candidates.filter((element) => roleFor(element) === step.value
        && (options.name === undefined || matches(nameFor(element), options.name as Matcher, exact)));
    }
    if (step.engine === 'text') {
      return candidates.filter((element) => matches(element.textContent ?? '', step.value, exact)
        && !Array.from(element.children).some((child) => matches(child.textContent ?? '', step.value, exact)));
    }
    if (step.engine === 'label') {
      const controls = candidates.flatMap((element) => {
        if (element instanceof HTMLLabelElement) return matches(element.innerText, step.value, exact) && element.control ? [element.control] : [];
        const label = element.getAttribute('aria-label');
        return label !== null && matches(label, step.value, exact) ? [element] : [];
      });
      return [...new Set(controls)];
    }
    const attribute = { placeholder: 'placeholder', testid: 'data-testid', alt: 'alt', title: 'title' }[step.engine];
    if (!attribute) return [];
    return candidates.filter((element) => element.hasAttribute(attribute)
      && matches(element.getAttribute(attribute) ?? '', step.value, exact || step.engine === 'testid'));
  };
  const inDocumentOrder = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

  let elements: Element[] = [];
  let roots: ParentNode[] = [document];
  for (const step of query.steps) {
    elements = [...new Set(roots.flatMap((root) => search(root, step)))].sort(inDocumentOrder);
    for (const filter of step.filters ?? []) {
      if ('hasText' in filter) {
        elements = elements.filter((element) => matches(element.textContent ?? '', filter.hasText, false));
      } else {
        const index = filter.nth < 0 ? elements.length + filter.nth : filter.nth;
        elements = index < 0 ? [] : elements.slice(index, index + 1);
      }
    }
    roots = elements;
  }
  const text = (element: Element) => (element as HTMLElement).innerText ?? element.textContent ?? '';
  if (operation === 'count') return { found: true, value: elements.length };
  if (operation === 'texts') return { found: true, value: elements.map(text) };
  const element = elements[0];
  if (!element) return { found: false };
  const html = element as HTMLElement;
  const control = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement;
  const checkable = element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio');
  const done = (value?: unknown): Outcome => ({ found: true, value });
  const fail = (error: string): Outcome => ({ found: true, error });
  switch (operation) {
    case 'visible': return done(visible(element));
    case 'enabled': return done(!(control || element instanceof HTMLButtonElement) || !(element as HTMLInputElement).disabled);
    case 'checked': {
      if (checkable) return done((element as HTMLInputElement).checked);
      const aria = element.getAttribute('aria-checked');
      return aria === null ? fail('The locator is not a checkbox or radio button.') : done(aria === 'true');
    }
    case 'rect': {
      if (!visible(element)) return { found: true, waiting: 'visible' };
      html.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return done({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
    case 'text': return done(text(element));
    case 'textContent': return done(element.textContent);
    case 'value': return control ? done((element as HTMLInputElement).value) : fail('The locator is not an input, textarea or select element.');
    case 'attribute': return done(element.getAttribute(String(argument)));
    case 'focus': html.focus(); return done();
    case 'blur': html.blur(); return done();
    case 'fill': {
      if (!control || checkable) return fail('The locator is not an input, textarea or select element that takes text.');
      const value = String(argument ?? '');
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
        : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      html.focus();
      Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return done();
    }
    case 'check':
    case 'uncheck': {
      if (!checkable) return fail('The locator is not a checkbox or radio button.');
      const input = element as HTMLInputElement;
      const checked = operation === 'check';
      if (!checked && input.type === 'radio') return fail('A radio button cannot be unchecked.');
      // Clicking keeps the page's own handlers in the loop, as a person checking the box would.
      if (input.checked !== checked) input.click();
      return input.checked === checked ? done() : fail(`The page kept the box ${checked ? 'unchecked' : 'checked'}.`);
    }
    case 'select': {
      if (!(element instanceof HTMLSelectElement)) return fail('The locator is not a select element.');
      const values = Array.isArray(argument) ? argument.map(String) : [String(argument)];
      for (const option of Array.from(element.options)) option.selected = values.includes(option.value) || values.includes(option.label);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return done(Array.from(element.selectedOptions).map((option) => option.value));
    }
    default: return fail(`Unsupported locator operation: ${operation}`);
  }
}

/** Serialises a value as source text for an inspected-page expression. */
function literal(value: unknown): string {
  return JSON.stringify(value);
}

/** Reads what a locator matches now, without waiting; {@link expect} polls it. */
const peek = Symbol('peek');

/** A locator whose query is resolved fresh for every operation, as Playwright locators are. */
export class Locator {
  constructor(private readonly cdp: CdpCommand, private readonly query: Query) {}

  /** Runs one operation on the current matches, once. */
  async [peek](operation: string, argument?: unknown): Promise<Outcome> {
    return this.cdp.evaluate<Outcome>(
      `(${locateInPage})(${literal(this.query)}, ${literal(operation)}, ${literal(argument)}, ${elementRole}, ${accessibleName})`,
    );
  }

  /** Runs one operation once the first match is there and ready for it, as Playwright's actions wait. */
  private async act(operation: string, argument?: unknown): Promise<unknown> {
    const deadline = Date.now() + TIMEOUT;
    let waiting = 'to exist';
    for (;;) {
      let outcome: Outcome | undefined;
      try {
        outcome = await this[peek](operation, argument);
      } catch (error) {
        // A page that is navigating has no context to evaluate in, so the next try looks again.
        if (error instanceof DetachedError || !/context|navigat/i.test(error instanceof Error ? error.message : '')) throw error;
      }
      if (outcome?.error) throw new Error(outcome.error);
      if (outcome?.found && !outcome.waiting) return outcome.value;
      if (outcome) waiting = outcome.found ? `to be ${outcome.waiting}` : 'to exist';
      if (Date.now() >= deadline) throw new Error(`Timeout ${TIMEOUT}ms exceeded waiting for the locator ${waiting}.`);
      await delay(this.cdp, 50);
    }
  }

  private append(step: Step): Locator {
    return new Locator(this.cdp, { steps: [...this.query.steps, step] });
  }

  private narrow(filter: Filter): Locator {
    const last = this.query.steps.at(-1);
    if (!last) throw new Error('Find something before narrowing it down.');
    return new Locator(this.cdp, { steps: [...this.query.steps.slice(0, -1), { ...last, filters: [...(last.filters ?? []), filter] }] });
  }

  /** Finds descendants with a CSS selector or a `text=` selector. */
  locator(selector: string): Locator {
    if (selector.startsWith('text=')) return this.append({ engine: 'text', value: selector.slice(5) });
    return this.append({ engine: 'css', value: selector.startsWith('css=') ? selector.slice(4) : selector });
  }
  /** Finds elements with the given accessible role and optional accessible name. */
  getByRole(role: string, options: { name?: string | RegExp; exact?: boolean } = {}): Locator {
    return this.append({ engine: 'role', value: role, options: { ...options, ...(options.name === undefined ? {} : { name: matcher(options.name) }) } });
  }
  /** Finds the smallest element whose text matches. */
  getByText(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'text', value: matcher(text), options });
  }
  /** Finds a form control through its label or `aria-label`. */
  getByLabel(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'label', value: matcher(text), options });
  }
  /** Finds a form control by its placeholder. */
  getByPlaceholder(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'placeholder', value: matcher(text), options });
  }
  /** Finds an element by its `data-testid` attribute. */
  getByTestId(testId: string): Locator { return this.append({ engine: 'testid', value: testId }); }
  /** Finds an image or other element by its alternative text. */
  getByAltText(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'alt', value: matcher(text), options });
  }
  /** Finds an element by its title attribute. */
  getByTitle(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'title', value: matcher(text), options });
  }
  /** Selects a match by its zero-based position; negative indices count from the end. */
  nth(index: number): Locator { return this.narrow({ nth: index }); }
  /** Selects the first match. */
  first(): Locator { return this.nth(0); }
  /** Selects the last match. */
  last(): Locator { return this.nth(-1); }
  /** Narrows the locator to matches containing the text, anywhere inside them. */
  filter(options: { hasText?: string | RegExp } = {}): Locator {
    return options.hasText === undefined ? this : this.narrow({ hasText: matcher(options.hasText) });
  }

  /** Returns the current number of matching elements. */
  async count(): Promise<number> { return (await this[peek]('count')).value as number; }
  /** Whether the first match is visible now. */
  async isVisible(): Promise<boolean> {
    const outcome = await this[peek]('visible');
    return outcome.found && outcome.value === true;
  }
  /** Whether the first match is hidden or missing now. */
  async isHidden(): Promise<boolean> { return !(await this.isVisible()); }
  /** Whether the first match is enabled, waiting for it to exist. */
  async isEnabled(): Promise<boolean> { return await this.act('enabled') as boolean; }
  /** Whether the first match is disabled, waiting for it to exist. */
  async isDisabled(): Promise<boolean> { return !(await this.isEnabled()); }
  /** Whether the first match is checked, waiting for it to exist. */
  async isChecked(): Promise<boolean> { return await this.act('checked') as boolean; }
  /** Returns the first match's rendered text, waiting for it to exist. */
  async innerText(): Promise<string> { return await this.act('text') as string; }
  /** Returns the first match's text content, waiting for it to exist. */
  async textContent(): Promise<string | null> { return await this.act('textContent') as string | null; }
  /** Returns the first form control's current value. */
  async inputValue(): Promise<string> { return await this.act('value') as string; }
  /** Returns an attribute from the first match. */
  async getAttribute(name: string): Promise<string | null> { return await this.act('attribute', name) as string | null; }
  /** Focuses the first match. */
  async focus(): Promise<void> { await this.act('focus'); }
  /** Blurs the first match. */
  async blur(): Promise<void> { await this.act('blur'); }
  /** Replaces a form control's value and dispatches input/change events. */
  async fill(value: string): Promise<void> { await this.act('fill', value); }
  /** Clears a form control's value. */
  async clear(): Promise<void> { await this.fill(''); }
  /** Checks the first checkbox or radio button. */
  async check(): Promise<void> { await this.act('check'); }
  /** Unchecks the first checkbox. */
  async uncheck(): Promise<void> { await this.act('uncheck'); }
  /** Selects one or more options from the first select control. */
  async selectOption(value: string | string[]): Promise<string[]> { return await this.act('select', value) as string[]; }
  /** Waits until the locator reaches the requested state. */
  async waitFor(options: { state?: 'attached' | 'detached' | 'visible' | 'hidden' } = {}): Promise<void> {
    const state = options.state ?? 'visible';
    const deadline = Date.now() + TIMEOUT;
    for (;;) {
      const { found, value } = await this[peek]('visible');
      const shown = found && value === true;
      if ({ attached: found, detached: !found, visible: shown, hidden: !shown }[state]) return;
      if (Date.now() >= deadline) throw new Error(`Timeout ${TIMEOUT}ms exceeded waiting for the locator to be ${state}.`);
      await delay(this.cdp, 50);
    }
  }

  /** Clicks the first match at its centre using CDP input events, once it is visible. */
  async click(options: { button?: 'left' | 'right' | 'middle'; clickCount?: number } = {}): Promise<void> {
    const target = await this.act('rect') as { x: number; y: number };
    const button = options.button ?? 'left';
    const clickCount = options.clickCount ?? 1;
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y });
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button, clickCount });
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button, clickCount });
  }
  /** Double-clicks the first match. */
  async dblclick(): Promise<void> { return this.click({ clickCount: 2 }); }
  /** Moves the pointer to the centre of the first match. */
  async hover(): Promise<void> {
    const target = await this.act('rect') as { x: number; y: number };
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y });
  }
  /** Types text into the first match. */
  async type(text: string): Promise<void> {
    await this.focus();
    await this.cdp.send('Input.insertText', { text });
  }
  /** Presses a key while the first match is focused. */
  async press(key: string): Promise<void> {
    await this.focus();
    await dispatchKey(this.cdp, key);
  }
  /** Returns rendered text for every current match. */
  async allInnerTexts(): Promise<string[]> { return (await this[peek]('texts')).value as string[]; }
}

/** The CDP keyboard fields for a key name, and the text it types, if any. */
function keyInfo(key: string, shift: boolean): { key: string; code: string; keyCode: number; text?: string } {
  const known: Record<string, [string, string, number, string?]> = {
    Enter: ['Enter', 'Enter', 13, '\r'], Tab: ['Tab', 'Tab', 9], Escape: ['Escape', 'Escape', 27],
    Backspace: ['Backspace', 'Backspace', 8], Delete: ['Delete', 'Delete', 46], Space: [' ', 'Space', 32, ' '], ' ': [' ', 'Space', 32, ' '],
    ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowDown: ['ArrowDown', 'ArrowDown', 40],
    ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowRight: ['ArrowRight', 'ArrowRight', 39],
    Home: ['Home', 'Home', 36], End: ['End', 'End', 35], PageUp: ['PageUp', 'PageUp', 33], PageDown: ['PageDown', 'PageDown', 34],
  };
  const named = known[key];
  if (named) return { key: named[0], code: named[1], keyCode: named[2], text: named[3] };
  if (/^F([1-9]|1[0-2])$/.test(key)) return { key, code: key, keyCode: 111 + Number(key.slice(1)) };
  if (key.length !== 1) throw new Error(`Unknown key: ${key}`);
  const typed = shift ? key.toUpperCase() : key;
  if (/[a-z]/i.test(key)) return { key: typed, code: `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0), text: typed };
  if (/\d/.test(key)) return { key, code: `Digit${key}`, keyCode: key.charCodeAt(0), text: key };
  return { key, code: '', keyCode: 0, text: key };
}

/** Dispatches a key chord, including its modifier flags, through CDP, typing its text as a real key press does. */
async function dispatchKey(cdp: CdpCommand, chord: string): Promise<void> {
  // A chord such as `Shift++` ends with the `+` key itself.
  const parts = chord.length > 1 && chord.endsWith('+') ? [...chord.slice(0, -2).split('+').filter(Boolean), '+'] : chord.split('+');
  const finalKey = parts.pop() ?? chord;
  const has = (...names: string[]) => names.some((name) => parts.includes(name));
  const modifiers = (has('Alt') ? 1 : 0) | (has('Control', 'Ctrl') ? 2 : 0) | (has('Meta', 'Command') ? 4 : 0) | (has('Shift') ? 8 : 0);
  const info = keyInfo(finalKey, has('Shift'));
  // As in Playwright, a chord with any modifier but Shift is a shortcut, which types nothing.
  const text = modifiers & ~8 ? undefined : info.text;
  const common = { key: info.key, code: info.code, windowsVirtualKeyCode: info.keyCode, nativeVirtualKeyCode: info.keyCode, modifiers };
  await cdp.send('Input.dispatchKeyEvent', { ...common, type: text ? 'keyDown' : 'rawKeyDown', ...(text ? { text, unmodifiedText: text } : {}) });
  await cdp.send('Input.dispatchKeyEvent', { ...common, type: 'keyUp' });
}

/** A page attached to one tab through chrome.debugger. */
export class Page {
  readonly keyboard = {
    press: (key: string) => dispatchKey(this.cdp, key),
    type: (text: string) => this.cdp.send('Input.insertText', { text }).then(() => undefined),
    insertText: (text: string) => this.cdp.send('Input.insertText', { text }).then(() => undefined),
  };

  constructor(private readonly cdp: CdpCommand, private readonly closePage: () => Promise<void>) {}

  /** The whole document, which every page locator starts from. */
  private get document(): Locator { return new Locator(this.cdp, { steps: [] }); }

  /** Finds elements with a CSS selector or a `text=` selector. */
  locator(selector: string): Locator { return this.document.locator(selector); }
  /** Finds elements with the given accessible role and optional accessible name. */
  getByRole(role: string, options: { name?: string | RegExp; exact?: boolean } = {}): Locator { return this.document.getByRole(role, options); }
  /** Finds the smallest element whose text matches. */
  getByText(text: string | RegExp, options: { exact?: boolean } = {}): Locator { return this.document.getByText(text, options); }
  /** Finds a form control through its label or `aria-label`. */
  getByLabel(text: string | RegExp, options: { exact?: boolean } = {}): Locator { return this.document.getByLabel(text, options); }
  /** Finds a form control by its placeholder. */
  getByPlaceholder(text: string | RegExp, options: { exact?: boolean } = {}): Locator { return this.document.getByPlaceholder(text, options); }
  /** Finds an element by its `data-testid` attribute. */
  getByTestId(testId: string): Locator { return this.document.getByTestId(testId); }
  /** Finds an image or other element by its alternative text. */
  getByAltText(text: string | RegExp, options: { exact?: boolean } = {}): Locator { return this.document.getByAltText(text, options); }
  /** Finds an element by its title attribute. */
  getByTitle(text: string | RegExp, options: { exact?: boolean } = {}): Locator { return this.document.getByTitle(text, options); }
  /** Navigates the attached tab to a URL. */
  async goto(url: string): Promise<void> {
    const result = await this.cdp.send<{ errorText?: string }>('Page.navigate', { url });
    if (result.errorText) throw new Error(result.errorText);
    await this.waitForLoadState('load');
  }
  /** Returns the current page URL. */
  async url(): Promise<string> { return this.cdp.evaluate<string>('location.href'); }
  /** Returns the current page title. */
  async title(): Promise<string> { return this.cdp.evaluate<string>('document.title'); }
  /** Reloads the attached tab. */
  async reload(): Promise<void> {
    await this.cdp.send('Page.reload', { ignoreCache: false });
    await this.waitForLoadState('load');
  }
  /** Navigates to the previous history entry. */
  async goBack(): Promise<void> { await this.cdp.send('Runtime.evaluate', { expression: 'history.back()' }); await this.waitForLoadState('load'); }
  /** Navigates to the next history entry. */
  async goForward(): Promise<void> { await this.cdp.send('Runtime.evaluate', { expression: 'history.forward()' }); await this.waitForLoadState('load'); }
  /** Waits for the specified duration. */
  async waitForTimeout(ms: number): Promise<void> { await delay(this.cdp, ms); }
  /** Waits for the current document to reach a requested load state. */
  async waitForLoadState(state: 'load' | 'domcontentloaded' | 'networkidle' = 'load'): Promise<void> {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      try {
        const ready = await this.cdp.evaluate<string>('document.readyState');
        if (ready === 'complete' || (state === 'domcontentloaded' && ready === 'interactive')) return;
      } catch (error) {
        // The execution context is replaced during navigation, but a tab Auto has let go of will never load.
        if (error instanceof DetachedError) throw error;
      }
      await delay(this.cdp, 50);
    }
    throw new Error('Timeout 30000ms exceeded waiting for the page to load.');
  }
  /** Brings the attached tab to the front. */
  async bringToFront(): Promise<void> { await this.cdp.send('Page.bringToFront'); }
  /** Closes the page through its owning browser context. */
  async close(): Promise<void> { await this.closePage(); }
  /** Evaluates an expression, or a function written in the automation, in the inspected page. */
  async evaluate<T>(pageFunction: string | ((arg?: any) => T), argument?: unknown): Promise<T> {
    if (typeof pageFunction === 'string') return this.cdp.evaluate<T>(pageFunction);
    const source = functionSource(pageFunction);
    if (!source) {
      throw new Error('page.evaluate can only send the page an arrow or function expression written in the automation, as in page.evaluate(() => document.title).');
    }
    return this.cdp.evaluate<T>(`(${source})(${argument === undefined ? '' : literal(argument)})`);
  }
}

/** Browser context for one automation run. Each new page is another attached browser tab. */
export class BrowserContext {
  private readonly attachedPages: Page[];
  constructor(firstPage: Page, private readonly createPage: () => Promise<Page>, private readonly closePages: () => Promise<void>) {
    this.attachedPages = [firstPage];
  }
  /** Opens and attaches a new tab. */
  async newPage(): Promise<Page> {
    const page = await this.createPage();
    this.attachedPages.push(page);
    return page;
  }
  /** Returns pages created in this context so far. */
  pages(): Page[] { return [...this.attachedPages]; }
  /** Detaches every page created for the automation. */
  async close(): Promise<void> { await this.closePages(); }
}

export interface ExpectMatchers {
  not: ExpectMatchers;
  toBe(expected: unknown): Promise<void>;
  toEqual(expected: unknown): Promise<void>;
  toBeTruthy(): Promise<void>;
  toBeFalsy(): Promise<void>;
  toBeVisible(): Promise<void>;
  toBeHidden(): Promise<void>;
  toBeEnabled(): Promise<void>;
  toBeDisabled(): Promise<void>;
  toBeChecked(): Promise<void>;
  toHaveText(expected: string | RegExp | Array<string | RegExp>): Promise<void>;
  toContainText(expected: string | RegExp): Promise<void>;
  toHaveValue(expected: string | RegExp): Promise<void>;
  toHaveCount(expected: number): Promise<void>;
  toHaveTitle(expected: string | RegExp): Promise<void>;
  toHaveURL(expected: string | RegExp): Promise<void>;
}

/** An expectation that cannot hold however long it waits, such as one on a value that is not a locator. */
class ExpectationError extends Error {}

/** What an expectation saw on one look: whether it held, and what was there. */
type Observation = { passed: boolean; received?: unknown };

/** Shows a received value in a failure message. */
function shown(value: unknown): string {
  if (value === undefined) return 'nothing';
  return typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value) ?? String(value);
}

/**
 * Assertions understood by Auto's in-extension automation interpreter. As in Playwright, those on a locator or page
 * look again until they hold or five seconds pass, since the page may still be catching up.
 */
export function expect(actual: unknown): ExpectMatchers {
  let inverted = false;
  const failure = (subject: string, phrase: string, received: unknown) =>
    new Error(`Expected ${subject} ${inverted ? 'not ' : ''}${phrase}, but received ${shown(received)}.`);
  const once = async (phrase: string, observation: Observation) => {
    if (observation.passed === inverted) throw failure('value', phrase, observation.received);
  };
  const retry = async (subject: string, phrase: string, look: () => Promise<Observation>) => {
    const deadline = Date.now() + TIMEOUT;
    let received: unknown;
    for (;;) {
      try {
        const observation = await look();
        if (observation.passed !== inverted) return;
        received = observation.received;
      } catch (error) {
        if (error instanceof DetachedError || error instanceof ExpectationError) throw error;
        received = error instanceof Error ? error.message : error;
      }
      if (Date.now() >= deadline) throw failure(subject, phrase, received);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };
  const locator = (matcherName: string): Locator => {
    if (actual instanceof Locator) return actual;
    throw new ExpectationError(`expect(...).${matcherName}() needs a locator, such as page.getByRole('button').`);
  };
  const page = (matcherName: string): Page => {
    if (actual instanceof Page) return actual;
    throw new ExpectationError(`expect(...).${matcherName}() needs the page.`);
  };
  /** Looks at the first match once; an operation the element cannot take fails the expectation at once. */
  const read = async (target: Locator, operation: string): Promise<{ found: boolean; value?: unknown }> => {
    const outcome = await target[peek](operation);
    if (outcome.error) throw new ExpectationError(outcome.error);
    return outcome;
  };
  const onLocator = (name: string, phrase: string, operation: string, passes: (value: unknown) => boolean) => {
    const target = locator(name);
    return retry('locator', phrase, async () => {
      const { found, value } = await read(target, operation);
      return found ? { passed: passes(value), received: value } : { passed: false, received: 'no element' };
    });
  };
  const match = (actualValue: unknown, expected: string | RegExp) => expected instanceof RegExp
    ? new RegExp(expected.source, expected.flags).test(String(actualValue)) : String(actualValue) === expected;
  const normaliseText = (value: unknown) => String(value).replace(/\s+/g, ' ').trim();
  const matchText = (actualText: unknown, expected: string | RegExp) => expected instanceof RegExp
    ? new RegExp(expected.source, expected.flags).test(normaliseText(actualText))
    : normaliseText(actualText) === normaliseText(expected);
  const describe = (expected: unknown) => expected instanceof RegExp ? String(expected) : shown(expected);
  const api: ExpectMatchers = {
    get not() { inverted = !inverted; return api; },
    async toBe(expected) { await once(`to be ${describe(expected)}`, { passed: Object.is(actual, expected), received: actual }); },
    async toEqual(expected) { await once(`to equal ${describe(expected)}`, { passed: JSON.stringify(actual) === JSON.stringify(expected), received: actual }); },
    async toBeTruthy() { await once('to be truthy', { passed: !!actual, received: actual }); },
    async toBeFalsy() { await once('to be falsy', { passed: !actual, received: actual }); },
    async toBeVisible() {
      const target = locator('toBeVisible');
      await retry('locator', 'to be visible', async () => {
        const visible = await target.isVisible();
        return { passed: visible, received: visible ? 'a visible element' : 'no visible element' };
      });
    },
    async toBeHidden() {
      const target = locator('toBeHidden');
      await retry('locator', 'to be hidden', async () => {
        const visible = await target.isVisible();
        return { passed: !visible, received: visible ? 'a visible element' : 'no visible element' };
      });
    },
    async toBeEnabled() { await onLocator('toBeEnabled', 'to be enabled', 'enabled', (value) => value === true); },
    async toBeDisabled() { await onLocator('toBeDisabled', 'to be disabled', 'enabled', (value) => value === false); },
    async toBeChecked() { await onLocator('toBeChecked', 'to be checked', 'checked', (value) => value === true); },
    async toHaveText(expected) {
      if (!Array.isArray(expected)) {
        await onLocator('toHaveText', `to have text ${describe(expected)}`, 'text', (text) => matchText(text, expected));
        return;
      }
      const target = locator('toHaveText');
      await retry('locator', `to have texts ${describe(expected.map(String))}`, async () => {
        const texts = (await read(target, 'texts')).value as string[];
        return { passed: texts.length === expected.length && texts.every((text, index) => matchText(text, expected[index]!)), received: texts };
      });
    },
    async toContainText(expected) {
      await onLocator('toContainText', `to contain text ${describe(expected)}`, 'text', (text) => expected instanceof RegExp
        ? new RegExp(expected.source, expected.flags).test(normaliseText(text))
        : normaliseText(text).includes(normaliseText(expected)));
    },
    async toHaveValue(expected) { await onLocator('toHaveValue', `to have value ${describe(expected)}`, 'value', (value) => match(value, expected)); },
    async toHaveCount(expected) {
      const target = locator('toHaveCount');
      await retry('locator', `to have ${expected} matches`, async () => {
        const count = (await read(target, 'count')).value as number;
        return { passed: count === expected, received: count };
      });
    },
    async toHaveTitle(expected) {
      const target = page('toHaveTitle');
      await retry('page', `to have title ${describe(expected)}`, async () => {
        const title = await target.title();
        return { passed: match(title, expected), received: title };
      });
    },
    async toHaveURL(expected) {
      const target = page('toHaveURL');
      await retry('page', `to have URL ${describe(expected)}`, async () => {
        const url = await target.url();
        return { passed: match(url, expected), received: url };
      });
    },
  };
  return api;
}
