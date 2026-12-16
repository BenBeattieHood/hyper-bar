# 5. Automations store only a test body

**Decision.** An automation's `code` is the body of a Playwright test, with `page`, `context` and `expect` in scope.
`entrypoints/lib/testSource.ts` wraps it in the `test(...)` boilerplate on the way into the recorder and unwraps what the recorder produces.
A run executes the body itself, without the boilerplate ([12](12-automations-run-in-an-interpreter.md)).

**Why.** The boilerplate is the same for every automation and is not something the user can usefully change, so showing it only adds lines to read and ways to break the file.

**Cost.** The editor declares the test's fixtures itself (`entrypoints/sidepanel/lib/monaco.ts`), and a run puts the same names in scope.
