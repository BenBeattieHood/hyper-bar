import { atom, createStore, type Atom } from 'jotai/vanilla';
import type { CommandStatus, CommandStatusTable } from '../../lib/modelActions';
import { identityAtom } from '../../lib/modelIdentity';
import {
  addOverlay,
  admitOverlay,
  applyOverlays,
  discardAdmittedOverlays,
  discardOverlay,
  retireOverlays,
  type OverlayApply,
  type OverlayEdits,
} from '../../lib/modelOverlay';
import type { HyperSidebarProjection } from '../../lib/modelPort';
import { resolveActiveSpaceHold } from './activeSpaceHold';
import { mergeCommandStatuses } from './commandSettlement';
import {
  emptyProjectedBrowserState,
  projectBrowserState,
  type ProjectedBrowserState,
} from './projectionState';

export interface BrowserState extends Omit<
  ProjectedBrowserState,
  'currentWindowId' | 'currentWindowIncognito'
> {
  activeGroupId: number | null;
  currentWindowId: number | null;
  currentWindowIncognito: boolean | null;
  pendingBackingOperations: number;
  isLoading: boolean;
}

export type BrowserStateEdit = OverlayApply<BrowserState>;

const initialBrowserState: BrowserState = {
  ...emptyProjectedBrowserState,
  activeGroupId: null,
  currentWindowId: null,
  currentWindowIncognito: null,
  pendingBackingOperations: 0,
  isLoading: true,
};

// The inputs. Each is written only by the write atoms below, so every way the
// sidebar's state can change is named in this file.

/** The last committed projection the view adopted. */
const projectionAtom = atom<HyperSidebarProjection | undefined>(undefined);
/** Every command status this view has been told about. */
const commandStatusTableAtom = atom<CommandStatusTable>({});
/** Optimistic edits still waiting on the command that carries each. */
const overlayEditsAtom = atom<OverlayEdits<BrowserState>>([]);
/**
 * The space the view is switching to, held until the model reports it. The
 * model keeps naming the space being left until activation takes effect, so
 * without this the projection would drag the view back mid-switch.
 */
const pendingActiveSpaceIdAtom = atom<string | null>(null);
/** Set once, by the first commit that describes the profile. */
const loadedAtom = atom(false);

/** How many view-initiated backing operations are in flight; view-local. */
export const pendingBackingOperationsAtom = atom(0);

const projectedStateAtom = identityAtom((get) => {
  const projection = get(projectionAtom);
  return projection ? projectBrowserState(projection) : undefined;
});

/**
 * What the sidebar renders: the last committed projection, the space being
 * switched to, and the still-pending edits laid over it. Re-deriving from the
 * projection each time is what keeps an optimistic edit from outliving the
 * change that justified it, and keeping identity means an unchanged field keeps
 * its reference across commits.
 */
export const browserStateAtom = identityAtom((get): BrowserState => {
  const local = {
    isLoading: !get(loadedAtom),
    pendingBackingOperations: get(pendingBackingOperationsAtom),
  };
  const projected = get(projectedStateAtom);
  if (!projected) return { ...initialBrowserState, ...local };
  // A held space differs from the projection's; a matching one retired on arrival.
  const activeSpaceId = get(pendingActiveSpaceIdAtom) ?? projected.activeSpaceId;
  return applyOverlays(get(overlayEditsAtom), {
    ...initialBrowserState,
    ...projected,
    ...local,
    // The active group is the active space's group in this projection and nowhere else.
    activeGroupId: activeSpaceId === null ? null : projected.spaceGroupIds[activeSpaceId] ?? null,
    activeSpaceId,
  });
});

/** What a sidebar component can read: its browser state, and whether a backing change is still in flight. */
export interface SidebarState extends BrowserState {
  isBackingOperationPending: boolean;
}

const sidebarFieldAtoms = new Map<keyof SidebarState, Atom<unknown>>();

/**
 * One field of the sidebar's state. A component subscribed to a field renders
 * again only when that field's reference changes, which identity preservation
 * limits to commits that actually changed it.
 */
export function sidebarFieldAtom<Field extends keyof SidebarState>(field: Field): Atom<SidebarState[Field]> {
  let fieldAtom = sidebarFieldAtoms.get(field);
  if (!fieldAtom) {
    fieldAtom = field === 'isBackingOperationPending'
      ? atom((get) => {
        const state = get(browserStateAtom);
        return state.pendingBackingOperations > 0 || state.bookmarkImportInProgress;
      })
      : atom((get) => get(browserStateAtom)[field as keyof BrowserState]);
    sidebarFieldAtoms.set(field, fieldAtom);
  }
  return fieldAtom as Atom<SidebarState[Field]>;
}

export const commandStatusesAtom = atom((get) => get(commandStatusTableAtom));

/**
 * Records reported command statuses and retires every edit whose command they
 * show has settled: the commit that settles a command is the one that proves it.
 */
export const receiveCommandStatusesAtom = atom(null, (get, set, statuses: readonly CommandStatus[]) => {
  const table = mergeCommandStatuses(get(commandStatusTableAtom), statuses);
  set(commandStatusTableAtom, table);
  set(overlayEditsAtom, retireOverlays(get(overlayEditsAtom), table));
});

/**
 * Adopts a committed projection. Revision zero is the model before it has read
 * the browser; adopting it would blank the view rather than describe it, so only
 * its statuses count. The sidebar leaves its loading state at the first commit
 * that is not mid-import, because rendering earlier would show an empty profile.
 */
export const receiveProjectionAtom = atom(null, (get, set, projection: HyperSidebarProjection) => {
  set(receiveCommandStatusesAtom, projection.commands);
  if (projection.revision === 0) return;
  set(projectionAtom, projection);
  const projected = get(projectedStateAtom);
  set(pendingActiveSpaceIdAtom, resolveActiveSpaceHold(
    get(pendingActiveSpaceIdAtom),
    projected?.activeSpaceId ?? null,
  ).pendingActiveSpaceId);
  if (!projection.bookmarkImportInProgress) set(loadedAtom, true);
});

/**
 * A dropped port settles nothing, so an edit waiting on an admitted command has
 * no remaining way to be proved. The model is the only account left.
 */
export const connectionLostAtom = atom(null, (get, set) => {
  set(overlayEditsAtom, discardAdmittedOverlays(get(overlayEditsAtom)));
});

/** Shows an edit at once, held against the command that carries it. */
export const addOverlayAtom = atom(null, (get, set, commandId: string, apply: BrowserStateEdit) => {
  set(overlayEditsAtom, addOverlay(get(overlayEditsAtom), commandId, apply));
});

/**
 * Marks an edit's command as admitted. From here the command exists in the
 * model, so its absence from a status table means it has settled rather than
 * that it has not arrived.
 */
export const admitOverlayAtom = atom(null, (get, set, commandId: string) => {
  set(overlayEditsAtom, admitOverlay(get(overlayEditsAtom), commandId));
});

/** Drops the edit of an intent the model refused. */
export const discardOverlayAtom = atom(null, (get, set, commandId: string) => {
  set(overlayEditsAtom, discardOverlay(get(overlayEditsAtom), commandId));
});

/** Shows a space the view is switching to until the model reports it. */
export const holdActiveSpaceAtom = atom(null, (get, set, spaceId: string) => {
  set(pendingActiveSpaceIdAtom, resolveActiveSpaceHold(
    spaceId,
    get(projectedStateAtom)?.activeSpaceId ?? null,
  ).pendingActiveSpaceId);
});

/** Hands the active space back to the model, if the hold is still on this space. */
export const releaseActiveSpaceAtom = atom(null, (get, set, spaceId: string) => {
  if (get(pendingActiveSpaceIdAtom) === spaceId) set(pendingActiveSpaceIdAtom, null);
});

/** One store per sidebar: the client mirror of its projection plus its view-local state. */
export const createSidebarViewStore = () => createStore();

export type SidebarViewStore = ReturnType<typeof createSidebarViewStore>;
