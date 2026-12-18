# Oil and grease

An oil-and-grease pass is maintenance that changes no behaviour.
It pays down the drift that features leave behind, so the next feature is cheaper and an agent can still find its way by reading little.
Do one after a run of features, or when a budgeted file or the controller has grown noticeably.

Hyper's passes are the precedent: they removed unused intents and helpers, moved logic out of untested files into tested modules, made the compiler reject unused code, and recorded each reason as a decision.

## Before starting

- `git status` must show only your own work; other agent sessions may share this checkout.
- `pnpm run check`, `pnpm run build:auto` and the e2e suite must pass, so any later failure is the pass's own.
- Note each line budget in `tests/unit/architecture.test.ts` and any function `pnpm run index` lists as undescribed.

## Checklist

Work through these in order, one commit per coherent change.

1. **Authority.**
   Find view code that sequences intents, keeps state the model owns, or calls the browser beyond its budget, and move it behind one intent ([decisions 1 and 2](decisions/README.md)).
2. **Untested files.**
   Move logic out of `background.ts`, `sidepanel/App.tsx` and `sidepanel/hooks/useModel.ts` into a module in `entrypoints/lib/` or `entrypoints/sidepanel/lib/` with unit tests.
   Write a characterisation test first, move the code, then lower the file's budget to its new exact length.
3. **Model changes.**
   Every change the controller makes should be a named pure function in `modelChanges.ts` with a test.
4. **Dead code.**
   Remove unused intents, exports, parameters and write-only state, and helpers only their own tests call, with their tests.
   `noUnusedLocals` catches locals; search for each export's callers by hand.
5. **Duplication.**
   Merge code repeated across modules or tests (parsers, fixtures, markup), and inline single-use helpers that only rename one call.
6. **Tests.**
   Move each test to the nearest layer that can observe its behaviour, delete tests of removed code, and fix any flaky test instead of retrying it.
7. **Rules.**
   Turn each convention found broken into a check in `architecture.test.ts` or the compiler, and let ratchets follow every improvement down.
8. **Docs.**
   Add a decision for each structural choice, add replaced designs to [decision 11](decisions/11-rejected-designs-stay-rejected.md), update the `AGENTS.md` module maps, give undescribed functions a doc comment, and run `pnpm run index`.

## Finishing

- `pnpm run check`, `pnpm run build:auto`, and the full e2e suite with `--repeat-each=3` must pass.
- Look at the appearance screenshots in both themes; a pass must not move a pixel.
- Report what was left undone and why, so the next pass starts there.
- A bug found during the pass is fixed in its own commit, with a test that fails without the fix.
