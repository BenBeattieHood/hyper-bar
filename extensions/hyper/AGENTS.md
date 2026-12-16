# Hyper agent guide

Hyper is an Arc-inspired sidebar for tabs and bookmarks, built as a WXT browser extension (MV3) with React 19 and TypeScript.
It is one workspace of the monorepo; the [workspace guide](../../AGENTS.md) lists the commands, which run from the repository root.
Paths below are relative to this folder.

## Layout

| Path | What lives there |
| --- | --- |
| `entrypoints/background.ts` | Service worker. Wiring only: builds controllers, registers listeners, composes intent handlers. |
| `entrypoints/lib/` | All shared and background logic, one module per concern. See [entrypoints/lib/AGENTS.md](entrypoints/lib/AGENTS.md). |
| `entrypoints/sidepanel/` | The sidebar view (native side panel, also reused in-page). See [entrypoints/sidepanel/AGENTS.md](entrypoints/sidepanel/AGENTS.md). |
| `entrypoints/newtab/` | New tab page and the page Search overlay. See [entrypoints/newtab/AGENTS.md](entrypoints/newtab/AGENTS.md). |
| `entrypoints/inpage/` | In-page sidebar host and frame. See [entrypoints/inpage/AGENTS.md](entrypoints/inpage/AGENTS.md). |
| `entrypoints/help/`, `entrypoints/helpembed/` | The help pages and the live sidebar slice each one embeds; their words live in `entrypoints/lib/helpTopics.ts`. |
| `entrypoints/page-shortcut.content.ts` | HTTP(S) content script: Ctrl/Cmd+P Search overlay and the in-page sidebar host. |
| `tests/architecture.test.ts` | Executable architecture rules and line-budget ratchets. |
| `tests/e2e/` | Playwright specs; shared code in `fixtures/` and `helpers/`. |
| `docs/` | Specs and decision log, one file per section. Start at [docs/README.md](docs/README.md). |

WXT treats every top-level file in `entrypoints/` as an entrypoint, so new modules go in a subfolder, never directly in `entrypoints/`.

## Commands

- `pnpm run bench:search > logs/bench-search.log 2>&1`, from the root: times the background half of Search keystrokes on a large generated profile (`tests/bench/`).
  Run it before and after changing search code.

## Rules

`tests/architecture.test.ts` enforces these:

- The background model is the only authority.
  Views receive projections over a port and send typed intents.
  Beyond the few calls budgeted per file, they make no browser domain calls and add no browser event listeners.
- One user choice is one intent.
  Every intent kind needs a handler and a caller.
- Line budgets fail in both directions: when a budgeted file shrinks or grows, set its budget to the exact new `split('\n').length`.

No test checks these, so check them yourself:

- Bookmarks are the durable store; `storage.session` is only a cache and `storage.local` holds machine-local data only.
- Add a `docs/decisions/` entry when making a structural choice.
- Keep the help pages true: when a change adds, removes or changes a feature, key, setting, automation or timed message, update its topic in `entrypoints/lib/helpTopics.ts` in the same change.
  Write in [Mailchimp's voice and tone](https://styleguide.mailchimp.com/voice-and-tone/): plain, brief, warm and helpful, never clever at the reader's expense.
  Give each section the `asks` people would type after `help:`, in their words rather than Hyper's, and add a case to `entrypoints/lib/helpSearch.test.ts` for any question that should land on it.
  Take each chance to make a page shorter, clearer or better answered; [§28](docs/build-spec/28-help-pages.md) has the rules.

## Working efficiently

- Trace one change through `entrypoints/sidepanel/lib/sidebarView.ts` (or `entrypoints/newtab/App.tsx`) -> `entrypoints/lib/modelClient.ts` -> `entrypoints/lib/modelPort.ts` -> `entrypoints/lib/modelIntents.ts` -> its handler -> `entrypoints/lib/modelReconciler.ts`.
  Read only the files on that path.
- Do not read whole spec folders.
  Open the folder's `README.md` index and read only the needed section files.
- Test observable behavior at the nearest layer; do not keep unit tests for removed or unreachable adapters.
- Several e2e tests are timing-sensitive under four workers; rerun a failure alone with `--repeat-each=3` before treating it as a regression.
- If it still fails, run it against a control: `git worktree add` the last commit without your change, symlink this checkout's root `node_modules` into the worktree's root, run `pnpm --filter hyper-sidebar run build:e2e` there, copy its `extensions/hyper/output/chrome-mv3-e2e` to `extensions/hyper/output/control-e2e` here, then run `pnpm run test:e2e:sandboxed` with `--extension output/control-e2e`.
  A failure the control also shows predates your change.
