# 17. Automations start from any page by going to one

**Decision.** Browsers refuse `chrome.debugger` on their own pages, other extensions' pages and the extension stores, so Auto can neither record nor run there.
The New Tab page is one of them, including a New Tab page another extension set, which still reports `chrome://newtab/`.
`unrecordableMessage` and `unplayableMessage` in `entrypoints/lib/tabs.ts` name the kind of page, so the user learns it is the browser's rule and not a fault.
In Record, the Go to field (`GotoField.tsx`, the `draft.goto` intent) opens a typed web address in the draft window's tab and puts `await page.goto(url)` at the record point; recording then follows the tab to that page.
A run from such a page first replaces it with `about:blank` (`openBlankPage`), but only when the automation's first use of the browser is `await page.goto(...)` (`startsWithGoto` in `entrypoints/lib/script.ts`); otherwise it fails and says to start with a Go to step.

**Why.** Users open a fresh tab to start a task, and that tab is the New Tab page.
The recorder does not record navigation, so without Go to an automation can only start on whatever page happens to be open.
Leaving the user's page for a blank one is only safe when the automation would leave it anyway; an automation that clicks on the current page needs that page.

**Cost.** A run from a blocked page loses that page from the tab's back history's current entry, replaced by `about:blank`.
Go to only works in Record; in Edit, the flowchart's Go to step and typed code write the same line without opening the page.
`startsWithGoto` reads only top-level statements, so an automation that goes to a page inside a loop or a helper cannot start from a blocked page.
