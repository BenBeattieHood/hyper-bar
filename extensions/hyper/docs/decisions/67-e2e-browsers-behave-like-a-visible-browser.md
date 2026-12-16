# 67. E2e browsers behave like a visible browser

**Decision.** `launchExtension` in [tests/e2e/helpers/extension.ts](../../tests/e2e/helpers/extension.ts) makes the headless test browser behave like the one the user sees in four ways.
Every page that shows `sidepanel.html` gets a tiny CDP screencast, one 16 by 16 frame every 60 painted frames, whose frames are acknowledged and dropped, so a sidebar tab behind another tab keeps drawing at the display rate.
A page whose first main-frame commit is a `chrome-error://` page is reloaded once, because the first load of a tab opened with `chrome.tabs.create` escapes `context.route`.
Specs that check a switch between windows record the windows Hyper asks Chrome to focus, with [tests/e2e/helpers/windowFocus.ts](../../tests/e2e/helpers/windowFocus.ts), instead of reading `windows.getLastFocused`.
A spec that discards tabs passes `debuggingPort: true`, so [tests/e2e/helpers/debuggingPortBrowser.ts](../../tests/e2e/helpers/debuggingPortBrowser.ts) starts the bundled Chromium itself and drives it over a debugging port; that spec also turns off `WebContentsDiscard`, so a discard swaps in a new tab under a new ID.

**Why.** In a real browser the sidebar is a side panel, always on screen, so its animations and React commits run every frame.
The specs show it as a tab, often not the active one, and headless Chromium draws such a tab about once a second while still reporting it visible.
Clicks then hit rows that are detached before the next frame, and timed checks such as Now Playing's grace read stale DOM, so specs failed for reasons a user never meets.
Chromium keeps drawing any tab being captured, which is why a screencast fixes this where GPU and vsync flags do not.
Bringing the sidebar tab to the front would also keep it drawing, but it changes which tab is active, which is the very state many specs check.
In the container there is no network, so a first load that escapes routing shows Chrome's error page, and anything that needs the page's script, such as media control, fails.
Reloading is routed like every later navigation, and doing it once means a page that really fails still fails.
Headless Chromium reports every window as focused and ignores `windows.update({ focused: true })`, so the last-focused window never changes there; Hyper's request is the nearest layer a spec can observe.
Chromium crashes with a segmentation fault when it discards a tab while Playwright drives it over the pipe `launchPersistentContext` uses, headless or headed, yet not over a debugging port.
The port launch accepts only the options it can apply, so a spec cannot believe it set one that was ignored.
Newer Chromium discards a tab in place under its old ID, but a browser that still swaps in a new tab, as Edge's sleeping tabs did when the spec was written, is the harder case for Hyper, so the spec keeps covering it.
