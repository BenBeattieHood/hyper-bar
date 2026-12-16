# 75. Hyper's frames in pages act only when the user can see them

**Decision.** The in-page sidebar and page Search take a press only once Chrome has reported them in plain view for half a second (`gateInputOnVisibility` in `entrypoints/lib/visibleInputGate.ts`).
Keys stop once the frame has been covered for half a second, except Escape.
The host elements the content scripts place pin every style a page could use to fade or distort them.
A page also cannot steer what Hyper stores or loads through its title or its icon.

- **The gate.** Each frame appends an empty, transparent sentinel, `position: fixed; inset: 0`, above all of Hyper's own content, and watches it with an IntersectionObserver v2 (`trackVisibility: true`).
  A trusted `pointerdown` counts only after the sentinel has been visible for `VISIBLE_BEFORE_INPUT_MS`, and the rest of that gesture, clicks, context menus, drags and drops follow the press's verdict.
  A click with `detail` 0 comes from Enter or Space, so it follows the keys' rule instead.
  While presses count, the frame's root carries `data-hyper-seen`, which e2e tests wait for before clicking.
  A press the page covered shows a short notice at the foot of the frame, so the user knows why nothing happened.
- **The pins.** The sidebar's host (`pinnedHostCss` in `entrypoints/inpage/host.ts`) and the Search overlay's host (`entrypoints/page-shortcut.content.ts`) declare opacity, visibility, filter, clip-path, mask, blend mode, zoom and transforms with `!important` on `:host`.
  That beats the page's own `!important` rules, inline styles and animations.
  So the overlay's fade-in moved from `:host` onto `.panel`, beside its slide.
- **Titles.** A bookmark Hyper makes from a page whose title would parse as Hyper metadata gets an empty ` {}` suffix (`serializeBookmarkTitle` in `entrypoints/lib/bookmarks.ts`), so the title stays words.
- **Icons.** Search loads a result's icon only from a `data:` URL, Hyper's own origin, or, in browsers without the `_favicon` service, the result page's own origin over http or https (`accessibleFaviconSource` in `packages/ui/src/Favicon.tsx`).

**Why.** A page can't read into Hyper's frames ([decision 74](74-a-webpage-cannot-drive-hyper-through-its-frames.md)), but it decides what is painted over them.
It could fade the sidebar to nothing, or lay a lure over it with `pointer-events: none`, so the user's click on the lure closed tabs or opened a bookmark in Hyper.
Both attacks are reproduced in `tests/e2e/hostile-page.spec.ts`.
The half second stops a page revealing Hyper just as the user clicks.

Chrome's visibility check is strict in two ways that shaped the sentinel.
It counts anything painted over the observed element as covering it, including the element's own focused field and Hyper's positioned popovers, so watching a real control read it as hidden while the user typed.
It also judges the page's cover for the frame's whole rectangle, so the frame as a whole is the unit that is seen or not.
An empty sentinel above everything can be hidden only by the page or by effects on the frame.

A page title is the page's to choose, so one ending in `{"hyper":...}` could have told Hyper a bookmark was a space or a tabs root.
A page-declared icon URL could point anywhere, including private network addresses, and Hyper would have requested it from its own extension origin, where the page's own rules do not apply.

**Cost.**
- Clicks in the sidebar or Search count about 700ms after each opening, once Chrome has seen the frame settle.
  Typing straight after Search opens still lands, since keys stop only once the frame has been covered.
- A page's own element painted over the frame, such as a cookie banner in the top layer, blocks clicks there and shows the notice until it moves.
- Firefox has no IntersectionObserver v2, so there the gate lets input through and only the pins protect the frames.
- In Firefox, an icon a page serves from another origin, such as a CDN, falls back to the page's initial.
