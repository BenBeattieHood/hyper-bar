# 18. A projection keeps the identity of what did not change

**Decision.** `ModelClient` rebuilds each projection it receives with `preserveIdentity` (`entrypoints/lib/identity.ts`), against the last one it delivered.
Every part equal to the last projection's is that same object, at every depth, so the view can treat a changed reference as a changed value.
View code keys caches and effects on the values it means (`request.requestId`, `code`) rather than relying on every projection being new.

**Why.** The model port serialises each projection, so the view receives all-new objects and arrays even where nothing changed.
The view caches expensive work by reference: the flowchart's `parseFlow` keyed on `code` and `inputFiles`, and Monaco's input-file declarations keyed on `inputFiles`.
Measured end to end, every projection (a recorder status change, a record point move, a switch between Record and Edit) re-parsed the flowchart and redeclared the input files, which has the TypeScript worker check the code again, with nothing in them changed.
Restoring identity where it was lost, in the client, fixes that for every reader of the projection.

Hyper models its background as a graph of Jotai atoms for the same identity, because it re-reads the browser on every reconciliation and many reactions subscribe to the model.
Auto has neither: its model only changes through pure functions on immutable values ([03](03-model-changes-are-pure-functions.md)), which keep unchanged parts by construction, and the only subscriber is the port.
Identity is lost only on the port, so it is restored only there, without a state library.

**Cost.** Each projection is walked once against the last; that is linear in its size, like the deserialising before it.
Array entries are matched by index, so a list that gains an entry at the front keeps no identity for the entries after it.
An effect that should run on every projection, not just a changed value, can no longer rely on a new reference and has to depend on `revision`.
