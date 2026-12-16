# 11. End-to-end tests build into their own folder

**Decision.** `pnpm run test:e2e` builds into `output/chrome-mv3-e2e`, selected by `HYPER_E2E_BUILD` in `wxt.config.ts`.
Only `pnpm run build`, `pnpm run verify` and `pnpm run zip` write `output/chrome-mv3`; `pnpm run check` builds nothing.

`pnpm run test:e2e:sandboxed` goes one step further and builds into `output/e2e-run-<id>`, named by `HYPER_E2E_OUT_DIR`, then removes it when its job ends.

**Why.** `wxt build` empties `output/chrome-mv3`, the folder a developer's own browser loads unpacked, so a test run would replace the extension running there.
`wxt build --mode` cannot choose the folder instead, because the mode also sets `NODE_ENV` and would test a non-production React build.
Several agents share one checkout, and the runner's container loads the build from it live, so a shared folder let one agent's build delete pages under another agent's running browser, which then failed with `ERR_FILE_NOT_FOUND`.

**Cost.** Every end-to-end run makes a full production build of its own, even when `output/chrome-mv3` is current.
`pnpm run verify` replaces the extension a developer's browser loads, so it is not a check to run while that browser is in use.
