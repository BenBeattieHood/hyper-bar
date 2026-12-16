# 62. The model store is opaque

**Decision.** The background model lives behind a facade of its own (`entrypoints/lib/modelStore.ts`), and Jotai is an implementation detail of that facade ([model §4](../model/04-store-and-transport.md)).
A model atom (`ModelAtom`) and a source (`ModelSource`) are opaque types that only the store that holds them can read, so no Jotai hook, no second store and no stray `store.set` can reach them.
A source changes only through the one writer its store mints for it (`store.writer(source)`), which throws when asked a second time.
`createHyperModel` mints the revision root's writer itself and exposes only `commit` and `setCommandStatuses`; the composition root mints each signal's writer and hands it to the one module that owns that input.
A reaction (`store.react`) runs after the write that woke it, in registration order, and a write a reaction makes wakes later reactions in the same run rather than nesting inside it.
Only the port observes (`store.observe`) inside the write, because it must forward revisions in order, and an observer never writes.
Derivations are pure functions (`deriveHyperBookmarkModel`, `deriveTabDispositions`, `materialiseHyperModel`) that the atoms call, so a caller that needs a snapshot without a store derives one without building a store.

**Why.** [Decision 60](60-the-model-is-a-graph-of-atoms.md) made the model a graph of atoms, but every atom was a plain Jotai atom.
Any module could write any of them with `store.set`, read them through the wrong store, or hand one to a view's Jotai hook, and only a regex in `tests/architecture.test.ts` stood in the way.
Writers are now capabilities: a module holds exactly the writes it was given, and the type checker, not a regex, keeps everything else out of reach.
Jotai's `store.sub` also runs listeners synchronously inside the write, so a reaction that wrote a signal nested every reaction that write woke inside itself, and the order reactions ran in depended on the order of Jotai's internal dependents.
Run-to-completion reactions make registration order the only order there is, and no reaction sees another one half done.
A throwing reaction is logged and the write still completes, where before its error escaped into whichever commit happened to wake it.
`materialiseHyperModel` used to build and throw away a whole store to derive one snapshot; pure derivations make the atoms thin and the logic testable without a store.

**Cost.** The facade is one more layer between a reader and Jotai, and a reaction can no longer rely on running inside the write that woke it.
A reaction whose slice changes and changes back before its turn does not run, which is the intent but differs from Jotai's own subscriptions.
A unit test that wants a model now builds one with `createHyperModel` or passes a `stubModelReader` (`testFixtures.ts`), instead of casting a partial Jotai store.
