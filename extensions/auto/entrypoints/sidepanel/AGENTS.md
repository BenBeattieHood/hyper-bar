# entrypoints/sidepanel

The sidebar view: a React app in the browser's side panel, one per window.
It is a view only: it renders the projection of the background model and sends typed intents.

## Layout

- `App.tsx`: composition root.
  Chooses between the library and the edit view, and maps library actions to intents.
- `components/`: `Topbar.tsx` (title, search, create, and `UndoNotice.tsx`), `Library.tsx` (folders, automations, drag to move, run, stop, continue and delete), `EditView.tsx` (title, the toolbar of the Record toggle, the Flowchart and Code switch and the Input file button, recorder status, diagnostics, save and cancel, and a running automation read-only), `RunControls.tsx` (the run bar that pauses, steps and stops a run, and the paused run's variables), `InputFiles.tsx` (the Input file button and the prompt that names a new file's read function, and the banner that lists the draft's input files and their columns across the top of the flowchart), `CodeEditor.tsx` (Monaco, kept in step with the draft without losing the cursor, with the record point marker, breakpoints and the running line), `FlowchartView.tsx` (the flowchart, drawn with React Flow over the hidden editor), `VariableTextInput.tsx` (a step's text field with variables as lozenges and the `{` menu) and `SegmentedSwitch.tsx` (the radio switch the editor view and step types share).
- `hooks/useModel.ts`: the model port subscription, `submit` for intents, and the port the Playwright recorder borrows.
- `lib/monaco.ts`: Monaco workers, Playwright IntelliSense for a test body and its input files, and the light and dark themes.
- `lib/libraryActions.ts`: what the library's buttons send, one intent each.
- `lib/runMark.ts`: the line a run is on and whether it is running, paused or failed, as both editor views mark it.
- `lib/flowLayout.ts`: places the flowchart's steps, parsed by `entrypoints/lib/flow.ts`, without measuring them ([decision 15](../../docs/decisions/15-the-flowchart-is-a-projection-of-the-code.md)).
- `style.css`: all sidebar styles, with the theme tokens at the top.

## Rules

- No direct `browser.*` domain calls and no browser event listeners; the sanctioned ones are budgeted per file in `tests/unit/architecture.test.ts`.
- React state is for render state only (search text, which folder is being renamed, editor state).
  Domain state comes from the projection.
- The flowchart keeps no steps of its own; it draws the model's code and sends each edit as one flow intent (`draft.setStepField`, `draft.switchStep` and the rest) carrying the code it showed.
  Only undo, redo and line selection go through `CodeEditorHandle`, since Monaco holds the undo history.
- The chart's keyboard shortcuts and node clicks skip contenteditable fields, so typing in a variable field never moves or deletes steps.
- Send one intent per user choice through `useModel`'s `submit`.
- `App.tsx` and `hooks/useModel.ts` have exact line budgets; move logic into a component, `lib/` or `entrypoints/lib` rather than growing them.
- Keep class names, roles and aria labels stable; e2e tests select by role and accessible name.
