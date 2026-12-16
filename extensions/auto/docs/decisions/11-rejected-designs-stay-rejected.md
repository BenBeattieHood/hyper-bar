# 11. Rejected designs stay rejected

**Decision.** Do not restore a design below without a new decision that replaces the reason it cites.

Recording and runs:

- Depending on playwright-crx for recording and tab control: its internal type imports were brittle in CI, while Auto only needs a bounded Playwright-shaped API; decision [20](20-auto-owns-its-cdp-recorder-and-driver.md) owns that implementation.
- Playing automations with playwright-crx's player (`recorder.run`): it accepts only the recorder's own statements, so no variables, loops or files; `runBody` interprets the body instead ([12](12-automations-run-in-an-interpreter.md)).
- Loading the recorder with the user's code, with an echo filter (`recorderCode`, `recentLoads`) for the older code it answers with: the echoes dropped recorded actions and the recorder cannot parse code it did not write; each session loads an empty test ([13](13-recording-continues-at-the-record-point.md)).
- Pausing recording (the recorder's `standby` mode) while the user's code could not be played: the recorder now holds only its own output, so the user's code never blocks recording, and the editor reports what cannot run ([13](13-recording-continues-at-the-record-point.md)).
- Always appending recorded code at the end (`mergeRecorded`): users record inside loops over input files ([13](13-recording-continues-at-the-record-point.md)).
- Letting `browser` calls reach the recorder or a run: a run has only `page` and `context`, and the recorder rewrites `browser.newPage()` as `context.newPage()` and then appends it again; `browserCallError` in `testSource.ts` reports them instead ([5](05-automations-store-only-a-test-body.md)).
- Locking the editor while recording, or letting recorded code overwrite typing ([6](06-typing-and-recording-merge-into-one-draft.md)).

Editor:

- Showing the whole test file, with its import and `test(...)` wrapper, in the editor ([5](05-automations-store-only-a-test-body.md)).
- Marking the record point with a whole-line decoration between lines: Monaco draws it on every row of a wrapped line; `markRecordPoint` uses a view zone ([debugging](../debugging.md#monaco-quirks)).
- Programmatic edits without `model.pushStackElement()` first: they join the user's open typing undo element, so one undo also removes the last words typed ([debugging](../debugging.md#monaco-quirks)).
- A flowchart with its own model of the steps, synced to the code: it would need its own merge with typing and recording ([15](15-the-flowchart-is-a-projection-of-the-code.md)).
- A flowchart that computes the new code itself and writes it into Monaco (`CodeEditorHandle.replaceCode`), which sent it on as a generic `draft.setCode`: chart edits are intents the controller applies ([2](02-one-user-choice-is-one-intent.md), [15](15-the-flowchart-is-a-projection-of-the-code.md)).
- Rebuilding the React Flow nodes while a node is dragged: it resets the dragged node to its start; `markDrag` patches node data in place.
- Starting a new automation in Edit and the Code view: a new automation is for recording, so it starts in Record and a saved one opens in Edit, both on the Flowchart, which sits left of Code in the switch.
- Naming every input file's read function `read{Name}InputFile` after the file, with no choice: the user names it once the example parses, starting from that suggestion ([14](14-input-and-output-files-are-csv.md)).

Views and model:

- A confirmation dialog before deleting ([8](08-deleting-is-undone-not-confirmed.md)).
- A view that sequences intents, or keeps state the model owns ([1](01-one-model-in-the-background.md), [2](02-one-user-choice-is-one-intent.md)).
- `aria-hidden` on topbar actions hidden behind the open search; they use `inert`, so they also leave the tab order.
- A play button that is disabled while its automation runs, and a `run.cancelInput` intent that could only stop a run waiting at a file prompt: `run.stop` stops a run anywhere, from the spinner, the run bar or the prompt ([19](19-a-running-automation-can-be-watched-paused-and-changed.md)).

Tests:

- Clicking a Monaco `.view-line` to place the cursor: word wrap moves rows while the editor settles; `openLineAtEnd` in `tests/e2e/extension.ts` clicks below the code and moves with the keyboard.
- Building end-to-end runs into `output/chrome-mv3` ([10](10-end-to-end-tests-build-into-their-own-folder.md)).

**Why.** Each was built or proposed and then replaced, and old commits, tests and prose still show them, so an agent reading history can take one for an open option.

**Cost.** The list needs pruning once an item can no longer plausibly return.
