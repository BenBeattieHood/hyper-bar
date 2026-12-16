# Auto agent guide

Auto is a Chromium side-panel extension that records clicks on the current tab as Playwright code and plays them back, built with WXT (MV3), React 19, Monaco and [playwright-crx](https://github.com/ruifigueira/playwright-crx).
The user loads it unpacked from `output/chrome-mv3`.

## Layout

| Path | What lives there |
| --- | --- |
| `entrypoints/background.ts` | Service worker. Wiring only: builds the store, driver, controller and server, and registers listeners. |
| `entrypoints/lib/` | The model and all background logic, one module per concern. See [entrypoints/lib/AGENTS.md](entrypoints/lib/AGENTS.md). |
| `entrypoints/sidepanel/` | The sidebar view: library, editor and topbar. See [entrypoints/sidepanel/AGENTS.md](entrypoints/sidepanel/AGENTS.md). |
| `tests/unit/` | Vitest tests, including `architecture.test.ts`: executable architecture rules and line-budget ratchets. |
| `tests/e2e/` | Playwright specs that load the built extension; fixtures and shared helpers are in `extension.ts`. |
| `docs/` | Decision log, debugging guide and the oil-and-grease procedure. Start at [docs/README.md](docs/README.md). |
| `INDEX.md` | Generated index of every file and function with its responsibility. Regenerate with `npm run index`; never edit by hand. |
| `scripts/` | Repo tooling: `generateIndex.ts` (writes `INDEX.md`) and `icons.ts` (`npm run icons`). |

WXT treats every top-level file in `entrypoints/` as an entrypoint, so new modules go in a subfolder, never directly in `entrypoints/`.

## Commands

- `npm run check`: typecheck plus quiet unit tests.
  Run this first; it prints only failures.
- `npm run build`: production build into `output/chrome-mv3`.
  Run it after changing code, then tell the user to reload Auto in `chrome://extensions`.
- `npm run test:e2e:quiet -- tests/e2e/<file> -g "<title>" > logs/e2e-<name>.log 2>&1`: builds `output/chrome-mv3-e2e` and runs Playwright with the line reporter.
  Read only the log tail.
  It never touches `output/chrome-mv3`, so the user's loaded extension and other sessions' runs are safe ([decision 10](docs/decisions/10-end-to-end-tests-build-into-their-own-folder.md)).
  If the Chromium download stalls, set `AUTO_E2E_EXECUTABLE` to a cached build ([debugging](docs/debugging.md#running-end-to-end-tests)).
- On macOS, Chromium cannot launch inside the VS Code agent sandbox, which denies the Mach `bootstrap_check_in` its child processes need.
  Request e2e runs outside the sandbox from the start, and batch specs into one command, since each run needs the user's approval.
- `npm run verify`: compile, full unit tests and build.
- `npm run index`: regenerates `INDEX.md`. It lists any function with no description; give it a doc comment.

## Rules

`tests/unit/architecture.test.ts` enforces these:

- The background model is the only authority.
  Views receive projections over a port and send typed intents.
  They import only types and pure helpers from `entrypoints/lib`, and beyond the calls budgeted per file they make no browser domain calls and add no browser event listeners.
- One user choice is one intent.
  Every intent kind needs a handler (the controller's typed handler map enforces it) and a view caller.
- Line budgets fail in both directions: when a budgeted file shrinks or grows, set its budget to the exact new `split('\n').length`.

No test checks these, so check them yourself:

- Model changes are pure functions in `entrypoints/lib/modelChanges.ts`; effects stay in the controller and driver.
- Add a `docs/decisions/` entry when making a structural choice, and list a replaced design in [decision 11](docs/decisions/11-rejected-designs-stay-rejected.md).
- Do not rebuild a design decision 11 rejects.

## Working efficiently

- Trace one change through `entrypoints/sidepanel/hooks/useModel.ts` -> `entrypoints/lib/modelClient.ts` -> `entrypoints/lib/modelServer.ts` -> `entrypoints/lib/intents.ts` -> its handler in `entrypoints/lib/automationController.ts` -> `entrypoints/lib/modelChanges.ts`.
  Read only the files on that path.
- Find a file or function in `INDEX.md` before opening files to look for it.
- Never search or read `output/`, `logs/`, `.wxt/`, `node_modules/` or `test-results/`.
- Send long command output to `logs/` (gitignored) and read the tail or grep it.
- Test observable behaviour at the nearest layer: model rules in `modelChanges.test.ts`, intent handling and recording in `automationController.test.ts` with its fake driver, and only what needs a real browser in e2e.
  Run focused tests before the full `check` and `build`.
- Rerun a failing e2e test alone with `--repeat-each=3` before treating it as a regression, then compare against a control worktree ([debugging](docs/debugging.md#telling-a-regression-from-flakiness)).
- When recording, playback or the editor misbehave, read [docs/debugging.md](docs/debugging.md) before reading playwright-crx's source.
- For maintenance passes, follow [docs/oil-and-grease.md](docs/oil-and-grease.md).
- Commit at each suitable milestone, such as a feature or fix that passes `check`, its focused e2e specs and `build`.
  Commit only your own changes, one coherent change per commit, and leave unrelated uncommitted work alone.
