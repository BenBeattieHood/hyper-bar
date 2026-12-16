import type { CommandStatusTable } from './modelActions';

/**
 * The maximum number of optimistic edits a view may hold. It is well above the
 * per-client pending-command limit, because one intent may carry several edits.
 */
export const MAX_PENDING_OVERLAYS = 64;

export type OverlayApply<Projection> = (projection: Projection) => Projection;

export interface OverlayEdit<Projection> {
  /** Set once the background has acknowledged the intent carrying this edit. */
  readonly admitted: boolean;
  readonly apply: OverlayApply<Projection>;
  readonly commandId: string;
}

/**
 * The optimistic edits a view holds, oldest first.
 *
 * They let a view render the background model as its only source of truth while
 * a change it has just made is still in flight. A committed snapshot describes
 * the browser as it actually is, so applying one to a field the view has just
 * edited would revert the edit until the effect lands. Holding the edit as a
 * separate layer keeps the snapshot authoritative underneath. An edit goes when
 * the commit that settles its intent arrives: terminal status and the tree that
 * proves it share one revision. The view therefore never treats its guess as
 * confirmed browser state.
 *
 * Nothing here consults the clock. An unadmitted command is simply still in
 * flight, and every way an intent can fail - rejection, a dropped port, a
 * terminal status - already reports itself.
 */
export type OverlayEdits<Projection> = readonly OverlayEdit<Projection>[];

/** Records an edit carried by an intent, shown until that command settles. */
export function addOverlay<Projection>(
  edits: OverlayEdits<Projection>,
  commandId: string,
  apply: OverlayApply<Projection>,
): OverlayEdits<Projection> {
  return [...edits, { admitted: false, apply, commandId }].slice(-MAX_PENDING_OVERLAYS);
}

/**
 * Marks an edit's intent as accepted. Until this arrives the command cannot
 * appear in any status table, so its absence is not yet evidence of anything.
 */
export function admitOverlay<Projection>(
  edits: OverlayEdits<Projection>,
  commandId: string,
): OverlayEdits<Projection> {
  return edits.map((edit) => edit.commandId === commandId ? { ...edit, admitted: true } : edit);
}

/** Drops an edit whose intent was never admitted. */
export function discardOverlay<Projection>(
  edits: OverlayEdits<Projection>,
  commandId: string,
): OverlayEdits<Projection> {
  return edits.filter((edit) => edit.commandId !== commandId);
}

/**
 * Drops every edit whose admitted command has not settled. A dropped port
 * settles nothing, so the model becomes the only account of what happened. An
 * edit not yet admitted stays: its own intent still reports whether it was
 * admitted on a later connection or refused.
 */
export function discardAdmittedOverlays<Projection>(
  edits: OverlayEdits<Projection>,
): OverlayEdits<Projection> {
  return edits.filter((edit) => !edit.admitted);
}

/** Drops every edit whose command the status table shows has settled. */
export function retireOverlays<Projection>(
  edits: OverlayEdits<Projection>,
  commands: CommandStatusTable,
): OverlayEdits<Projection> {
  const live = edits.filter((edit) => {
    const status = commands[edit.commandId];
    if (status) return status.phase === 'pending';
    // Before acceptance the command cannot be in the table yet, so its absence
    // proves nothing. After acceptance, absence means it settled and was
    // pruned, and the tree underneath already carries the change.
    return !edit.admitted;
  });
  return live.length === edits.length ? edits : live;
}

/**
 * Applies every held edit over a committed projection. Edits stack in the
 * order they were made, so a later edit sees the earlier one.
 */
export function applyOverlays<Projection>(
  edits: OverlayEdits<Projection>,
  projection: Projection,
): Projection {
  return edits.reduce((current, edit) => edit.apply(current), projection);
}
