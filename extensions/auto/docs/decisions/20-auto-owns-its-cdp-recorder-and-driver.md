# 20. Auto owns its CDP recorder and driver

**Decision.** Auto records directly in the inspected page with a small injected event bridge and controls tabs through its own `chrome.debugger` CDP session. Runs use the local Playwright-shaped API in `pageAutomation.ts`; the sidebar never opens a recorder-only runtime port.
The recorder injects the same `elementRole` and `accessibleName` functions that playback sends with every locator query, so what it records plays back.

**Why.** The previous `playwright-crx` dependency pulled package-internal declaration imports that did not resolve reliably in CI. Auto's interpreter needs a bounded set of browser operations, and recording only needs to turn user interactions into editable source; neither requires the package's desktop recorder or test runner.

**Cost.** Auto owns CDP lifecycle, locators, input dispatch, assertions and recorder behavior, so new supported Playwright operations need matching implementation and tests. The editor uses published `playwright-core` declarations for authoring ergonomics, but those declarations are broader than the API Auto currently implements; unsupported calls can still fail at run time. Browser navigation, complex widgets and browser-context behavior need focused regression coverage.
