# 12. Automations run in an interpreter

**Decision.** A run executes the automation's test body as ordinary TypeScript, not through playwright-crx's player.
`runBody` in `entrypoints/lib/script.ts` strips the types with sucrase and runs the result in sval, an interpreter written in JavaScript, with `page`, `context`, `expect` and the run's file functions in scope.
`compileBody` makes every statement report its line first, so a `ScriptError` names the line that failed.
`scriptDiagnostics` reports, as the editor's diagnostics, what cannot run: syntax errors, `browser` calls, imports and the class features sval lacks.

**Why.** The player accepts only the recorder's own statements: page actions, `expect` assertions and `context.newPage()`.
Reading an input file, looping over its rows, keeping variables and writing an output file need the whole language.
Extension pages may not evaluate code, so an interpreter is the only way to run it.

**Cost.** sval is slower than native code and lags the language: class fields, private members, accessors and static blocks are refused before a run.
Types are only checked in the editor; a run does not type-check.
