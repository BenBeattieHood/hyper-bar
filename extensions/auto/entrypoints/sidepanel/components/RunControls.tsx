import { LoaderCircle, Pause, Play, Square, StepForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RunState, RunVariable } from '../../lib/model';
import type { ModelApi } from '../hooks/useModel';

interface RunControlsProps {
  automationId: string;
  run: RunState;
  submit: ModelApi['submit'];
  onError(reason: unknown): void;
}

/** What a run is doing, announced when it changes, and the line it is on, which changes too often to announce. */
function runStatus(run: RunState): { state: string; where?: string } {
  if (run.input) return { state: `Waiting for ${run.input.fileName}` };
  const where = run.line === undefined ? undefined : ` at line ${run.line}`;
  if (run.paused) return { state: 'Paused', where };
  if (run.pausing) return { state: 'Pausing', where };
  return run.line === undefined ? { state: 'Starting' } : { state: 'Running', where };
}

/**
 * Where an automation that is open read-only stands in its run, with buttons to pause or continue, step and stop it.
 * The buttons stay in place and are never disabled, which would take the keyboard focus away as the run moves on.
 */
export function RunBar({ automationId, run, submit, onError }: RunControlsProps) {
  const send = (kind: 'run.pause' | 'run.continue' | 'run.step' | 'run.stop') => submit({ kind, automationId }).catch(onError);
  const paused = run.paused !== undefined;
  const { state, where } = runStatus(run);
  return (
    <div className={`run-bar${paused ? ' is-paused' : ''}`} role="toolbar" aria-label="Run">
      <span className="run-bar-status">
        {paused ? <Pause className="run-bar-icon" size={14} strokeWidth={2.2} aria-hidden="true" />
          : <LoaderCircle className="run-bar-icon spin" size={14} strokeWidth={2.2} aria-hidden="true" />}
        <span className="run-bar-text"><span role="status">{state}</span>{where}</span>
      </span>
      <button
        className="icon-button is-small is-quiet run-bar-button"
        type="button"
        aria-label={paused ? 'Continue' : 'Pause'}
        title={paused ? 'Continue to the next breakpoint' : 'Pause before the next step'}
        aria-disabled={run.pausing === true}
        onClick={() => {
          if (paused) send('run.continue');
          else if (!run.pausing) send('run.pause');
        }}
      >
        {paused ? <Play size={14} strokeWidth={2} fill="currentColor" /> : <Pause size={14} strokeWidth={2} fill="currentColor" />}
      </button>
      <button
        className="icon-button is-small is-quiet run-bar-button"
        type="button"
        aria-label="Step"
        title={paused ? 'Run to the next line, then pause' : 'Pause the run to step through it'}
        aria-disabled={!paused}
        onClick={() => {
          if (paused) send('run.step');
        }}
      >
        <StepForward size={15} strokeWidth={2} />
      </button>
      <button className="icon-button is-small is-quiet run-bar-button is-stop" type="button" aria-label="Stop" title="Stop the run" onClick={() => send('run.stop')}>
        <Square size={11} strokeWidth={0} fill="currentColor" />
      </button>
    </div>
  );
}

/** The variables in scope where the run paused; a value can be set by typing it as code, such as `'Ann'` or `3`. */
export function RunVariables({ automationId, run, submit }: Omit<RunControlsProps, 'onError'>) {
  const variables = run.paused?.variables ?? [];
  return (
    <section className="run-variables" aria-label="Variables">
      <h2 className="run-variables-title">Variables</h2>
      {variables.length === 0 ? (
        <p className="run-variables-empty">No variables are in scope here.</p>
      ) : (
        <dl className="run-variables-list">
          {variables.map((variable) => (
            <VariableRow
              key={variable.name}
              variable={variable}
              onSet={(value) => submit({ kind: 'run.setVariable', automationId, name: variable.name, value })}
            />
          ))}
        </dl>
      )}
    </section>
  );
}

/** A variable's name and value, which becomes a field to type a new value in when clicked. */
function VariableRow({ variable, onSet }: { variable: RunVariable; onSet(value: string): Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(variable.value);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Whether the field is open, so the blur of a field that just closed sets nothing. */
  const openRef = useRef(false);
  /** Set from the first Enter or blur until the value is set, ahead of `saving`, so a second sets nothing. */
  const savingRef = useRef(false);

  useEffect(() => {
    openRef.current = editing;
    if (!editing) setText(variable.value);
  }, [variable.value, editing]);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  const close = () => {
    openRef.current = false;
    setEditing(false);
    setProblem(undefined);
  };

  const commit = () => {
    if (savingRef.current || !openRef.current) return;
    if (text.trim() === variable.value) {
      close();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    onSet(text).then(close, (reason: unknown) => setProblem(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
  };

  return (
    <div className="run-variable">
      <dt className="run-variable-name">{variable.name}</dt>
      <dd className="run-variable-value">
        {editing ? (
          <input
            ref={inputRef}
            className={`run-variable-input${problem ? ' is-invalid' : ''}`}
            aria-label={`Value of ${variable.name}`}
            aria-invalid={problem !== undefined}
            spellCheck={false}
            value={text}
            readOnly={saving}
            onChange={(event) => {
              setText(event.target.value);
              setProblem(undefined);
            }}
            // Leaving the field sets what was typed, as Enter does; a value that is not one stays open to fix.
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit();
              if (event.key === 'Escape') close();
            }}
          />
        ) : (
          <button className="run-variable-show" type="button" title="Click to change" aria-label={`${variable.name} is ${variable.value}. Change it`} onClick={() => setEditing(true)}>
            {variable.value}
          </button>
        )}
        {problem && <p className="run-variable-problem" role="alert">{problem}</p>}
      </dd>
    </div>
  );
}
