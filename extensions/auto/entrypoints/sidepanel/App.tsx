import { useMemo, useState, type CSSProperties, type MouseEvent } from 'react';
import { librarySections } from '../lib/search';
import { EditView } from './components/EditView';
import { Library } from './components/Library';
import { Topbar } from './components/Topbar';
import { useModel } from './hooks/useModel';
import { libraryActions } from './lib/libraryActions';

interface RevealOrigin {
  x: number;
  y: number;
}

/** The centre of the clicked control, where the edit view's reveal grows from. */
function originOf(event: MouseEvent<HTMLElement>): RevealOrigin {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function App() {
  const model = useModel();
  const { projection, windowId, submit } = model;
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string>();
  const [origin, setOrigin] = useState<RevealOrigin>();
  const [error, setError] = useState<string>();

  const sections = useMemo(
    () => projection ? librarySections(projection.automations, projection.folders, searchOpen ? query : '') : [],
    [projection, query, searchOpen],
  );

  if (!projection || windowId === undefined) {
    return <div className="loading">Loading</div>;
  }

  const report = (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason));
  const draft = projection.draft;
  const editing = draft !== undefined && draft.windowId === windowId;

  const actions = libraryActions(submit, windowId, (event) => setOrigin(originOf(event)), report);

  const revealStyle = origin
    ? { '--reveal-x': `${origin.x}px`, '--reveal-y': `${origin.y}px` } as CSSProperties
    : undefined;

  return (
    <div className="app">
      <div className={`reveal${editing ? ' is-open' : ''}`} style={revealStyle} aria-hidden="true" />
      {editing ? (
        <EditView key={draft.automationId ?? 'new'} draft={draft} recorder={projection.recorder} model={model} />
      ) : (
        <div className="view list-view">
          <Topbar
            searchOpen={searchOpen}
            query={query}
            undo={projection.undo?.windowId === windowId ? projection.undo : undefined}
            onQueryChange={setQuery}
            onSearchOpenChange={setSearchOpen}
            onUndoChoice={(intent) => submit(intent).catch(report)}
            onCreate={(event) => {
              setOrigin(originOf(event));
              submit({ kind: 'draft.create', windowId }).catch(report);
            }}
            onCreateFolder={() => {
              submit({ kind: 'folder.create' }).then(({ folderId }) => setRenamingFolderId(folderId), report);
            }}
          />
          {draft && (
            <div className="banner">
              <p>An automation is being edited in another window.</p>
              <button className="text-button" type="button" onClick={() => submit({ kind: 'draft.cancel' }).catch(report)}>
                Discard
              </button>
            </div>
          )}
          {error && (
            <div className="banner is-error" role="alert">
              <p>{error}</p>
              <button className="text-button" type="button" onClick={() => setError(undefined)}>Dismiss</button>
            </div>
          )}
          <Library
            sections={sections}
            runs={projection.runs}
            searching={searchOpen && query.trim() !== ''}
            empty={projection.automations.length === 0 && projection.folders.length === 0}
            renamingFolderId={renamingFolderId}
            onRenamingDone={() => setRenamingFolderId(undefined)}
            actions={actions}
          />
        </div>
      )}
    </div>
  );
}
