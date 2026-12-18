# Debugging guide

Read this when recording, runs, the editor or the flowchart misbehave, or when an end-to-end run fails in a way the code does not explain.
The rules themselves live in the [decisions](decisions/README.md).

## CDP recording and playback

`playwrightDriver.ts` attaches through `chrome.debugger`; `pageAutomation.ts` implements the Playwright-shaped operations available to scripts ([decision 20](decisions/20-auto-owns-its-cdp-recorder-and-driver.md)).

- Recording injects a small click and form-input listener into the inspected page and forwards actions over a CDP Runtime binding. If recording starts but actions do not appear, check that the debugger remains attached and that the page has not navigated to a browser-owned URL.
- The recorder intentionally emits an existing page's actions only; it does not add a `page.goto` for the starting URL. Automations that need a fixed starting page should add `page.goto(...)` themselves.
- The recorder and the `getByRole` engine share `elementRole` and `accessibleName` from `pageAutomation.ts`, so a recorded role and name find the same element when played back. A fill is sent once typing pauses, or at once when a click or page change follows it, so steps stay in order.
- Runs interpret the body with `page`, `context` and `expect` in scope ([decision 12](decisions/12-automations-run-in-an-interpreter.md)). The local API is intentionally smaller than Playwright: use locators, common form actions, keyboard/mouse actions, page navigation and the assertions implemented in `pageAutomation.ts`.
- Monaco uses published `playwright-core` declarations for familiar authoring completions. Those declarations are broader than Auto's runtime API, so an editor completion does not guarantee that an operation is implemented.
- As in Playwright, actions wait up to five seconds for their element, and expectations on a locator or the page look again until they hold or five seconds pass; a failure says what it last received.
- `browser` calls are reported before a run; runs have only `page` and `context`, and `context.newPage()` is the supported way to open another tab.

## Interpreter limits

Runs strip types with sucrase and interpret the result with sval (`entrypoints/lib/script.ts`).

- sval cannot run class fields, private members, accessors or static blocks; `scriptDiagnostics` reports them in the editor before a run.
- Imports and exports are refused: `page`, `context`, `expect` and the file functions are already in scope.
- A run does not type-check; a type error the editor shows can still fail at run time on its line.
- The interpreter's functions are its own closures, so their `toString` is not the code the user wrote. `compileBody` wraps every arrow and function expression in `__autoSource` with its type-stripped source, and `page.evaluate` sends that; a function declaration has no expression to wrap, so passing one fails with a message saying to write the function inline.
- A failure names the statement that was running: `compileBody` makes every statement call `__autoLine` first, so a `ScriptError` line is the start of the innermost statement, not the failing expression.
- Only statements that may await call `__autoPause`, so a breakpoint cannot be set in a plain function or callback, and a synchronous loop cannot be stopped ([decision 19](decisions/19-a-running-automation-can-be-watched-paused-and-changed.md)).
- `__autoLine(line, canPause, firstOnLine)` lets a run pause only before the first statement on a line, so stepping never stops twice on one line.
- `compileBody` declares every `const` as `let` so a paused run can set it; a run never fails on assigning a `const`.
- A stopped run that keeps showing as running means an action did not reject when `abortRun` detached its tab.

## Monaco quirks

- Playwright's `keyboard.insertText` reaches Monaco 0.58 one line at a time, so multi-line code gets auto-closed brackets and auto-indent, and a test sees stray `}` lines.
  Put code into the editor with `pasteCode` in `tests/e2e/extension.ts`, which pastes it as one edit.
- `.view-line` elements are visual rows, not logical lines: word wrap splits a long line into several.
  `editorText` in `tests/e2e/extension.ts` rebuilds logical lines from the line-number gutter.
- A whole-line decoration repeats on every visual row of a wrapped line, so the record point between lines is a view zone (`markRecordPoint` in `CodeEditor.tsx`).
  Monaco sets an inline `display: block` on a zone's DOM node, so CSS cannot hide a zone; remove it instead.
- Typing leaves Monaco's undo element open, and a programmatic edit joins it, so one undo would also remove the last words typed.
  The model sync in `CodeEditor.tsx` calls `model.pushStackElement()` before and after `pushEditOperations`.
- `editor.trigger(source, 'undo')` works without focus; the flowchart's undo and redo use it while Monaco is hidden behind the chart.
- The text layer covers `.squiggly-error`, so hover the text span to see a diagnostic, and match `.monaco-hover:not(.hidden)` because hidden hover widgets stay in the DOM.
- TypeScript diagnostics arrive after a debounce; poll for them rather than asserting once.
- The editor declares the test's fixtures and the draft's file functions as globals (`entrypoints/sidepanel/lib/monaco.ts`); a missing completion usually means a missing `extraLib`, not a worker failure.

## React Flow quirks

- `@xyflow/react`'s `base.css` paints a dark background through `light-dark()`; `.flowchart .react-flow` overrides it to transparent.
- Replacing the nodes with `setNodes` while one is dragged resets it to where the drag started; `markDrag` in `FlowchartView.tsx` patches node data in place instead.
- `onNodeClick` fires even with `elementsSelectable={false}`; the chart keeps its own selection.
- `getInternalNode(id).internals.positionAbsolute` and `.measured` give a dragged node's centre for finding the drop slot.

## Running end-to-end tests

- Agents run e2e with `pnpm run test:e2e:auto:sandboxed` from the root, which runs Playwright in the trusted container runner the root README describes.
  The container passes no other environment through, so the variables below apply only to `pnpm --filter auto run test:e2e` run outside the agent sandbox.
- The newest Playwright Chromium download can stall behind a corporate proxy.
  Point `AUTO_E2E_EXECUTABLE` at a cached build, such as `~/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`.
- `AUTO_E2E_CONSOLE=1` prints the background's and sidebar's console as `[log] ...` lines.
- A sidebar stuck on "Loading" with no console output means the service worker threw as it loaded, before any listener could print.
  `AUTO_E2E_CONSOLE` misses it; launch with `--enable-logging=stderr` and `DEBUG=pw:browser`, and look for `INFO:CONSOLE` lines with `Uncaught`.
  Unit tests run in Node and cannot catch this, for example a bundled package reading `process.env` as it loads; `define` it in `wxt.config.ts`.
- The sidebar runs as an ordinary tab in e2e; anything that needs the real side panel (opening from the toolbar, panel width) needs a manual check.

## Telling a regression from flakiness

1. Rerun the failing test alone with `--repeat-each=3`.
2. If it still fails, run it against a control: `git worktree add` the last commit without your change, run `pnpm install --frozen-lockfile --offline` and `pnpm --filter auto run build:e2e` there, copy its `extensions/auto/output/chrome-mv3-e2e` to `extensions/auto/output/control-e2e` here, then run `pnpm run test:e2e:auto:sandboxed` with `--extension output/control-e2e`.
   A failure the control also shows predates your change.
3. Check `git status` and recent commits first: another agent session working in the same checkout can change the code under a run.

## Limits no test covers

- Recording and runs on real sites: the e2e fixture site is a local page.
- Opening the side panel from the toolbar button, and the panel's real width.
- Edge, which the user may load Auto in; e2e runs Chromium only.
- A service worker restart mid-recording.
