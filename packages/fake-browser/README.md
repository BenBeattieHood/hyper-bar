# @hyper/fake-browser

An in-memory model of the browser extension API, faithful enough to run Hyper's background and views outside a browser.
The site uses it to show Hyper working live; see [decision 70](../../extensions/hyper/docs/decisions/70-the-site-runs-hyper-over-a-fake-browser.md).

## Use

`createFakeBrowserHost(options)` makes a browser seeded with windows, tabs, groups, bookmarks, history and storage.
`host.context({ kind, url, windowId, tabId })` gives one extension context its own `browser` object, and `host.install(globalThis, info)` sets it as `browser` and `chrome`.
`host.user` acts as the person using the browser, `host.subscribe` reports its windows and tabs as they change, and `host.settled()` waits for loads and events to finish.
`host.user.followLink` follows a link in a page as the browser would: in the same tab, a background tab or a new active tab, depending on the modifier keys.
`host.stage` sets up state no person or extension could, such as `stage.setLastAccessed`, which a demo uses to put recency back after showing what changes it.

A context of kind `'content'` is a content script in the page its `tabId` and `frameId` name.
As in Chrome, it gets only `runtime` and `storage`: `runtime.sendMessage` reaches the extension with the page's tab as the sender, and `tabs.sendMessage` from the extension reaches it.
The site's demo pages connect this way, so Hyper's media controls play and pause their players.

To use it across realms, run the host in a Web Worker and call `serveFakeBrowser(host, self)` there.
A page then calls `connectFakeBrowser(openFakeBrowserPort(worker), info)`, and may hand such a port to an iframe to connect there instead.

## Fidelity

Each call changes state at once, and its events and answer reach the extension in later tasks, in order, as Chromium sends them.
Pinned tabs lead their window, a group's tabs stay together, each window keeps one active tab, and a window closes with its last tab.
Navigations load in steps, with the `tabs` and `webNavigation` events Chrome fires, and record history.
Messages and ports carry JSON and fail with Chrome's errors.

`scripting` is left out, as are `sessions` tab and window values, which Chromium does not have.
When Hyper starts to use another API, add it here; [backgroundOnFakeBrowser.test.ts](../../extensions/hyper/entrypoints/lib/backgroundOnFakeBrowser.test.ts) runs the real background over the fake to catch gaps.
