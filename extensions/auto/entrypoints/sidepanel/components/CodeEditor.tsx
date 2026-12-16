import { useEffect, useRef, type RefObject } from 'react';
import type { CodeDiagnostic, InputFile, ViewEdit } from '../../lib/model';
import { DARK_THEME, LIGHT_THEME, configureMonaco, declareInputFiles, monaco } from '../lib/monaco';
import type { RunMark } from '../lib/runMark';

/** What other views of the code, such as the flowchart, do through the editor, which holds the undo history. */
export interface CodeEditorHandle {
  /** Puts the cursor at the end of a line, which moves the record point there. */
  moveCursorTo(line: number): void;
  undo(): void;
  redo(): void;
  focus(): void;
}

interface CodeEditorProps {
  code: string;
  /** The latest of this view's edits that `code` includes. */
  viewEdit?: ViewEdit;
  clientId?: string;
  diagnostics: CodeDiagnostic[];
  inputFiles: readonly InputFile[];
  placeholder: string;
  /** The line recording continues from, marked when `showRecordPoint` is set. */
  recordAt?: number;
  showRecordPoint: boolean;
  /** Shows the code without letting the user change it, as while it runs. */
  readOnly?: boolean;
  /** The lines a run pauses before, marked in the gutter. */
  breakpoints: readonly number[];
  /** The line a run is on or failed on, which is highlighted and kept in view. */
  runMark?: RunMark;
  handleRef?: RefObject<CodeEditorHandle | null>;
  /** `base` is the code the edit was made to, so the model can rebase it onto changes this view has not seen yet. */
  onChange(code: string, base: string, seq: number): void;
  /** The user moved the cursor to another line. */
  onCursorLine(line: number): void;
  /** The user clicked the gutter beside a line to set or clear a breakpoint there. */
  onToggleBreakpoint(line: number): void;
}

const DARK_QUERY = '(prefers-color-scheme: dark)';
const MARKER_OWNER = 'playwright';

/** The smallest single edit that turns `from` into `to`, so cursors and undo survive. */
function minimalEdit(model: monaco.editor.ITextModel, from: string, to: string): monaco.editor.IIdentifiedSingleEditOperation {
  let start = 0;
  const shortest = Math.min(from.length, to.length);
  while (start < shortest && from[start] === to[start]) start++;
  let end = 0;
  while (end < shortest - start && from[from.length - 1 - end] === to[to.length - 1 - end]) end++;
  const range = monaco.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(from.length - end));
  return { range, text: to.slice(start, to.length - end), forceMoveMarkers: true };
}

const READ_ONLY_MESSAGE = { value: 'Stop the run to edit this automation.' };

/** A line's glyph margin decoration: a breakpoint, or a faint one where the pointer offers to set one. */
function glyph(line: number, className: string, hoverMessage?: string): monaco.editor.IModelDeltaDecoration {
  return {
    range: new monaco.Range(line, 1, line, 1),
    options: {
      glyphMarginClassName: className,
      glyphMarginHoverMessage: hoverMessage === undefined ? undefined : { value: hoverMessage },
      stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
    },
  };
}

/** The height of the gap that marks where recorded steps go between two lines. */
const RECORD_POINT_GAP_PX = 6;

/** Where recorded steps go: into a blank line they fill, or into a gap after a line, where line 0 is the top. */
type RecordPoint = { placement: 'fill' | 'after'; line: number };

/** Where recording adds code: filling the record line when it is blank, otherwise after it; the end of the code when unset. */
function recordPointOf(model: monaco.editor.ITextModel, recordAt: number | undefined): RecordPoint {
  const lineCount = model.getLineCount();
  const line = Math.min(Math.max(recordAt ?? lineCount, 0), lineCount);
  const blank = line > 0 && model.getLineContent(line).trim() === '';
  return { placement: blank ? 'fill' : 'after', line };
}

/** An empty element for the record point marker. */
function recordPointElement(className: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  return element;
}

/**
 * Marks the record point: a blank line by its background, and the gap between two lines as a thin zone. A zone,
 * unlike a whole-line decoration, is drawn once when its line wraps onto several rows.
 */
function markRecordPoint(editor: monaco.editor.IStandaloneCodeEditor, decorations: monaco.editor.IEditorDecorationsCollection) {
  let zone: { id: string; point: RecordPoint } | undefined;
  return (point: RecordPoint | undefined) => {
    decorations.set(point?.placement === 'fill' ? [{
      range: new monaco.Range(point.line, 1, point.line, 1),
      options: { isWholeLine: true, className: 'record-point is-fill', linesDecorationsClassName: 'record-point-gutter' },
    }] : []);
    const gap = point?.placement === 'after' ? point : undefined;
    if (zone?.point.line === gap?.line) return;
    editor.changeViewZones((accessor) => {
      if (zone) accessor.removeZone(zone.id);
      const gutter = recordPointElement('record-point-gutter is-gap');
      // The dot sits in the decorations column, as it does beside a blank line.
      gutter.style.setProperty('--record-point-left', `${editor.getLayoutInfo().decorationsLeft}px`);
      zone = gap && {
        point: gap,
        id: accessor.addZone({
          afterLineNumber: gap.line,
          heightInPx: RECORD_POINT_GAP_PX,
          domNode: recordPointElement(`record-point ${gap.line === 0 ? 'is-before' : 'is-after'}`),
          marginDomNode: gutter,
          suppressMouseDown: true,
        }),
      };
    });
  };
}

export function CodeEditor({
  code,
  viewEdit,
  clientId,
  diagnostics,
  inputFiles,
  placeholder,
  recordAt,
  showRecordPoint,
  readOnly = false,
  breakpoints,
  runMark,
  handleRef,
  onChange,
  onCursorLine,
  onToggleBreakpoint,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | undefined>(undefined);
  /** Set while the model's code is applied, which is not a user edit. */
  const applyingRef = useRef(false);
  const seqRef = useRef(0);
  const valueRef = useRef(code);
  const markRef = useRef<(point: RecordPoint | undefined) => void>(undefined);
  const breakpointsRef = useRef<monaco.editor.IEditorDecorationsCollection | undefined>(undefined);
  const runLineRef = useRef<monaco.editor.IEditorDecorationsCollection | undefined>(undefined);
  const callbacksRef = useRef({ onChange, onCursorLine, onToggleBreakpoint });
  callbacksRef.current = { onChange, onCursorLine, onToggleBreakpoint };
  const recordAtRef = useRef(recordAt);
  recordAtRef.current = recordAt;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    configureMonaco();
    const dark = window.matchMedia(DARK_QUERY);
    const model = monaco.editor.createModel(code, 'typescript', monaco.Uri.parse(`file:///automation-${crypto.randomUUID()}.ts`));
    const editor = monaco.editor.create(host, {
      model,
      theme: dark.matches ? DARK_THEME : LIGHT_THEME,
      automaticLayout: true,
      fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
      fontSize: 12.5,
      lineHeight: 19,
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 6,
      glyphMargin: true,
      readOnly,
      readOnlyMessage: READ_ONLY_MESSAGE,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      padding: { top: 10, bottom: 10 },
      renderLineHighlight: 'line',
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
      tabSize: 2,
      wordWrap: 'on',
      fixedOverflowWidgets: true,
      quickSuggestions: { other: true, comments: false, strings: true },
      suggestOnTriggerCharacters: true,
      placeholder,
    });
    editorRef.current = editor;
    markRef.current = markRecordPoint(editor, editor.createDecorationsCollection());
    breakpointsRef.current = editor.createDecorationsCollection();
    runLineRef.current = editor.createDecorationsCollection();
    const hint = editor.createDecorationsCollection();
    const changes = model.onDidChangeContent(() => {
      const base = valueRef.current;
      valueRef.current = model.getValue();
      if (applyingRef.current) return;
      seqRef.current += 1;
      callbacksRef.current.onChange(valueRef.current, base, seqRef.current);
    });
    const followCursor = (line: number) => {
      if (line !== recordAtRef.current) callbacksRef.current.onCursorLine(line);
    };
    const cursor = editor.onDidChangeCursorPosition(({ position }) => {
      if (!applyingRef.current) followCursor(position.lineNumber);
    });
    // A click where the cursor already is moves no cursor, yet takes the record point back there after recording moved it.
    const clicks = editor.onMouseDown(({ target }) => {
      if (!target.position) return;
      if (target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) {
        hint.clear();
        callbacksRef.current.onToggleBreakpoint(target.position.lineNumber);
        return;
      }
      followCursor(target.position.lineNumber);
    });
    // As in VS Code, a faint breakpoint shows in the gutter where a click would set one.
    const hover = editor.onMouseMove(({ target }) => {
      const line = target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ? target.position?.lineNumber : undefined;
      const marked = line !== undefined && (breakpointsRef.current?.getRanges() ?? []).some((range) => range.startLineNumber === line);
      hint.set(line === undefined || marked ? [] : [glyph(line, 'breakpoint-glyph is-hint')]);
    });
    const leave = editor.onMouseLeave(() => hint.clear());
    const toggleAtCursor = editor.addAction({
      id: 'auto.toggleBreakpoint',
      label: 'Toggle Breakpoint',
      keybindings: [monaco.KeyCode.F9],
      run: (target) => callbacksRef.current.onToggleBreakpoint(target.getPosition()?.lineNumber ?? 1),
    });
    if (handleRef) {
      handleRef.current = {
        moveCursorTo(line) {
          const lineNumber = Math.min(Math.max(line, 1), model.getLineCount());
          editor.setPosition({ lineNumber, column: model.getLineMaxColumn(lineNumber) });
          editor.revealLineInCenterIfOutsideViewport(lineNumber);
        },
        undo: () => editor.trigger('flowchart', 'undo', null),
        redo: () => editor.trigger('flowchart', 'redo', null),
        focus: () => editor.focus(),
      };
    }
    const followTheme = (event: MediaQueryListEvent) => monaco.editor.setTheme(event.matches ? DARK_THEME : LIGHT_THEME);
    dark.addEventListener('change', followTheme);
    return () => {
      dark.removeEventListener('change', followTheme);
      if (handleRef) handleRef.current = null;
      cursor.dispose();
      clicks.dispose();
      hover.dispose();
      leave.dispose();
      toggleAtCursor.dispose();
      changes.dispose();
      editor.dispose();
      model.dispose();
      editorRef.current = undefined;
    };
    // The editor is created once; later code arrives through the effect below.
  }, []);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    // Until the model includes everything typed here, its code would undo the newest keystrokes.
    const typedSinceModel = seqRef.current > 0 && !(viewEdit !== undefined && viewEdit.clientId === clientId && viewEdit.seq >= seqRef.current);
    if (typedSinceModel) return;
    const current = model.getValue();
    if (current === code) return;
    applyingRef.current = true;
    try {
      model.pushStackElement();
      model.pushEditOperations(editorRef.current?.getSelections() ?? [], [minimalEdit(model, current, code)], () => null);
      model.pushStackElement();
    } finally {
      applyingRef.current = false;
    }
  }, [code, viewEdit, clientId]);

  useEffect(() => {
    editorRef.current?.updateOptions({ placeholder });
  }, [placeholder]);

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly });
  }, [readOnly]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    const lineCount = model.getLineCount();
    breakpointsRef.current?.set(breakpoints.filter((line) => line <= lineCount).map((line) => glyph(line, 'breakpoint-glyph', 'Click to remove the breakpoint')));
  }, [breakpoints, code]);

  const runLine = runMark?.line;
  const runState = runMark?.state;
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    if (runLine === undefined || runState === undefined || runLine > model.getLineCount()) {
      runLineRef.current?.clear();
      return;
    }
    runLineRef.current?.set([{
      range: new monaco.Range(runLine, 1, runLine, 1),
      options: { isWholeLine: true, className: `run-line is-${runState}`, lineNumberClassName: `run-line-number is-${runState}` },
    }]);
  }, [runLine, runState, code]);

  // Only a run moving on scrolls to it, not typing elsewhere in the code.
  useEffect(() => {
    const editor = editorRef.current;
    if (runLine !== undefined && runLine <= (editor?.getModel()?.getLineCount() ?? 0)) editor?.revealLineInCenterIfOutsideViewport(runLine);
  }, [runLine, runState]);

  useEffect(() => {
    const declarations = declareInputFiles(inputFiles);
    return () => declarations.dispose();
  }, [inputFiles]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    const mark = () => markRef.current?.(showRecordPoint ? recordPointOf(model, recordAt) : undefined);
    mark();
    // Typing can blank or fill the marked line, which changes how it is marked.
    const changes = model.onDidChangeContent(mark);
    return () => changes.dispose();
  }, [recordAt, showRecordPoint]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(model, MARKER_OWNER, diagnostics.map(({ line, message }) => {
      const lineNumber = Math.min(Math.max(line, 1), model.getLineCount());
      return {
        severity: monaco.MarkerSeverity.Error,
        message,
        startLineNumber: lineNumber,
        startColumn: model.getLineFirstNonWhitespaceColumn(lineNumber) || 1,
        endLineNumber: lineNumber,
        endColumn: model.getLineMaxColumn(lineNumber),
      };
    }));
    // New code with the same diagnostics still re-marks whole lines, which Monaco's markers stop covering as text is edited.
  }, [diagnostics, code]);

  return <div className="editor-host" ref={hostRef} />;
}
