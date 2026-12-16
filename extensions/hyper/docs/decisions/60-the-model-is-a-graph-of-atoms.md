# 60. The model is a graph of atoms

**Decision.** The background model is one root atom holding only what a revision commits (`sources`, `commands`, `revision`), with everything else read through atoms over it ([model §4](../model/04-store-and-transport.md)).
Slice atoms select each source, and identity-preserving derived atoms (`identityModelAtom` in `modelStore.ts`) interpret only the slices they read.
What controllers know that a browser query cannot say lives in signal sources with one writer each (`modelSignals.ts`), and a reconciliation reads them as inputs.
Each background reaction declares its model inputs as one `identityModelAtom` and reacts to that, reading the model only through it; only the port observes the whole `hyperModelAtom`.
[Decision 62](62-the-model-store-is-opaque.md) puts these atoms behind an opaque store.

**Why.** One snapshot atom made every reader depend on everything.
Every revision rederived the whole model, and every controller woke on every commit, including command bookkeeping, then each pulled what it needed from the snapshot by hand.
Who reacted to what was nowhere written down, and controllers kept published state in closures the model pulled through `runtimeSignals()`.
With declared inputs, a reaction's dependencies are its type: what it reads is what it runs on, and a commit that changes none of them does not wake it.
A tab navigation reclassifies tabs without reparsing the bookmark tree.

**Cost.** A reaction that relied on any later commit to retry a refused browser call must now schedule its own retry, as the group colour pass does ([decision 45](45-a-space-wears-its-tab-group-s-colour.md)).
An input atom that leaves out something its reaction reads would miss that change; reading the model only through the input atom is what prevents this.
