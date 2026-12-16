/** The small Playwright-shaped API Auto runs over Chrome's DevTools Protocol. */
export interface CdpCommand {
  send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  evaluate<T = unknown>(expression: string): Promise<T>;
}

type Matcher = string | { source: string; flags: string };
type Selector = { engine: string; value: Matcher; options?: Record<string, unknown> };
type Query = { steps: Selector[]; index?: number; hasText?: Matcher };

/** Makes string or regular-expression matchers safe to send over CDP. */
function matcher(value: unknown): Matcher {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'source' in value && typeof value.source === 'string') {
    const regex = value as { source: string; flags?: unknown };
    return { source: regex.source, flags: typeof regex.flags === 'string' ? regex.flags : '' };
  }
  return String(value);
}

/** Resolves a serialisable Playwright locator query inside the inspected page. */
function locateInPage(query: Query, operation: string, argument?: unknown): unknown {
  const normalise = (text: string) => text.replace(/\\s+/g, ' ').trim();
  const matches = (text: string, expected: Matcher, exact: boolean) => {
    if (typeof expected !== 'string') {
      try { return new RegExp(expected.source, expected.flags).test(text); } catch { return false; }
    }
    return exact ? normalise(text) === normalise(expected) : normalise(text).includes(normalise(expected));
  };
  const roleFor = (element: Element): string => {
    const explicit = element.getAttribute('role');
    if (explicit) return explicit.split(/\\s+/)[0] ?? '';
    const tag = element.tagName.toLowerCase();
    if (tag === 'button') return 'button';
    if (tag === 'a' && element.hasAttribute('href')) return 'link';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return element.hasAttribute('multiple') ? 'listbox' : 'combobox';
    if (tag === 'img') return 'img';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'nav') return 'navigation';
    if (tag === 'main') return 'main';
    if (tag === 'form') return 'form';
    if (tag === 'ul' || tag === 'ol') return 'list';
    if (tag === 'li') return 'listitem';
    if (tag === 'input') {
      const type = (element as HTMLInputElement).type;
      if (type === 'button' || type === 'submit' || type === 'reset') return 'button';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'image') return 'img';
      if (type === 'hidden') return '';
      return 'textbox';
    }
    return '';
  };
  const nameFor = (element: Element): string => {
    const aria = element.getAttribute('aria-label');
    if (aria) return normalise(aria);
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
      if (normalise(text)) return normalise(text);
    }
    const label = (element as HTMLInputElement).labels?.[0]?.innerText;
    if (label) return normalise(label);
    if (element instanceof HTMLImageElement && element.alt) return normalise(element.alt);
    const title = element.getAttribute('title');
    if (title) return normalise(title);
    return normalise((element as HTMLElement).innerText ?? element.textContent ?? '');
  };
  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse'
      && Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
  };
  const search = (root: ParentNode, selector: Selector): Element[] => {
    let candidates: Element[];
    if (selector.engine === 'css') {
      try { candidates = Array.from(root.querySelectorAll(String(selector.value))); } catch { candidates = []; }
    } else {
      candidates = Array.from(root.querySelectorAll('*'));
      if (root instanceof Element && root.matches('*')) candidates.unshift(root);
      candidates = candidates.filter((element) => {
        const options = selector.options ?? {};
        if (selector.engine === 'role') {
          if (roleFor(element) !== selector.value) return false;
          const expected = options.name as Matcher | undefined;
          return expected === undefined || matches(nameFor(element), expected, options.exact === true);
        }
        if (selector.engine === 'text') {
          const ownText = element.textContent ?? '';
          if (!matches(ownText, selector.value, selector.options?.exact === true)) return false;
          return !Array.from(element.children).some((child) =>
            matches(child.textContent ?? '', selector.value, selector.options?.exact === true));
        }
        if (selector.engine === 'label') {
          const labels = (element as HTMLInputElement).labels;
          return !!labels && Array.from(labels).some((label) => matches(label.innerText, selector.value, selector.options?.exact === true));
        }
        if (selector.engine === 'placeholder') return matches(element.getAttribute('placeholder') ?? '', selector.value, selector.options?.exact === true);
        if (selector.engine === 'testid') return matches(element.getAttribute('data-testid') ?? '', selector.value, true);
        if (selector.engine === 'alt') return matches(element.getAttribute('alt') ?? '', selector.value, selector.options?.exact === true);
        if (selector.engine === 'title') return matches(element.getAttribute('title') ?? '', selector.value, selector.options?.exact === true);
        return false;
      });
    }
    if (selector.engine === 'label') {
      candidates = candidates.map((element) => {
        if (element.tagName.toLowerCase() === 'label') {
          const control = (element as HTMLLabelElement).control;
          return control ?? element;
        }
        return element;
      });
      candidates = [...new Set(candidates)];
    }
    return candidates;
  };

  let roots: ParentNode[] = [document];
  let elements: Element[] = [];
  for (const selector of query.steps) {
    elements = [...new Set(roots.flatMap((root) => search(root, selector)))];
    roots = elements;
  }
  if (query.hasText !== undefined) elements = elements.filter((element) => matches(element.textContent ?? '', query.hasText!, false));
  if (query.index !== undefined) {
    const index = query.index < 0 ? elements.length + query.index : query.index;
    elements = index < 0 ? [] : elements.slice(index, index + 1);
  }
  const element = elements[0];
  if (operation === 'count') return elements.length;
  if (operation === 'exists') return !!element;
  if (operation === 'visible') return !!element && visible(element);
  if (operation === 'enabled') return !!element && !('disabled' in element && (element as HTMLInputElement).disabled);
  if (operation === 'checked') return !!element && 'checked' in element && (element as HTMLInputElement).checked;
  if (!element) return { found: false };
  const html = element as HTMLElement;
  switch (operation) {
    case 'rect':
    case 'hover':
      html.scrollIntoView({ block: 'center', inline: 'center' });
      {
        const rect = element.getBoundingClientRect();
        return { found: true, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
      }
    case 'text': return html.innerText ?? element.textContent ?? '';
    case 'textContent': return element.textContent;
    case 'value': return 'value' in element ? (element as HTMLInputElement).value : '';
    case 'attribute': return element.getAttribute(String(argument));
    case 'focus': html.focus(); return true;
    case 'blur': html.blur(); return true;
    case 'fill': {
      const value = String(argument ?? '');
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
        : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      if (setter) setter.call(element, value);
      else (element as HTMLInputElement).value = value;
      element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    case 'check':
    case 'uncheck': {
      if (!('checked' in element)) return { found: true, error: 'The locator is not a checkbox or radio button.' };
      const checked = operation === 'check';
      const input = element as HTMLInputElement;
      if (input.checked !== checked) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')?.set;
        if (setter) setter.call(input, checked); else input.checked = checked;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
    case 'select': {
      if (!(element instanceof HTMLSelectElement)) return { found: true, error: 'The locator is not a select element.' };
      const values = Array.isArray(argument) ? argument.map(String) : [String(argument)];
      for (const option of Array.from(element.options)) option.selected = values.includes(option.value) || values.includes(option.label);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return element.selectedOptions.length ? Array.from(element.selectedOptions).map((option) => option.value) : [];
    }
    default: return { found: true, error: `Unsupported locator operation: ${operation}` };
  }
}

/** Serialises a value as source text for an inspected-page expression. */
function literal(value: unknown): string {
  return JSON.stringify(value);
}

/** A locator whose query is resolved fresh for every operation, as Playwright locators are. */
export class Locator {
  constructor(private readonly cdp: CdpCommand, private readonly query: Query) {}

  private async evaluate<T>(operation: string, argument?: unknown): Promise<T> {
    return this.cdp.evaluate<T>(`(${locateInPage.toString()})(${literal(this.query)}, ${literal(operation)}, ${literal(argument)})`);
  }

  private async waitForElement(operation: string, argument?: unknown): Promise<unknown> {
    const deadline = Date.now() + 5000;
    do {
      if (await this.evaluate<boolean>('exists')) return this.evaluate(operation, argument);
      await new Promise((resolve) => setTimeout(resolve, 50));
    } while (Date.now() < deadline);
    throw new Error('Timeout 5000ms exceeded while waiting for the locator.');
  }

  private append(selector: Selector): Locator {
    return new Locator(this.cdp, { ...this.query, steps: [...this.query.steps, selector], index: undefined });
  }

  /** Finds descendants with a CSS selector or a `text=` selector. */
  locator(selector: string): Locator {
    const text = selector.startsWith('text=');
    return this.append({ engine: text ? 'text' : 'css', value: text ? selector.slice(5) : selector.startsWith('css=') ? selector.slice(4) : selector });
  }

  /** Finds elements with the given accessible role and optional accessible name. */
  getByRole(role: string, options: { name?: string | RegExp; exact?: boolean } = {}): Locator {
    return this.append({ engine: 'role', value: role, options: { ...options, ...(options.name === undefined ? {} : { name: matcher(options.name) }) } });
  }
  /** Finds the smallest element whose text matches. */
  getByText(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return this.append({ engine: 'text', value: matcher(text), options });
  }
  /** Finds a form control through its associated label. */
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
  nth(index: number): Locator { return new Locator(this.cdp, { ...this.query, index }); }
  /** Selects the first match. */
  first(): Locator { return this.nth(0); }
  /** Selects the last match. */
  last(): Locator { return this.nth(-1); }
  /** Narrows the locator to elements that also match the supplied text filter. */
  filter(options: { hasText?: string | RegExp } = {}): Locator {
    return new Locator(this.cdp, { ...this.query, ...(options.hasText === undefined ? {} : { hasText: matcher(options.hasText) }) });
  }

  /** Returns the current number of matching elements. */
  async count(): Promise<number> { return this.evaluate<number>('count'); }
  /** Whether the first match is visible. */
  async isVisible(): Promise<boolean> { return this.evaluate<boolean>('visible'); }
  /** Whether the first match is enabled. */
  async isEnabled(): Promise<boolean> { return this.evaluate<boolean>('enabled'); }
  /** Whether the first match is checked. */
  async isChecked(): Promise<boolean> { return this.evaluate<boolean>('checked'); }
  /** Returns the first match's rendered text, waiting for it to exist. */
  async innerText(): Promise<string> { return await this.waitForElement('text') as string; }
  /** Returns the first match's text content, waiting for it to exist. */
  async textContent(): Promise<string | null> { return await this.waitForElement('textContent') as string | null; }
  /** Returns the first form control's current value. */
  async inputValue(): Promise<string> { return await this.waitForElement('value') as string; }
  /** Returns an attribute from the first match. */
  async getAttribute(name: string): Promise<string | null> { return await this.waitForElement('attribute', name) as string | null; }
  /** Focuses the first match. */
  async focus(): Promise<void> { await this.waitForElement('focus'); }
  /** Blurs the first match. */
  async blur(): Promise<void> { await this.waitForElement('blur'); }
  /** Replaces a form control's value and dispatches input/change events. */
  async fill(value: string): Promise<void> { await this.waitForElement('fill', value); }
  /** Clears a form control's value. */
  async clear(): Promise<void> { await this.fill(''); }
  /** Checks the first checkbox or radio button. */
  async check(): Promise<void> { await this.waitForElement('check'); }
  /** Unchecks the first checkbox. */
  async uncheck(): Promise<void> { await this.waitForElement('uncheck'); }
  /** Selects one or more options from the first select control. */
  async selectOption(value: string | string[]): Promise<string[]> { return this.waitForElement('select', value) as Promise<string[]>; }
  /** Waits until the locator reaches the requested state. */
  async waitFor(options: { state?: 'attached' | 'detached' | 'visible' | 'hidden' } = {}): Promise<void> {
    const state = options.state ?? 'visible';
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const count = await this.count();
      const shown = count > 0 && await this.isVisible();
      if ((state === 'attached' && count > 0) || (state === 'detached' && count === 0) || (state === 'visible' && shown) || (state === 'hidden' && !shown)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Timeout 5000ms exceeded waiting for locator to be ${state}.`);
  }

  /** Clicks the first match at its centre using CDP input events. */
  async click(options: { button?: 'left' | 'right' | 'middle'; clickCount?: number } = {}): Promise<void> {
    const target = await this.waitForElement('rect') as { x: number; y: number };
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
    const target = await this.waitForElement('hover') as { x: number; y: number };
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y });
  }
  /** Types text into the focused page element. */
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
  async allInnerTexts(): Promise<string[]> {
    const count = await this.count();
    const texts: string[] = [];
    for (let index = 0; index < count; index += 1) texts.push(await this.nth(index).innerText());
    return texts;
  }
}

/** Maps common Playwright key names to the CDP keyboard fields. */
function keyInfo(key: string): { key: string; code: string; keyCode: number } {
  const known: Record<string, [string, string, number]> = {
    Enter: ['Enter', 'Enter', 13], Tab: ['Tab', 'Tab', 9], Escape: ['Escape', 'Escape', 27],
    Backspace: ['Backspace', 'Backspace', 8], Delete: ['Delete', 'Delete', 46], Space: [' ', 'Space', 32],
    ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowDown: ['ArrowDown', 'ArrowDown', 40],
    ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowRight: ['ArrowRight', 'ArrowRight', 39],
    Home: ['Home', 'Home', 36], End: ['End', 'End', 35], PageUp: ['PageUp', 'PageUp', 33], PageDown: ['PageDown', 'PageDown', 34],
  };
  const parts = key.split('+');
  const finalKey = parts.pop() ?? key;
  const resolved = known[finalKey] ?? [finalKey, `Key${finalKey.toUpperCase()}`, finalKey.toUpperCase().charCodeAt(0)];
  return { key: resolved[0], code: resolved[1], keyCode: resolved[2] };
}

/** Dispatches a key chord, including its modifier flags, through CDP. */
async function dispatchKey(cdp: CdpCommand, key: string): Promise<void> {
  const parts = key.split('+');
  const finalKey = parts.pop() ?? key;
  const modifiers = (parts.includes('Alt') ? 1 : 0) | (parts.includes('Control') || parts.includes('Ctrl') ? 2 : 0)
    | (parts.includes('Meta') || parts.includes('Command') ? 4 : 0) | (parts.includes('Shift') ? 8 : 0);
  const info = keyInfo(finalKey);
  const common = { key: info.key, code: info.code, windowsVirtualKeyCode: info.keyCode, nativeVirtualKeyCode: info.keyCode, modifiers };
  await cdp.send('Input.dispatchKeyEvent', { ...common, type: 'keyDown' });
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

  /** Finds descendants with a CSS selector or a `text=` selector. */
  locator(selector: string): Locator {
    const value = selector.startsWith('css=') ? selector.slice(4) : selector;
    return new Locator(this.cdp, { steps: [{ engine: selector.startsWith('text=') ? 'text' : 'css', value: selector.startsWith('text=') ? selector.slice(5) : value }] });
  }
  /** Finds elements with the given accessible role and optional accessible name. */
  getByRole(role: string, options: { name?: string | RegExp; exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'role', value: role, options: { ...options, ...(options.name === undefined ? {} : { name: matcher(options.name) }) } }] });
  }
  /** Finds the smallest element whose text matches. */
  getByText(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'text', value: matcher(text), options }] });
  }
  /** Finds a form control through its associated label. */
  getByLabel(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'label', value: matcher(text), options }] });
  }
  /** Finds a form control by its placeholder. */
  getByPlaceholder(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'placeholder', value: matcher(text), options }] });
  }
  /** Finds an element by its `data-testid` attribute. */
  getByTestId(testId: string): Locator { return new Locator(this.cdp, { steps: [{ engine: 'testid', value: testId }] }); }
  /** Finds an image or other element by its alternative text. */
  getByAltText(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'alt', value: matcher(text), options }] });
  }
  /** Finds an element by its title attribute. */
  getByTitle(text: string | RegExp, options: { exact?: boolean } = {}): Locator {
    return new Locator(this.cdp, { steps: [{ engine: 'title', value: matcher(text), options }] });
  }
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
  async waitForTimeout(ms: number): Promise<void> { await new Promise((resolve) => setTimeout(resolve, ms)); }
  /** Waits for the current document to reach a requested load state. */
  async waitForLoadState(_state: 'load' | 'domcontentloaded' | 'networkidle' = 'load'): Promise<void> {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      try {
        const ready = await this.cdp.evaluate<string>('document.readyState');
        if (ready === 'complete' || (_state !== 'load' && ready === 'interactive')) return;
      } catch { /* The execution context is replaced during navigation. */ }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Timeout 30000ms exceeded waiting for the page to load.');
  }
  /** Brings the attached tab to the front. */
  async bringToFront(): Promise<void> { await this.cdp.send('Page.bringToFront'); }
  /** Closes the page through its owning browser context. */
  async close(): Promise<void> { await this.closePage(); }
  /** Evaluates a function or expression in the inspected page. */
  async evaluate<T>(pageFunction: string | ((arg?: unknown) => T), argument?: unknown): Promise<T> {
    const source = typeof pageFunction === 'string' ? pageFunction : pageFunction.toString();
    const args = argument === undefined ? '' : literal(argument);
    const expression = typeof pageFunction === 'string' ? pageFunction : `(${source})(${args})`;
    return this.cdp.evaluate<T>(expression);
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

/** Assertions understood by Auto's in-extension automation interpreter. */
export function expect(actual: unknown): ExpectMatchers {
  let inverted = false;
  const assert = async (label: string, check: () => Promise<boolean>) => {
    const result = await check();
    if (result === inverted) throw new Error(`Expected ${label}${inverted ? ' not' : ''}.`);
  };
  const match = (actualValue: unknown, expected: string | RegExp) => expected instanceof RegExp
    ? new RegExp(expected.source, expected.flags).test(String(actualValue)) : String(actualValue) === expected;
  const normaliseText = (value: unknown) => String(value).replace(/\s+/g, ' ').trim();
  const matchText = (actualText: unknown, expected: string | RegExp) => expected instanceof RegExp
    ? new RegExp(expected.source, expected.flags).test(normaliseText(actualText))
    : normaliseText(actualText) === normaliseText(expected);
  const api: ExpectMatchers = {
    get not() { inverted = !inverted; return api; },
    async toBe(expected) { await assert(`value to be ${String(expected)}`, async () => Object.is(actual, expected)); },
    async toEqual(expected) { await assert('values to be equal', async () => JSON.stringify(actual) === JSON.stringify(expected)); },
    async toBeTruthy() { await assert('value to be truthy', async () => !!actual); },
    async toBeFalsy() { await assert('value to be falsy', async () => !actual); },
    async toBeVisible() { await assert('locator to be visible', async () => actual instanceof Locator && actual.isVisible()); },
    async toBeHidden() { await assert('locator to be hidden', async () => !(actual instanceof Locator) || !(await actual.isVisible())); },
    async toBeEnabled() { await assert('locator to be enabled', async () => actual instanceof Locator && actual.isEnabled()); },
    async toBeDisabled() { await assert('locator to be disabled', async () => actual instanceof Locator && !(await actual.isEnabled())); },
    async toBeChecked() { await assert('locator to be checked', async () => actual instanceof Locator && actual.isChecked()); },
    async toHaveText(expected) { await assert('locator to have the expected text', async () => {
      if (!(actual instanceof Locator)) return false;
      const text = await actual.innerText();
      return Array.isArray(expected)
        ? JSON.stringify((await actual.allInnerTexts()).map(normaliseText)) === JSON.stringify(expected.map(normaliseText))
        : matchText(text, expected);
    }); },
    async toContainText(expected) { await assert('locator to contain the expected text', async () => {
      if (!(actual instanceof Locator)) return false;
      const text = normaliseText(await actual.innerText());
      return expected instanceof RegExp
        ? new RegExp(expected.source, expected.flags).test(text)
        : text.includes(normaliseText(expected));
    }); },
    async toHaveValue(expected) { await assert('locator to have the expected value', async () => actual instanceof Locator && match(await actual.inputValue(), expected)); },
    async toHaveCount(expected) { await assert(`locator to have ${expected} matches`, async () => actual instanceof Locator && await actual.count() === expected); },
    async toHaveTitle(expected) { await assert('page to have the expected title', async () => actual instanceof Page && match(await actual.title(), expected)); },
    async toHaveURL(expected) { await assert('page to have the expected URL', async () => actual instanceof Page && match(await actual.url(), expected)); },
  };
  return api;
}
