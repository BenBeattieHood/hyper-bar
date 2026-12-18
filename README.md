# Hyper workspace

This monorepo holds [Hyper](extensions/hyper/README.md), an Arc-inspired spatial sidebar for browser bookmarks and tabs, its companion extension [Auto](extensions/auto/README.md), and the tooling around them.

| Workspace | What it is |
| --- | --- |
| [extensions/hyper](extensions/hyper/README.md) | The browser extension, built with WXT, React and TypeScript. |
| [packages/ui](packages/ui/README.md) | `@hyper/ui`, presentational components the extension and the site share. |
| [packages/fake-browser](packages/fake-browser/README.md) | `@hyper/fake-browser`, an in-memory extension API that runs Hyper outside a browser. |
| [apps/site](apps/site/README.md) | `@hyper/site`, the Next.js website with a live demo of Hyper. |
| [extensions/auto](extensions/auto/README.md) | Auto, a side-panel extension that records and replays automations on the current tab. |

## Development

```sh
pnpm install
pnpm run dev:hyper   # WXT dev server with a Chromium profile that has Hyper installed
pnpm run check       # TypeScript plus unit tests for every workspace, printing only failures
pnpm run build       # production builds into extensions/hyper/output/chrome-mv3 and extensions/auto/output/chrome-mv3
pnpm run dev:site    # Next.js dev server for the website and its live demo
pnpm run build:site  # static export of the website into apps/site/out
pnpm run verify      # compile, unit tests, both extensions' builds, and the site build
pnpm run index       # regenerate INDEX.md
```

[DEPLOYMENT.md](DEPLOYMENT.md) covers how merges to `main` publish the extension and deploy the site.
[extensions/hyper/README.md](extensions/hyper/README.md#development) covers the extension's own scripts and how to load a build unpacked.

## End-to-end tests for coding agents

Chromium cannot start inside a coding agent's sandbox, and agent-written tests should not run with your privileges, so agents use `pnpm run test:e2e:sandboxed` for Hyper or `pnpm run test:e2e:auto:sandboxed` for Auto.
It hands the run to a trusted runner, which runs Playwright in the official Playwright image with no network, a read-only checkout and no capabilities ([decision 66](extensions/hyper/docs/decisions/66-e2e-runs-in-a-container-jail.md)).
The container sees the hidden entries at the checkout's top level and in the selected workspace (`extensions/hyper` or `extensions/auto`), such as `.git` and `.env`, as empty, except that workspace's `.wxt`, which its `tsconfig.json` extends.
Hidden files deeper in the checkout stay visible, so keep secrets in those two folders or outside the checkout.
It works with Docker on macOS, Windows (WSL2) and Linux.

1. Start Docker Desktop, or the Docker daemon on Linux.
   In Docker Desktop, set **Settings > Resources > File sharing** to only this checkout and `~/.hyper-e2e/repos`, then restart Docker Desktop.
   By default it shares all of `/Users` with its VM, so a container that broke out could read your whole home folder; until you narrow it, the runner asks on its terminal whether to serve anyway, and serves nothing without a yes.
   Share `~/.hyper-e2e/repos` rather than `~/.hyper-e2e`, so the VM never sees the runner itself.
   Keep Docker updated: without gVisor, the runner refuses jobs while Docker's runc has the November 2025 container escapes.
2. In your own terminal, outside any agent sandbox, run this from the checkout.
   It copies `runner.ts` to `~/.hyper-e2e/runner.mts` only if it is a plain file of plain ASCII, so it cannot be a link to another file or hide characters.
   Read the command before you run it, since the agent can edit this README.

   ```sh
   node -e '
   const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
   const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
   const file = fs.openSync("scripts/e2e-runner/runner.ts", O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
   const stats = fs.fstatSync(file);
   if (!stats.isFile() || stats.nlink !== 1) throw new Error("runner.ts is not a plain file");
   const bytes = fs.readFileSync(file);
   if (/(?!\r\n)[^\x20-\x7e\n\t]/.test(bytes.toString("latin1"))) throw new Error("runner.ts is not plain ASCII");
   const home = path.join(os.homedir(), ".hyper-e2e");
   fs.mkdirSync(home, { recursive: true });
   fs.writeFileSync(path.join(home, "runner.mts"), bytes, { flag: "wx" });
   console.log("Copied to " + path.join(home, "runner.mts") + "; review it before you start it.");
   '
   ```

3. Review `~/.hyper-e2e/runner.mts`.
   The agent can read that folder but must not be able to write it, so the copy you review is exactly what runs.
   The runner refuses to run from anywhere else.
4. Start the runner with `node ~/.hyper-e2e/runner.mts --repo <this checkout>` and leave it running.
   Closing its terminal or pressing Ctrl+C also stops any running job's container.
   If it warns that the checkout was replaced while a job ran, check the checkout and its parent folder before you trust that job's log, then restart the runner.

The first run pulls the Playwright image, about 2 GB.
The runner pulls only images pinned by digest in `runner.ts`, with a fixed Playwright version per supported workspace, so neither a re-pointed tag nor the agent can change which image runs.
When a workspace's `@playwright/test` version changes, update its fixed version and add the new digest there; before you install that change, check it matches what `docker buildx imagetools inspect mcr.microsoft.com/playwright:v<version>-noble` prints as `Digest`.

On Linux, or in a Linux VM you manage such as Colima, you can also [install gVisor](https://gvisor.dev/docs/user_guide/install/) and register it with `sudo runsc install`, then restart Docker.
The runner then runs every container under gVisor's own user-space kernel, so a Linux kernel bug no longer lets test code escape into Docker's VM.
Docker Desktop offers no supported way to add it, so without it the runner says the containers share the VM's kernel; keep Docker Desktop updated.

When `runner.ts` changes, the runner and the agent's runs warn until you install the change with `node ~/.hyper-e2e/runner.mts update --repo <this checkout>`.
That command runs only the installed runner: it shows the diff with hidden characters made visible and installs exactly what you confirm.
Restart the runner afterwards.
Never grant an agent sandbox write access to `~/.hyper-e2e`.
Treat a job's log and artifacts as written by untrusted code: read logs in an editor rather than printing them in a terminal, and open traces with a Playwright installed outside the checkout, never with `pnpm exec` inside it, whose `node_modules` the agent can change.
