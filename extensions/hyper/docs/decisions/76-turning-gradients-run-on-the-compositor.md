# 76. Hyper's turning gradients run on the compositor

**Decision.** Every turning gradient in Hyper is a conic gradient on a layer that turns by `transform: rotate()`, never a gradient whose angle animates.
That covers the Hyper mark (`.brand-mark`, `.newtab-brand` and page Search's placeholder), the command bar's border ring and the line under a search the new tab is loading.

- **The mark.** The mark holds a `.hyper-mark-ink` box, inset 2px so it stays clear of the mark's rounded corners.
  The ink's `::after` is the turning gradient, centred where the colours turn and big enough to cover the ink at any angle.
  Its `::before` is the glyph in black on white, with `mix-blend-mode: screen`, which over white shows the gradient only through the glyph, as `background-clip: text` did.
  The glyph carries `filter: grayscale(1)`, since Chrome anti-aliases text per colour channel on a composited layer and the screen blend would show that as coloured fringes.
- **The border ring.** The command bar's ring is a `.command-bar-border` element, the first child of `.command-bar-input` and of sidebar Search's `.search-command-shell`.
  It keeps the ring's mask, and its `::before` is a turning square as wide as the ring's width plus its height, measured in container query units.
- **The underway line.** Its `.hyper-mark-gradient` is a square centred a quarter of the line's width above its right end, as the mark's colours are.
- **Clipped surfaces.** The underway line and sidebar Search's ring are clipped by an animated `clip-path`, so each also carries `filter: opacity(1)`.
  That gives it a surface of its own, which the clip trims as one piece.
- `tests/e2e/idle-rendering.spec.ts` checks that a new tab page and open sidebar Search recalculate style only a few times a second while their gradients turn.

**Why.** The gradients used to turn by animating a registered custom property, `--hyper-mark-angle` or `--command-border-angle`, inside the gradient.
Chrome can't run that on the compositor, so it recalculated style and repainted on every frame for as long as the element was on screen.
A new tab page left open cost 40 to 55% of a CPU core in a headless measurement, in the renderer process the extension's service worker shares.
A rotating layer is moved by the compositor alone, with no style, layout or paint per frame.
Over its idle interval, that page now does the same main-thread work with its gradients turning as with them paused.

Turning a conic gradient about its own centre is the same as changing its starting angle, so each layer is centred where the old gradient's colours turned.
Screenshots of each surface, paused at the same moments, match the old rendering to within a few levels per channel at 1x and 2x.

**Cost.**
- The mark needs a child element, so a mark is `<div class="brand-mark"><span class="hyper-mark-ink" /></div>` rather than an empty element.
- The ring is an element of its own instead of a pseudo-element of the field.
- Each turning layer is larger than the area it shows, so it has to be sized to cover that area at every angle.
- The compositor still blends and masks the layers each frame, which is GPU work rather than CPU work on a machine with GPU compositing.
