# 1. One model, in the background

**Decision.** The background service worker holds the only live model (`entrypoints/lib/model.ts`), kept by `ModelStore` and changed only by `AutomationController`.
Each sidebar receives the whole model as a read-only projection over a port (`modelServer.ts`, `modelClient.ts`) and sends typed intents back.
`tests/unit/architecture.test.ts` keeps the background from importing the view and the view from importing anything in `entrypoints/lib` but types and pure helpers.

**Why.** Each window has its own sidebar, a separate JavaScript context, and the recorder and runs ([12](12-automations-run-in-an-interpreter.md)) live in the background.
One model gives one answer to "what is true now", so two sidebars, the recorder and a run in progress cannot disagree.

**Cost.** Every view action is asynchronous and goes through the port.
The editor covers the gap by showing its own keystrokes at once and reconciling when the model echoes them back (see [6](06-typing-and-recording-merge-into-one-draft.md)).
