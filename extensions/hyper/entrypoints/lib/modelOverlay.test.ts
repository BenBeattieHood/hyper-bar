import { describe, expect, it } from 'vitest';
import type { CommandStatus, CommandStatusTable } from './modelActions';
import {
  addOverlay,
  admitOverlay,
  applyOverlays,
  discardAdmittedOverlays,
  discardOverlay,
  MAX_PENDING_OVERLAYS,
  retireOverlays,
  type OverlayEdits,
} from './modelOverlay';

interface Titles {
  titles: readonly string[];
}

function status(commandId: string, phase: CommandStatus['phase']): CommandStatus {
  return {
    clientId: 'client-1',
    commandId,
    kind: 'renameBookmark',
    phase,
    startedRevision: 1,
    targets: [],
  };
}

function table(...statuses: CommandStatus[]): CommandStatusTable {
  return Object.fromEntries(statuses.map((entry) => [entry.commandId, entry]));
}

const append = (title: string) => (projection: Titles): Titles => ({
  titles: [...projection.titles, title],
});

const none: OverlayEdits<Titles> = [];

const project = (edits: OverlayEdits<Titles>, projection: Titles, commands: CommandStatusTable) =>
  applyOverlays(retireOverlays(edits, commands), projection);

describe('overlay edits', () => {
  it('shows a pending edit over the committed projection', () => {
    const edits = addOverlay(none, 'a', append('draft'));

    expect(project(edits, { titles: ['committed'] }, table(status('a', 'pending'))))
      .toEqual({ titles: ['committed', 'draft'] });
  });

  it('retires an edit in the same pass that sees its command succeed', () => {
    const edits = addOverlay(none, 'a', append('draft'));

    // The commit that settles the command is the one that proves the effect, so
    // dropping the edit against it cannot flicker back to the pre-edit value.
    expect(retireOverlays(edits, table(status('a', 'succeeded')))).toEqual([]);
  });

  it('retires an edit whose command failed', () => {
    const edits = addOverlay(none, 'a', append('draft'));

    expect(project(edits, { titles: ['committed'] }, table(status('a', 'failed'))))
      .toEqual({ titles: ['committed'] });
  });

  it('stacks edits in the order they were made', () => {
    const edits = addOverlay(addOverlay(none, 'a', append('first')), 'b', append('second'));

    expect(project(edits, { titles: [] }, table(
      status('a', 'pending'),
      status('b', 'pending'),
    ))).toEqual({ titles: ['first', 'second'] });
  });

  it('keeps a surviving edit when an earlier one settles', () => {
    const edits = addOverlay(addOverlay(none, 'a', append('settled')), 'b', append('still pending'));

    expect(project(edits, { titles: [] }, table(
      status('a', 'succeeded'),
      status('b', 'pending'),
    ))).toEqual({ titles: ['still pending'] });
  });

  it('keeps the same list when nothing retires', () => {
    const edits = addOverlay(none, 'a', append('draft'));

    expect(retireOverlays(edits, table(status('a', 'pending')))).toBe(edits);
  });

  it('holds an edit the background has not acknowledged yet', () => {
    const edits = addOverlay(none, 'a', append('draft'));

    // The command cannot be in a status table it has not reached yet, so its
    // absence is not evidence that the edit will never happen.
    expect(project(edits, { titles: [] }, {})).toEqual({ titles: ['draft'] });
  });

  it('retires an admitted edit once its command has left the status table', () => {
    const edits = admitOverlay(addOverlay(none, 'a', append('draft')), 'a');

    // Admitted and now absent means settled and pruned; the tree underneath
    // already carries whatever happened.
    expect(project(edits, { titles: [] }, {})).toEqual({ titles: [] });
  });

  it('abandons every admitted edit when the port drops, leaving the ones still to be sent', () => {
    const sent = admitOverlay(addOverlay(none, 'a', append('sent')), 'a');
    const edits = discardAdmittedOverlays(addOverlay(sent, 'b', append('unsent')));

    // The model is the only account left of an admitted command when the port
    // drops, while an unadmitted intent still reports its own fate.
    expect(applyOverlays(edits, { titles: [] })).toEqual({ titles: ['unsent'] });
    expect(edits.map((edit) => edit.commandId)).toEqual(['b']);
  });

  it('discards an edit whose intent was rejected outright', () => {
    const edits = discardOverlay(addOverlay(none, 'a', append('draft')), 'a');

    expect(applyOverlays(edits, { titles: [] })).toEqual({ titles: [] });
  });

  it('bounds how many edits a view can accumulate', () => {
    let edits = none;
    for (let index = 0; index <= MAX_PENDING_OVERLAYS; index += 1) {
      edits = addOverlay(edits, `command-${index}`, append(`edit-${index}`));
    }

    expect(edits).toHaveLength(MAX_PENDING_OVERLAYS);
    expect(edits[0]?.commandId).toBe('command-1');
  });
});
