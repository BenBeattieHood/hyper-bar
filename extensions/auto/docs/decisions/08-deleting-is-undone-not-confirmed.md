# 8. Deleting is undone, not confirmed

**Decision.** Deleting an automation or folder happens on the first click.
The change records what it removed and where in an `UndoOffer` on the model (`deleteAutomation`, `deleteFolder` and `undoDeletion` in `entrypoints/lib/modelChanges.ts`), and only the deleting window's topbar shows Undo, for `UNDO_OFFER_MS`.
A newer deletion replaces the offer, and the offer is never stored.
Hiding the message early, from its x or a middle-click, lapses the offer through `undo.dismiss`, so the deletion stands.

**Why.** A confirm step slows every deletion to guard against the rare mistake, and an armed button that looked unchanged made delete seem broken.
Holding the offer in the model, not the view, means undo restores exactly what the background removed even if the library changed since.

**Cost.** Only the latest deletion can be undone, and a worker restart drops the offer early.
