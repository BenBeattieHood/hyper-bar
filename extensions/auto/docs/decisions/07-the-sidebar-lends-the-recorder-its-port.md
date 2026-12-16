# 7. The sidebar lends the recorder its port (superseded)

**Superseded by [20](20-auto-owns-its-cdp-recorder-and-driver.md).** The native recorder no longer opens a recorder window or uses a separate runtime port.

**Decision.** Playwright's recorder expects to talk to a window over a runtime port.
When it asks for one, the background bumps `recorder.connectToken`, and the sidebar of the draft's window opens a fresh `auto-recorder` port (`useRecorderPort` in `entrypoints/sidepanel/hooks/useModel.ts`).
The background rewires that port's `postMessage` so the recorder's state goes to the driver, and `gateConnectListeners` in `entrypoints/lib/connectGate.ts` keeps Playwright's own connect listeners to recorder ports.

**Why.** The recorder claims whichever port connects next while it waits for its window; without the gate it could claim a sidebar's model port, and without a port from the sidebar it has no window at all.

**Cost.** It is the one sanctioned `browser.runtime.connect` in the view, budgeted in `tests/unit/architecture.test.ts`, and it depends on playwright-crx internals that a version bump may change.
