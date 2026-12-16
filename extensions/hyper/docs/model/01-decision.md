# 1. Decision

The background worker owns one materialized model in an opaque model store (`createHyperModel`, `hyperModelAtom` in `entrypoints/lib/model.ts`, over `entrypoints/lib/modelStore.ts`).
`entrypoints/background.ts` only wires; model behavior lives in `entrypoints/lib` ([decision 13](../decisions/13-the-background-entrypoint-only-wires.md)).
A view never holds its own copy of browser or Hyper domain state, because it would be a second authority in a separate JavaScript context.
A view may mirror the projection it receives in a view store of its own ([decision 61](../decisions/61-a-view-mirrors-its-projection-in-a-view-store.md)); that mirror is written only from the port and from the view's own pending intents.
Views consume read-only projections over a versioned runtime port and send typed intents.
The background Search controller reads the committed model too.

This is an ownership rule, not a library preference; [decision 1](../decisions/01-one-model-in-the-background.md) keeps the reason.
Worker memory is disposable.
On every start, rebuild from browser APIs, bookmarks and local/session storage, not an old in-memory projection.
