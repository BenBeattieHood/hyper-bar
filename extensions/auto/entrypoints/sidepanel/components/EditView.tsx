import { CodeXml, Workflow, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TITLE, type Draft, type DraftMode, type RecorderState } from '../../lib/model';
import type { ModelApi } from '../hooks/useModel';
import { draftRun } from '../lib/runMark';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor';
import { FlowchartView } from './FlowchartView';
import { GotoField } from './GotoField';
import { InputFileButton, InputFilesBanner } from './InputFiles';
import { RecordIcon } from './RecordIcon';
import { RunBar, RunVariables } from './RunControls';
import { SegmentedSwitch, type SwitchOption } from './SegmentedSwitch';

type EditorView = 'code' | 'flowchart';

const VIEW_OPTIONS: SwitchOption<EditorView>[] = [
  { value: 'flowchart', label: 'Flowchart', title: 'Show the steps as a flowchart', Icon: Workflow },
  { value: 'code', label: 'Code', title: 'Show the steps as code', Icon: CodeXml },
];

const EDITOR_PLACEHOLDERS: Record<DraftMode, string> = {
  record: 'Click on the page to record steps',
  code: 'Write Playwright steps, or press Record to capture clicks',
};

interface EditViewProps {
  draft: Draft;
  recorder: RecorderState;
  model: ModelApi;
}

export function EditView({ draft, recorder, model }: EditViewProps) {
  const [title, setTitle] = useState(draft.title);
  const [titleFocused, setTitleFocused] = useState(false);
  const [busy, setBusy] = useState<'save' | 'cancel'>();
  const [error, setError] = useState<string>();
  const [view, setView] = useState<EditorView>('flowchart');
  const titleRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<CodeEditorHandle>(null);
  const flowchartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!titleFocused) setTitle(draft.title);
  }, [draft.title, titleFocused]);

  useEffect(() => {
    if (draft.automationId === undefined) titleRef.current?.focus();
  }, [draft.automationId]);

  const fail = (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason));

  const setRecordPoint = (line: number) => model.submit({ kind: 'draft.setRecordPoint', line }).catch(fail);
  const toggleBreakpoint = (line: number) => model.submit({ kind: 'draft.toggleBreakpoint', line }).catch(fail);
  /** The run of the draft's automation, which keeps the draft read-only while it runs, and the line to mark for it. */
  const { run, runMark } = draftRun(model.projection, draft);
  /** The run going on, while the draft is read-only. */
  const running = draft.automationId !== undefined && run?.status === 'running' ? { automationId: draft.automationId, run } : undefined;

  const showCode = (line: number) => {
    setView('code');
    editorRef.current?.moveCursorTo(line);
    requestAnimationFrame(() => editorRef.current?.focus());
  };

  const showView = (next: EditorView) => {
    if (next === 'code') {
      showCode(draft.recordAt ?? 1);
      return;
    }
    setView(next);
    requestAnimationFrame(() => flowchartRef.current?.querySelector<HTMLElement>('.flowchart')?.focus());
  };

  const finish = (kind: 'save' | 'cancel') => {
    setBusy(kind);
    setError(undefined);
    model.submit({ kind: kind === 'save' ? 'draft.save' : 'draft.cancel' }).catch((reason: unknown) => {
      fail(reason);
      setBusy(undefined);
    });
  };

  return (
    <div className="view edit-view">
      <div className="edit-header">
        <input
          ref={titleRef}
          className="title-input"
          aria-label="Automation title"
          placeholder={DEFAULT_TITLE}
          value={title}
          readOnly={running !== undefined}
          onFocus={() => setTitleFocused(true)}
          onBlur={() => setTitleFocused(false)}
          onChange={(event) => {
            setTitle(event.target.value);
            model.submit({ kind: 'draft.setTitle', title: event.target.value }).catch(fail);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        {running !== undefined ? (
          <RunBar automationId={running.automationId} run={running.run} submit={model.submit} onError={fail} />
        ) : draft.mode === 'record' && (
          <RecorderStatus
            recorder={recorder}
            onRetry={() => {
              if (model.windowId !== undefined) model.submit({ kind: 'recorder.retry', windowId: model.windowId }).catch(fail);
            }}
          />
        )}
        {draft.mode === 'record' && (
          <GotoField
            onGoto={(url) => model.submit({ kind: 'draft.goto', url }).then(() => setError(undefined))}
            onError={fail}
          />
        )}
      </div>
      <div className="editor-toolbar">
        {running === undefined && (
          <RecordToggle
            recording={draft.mode === 'record'}
            onToggle={() => model.submit({ kind: 'draft.setMode', mode: draft.mode === 'record' ? 'code' : 'record' }).catch(fail)}
          />
        )}
        <SegmentedSwitch label="Editor view" className="editor-view-switch" options={VIEW_OPTIONS} value={view} onChange={showView} />
        {running === undefined && (
          <InputFileButton
            files={draft.inputFiles}
            onAdd={(fileName, text, functionName) => model.submit({ kind: 'draft.addInputFile', fileName, text, functionName })}
            onError={fail}
          />
        )}
      </div>
      <div className={`editor-frame is-${view}`}>
        <CodeEditor
          handleRef={editorRef}
          code={draft.code}
          viewEdit={draft.viewEdit}
          clientId={model.clientId}
          diagnostics={draft.diagnostics}
          inputFiles={draft.inputFiles}
          placeholder={EDITOR_PLACEHOLDERS[draft.mode]}
          recordAt={draft.recordAt}
          showRecordPoint={draft.mode === 'record'}
          readOnly={running !== undefined}
          breakpoints={draft.breakpoints}
          runMark={runMark}
          onToggleBreakpoint={toggleBreakpoint}
          onChange={(code, base, seq) => {
            model.submit({ kind: 'draft.setCode', code, base, seq }).catch(fail);
          }}
          onCursorLine={setRecordPoint}
        />
        {view === 'flowchart' && (
          <div ref={flowchartRef} className="flowchart-host">
            <InputFilesBanner
              files={draft.inputFiles}
              onRemove={(file) => model.submit({ kind: 'draft.removeInputFile', functionName: file.functionName }).catch(fail)}
              readOnly={running !== undefined}
            />
            <FlowchartView
              code={draft.code}
              inputFiles={draft.inputFiles}
              recording={draft.mode === 'record'}
              recordAt={draft.recordAt}
              readOnly={running !== undefined}
              breakpoints={draft.breakpoints}
              runMark={runMark}
              onToggleBreakpoint={toggleBreakpoint}
              onEdit={(intent) => model.submit(intent)}
              onUndo={() => editorRef.current?.undo()}
              onRedo={() => editorRef.current?.redo()}
              onSelectLine={(line) => editorRef.current?.moveCursorTo(line)}
              onRecordAt={setRecordPoint}
              onShowCode={showCode}
            />
          </div>
        )}
      </div>
      {running?.run.paused && <RunVariables automationId={running.automationId} run={running.run} submit={model.submit} />}
      {draft.automationId !== undefined && run?.status === 'failed' && (
        <div className="run-failed" role="alert">
          <p className="run-failed-text">{run.message ?? 'The automation failed.'}</p>
          <button
            className="icon-button is-small is-quiet"
            type="button"
            aria-label="Dismiss error"
            title="Dismiss"
            onClick={() => model.submit({ kind: 'run.dismiss', automationId: draft.automationId! }).catch(fail)}
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      )}
      {draft.diagnostics.length > 0 && (
        <div className="diagnostics" role="status">
          {draft.diagnostics.slice(0, 1).map(({ line, message }) => (
            <p key={line}>{`Line ${line} cannot run: ${message}`}</p>
          ))}
        </div>
      )}
      <footer className="edit-footer">
        {running === undefined && (
          <button className="button" type="button" disabled={busy !== undefined} onClick={() => finish('cancel')}>
            Cancel
          </button>
        )}
        <p className="edit-error" role="alert">{error}</p>
        {running === undefined ? (
          <button className="button is-primary" type="button" disabled={busy !== undefined} onClick={() => finish('save')}>
            {busy === 'save' ? 'Saving' : 'Save'}
          </button>
        ) : (
          <button className="button" type="button" disabled={busy !== undefined} onClick={() => finish('cancel')}>
            Close
          </button>
        )}
      </footer>
    </div>
  );
}

/** Starts and stops recording clicks on the current tab into the draft at the record point. */
function RecordToggle({ recording, onToggle }: { recording: boolean; onToggle(): void }) {
  return (
    <button
      className="icon-button record-toggle"
      type="button"
      aria-label="Record"
      aria-pressed={recording}
      title={recording ? 'Stop recording clicks on the current tab' : 'Record clicks on the current tab at the record point'}
      onClick={onToggle}
    >
      <RecordIcon />
    </button>
  );
}

function RecorderStatus({ recorder, onRetry }: { recorder: RecorderState; onRetry(): void }) {
  const tab = recorder.tabTitle || recorder.tabUrl || 'the current tab';
  let lead: string;
  let subject: string | undefined;
  switch (recorder.status) {
    case 'recording':
      lead = 'Recording clicks on ';
      subject = tab;
      break;
    case 'starting':
      lead = 'Connecting to ';
      subject = tab;
      break;
    case 'unavailable':
    case 'error':
      lead = recorder.message ?? 'The recorder stopped.';
      break;
    default:
      lead = recorder.message ?? 'Recorder idle';
  }
  const retry = recorder.status !== 'recording' && recorder.status !== 'starting';
  return (
    <div className={`recorder-status is-${recorder.status}`} role="status">
      <span className="recorder-dot" aria-hidden="true" />
      <span className="recorder-text" title={lead + (subject ?? '')}>
        {lead}
        {subject !== undefined && <strong>{subject}</strong>}
      </span>
      {retry && <button className="text-button" type="button" onClick={onRetry}>Retry</button>}
    </div>
  );
}
