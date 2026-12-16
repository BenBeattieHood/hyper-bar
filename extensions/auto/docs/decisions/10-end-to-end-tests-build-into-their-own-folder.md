# 10. End-to-end tests build into their own folder

**Decision.** `npm run test:e2e` builds with `npm run build:e2e` into `output/chrome-mv3-e2e`, selected by `AUTO_E2E_BUILD` in `wxt.config.ts`, and the fixture in `tests/e2e/extension.ts` loads that folder (or `AUTO_EXTENSION_PATH`).
Only `npm run build`, `npm run verify` and `npm run zip` write `output/chrome-mv3`; `npm run check` builds nothing.

**Why.** `wxt build` empties `output/chrome-mv3`, the folder the user's browser loads unpacked, so a test run would replace the extension they are using.
Several agent sessions may also work in this checkout at once, and one session's test build would otherwise swap the extension under another's test run.
`wxt build --mode` cannot choose the folder instead, because the mode also sets `NODE_ENV` and would test a non-production React build.

**Cost.** Every end-to-end run makes a full production build of its own, even when `output/chrome-mv3` is current.
