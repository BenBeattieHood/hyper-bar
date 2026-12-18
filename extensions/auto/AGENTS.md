# Auto agent guide

Auto is a Chromium side-panel extension that records clicks on the current tab as Playwright-shaped code and plays it back through its own Chrome DevTools Protocol adapter, built with WXT (MV3), React 19 and Monaco.
The user loads it unpacked from `output/chrome-mv3`.
It is one workspace of the monorepo; the [workspace guide](../../AGENTS.md) lists the commands, which run from the repository root.
Paths below are relative to this folder.

## Layout

| Path | What lives there |
| --- | --- |
| `entrypoints/background.ts` | Service worker. Wiring only: builds the store, driver, controller and server, and registers listeners. |
| `entrypoints/lib/` | The model and all background logic, one module per concern. See [entrypoints/lib/AGENTS.md](entrypoints/lib/AGENTS.md). |
| `entrypoints/sidepanel/` | The sidebar view: library, editor and topbar. See [entrypoints/sidepanel/AGENTS.md](entrypoints/sidepanel/AGENTS.md). |
| `tests/unit/` | Vitest tests, including `architecture.test.ts`: executable architecture rules and line-budget ratchets. |
| `tests/e2e/` | Playwright specs that load the built extension; fixtures and shared helpers are in `extension.ts`. |
| `docs/` | Decision log, debugging guide and the oil-and-grease procedure. Start at [docs/README.md](docs/README.md). |
| `scripts/icons.ts` | Draws the extension icons; run it with `pnpm --filter auto run icons` from the root. |

WXT treats every top-level file in `entrypoints/` as an entrypoint, so new modules go in a subfolder, never directly in `entrypoints/`.

## Commands

- `pnpm run build:auto`, from the root: production build into `output/chrome-mv3`.
  Run it after changing code, then tell the user to reload Auto in `chrome://extensions`.
- `pnpm run test:e2e:auto:sandboxed -- tests/e2e/<file> -g "<title>" > logs/e2e-auto-<name>.log 2>&1`, from the root: builds into a folder of its own under `output/` and runs Playwright in the trusted container runner.
  Read only the log tail.
  It never touches `output/chrome-mv3`, so the user's loaded extension and other sessions' runs are safe ([decision 10](docs/decisions/10-end-to-end-tests-build-into-their-own-folder.md)).
  Batch specs into one command; never ask to run e2e outside the sandbox.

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
- Find a file or function in the root [INDEX.md](../../INDEX.md) before opening files to look for it.
- Never search or read `output/`, `logs/`, `.wxt/`, `node_modules/` or `test-results/`.
- Send long command output to the root `logs/` (gitignored) and read the tail or grep it.
- Test observable behaviour at the nearest layer: model rules in `modelChanges.test.ts`, intent handling and recording in `automationController.test.ts` with its fake driver, and only what needs a real browser in e2e.
  Run focused tests before the full `check` and `build`.
- Rerun a failing e2e test alone with `--repeat-each=3` before treating it as a regression, then compare against a control worktree ([debugging](docs/debugging.md#telling-a-regression-from-flakiness)).
- When recording, playback or the editor misbehave, read [docs/debugging.md](docs/debugging.md) first.
- For maintenance passes, follow [docs/oil-and-grease.md](docs/oil-and-grease.md).
- Commit at each suitable milestone, such as a feature or fix that passes `check`, its focused e2e specs and `build`.
  Commit only your own changes, one coherent change per commit, and leave unrelated uncommitted work alone.
