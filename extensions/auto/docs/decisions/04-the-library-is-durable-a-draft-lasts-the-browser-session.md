# 4. The library is durable; a draft lasts the browser session

**Decision.** `browserModelStorage` in `entrypoints/lib/modelStore.ts` keeps automations and folders in `storage.local` and the unsaved draft in `storage.session`.
Recorder state, runs and the undo offer are not stored at all; the background rebuilds them.

**Why.** The service worker stops when idle, so a draft held only in memory would vanish mid-edit; `storage.session` survives worker restarts but not a browser restart, which matches an unsaved edit.
Recorder and run state describe live debugger sessions, which do not survive a worker restart, so storing them would only restore a lie.

**Cost.** A draft open when the browser quits is lost.
Stored shapes outlive the code that wrote them, so `ModelStore` upgrades older ones on load (for example automations saved as whole test files).
