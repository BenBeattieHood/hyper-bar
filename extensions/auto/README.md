# Auto

A Chromium extension that records clicks on the current tab as Playwright code and runs them later.

Click the toolbar icon to open the sidebar with your list of automations.
Press + to start a new automation: the sidebar switches to edit mode, showing the steps as a flowchart.
A new automation starts recording, so what you do on the current tab is added to the code at the record point.
The Record button, left of the Flowchart and Code switch, turns recording off and on; with it off you write or change the steps yourself, and opening a saved automation starts with it off.
The Code view is a Monaco editor with Playwright IntelliSense.
The editor shows only the body of the Playwright test, with `page`, `context` and `expect` in scope.
A run has no `browser`, so `browser` calls show an error pointing to `context.newPage()` for opening another page.
Edit the code freely whether or not you are recording, then press Save.
Press an automation's play button to run it on whatever tab is current.

### Watching and pausing a run

While an automation runs, its play button spins around a stop square; press it to stop the run.
Open a running automation to watch it: it opens read-only, with the line and step that are running marked in the Code and Flowchart views.
Click the margin left of a line number, press F9, or click the dot on a flowchart step's left edge to set a breakpoint, which is saved with the automation.
A run pauses before a breakpoint, and the run bar's Pause button pauses it before its next step.
While it is paused, the edit view lists the variables in scope; click a value to change it, typing a literal such as `'Ann'` or `42`.
Step runs one step and pauses again, and Continue, in the run bar or the library, runs on to the next breakpoint.

### Input and output files

Press the Input file button, on the right of the Flowchart and Code switch, and choose an example CSV to give the automation an input file.
Once the file is read, the sidebar asks for the name of the typed function that reads it, suggesting one from the file name, so `orders.csv` adds `const orders = await readOrdersInputFile();` to the code.
It also adds a loop over the file's rows, `for (const row of orders.rows) {`, around every line below the read lines, so the steps already there run once per row.
Recording continues at the end of the loop, so new steps run once per row too.
Naming a function an existing input file already has replaces that file's example.
The result has `columns` and `rows`; each row has one string per column, keyed in camelCase, so `const { orderId, total } = orders.rows[0];` is typed.
A banner across the top of the flowchart names each input file, with its read function and columns.
When a run reaches that line, the sidebar asks for the current CSV, which must have the example's columns.
`await writeOutputFile('report', rows)` saves an array of objects as `report.csv` in the Downloads folder.

### Flowchart

The Flowchart and Code switch shows the code as a flowchart, one step per statement, with loops and ifs as frames around their steps.
Click a step to open its fields, and Shift-click to select several.
Press a + between steps to insert one, drag a step to move it, and use the toolbar to wrap the selection in a loop or an if, or to delete it.
Every chart edit changes the code, so undo and redo cover both views.
While recording, the + slots choose where recording adds its steps.

### Variables

Open a Click step and switch it to Save variable to keep what it finds: `const orderTotal = await page.getByRole('heading', { name: 'Order total' }).innerText();`.
A form field saves its value (`inputValue()`) instead of its text.
The variable is named from the element, and renaming it in the step renames every use.
In a later step's text field, type `{` or press the `{x}` button to pick a variable, which shows as a lozenge in the text and writes a template literal into the code.
Inside a loop over an input file's rows, each column is offered too, such as `row.firstname`.
A step whose variable is used cannot switch back to Click until the lines that use it change.

## Architecture

The extension follows a model-view-controller design.

- The background service worker owns the model ([model.ts](entrypoints/lib/model.ts)) and is the single source of truth.
- Views (the sidebar) render the model they receive and send typed intents ([intents.ts](entrypoints/lib/intents.ts)) back; they never change state themselves.
- [automationController.ts](entrypoints/lib/automationController.ts) handles intents and keeps the Playwright recorder in step with the draft being edited.
- [playwrightDriver.ts](entrypoints/lib/playwrightDriver.ts) attaches to tabs with `chrome.debugger`, records page interactions with an injected event bridge and runs scripts through the local Playwright-shaped API in [pageAutomation.ts](entrypoints/lib/pageAutomation.ts).
- Automations store only a test's body; [testSource.ts](entrypoints/lib/testSource.ts) keeps compatibility with older saved test wrappers and rejects unsupported `browser` calls.
- [script.ts](entrypoints/lib/script.ts) runs a test body in an interpreter (sucrase, then sval), reporting the line that failed.
- [codeMerge.ts](entrypoints/lib/codeMerge.ts) puts recorded actions at the record point and merges them with code the user typed at the same time.
- [inputFiles.ts](entrypoints/lib/inputFiles.ts) and [csv.ts](entrypoints/lib/csv.ts) give input files their shape from an example CSV and read and write CSV.
- [flow.ts](entrypoints/lib/flow.ts) turns the code into flowchart steps, and [flowEdits.ts](entrypoints/lib/flowEdits.ts) turns each chart edit intent into a code edit in the background; [FlowchartView.tsx](entrypoints/sidepanel/components/FlowchartView.tsx) draws the model's code with React Flow.
- Reasons for these choices: [docs/decisions](docs/decisions/README.md).

## Development

```sh
pnpm install                      # from the workspace root
pnpm --filter auto run dev        # runs Chromium with the extension loaded
pnpm run build:auto               # writes output/chrome-mv3, which can be loaded unpacked
pnpm --filter auto run check      # type check and unit tests
pnpm --filter auto run test:e2e   # builds, then runs the Playwright end-to-end tests
```

From the workspace root, `pnpm run test:e2e:auto:sandboxed -- tests/e2e/files.spec.ts -g "adding an input file"` runs an Auto spec in the trusted, locked-down runner described in the root README.

The end-to-end tests load the built extension into Chromium and open the sidebar page as a tab.
Set `AUTO_E2E_EXECUTABLE` to use a specific Chromium binary, and `AUTO_E2E_CONSOLE=1` to print the extension's console output.

## Limitations

- Chromium browsers only, since recording relies on `chrome.debugger` and the side panel API.
- Runs support modern JavaScript and TypeScript except class fields, private members, accessors, static blocks and modules; types are checked in the editor only.
- Browser pages such as `chrome://` URLs and the Chrome Web Store cannot be recorded or played on.
