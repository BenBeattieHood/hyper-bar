import { browser } from 'wxt/browser';
import { emptyModel, type AutoModel, type AutoProjection, type Automation, type Draft, type Folder, type InputFile } from './model';
import { unwrapTestBody } from './testSource';

const LIBRARY_KEY = 'library';
const DRAFT_KEY = 'draft';

interface StoredLibrary {
  automations: Automation[];
  folders: Folder[];
}

export interface ModelStorage {
  loadLibrary(): Promise<StoredLibrary | undefined>;
  saveLibrary(library: StoredLibrary): Promise<void>;
  loadDraft(): Promise<Draft | undefined>;
  saveDraft(draft: Draft | undefined): Promise<void>;
}

/** Automations and folders are durable; an unsaved draft lives only as long as the browser session. */
export const browserModelStorage: ModelStorage = {
  async loadLibrary() {
    const stored = await browser.storage.local.get(LIBRARY_KEY);
    return stored[LIBRARY_KEY] as StoredLibrary | undefined;
  },
  async saveLibrary(library) {
    await browser.storage.local.set({ [LIBRARY_KEY]: library });
  },
  async loadDraft() {
    const stored = await browser.storage.session.get(DRAFT_KEY);
    return stored[DRAFT_KEY] as Draft | undefined;
  },
  async saveDraft(draft) {
    if (draft) await browser.storage.session.set({ [DRAFT_KEY]: draft });
    else await browser.storage.session.remove(DRAFT_KEY);
  },
};

/** Automations saved before they held only a test body keep the whole test file, so take the body out of it. */
function storedBody(code: string): string {
  return unwrapTestBody(code)?.body ?? code;
}

/** Input files saved before the user named their read function kept a PascalCase `name` in `read{name}InputFile`. */
function storedInputFiles(files: readonly (InputFile | (Omit<InputFile, 'functionName'> & { name: string }))[]): InputFile[] {
  return files.map((file) => 'functionName' in file
    ? file
    : { functionName: `read${file.name}InputFile`, fileName: file.fileName, columns: file.columns });
}

export type ModelListener = (projection: AutoProjection) => void;

export class ModelStore {
  private model: AutoModel = emptyModel();
  private revision = 0;
  private readonly listeners = new Set<ModelListener>();
  private persistQueue: Promise<void> = Promise.resolve();
  readonly ready: Promise<void>;

  constructor(private readonly storage: ModelStorage) {
    this.ready = this.load();
  }

  private async load() {
    const [library, draft] = await Promise.all([
      this.storage.loadLibrary().catch(() => undefined),
      this.storage.loadDraft().catch(() => undefined),
    ]);
    this.model = {
      ...this.model,
      automations: (library?.automations ?? []).map((automation) => ({
        ...automation,
        code: storedBody(automation.code),
        ...(automation.inputFiles ? { inputFiles: storedInputFiles(automation.inputFiles) } : {}),
      })),
      folders: library?.folders ?? [],
      // Drafts stored before edit modes existed were always recording, and ones stored before input files or breakpoints had none.
      draft: draft && {
        ...draft,
        mode: draft.mode ?? 'record',
        code: storedBody(draft.code),
        diagnostics: [],
        inputFiles: storedInputFiles(draft.inputFiles ?? []),
        breakpoints: draft.breakpoints ?? [],
      },
    };
  }

  /** The live model. Read it here; change it only through `update`. */
  get state(): AutoModel {
    return this.model;
  }

  /** The model as views receive it, stamped with a revision that grows with every change. */
  projection(): AutoProjection {
    return { ...this.model, revision: this.revision };
  }

  /** Sends the listener every later projection; returns a function that stops it. */
  subscribe(listener: ModelListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Applies one change, persists whatever durable part it touched and notifies every view. */
  update(change: (model: AutoModel) => AutoModel): void {
    const previous = this.model;
    const next = change(previous);
    if (next === previous) return;
    this.model = next;
    this.revision += 1;
    const libraryChanged = next.automations !== previous.automations || next.folders !== previous.folders;
    const draftChanged = next.draft !== previous.draft;
    if (libraryChanged || draftChanged) {
      this.persistQueue = this.persistQueue
        .then(() => Promise.all([
          libraryChanged
            ? this.storage.saveLibrary({ automations: next.automations, folders: next.folders })
            : undefined,
          draftChanged ? this.storage.saveDraft(next.draft) : undefined,
        ]))
        .then(() => undefined)
        .catch((error: unknown) => console.error('Auto could not save its model', error));
    }
    const projection = this.projection();
    for (const listener of this.listeners) listener(projection);
  }

  /** Resolves once every change made so far is in storage. */
  flushed(): Promise<void> {
    return this.persistQueue;
  }
}
