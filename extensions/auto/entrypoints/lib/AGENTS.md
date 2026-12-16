# entrypoints/lib

The model and all background logic, one module per concern; unit tests live in `tests/unit/`, named after the module.
Most of it runs in the service worker; the view imports only types and pure helpers from here (`model.ts`, `intents.ts`, `modelClient.ts`, `protocol.ts`, `search.ts`, `inputFiles.ts`, `syntax.ts`, `identifiers.ts`, `flow.ts`), which `tests/unit/architecture.test.ts` enforces.

## Where things live

| Concern | Modules |
| --- | --- |
| Model | `model.ts` (types and the empty model), `modelChanges.ts` (every change, as a pure function), `modelStore.ts` (the live model, persistence and subscriptions) |
| Intents | `intents.ts` (kinds, field specs, `parseIntent`), `automationController.ts` (one handler per kind, recording reconciliation, runs, the undo offer) |
| Port to the view | `protocol.ts` (port names and messages), `modelServer.ts` (background side), `modelClient.ts` (view side), `identity.ts` (keeps the unchanged parts of each projection the same objects), `connectGate.ts` (keeps Playwright's connect listeners to recorder ports) |
| Playwright | `playwrightDriver.ts` (the only module that touches playwright-crx: record and run), `testSource.ts` (wraps a test body into a test file and back), `codeMerge.ts` (places recorded code at the record point and merges typing) |
| Running code | `script.ts` (diagnostics for what cannot run, and the interpreter with its line and pause hooks), `runSession.ts` (one run's debugger: its line, breakpoints, pausing, variables and stopping), `syntax.ts` (parses a test body with Babel and walks its statements) |
| Files | `csv.ts` (parses and writes CSV), `inputFiles.ts` (input file shapes, reading a run's CSV, the run's file functions and their declarations), `identifiers.ts` (what makes a name usable, and names made from words such as a header) |
| Tabs | `tabs.ts` (which pages can be recorded and why not, typed web addresses, the window's current tab, opening a page in it) |
| Flowchart | `flow.ts` (the code as steps, variables in scope, and the edits on them), `flowVariables.ts` (Click to Save variable and back, renaming a variable), `flowEdits.ts` (`editFlow`: a flow intent as a code edit, or why it cannot be made) |
| View helpers | `search.ts` (library sections and filtering) |

## Conventions

- Background modules are classes or functions that take their collaborators as constructor arguments (`ModelStore(storage)`, `AutomationController(store, driver, environment)`), so `background.ts` only wires them and tests pass fakes.
  Browser access the controller needs (current tab, opening a page in it, sidebar presence, ids, clock) goes through `ControllerEnvironment`.
- A handler changes the model only through `ModelStore.update` with a function from `modelChanges.ts`; the architecture test fails on a model built inline anywhere else.
- Work on the recorder is serialised through the controller's recording queue; never start or stop recording outside it.
- A new intent kind needs an entry in `intents.ts` (type and field spec), a handler, and a view caller.
- Background code must not import from `entrypoints/sidepanel/`.
- Test model changes directly in `tests/unit/modelChanges.test.ts`, and controller behaviour through `setUp()` in `tests/unit/automationController.test.ts`, which pairs a real store on memory storage with a fake driver under fake timers.
- Reasons for these rules: [docs/decisions](../../docs/decisions/README.md).
