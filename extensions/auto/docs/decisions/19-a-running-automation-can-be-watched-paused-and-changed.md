# 19. A running automation can be watched, paused and changed

**Decision.** While an automation runs, its play button is a stop button: a spinning ring around a stop square, which `run.stop` answers.
Opening a running automation opens a read-only draft that shows the run: the run bar replaces the recorder status, the Record and Input file buttons are hidden, and the code editor and the flowchart mark the line and step the run is on.
Breakpoints are lines, set in the code editor's glyph margin, with F9 on the cursor's line, or with the dot on a flowchart step's left edge, and saved with the automation (`Automation.breakpoints`).
A breakpoint goes on the start of the innermost statement holding the clicked line, or the next statement a run can pause at when no statement holds it.
Breakpoints follow their lines through edits (`mapBreakpoints` in `entrypoints/lib/codeMerge.ts`), and Cancel keeps them, mapped onto the saved code.
A run pauses before a breakpoint's statement, or the next statement after `run.pause`, and `run.step` runs to the next line and pauses again.
A run pauses at most once on a line, before its first statement, so a line holding several statements is one step.
While paused, the edit view lists the variables in scope, and `run.setVariable` sets one to a value typed as a literal, such as `'Ann'`, `42` or `['a', 'b']`.
The value is read from the parsed literal, never run, since a run's code has the extension's privileges.

The interpreter gives each run a `RunSession` (`entrypoints/lib/runSession.ts`), the `RunDebugger` that `runBody` in `entrypoints/lib/script.ts` calls:
`compileBody` makes every statement call a line hook first, and a statement that may await also calls a pause hook with a reader and writer for each variable in scope.
`compileBody` declares every `const` as `let`, so a paused run can set any variable; the editor still reports assigning a `const`.
The session reports the run's line to the model at most every `RUN_LINE_INTERVAL_MS`, since each change sends the model to every view.
Pauses queue: when two awaits run at once, such as in `Promise.all`, each pauses in turn, and Continue shows the next.
Stopping flags the session, so the next line hook throws `RunStopped`, rejects every pending pause and file prompt, and detaches the run's tab (`abortRun`), so an action waiting for an element ends at once instead of at its timeout.
An automation has at most one run, claimed before the run's first await, and cannot be deleted while it runs.

**Why.** An automation that waits for something that never appears, or does the wrong thing, should be stoppable where the user sees it running, and its state should be visible where it went wrong.
A read-only draft reuses the editor and flowchart the user knows, and lines line up because a run cannot start while a draft is open.
Changing a variable mid-run lets the user try a fix without restarting from the first step.
Breakpoints belong to the automation, not to one run, so they survive closing the sidebar.

**Cost.** Only statements in async code can pause, so setting a breakpoint inside a plain function or callback is refused with a message to make it async.
A synchronous loop that never awaits cannot be stopped, since nothing yields to the stop.
A loop header reports its line once, not on each pass, so stepping through a loop visits the body lines.
Turning `const` into `let` means a run never fails on assigning a `const`; the editor's diagnostics catch it before a run.
A variable can only be set to a literal, not to an expression such as `name + '!'` or another variable.
A failed run's line is marked only until the code changes, since the line may name other code after an edit.
The current line is marked by its background and line number, not an arrow, because the run's next statement cannot be moved: the interpreter cannot jump into or out of a block, a loop or an awaited call.
