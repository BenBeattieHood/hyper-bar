# 70. The site runs Hyper over a fake browser

**Decision.** The site shows Hyper by running its real background and views over [@hyper/fake-browser](../../../../packages/fake-browser/README.md), an in-memory model of the extension API.
It is not a hand-written copy of the sidebar's state.
The fake keeps Chromium's invariants for windows, tabs, groups, bookmarks, history, sessions and storage.
It delivers each event and each answer in its own later task, in the order the browser sent them, so the extension sees the same ordering it sees in Chrome.
On the site the background runs in a Web Worker, as it runs in a service worker in the browser, and serves the fake there.
Each view realm, a page or an iframe, connects over its own `MessagePort` as one extension context with its own `browser` object.
The page's mock browser chrome uses the same connection to read windows and tabs and to act as the person using them.
The fake leaves out `scripting`, so the media features that need it stay off.

**Why.** A demo built on a copy of the state drifts from the extension and shows behaviour Hyper does not have.
Over the fake, every feature the help screens show is the code that ships, and a view in the site is a real view connected to a real model.
A context per realm is needed because one global cannot tell `runtime.sendMessage` who sent a message or answer `windows.getCurrent` for each view.

**Cost.** The fake must follow the extension: an API Hyper starts to use must be added to it, or the site fails where the browser would not.
A unit test in the extension runs the background over the fake, so a missing call shows up in `pnpm run check`.
Each realm holds one `browser` global, so several views on one page need one iframe each.
