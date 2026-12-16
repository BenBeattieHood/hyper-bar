# 61. A view mirrors its projection in a view store

**Decision.** The sidebar mirrors the projection it receives into a Jotai store of its own (`sidepanel/lib/sidebarViewStore.ts`), and renders one derived atom, `browserStateAtom`.
The store's inputs are the last adopted projection, the command status table, the optimistic edits, the held active space, a loaded flag and the busy gauge.
Each input is private and changes only through a named write atom: `receiveProjectionAtom`, `receiveCommandStatusesAtom`, `connectionLostAtom`, the overlay and hold atoms.
The sidebar's view (`sidebarView.ts`, [decision 63](63-the-sidebar-reads-its-state-per-field.md)) keeps no React state; it feeds the store from the port and submits intents.
The overlay layer and the status table are pure functions over immutable values (`modelOverlay.ts`, `mergeCommandStatuses`), and the settlement tracker keeps only the waiters and reads the table from the store.
The new tab page keeps plain React state, because it maps one projection through one pure function and has nothing to combine.

**Why.** The sidebar's state was assembled by `reproject`, which read a ref for the projection, a ref for the hold, a mutable overlay store and a tracker's table, wrote the hold back while projecting, and was called by hand after every change to any of them.
Loading and the busy gauge were separate `setState` writes into the same object, so what the sidebar showed depended on which of four call sites ran last.
As atoms, what the sidebar shows is a function of its inputs, every input has one way in, and nothing has to remember to reproject.
The rules - a hold retires when the model reports its space, an edit retires on the commit that settles it, loading ends at the first described profile - are now testable without rendering a hook.

**Cost.** This reverses [decision 1](01-one-model-in-the-background.md)'s ban on Jotai in views.
The ban was about authority, and that stands: the view store holds no state the model does not send or the view does not own, and it is never written from a browser API.
A view store is a second Jotai store in a second context, so an atom from `model.ts` must never be read through it; the store imports none, and model atoms are opaque to Jotai ([decision 62](62-the-model-store-is-opaque.md)), so the type checker refuses one.
