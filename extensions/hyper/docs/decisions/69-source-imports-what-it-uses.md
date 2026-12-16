# 69. Source imports what it uses

**Decision.** WXT's auto-imports are off (`imports: false` in [wxt.config.ts](../../wxt.config.ts)), so every module imports what it uses.
The extension API comes from [browser.ts](../../entrypoints/lib/browser.ts), never as a value from `wxt/browser`.
That module exports a proxy that reads `globalThis.browser`, or `globalThis.chrome` without it, each time a member is used.
`Browser` types still come from `wxt/browser`, and `defineBackground` and `defineContentScript` from `wxt/utils`.
An architecture test holds the API import to that one module.

**Why.** The site runs the extension's own background and sidebar inside a page, over an in-memory fake of the extension API.
Next bundles that code without WXT's import transform, so a name only the transform supplies would be undefined there.
`wxt/browser` picks its API once, when it loads, so a fake installed later, or a unit test's per-case stub, would never reach a module that imported it.
Reading the global on use serves the browser, the tests and the fake with one binding.

**Cost.** Each member access goes through a proxy `get`, which is negligible next to the API call it precedes.
A new module must import `browser` from the lib module; `tsc` reports a bare `browser` as an unknown name.
