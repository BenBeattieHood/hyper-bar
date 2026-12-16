import { Check, ChevronDown, Circle, CircleAlert, CirclePause, FileSpreadsheet, Folder as FolderIcon, LoaderCircle, Play, Square, Trash2, Workflow, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import type { Automation, Folder, RunInputRequest, RunState } from '../../lib/model';
import type { LibrarySection } from '../../lib/search';

const DRAG_TYPE = 'application/x-auto-automation';

export interface LibraryActions {
  open(automation: Automation, event: MouseEvent<HTMLElement>): void;
  run(automation: Automation): void;
  dismissRun(automation: Automation): void;
  /** Answers a running automation's request for an input file with the chosen file's text. */
  provideInput(automation: Automation, requestId: string, text: string): void;
  stop(automation: Automation): void;
  continueRun(automation: Automation): void;
  remove(automation: Automation): void;
  move(automationId: string, folderId: string | undefined): void;
  toggleFolder(folder: Folder): void;
  renameFolder(folder: Folder, title: string): void;
  removeFolder(folder: Folder): void;
}

interface LibraryProps {
  sections: LibrarySection[];
  runs: Record<string, RunState>;
  searching: boolean;
  empty: boolean;
  renamingFolderId?: string;
  onRenamingDone(): void;
  actions: LibraryActions;
}

export function Library({ sections, runs, searching, empty, renamingFolderId, onRenamingDone, actions }: LibraryProps) {
  if (empty) {
    return (
      <EmptyState
        icon={<Workflow className="empty-icon" size={28} strokeWidth={1.6} />}
        title="No automations yet"
        body="Press + to record your clicks on the current tab as a automation."
      />
    );
  }
  if (searching && sections.length === 0) {
    return <EmptyState title="No matches" body="No automation title or folder matches your search." />;
  }
  return (
    <div className="library" role="tree" aria-label="Automations">
      {sections.map((section) => section.folder ? (
        <FolderSection
          key={section.folder.id}
          section={section}
          folder={section.folder}
          runs={runs}
          searching={searching}
          renaming={renamingFolderId === section.folder.id}
          onRenamingDone={onRenamingDone}
          actions={actions}
        />
      ) : (
        <DropZone key="root" className="section root-section" onDropAutomation={(id) => actions.move(id, undefined)}>
          {section.automations.map((automation) => (
            <AutomationItem key={automation.id} automation={automation} run={runs[automation.id]} actions={actions} />
          ))}
        </DropZone>
      ))}
    </div>
  );
}

/** What the library shows instead of a tree when there is nothing to list. */
function EmptyState({ icon, title, body }: { icon?: ReactNode; title: string; body: string }) {
  return (
    <div className="library">
      <div className="empty">
        {icon}
        <p className="empty-title">{title}</p>
        <p className="empty-body">{body}</p>
      </div>
    </div>
  );
}

function FolderSection({ section, folder, runs, searching, renaming, onRenamingDone, actions }: {
  section: LibrarySection;
  folder: Folder;
  runs: Record<string, RunState>;
  searching: boolean;
  renaming: boolean;
  onRenamingDone(): void;
  actions: LibraryActions;
}) {
  const [editing, setEditing] = useState(renaming);
  useEffect(() => {
    if (renaming) setEditing(true);
  }, [renaming]);

  const finish = (title?: string) => {
    setEditing(false);
    onRenamingDone();
    if (title !== undefined && title.trim() && title.trim() !== folder.title) actions.renameFolder(folder, title.trim());
  };

  return (
    <section className="section" role="treeitem" aria-expanded={section.expanded}>
      <DropZone className="folder-row" onDropAutomation={(id) => actions.move(id, folder.id)}>
        {editing ? (
          <FolderNameInput initial={folder.title} onDone={finish} />
        ) : (
          <button
            className="folder-toggle"
            type="button"
            disabled={searching}
            onClick={() => actions.toggleFolder(folder)}
            onDoubleClick={() => setEditing(true)}
            title="Double-click to rename"
          >
            <ChevronDown className={`folder-chevron${section.expanded ? '' : ' is-collapsed'}`} size={15} strokeWidth={2} />
            <FolderIcon size={15} strokeWidth={1.9} />
            <span className="automation-title">{folder.title}</span>
            <span className="folder-count">{section.automations.length}</span>
          </button>
        )}
        {!editing && (
          <div className="row-actions">
            <DeleteButton label={`Delete folder ${folder.title}`} onDelete={() => actions.removeFolder(folder)} />
          </div>
        )}
      </DropZone>
      {section.expanded && (
        <div className="folder-children" role="group">
          {section.automations.length === 0 ? (
            <p className="folder-empty">Drag automations here</p>
          ) : section.automations.map((automation) => (
            <AutomationItem key={automation.id} automation={automation} run={runs[automation.id]} actions={actions} />
          ))}
        </div>
      )}
    </section>
  );
}

function FolderNameInput({ initial, onDone }: { initial: string; onDone(title?: string): void }) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const done = (title?: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(title);
  };
  return (
    <input
      ref={ref}
      className="folder-name-input"
      aria-label="Folder name"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => done(value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') done(value);
        if (event.key === 'Escape') done();
      }}
    />
  );
}

function AutomationItem({ automation, run, actions }: { automation: Automation; run?: RunState; actions: LibraryActions }) {
  const [dragging, setDragging] = useState(false);
  const running = run?.status === 'running';
  return (
    <div className="automation-item" role="treeitem">
      <div
        className={`automation-row${dragging ? ' is-dragging' : ''}`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, automation.id);
          event.dataTransfer.effectAllowed = 'move';
          setDragging(true);
        }}
        onDragEnd={() => setDragging(false)}
      >
        <button
          className={`icon-button is-small is-quiet play-button${run ? ` is-${run.status}` : ''}${run?.paused ? ' is-paused' : ''}`}
          type="button"
          title={running ? `${run.paused ? 'Paused' : 'Running'} on the current tab. Click to stop.` : 'Run on the current tab'}
          aria-label={`${running ? 'Stop' : 'Run'} ${automation.title}`}
          onClick={(event) => {
            // The second click of a double click would land on the stop button the first one showed.
            if (event.detail > 1) return;
            if (running) actions.stop(automation);
            else actions.run(automation);
          }}
        >
          {running ? <StopRing paused={run.paused !== undefined} />
            : run?.status === 'passed' ? <Check size={16} strokeWidth={2.2} />
            : run?.status === 'failed' ? <CircleAlert size={16} strokeWidth={2} />
            : <Play size={15} strokeWidth={2} fill="currentColor" />}
        </button>
        <button
          className="automation-open"
          type="button"
          title="Edit"
          onClick={(event) => actions.open(automation, event)}
        >
          <span className="automation-title">{automation.title}</span>
        </button>
        <div className="row-actions">
          <DeleteButton
            label={`Delete ${automation.title}`}
            disabledTitle={running ? 'Stop the run to delete this automation' : undefined}
            onDelete={() => actions.remove(automation)}
          />
        </div>
      </div>
      {running && run.input && <RunInputPrompt automation={automation} request={run.input} actions={actions} />}
      {running && run.paused && !run.input && (
        <div className="run-paused" role="status">
          <CirclePause className="run-paused-icon" size={16} strokeWidth={1.9} aria-hidden="true" />
          <p className="run-paused-text">{run.line === undefined ? 'Paused' : `Paused at line ${run.line}`}</p>
          <button className="button is-small is-primary" type="button" onClick={() => actions.continueRun(automation)}>
            Continue
          </button>
        </div>
      )}
      {run?.status === 'failed' && (
        <div className="run-error" role="alert">
          <p className="run-error-text">{run.message ?? 'The automation failed.'}</p>
          <button
            className="icon-button is-small is-quiet"
            type="button"
            aria-label="Dismiss error"
            title="Dismiss"
            onClick={() => actions.dismissRun(automation)}
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      )}
    </div>
  );
}

/** A stop button inside a ring, which spins while the automation runs and rests while it is paused. */
function StopRing({ paused }: { paused: boolean }) {
  return (
    <span className="stop-ring" aria-hidden="true">
      {paused ? <Circle className="stop-ring-track" size={18} strokeWidth={1.8} />
        : <LoaderCircle className="stop-ring-track spin" size={18} strokeWidth={1.8} />}
      <Square className="stop-ring-stop" size={7} strokeWidth={0} fill="currentColor" />
    </span>
  );
}

/** Asks for the CSV a running automation is about to read, and why the last one could not be read. */
function RunInputPrompt({ automation, request, actions }: { automation: Automation; request: RunInputRequest; actions: LibraryActions }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  // A rejected file comes back as a new request, with its own id.
  useEffect(() => setReading(false), [request.requestId]);
  return (
    <div className="run-input" role="alert">
      <FileSpreadsheet className="run-input-icon" size={16} strokeWidth={1.9} aria-hidden="true" />
      <div className="run-input-text">
        <p>Choose the current <strong>{request.fileName}</strong></p>
        {request.error !== undefined && <p className="run-input-error">{request.error}</p>}
      </div>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".csv,text/csv"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          setReading(true);
          file.text().then(
            (text) => actions.provideInput(automation, request.requestId, text),
            () => setReading(false),
          );
        }}
      />
      <div className="run-input-actions">
        <button className="button is-small" type="button" onClick={() => actions.stop(automation)}>
          Stop
        </button>
        <button className="button is-small is-primary" type="button" disabled={reading} onClick={() => inputRef.current?.click()}>
          Choose file
        </button>
      </div>
    </div>
  );
}

/** Deletes at once; the topbar then offers to undo it. `disabledTitle` disables it and says why. */
function DeleteButton({ label, disabledTitle, onDelete }: { label: string; disabledTitle?: string; onDelete(): void }) {
  return (
    <button
      className="icon-button is-small is-quiet delete-button"
      type="button"
      aria-label={label}
      title={disabledTitle ?? 'Delete'}
      disabled={disabledTitle !== undefined}
      onClick={onDelete}
    >
      <Trash2 size={15} strokeWidth={1.9} />
    </button>
  );
}

function DropZone({ className, onDropAutomation, children }: {
  className: string;
  onDropAutomation(automationId: string): void;
  children: ReactNode;
}) {
  const [over, setOver] = useState(0);
  const accepts = (event: DragEvent) => event.dataTransfer.types.includes(DRAG_TYPE);
  return (
    <div
      className={`${className}${over > 0 ? ' is-drop-target' : ''}`}
      onDragEnter={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        setOver((count) => count + 1);
      }}
      onDragOver={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDragLeave={(event) => {
        if (accepts(event)) setOver((count) => Math.max(0, count - 1));
      }}
      onDrop={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        setOver(0);
        const id = event.dataTransfer.getData(DRAG_TYPE);
        if (id) onDropAutomation(id);
      }}
    >
      {children}
    </div>
  );
}
