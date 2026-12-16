import { Braces } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { mergeParts, type FlowVariable, type TextPart } from '../../lib/flow';

/** Keeps a caret place beside a variable with no text next to it, where Chromium cannot otherwise put one. */
const CARET_KEEPER = '\u200B';

interface VariableTextInputProps {
  label: string;
  parts: readonly TextPart[];
  /** The variables it can use, which the menu offers. */
  variables: readonly FlowVariable[];
  /** Why the last value could not be written. */
  error?: string;
  className?: string;
  /** Leaving the field, or Enter, gives its parts. */
  onCommit(parts: TextPart[]): void;
  /** Escape put the value back. */
  onRevert(): void;
}

/** The menu of variables: open after `{` and what follows it before the caret, or from the button with no `{`. */
interface MenuState {
  /** What follows the `{`, or undefined when the button opened the menu. */
  query?: string;
  active: number;
}

/**
 * A one-line text field whose text can hold variables as tokens. Typing `{` or pressing the button offers the
 * variables; picking one puts its token at the caret.
 */
export function VariableTextInput({ label, parts, variables, error, className, onCommit, onRevert }: VariableTextInputProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuState>();
  const revertedRef = useRef(false);
  const id = useId();
  const listId = `${id}-variables`;

  // The chart parses the code again on every change; the field only fills again when its own value changes, so typing
  // in it survives changes elsewhere, such as recorded steps.
  const latestRef = useRef({ parts, variables });
  latestRef.current = { parts, variables };
  const partsKey = JSON.stringify(parts);
  useLayoutEffect(() => {
    if (editorRef.current) render(editorRef.current, latestRef.current.parts, latestRef.current.variables);
  }, [partsKey]);

  const matches = menu ? matching(variables, menu.query ?? '') : [];
  const open = menu !== undefined && matches.length > 0;
  const active = open ? Math.min(menu.active, matches.length - 1) : -1;

  /** Opens, filters or closes the menu from the text before the caret; a change closes a menu the button opened. */
  const follow = () => {
    const query = braceQuery(editorRef.current!);
    setMenu((current) => (query === undefined ? undefined : { query, active: current?.query === query ? current.active : 0 }));
  };

  const pick = (variable: FlowVariable) => {
    const editor = editorRef.current!;
    insertToken(editor, variable, menu?.query);
    setMenu(undefined);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setMenu({ ...menu, active: (active + step + matches.length) % matches.length });
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pick(matches[active]!);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMenu(undefined);
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) setMenu(undefined);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      revertedRef.current = true;
      render(event.currentTarget, parts, variables);
      onRevert();
      event.currentTarget.blur();
    } else if ((event.key === 'Backspace' || event.key === 'Delete') && removeTokenBeside(event.currentTarget, event.key === 'Backspace')) {
      event.preventDefault();
      follow();
    }
  };

  const showMenu = () => {
    const editor = editorRef.current!;
    if (document.activeElement !== editor) {
      editor.focus();
      placeCaretAtEnd(editor);
    }
    setMenu(menu && menu.query === undefined ? undefined : { active: 0 });
  };

  return (
    <div className={`flow-variable-field${error ? ' is-invalid' : ''}${className ? ` ${className}` : ''}`}>
      <div
        ref={editorRef}
        className="flow-variable-input"
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        role="textbox"
        aria-label={label}
        aria-invalid={error !== undefined}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        title={error}
        spellCheck={false}
        onInput={follow}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') follow();
        }}
        onPaste={(event) => {
          // Pasted text stays on one line, like an input's.
          event.preventDefault();
          document.execCommand('insertText', false, event.clipboardData.getData('text/plain').replace(/\s*[\r\n]+\s*/g, ' '));
        }}
        onBlur={(event) => {
          setMenu(undefined);
          if (revertedRef.current) {
            revertedRef.current = false;
            return;
          }
          onCommit(readParts(event.currentTarget));
        }}
      />
      {variables.length > 0 && (
        <button
          className="flow-variable-button"
          type="button"
          aria-label="Insert a variable"
          aria-haspopup="listbox"
          title="Insert a variable"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            showMenu();
          }}
        >
          <Braces size={12} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
      {open && (
        <VariableMenu
          id={listId}
          anchor={editorRef.current!.parentElement!}
          variables={matches}
          active={active}
          onHover={(index) => setMenu({ ...menu, active: index })}
          onPick={pick}
        />
      )}
    </div>
  );
}

/** The variables whose names hold `query`, those starting with it first. */
function matching(variables: readonly FlowVariable[], query: string): FlowVariable[] {
  const lower = query.toLowerCase();
  const found = variables.filter((variable) => variable.name.toLowerCase().includes(lower));
  return [...found.filter((variable) => variable.name.toLowerCase().startsWith(lower)), ...found.filter((variable) => !variable.name.toLowerCase().startsWith(lower))];
}

/** The list of variables under the field, outside the chart so the chart's edges do not clip it. */
function VariableMenu({ id, anchor, variables, active, onHover, onPick }: {
  id: string;
  anchor: HTMLElement;
  variables: readonly FlowVariable[];
  active: number;
  onHover(index: number): void;
  onPick(variable: FlowVariable): void;
}) {
  const [place, setPlace] = useState(() => placeUnder(anchor));
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => setPlace(placeUnder(anchor));
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [anchor]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${active}`)}`)?.scrollIntoView({ block: 'nearest' });
  }, [id, active]);
  return createPortal(
    <div
      ref={listRef}
      id={id}
      className="flow-variable-menu"
      role="listbox"
      aria-label="Variables"
      style={place}
      onMouseDown={(event) => event.preventDefault()}
    >
      {variables.map((variable, index) => (
        <div
          key={variable.name}
          id={`${id}-${index}`}
          className="flow-variable-option"
          role="option"
          aria-selected={index === active}
          onMouseEnter={() => onHover(index)}
          onClick={(event) => {
            event.stopPropagation();
            onPick(variable);
          }}
        >
          <span className="flow-token is-option">{variable.name}</span>
          <span className="flow-variable-detail">{variable.detail}</span>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** Where the menu goes: under the field, or above it when there is no room below. */
function placeUnder(anchor: HTMLElement): React.CSSProperties {
  const box = anchor.getBoundingClientRect();
  const width = Math.min(Math.max(box.width, 260), window.innerWidth - 16);
  const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
  const below = window.innerHeight - box.bottom;
  return below >= 140 || below >= box.top
    ? { left, width, top: box.bottom + 4, maxHeight: Math.max(80, below - 12) }
    : { left, width, bottom: window.innerHeight - box.top + 4, maxHeight: Math.max(80, box.top - 12) };
}

/** A variable's token. */
function token(variable: FlowVariable | string): HTMLSpanElement {
  const name = typeof variable === 'string' ? variable : variable.name;
  const span = document.createElement('span');
  span.className = 'flow-token';
  span.contentEditable = 'false';
  span.dataset.variable = name;
  span.textContent = name;
  if (typeof variable !== 'string') span.title = variable.detail;
  return span;
}

/** Fills the field with parts. */
function render(editor: HTMLElement, parts: readonly TextPart[], variables: readonly FlowVariable[]) {
  const byName = new Map(variables.map((variable) => [variable.name, variable]));
  editor.replaceChildren(...parts.map((part) => part.type === 'text' ? document.createTextNode(part.text) : token(byName.get(part.name) ?? part.name)));
  keepCaretPlaces(editor);
}

/** Whether a node is a variable's token. */
function isToken(node: Node | null): node is HTMLElement {
  return node instanceof HTMLElement && node.dataset.variable !== undefined;
}

/** Puts a caret keeper on each side of a token that has no text there. */
function keepCaretPlaces(editor: HTMLElement) {
  const bare = (node: Node | null) => node?.nodeType !== Node.TEXT_NODE || node.textContent === '';
  for (const child of [...editor.childNodes]) {
    if (!isToken(child)) continue;
    if (bare(child.previousSibling)) child.before(CARET_KEEPER);
    if (bare(child.nextSibling)) child.after(CARET_KEEPER);
  }
}

/** The field's text and variables. */
function readParts(editor: HTMLElement): TextPart[] {
  const parts: TextPart[] = [];
  const visit = (node: Node) => {
    if (isToken(node)) parts.push({ type: 'variable', name: node.dataset.variable! });
    else if (node.nodeType === Node.TEXT_NODE) parts.push({ type: 'text', text: (node.textContent ?? '').replaceAll(CARET_KEEPER, '').replace(/[\r\n]+/g, ' ') });
    else node.childNodes.forEach(visit);
  };
  editor.childNodes.forEach(visit);
  return mergeParts(parts);
}

/** The text between a `{` and the caret, when the caret follows one with only name characters between. */
function braceQuery(editor: HTMLElement): string | undefined {
  const selection = window.getSelection();
  if (!selection || !selection.isCollapsed || selection.rangeCount === 0) return undefined;
  const { startContainer, startOffset } = selection.getRangeAt(0);
  if (startContainer.nodeType !== Node.TEXT_NODE || !editor.contains(startContainer)) return undefined;
  const before = (startContainer.textContent ?? '').slice(0, startOffset);
  return /\{([\p{L}\p{N}_$.]*)$/u.exec(before)?.[1];
}

/** Puts a variable's token at the caret, in place of `{` and `query` before it when the brace opened the menu. */
function insertToken(editor: HTMLElement, variable: FlowVariable, query: string | undefined) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !editor.contains(selection.anchorNode)) placeCaretAtEnd(editor);
  const range = window.getSelection()!.getRangeAt(0);
  if (query !== undefined && range.startContainer.nodeType === Node.TEXT_NODE) {
    range.setStart(range.startContainer, Math.max(0, range.startOffset - query.length - 1));
  }
  range.deleteContents();
  const span = token(variable);
  range.insertNode(span);
  keepCaretPlaces(editor);
  const caret = document.createRange();
  // At the start of the text after the token, so typing goes right after it.
  caret.setStart(span.nextSibling!, 0);
  caret.collapse(true);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(caret);
  editor.normalize();
}

/** Removes the token next to the caret, back or forward, skipping caret keepers; whether there was one. */
function removeTokenBeside(editor: HTMLElement, back: boolean): boolean {
  const selection = window.getSelection();
  if (!selection || !selection.isCollapsed || selection.rangeCount === 0) return false;
  const { startContainer: node, startOffset: offset } = selection.getRangeAt(0);
  let sibling: Node | null;
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    const beside = back ? text.slice(0, offset) : text.slice(offset);
    if (beside.replaceAll(CARET_KEEPER, '') !== '') return false;
    sibling = back ? node.previousSibling : node.nextSibling;
  } else if (node === editor) {
    sibling = back ? node.childNodes[offset - 1] ?? null : node.childNodes[offset] ?? null;
  } else {
    return false;
  }
  if (!isToken(sibling)) return false;
  const caret = document.createRange();
  if (back) caret.setStartBefore(sibling);
  else caret.setStartAfter(sibling);
  sibling.remove();
  caret.collapse(true);
  selection.removeAllRanges();
  selection.addRange(caret);
  keepCaretPlaces(editor);
  return true;
}

/** Puts the caret after everything in the field. */
function placeCaretAtEnd(editor: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}
