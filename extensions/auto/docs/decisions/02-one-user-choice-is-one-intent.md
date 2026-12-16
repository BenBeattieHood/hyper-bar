# 2. One user choice is one intent

**Decision.** Each thing the user chooses to do is one intent kind in `entrypoints/lib/intents.ts`, validated by `parseIntent` before the background acts on it.
`AutomationController` has exactly one handler per kind, which its typed handler map enforces, and `tests/unit/architecture.test.ts` checks that the view sends every kind.

**Why.** A view that sequenced several intents for one choice would own the workflow, and a failure halfway would leave the model in a state no single choice produces.
Validating at the port means a stale or malformed message from a view cannot reach a handler.

**Cost.** A new user action needs a new intent kind, its field spec and its handler, even when it reuses existing model changes.
