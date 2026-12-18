# Hyper workspace agent guide

This repository is a pnpm workspaces monorepo.
Its main product is Hyper, an Arc-inspired sidebar for tabs and bookmarks, built as a WXT browser extension (MV3) with React 19 and TypeScript.
The user runs it in Edge, loaded unpacked from `extensions/hyper/output/chrome-mv3`.

## Layout

| Path | What lives there |
| --- | --- |
| `extensions/hyper/` | The Hyper extension. Read [extensions/hyper/AGENTS.md](extensions/hyper/AGENTS.md) before changing it. |
| `packages/ui/` | `@hyper/ui`, presentational components the extension and the site share. They must not touch extension APIs or the model; see [packages/ui/README.md](packages/ui/README.md). |
| `packages/fake-browser/` | `@hyper/fake-browser`, an in-memory extension API that runs Hyper's real background and views outside a browser; see [packages/fake-browser/README.md](packages/fake-browser/README.md). |
| `apps/site/` | `@hyper/site`, the statically exported Next.js website, whose `/demo` runs Hyper's real background and sidebar over the fake browser; see [apps/site/README.md](apps/site/README.md). |
| `extensions/auto/` | Auto, a companion extension that records and replays automations on the current tab. Read [extensions/auto/AGENTS.md](extensions/auto/AGENTS.md) before changing it. |
| `.github/workflows/release.yml` | CI: checks every pull request, and on `main` publishes the extension and deploys the site; see [DEPLOYMENT.md](DEPLOYMENT.md). |
| `scripts/generateIndex.ts` | Writes `INDEX.md`; `scripts/indexDescriptions.json` holds responsibilities for functions without a doc comment. |
| `scripts/e2e-runner/` | The trusted runner and sandbox client for container e2e runs ([decision 66](extensions/hyper/docs/decisions/66-e2e-runs-in-a-container-jail.md)). |
| `INDEX.md` | Generated index of every file and function with its responsibility. Regenerate with `pnpm run index`; never edit by hand. |

Run every command below from the repository root; each forwards to the workspace it names.

## Commands

- `pnpm run check`: typecheck plus quiet unit tests for every workspace and the root scripts.
  Run this first; it prints only failures.
- `pnpm run build`: production builds of Hyper and the Auto companion into their respective `output/chrome-mv3` folders.
  Always run it after changing extension code, then tell the user to reload the relevant extension and open tabs.
- `pnpm run build:hyper` and `pnpm run build:auto`: build either extension independently.
- `pnpm run test:e2e:sandboxed -- tests/e2e/<file> -g "<title>" > logs/e2e-<name>.log 2>&1`: builds the extension into its own `extensions/hyper/output/e2e-run-<id>` folder, so concurrent runs cannot rebuild each other's, and runs Playwright with the line reporter in a locked-down Linux container.
  Spec paths and `--extension output/<dir>` are relative to `extensions/hyper`.
- `pnpm run test:e2e:auto:sandboxed -- tests/e2e/<file> -g "<title>"`: the same trusted runner for Auto, with paths relative to `extensions/auto`.
  Read only the log tail.
  It also takes `--repeat-each <n>`, `-j <workers>` and `--grep-invert <text>`; failure artifacts are in the folder it prints last.
- Chromium cannot launch inside the agent sandbox, so never ask to run e2e outside it.
  When you change `@playwright/test`, which the catalog in `pnpm-workspace.yaml` pins exactly, update each workspace's fixed version in `PROJECTS` and add the matching image digest to `PINNED_IMAGES` in `scripts/e2e-runner/runner.ts` (from the `Docker-Content-Digest` header of `https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble` requested with `Accept: application/vnd.oci.image.index.v1+json`); remove unused pins and ask the user to install the change with the runner's `update` command.
  A trusted runner the user starts outside the sandbox runs the container; if the command says the runner is not running, or prints a security warning, stop and relay its message to the user.
- `pnpm run build:site`: static export of the site into `apps/site/out`; `pnpm run dev:site` serves it with hot reload.
  Run the build after changing the site, the fake browser or extension code the demo mounts.
- `pnpm run verify`: compile and test both extensions, build Hyper for Chrome and Firefox and Auto for Chromium, run the root scripts' checks, and build the site.
- `pnpm run index`: regenerates `INDEX.md`. It lists any function with no description; give it a doc comment.

## Help pages

Hyper's help pages (type `help:` in Search) describe every feature in [Mailchimp's voice and tone](https://styleguide.mailchimp.com/voice-and-tone/).
Whenever you add or change a feature, update and improve its help topic in `extensions/hyper/entrypoints/lib/helpTopics.ts` in the same change; [§28](extensions/hyper/docs/build-spec/28-help-pages.md) explains how.

## Working efficiently

- Never search or read `output/`, `logs/`, `.wxt/`, `node_modules/` or `test-results/`, at any depth.
- Send long command output to `logs/` (gitignored) at the root and read the tail or grep it.
- Run focused tests before the full `check` and `build`.
- Commit at each suitable milestone, such as a feature or fix that passes `check`, its focused e2e specs and `build`; do not wait to be asked.
  Commit only your own changes, one coherent change per commit, and leave unrelated uncommitted work alone.
