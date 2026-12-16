# 74. A webpage cannot drive Hyper through the frames it can place

**Decision.** Every Hyper page a website can frame is admitted to the model only as the frame Hyper's own content script placed, never on what the page's URL claims.
`newtab.html` and `inpage.html` are web-accessible, because the content script frames them into pages.

- The New Tab role is given only to a tab's top-level document (`sender.frameId === 0`).
  A website that frames `newtab.html` gets no role.
- A page Search frame must carry the token the background issued to its source tab's overlay, as well as its source tab and window.
  The background issues the token with its request to show the overlay, and the content script puts it in the frame's URL (`createTabFrameTokens` in `tabFrameTokens.ts`).
  The in-page sidebar's tokens ([decision 10](10-the-in-page-sidebar-trusts-only-frames-hyper-issued.md)) come from the same module under their own storage key, so neither frame's token admits the other.
- The content script acts only on key presses the user made (`event.isTrusted`), so a page's script cannot open page Search or close it.

**Why.** Any website could frame `newtab.html`, make it invisible over a lure, and have the user's clicks and typing run Hyper commands in it, such as closing tabs or changing settings.
Tab and window IDs are small counters a page can guess, so they alone did not prove a page Search frame was Hyper's.
The token reaches only the content script, which keeps the frame in a closed shadow root, so the page cannot read its URL; neither `iframe.src` nor resource timing exposes it (`tests/e2e/hostile-page.spec.ts`).
A synthetic shortcut let a page open page Search without the user, ready to capture what they typed next.

**Cost.** A page Search token, like an in-page sidebar token, lives in `storage.session` until its tab closes.
A webpage's own script can no longer open Search by sending the shortcut, which no feature relied on.
