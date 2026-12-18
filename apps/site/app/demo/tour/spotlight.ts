/** How far the tour's highlight reaches past the spotlight's box. */
export const STAGE_PADDING = 6;

/**
 * A see-through box over the part of the demo a tour stop is about, which the
 * tour highlights in its place. It can cover several elements at once, reach
 * into the new tab page's frame, and it follows them each frame as they move,
 * so the highlight stays put while the sidebar animates and re-renders.
 */
export class Spotlight {
  readonly element: HTMLDivElement;
  private frame = 0;
  private placed = '';
  private measure: () => DOMRect | undefined = () => undefined;

  /** `onMove` hears each time the box moves or resizes. */
  constructor(private readonly onMove: () => void) {
    this.element = document.createElement('div');
    this.element.className = 'tour-spotlight';
    this.element.setAttribute('aria-hidden', 'true');
    document.body.append(this.element);
    const follow = () => {
      if (this.place()) this.onMove();
      this.frame = requestAnimationFrame(follow);
    };
    this.frame = requestAnimationFrame(follow);
  }

  /** Puts the box over whatever `measure` finds, from now on. */
  cover(measure: () => DOMRect | undefined): void {
    this.measure = measure;
    this.place();
  }

  /** Stops following, and takes the box away. */
  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.element.remove();
  }

  /**
   * Moves the box to its target, saying whether it moved, keeping the
   * highlight around it inside the window. Without one it shrinks to the middle.
   */
  private place(): boolean {
    const box = insideWindow(this.measure()) ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0);
    const placed = [box.x, box.y, box.width, box.height].map(Math.round).join(',');
    if (placed === this.placed) return false;
    this.placed = placed;
    Object.assign(this.element.style, {
      height: `${box.height}px`,
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.width}px`,
    });
    return true;
  }
}

/** The part of `element` that shows, clipped by the scrollers it sits in and the window. */
export function shownBox(element: Element | null | undefined): DOMRect | undefined {
  if (!element?.isConnected) return undefined;
  let { left, top, right, bottom } = element.getBoundingClientRect();
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const clip = parent.getBoundingClientRect();
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, window.innerWidth);
  bottom = Math.min(bottom, window.innerHeight);
  return right > left && bottom > top ? new DOMRect(left, top, right - left, bottom - top) : undefined;
}

/** `box` drawn in from any edge too close to the window's for the highlight's padding to fit. */
function insideWindow(box: DOMRect | undefined): DOMRect | undefined {
  if (!box) return undefined;
  const left = Math.max(box.left, STAGE_PADDING);
  const top = Math.max(box.top, STAGE_PADDING);
  const right = Math.min(box.right, window.innerWidth - STAGE_PADDING);
  const bottom = Math.min(box.bottom, window.innerHeight - STAGE_PADDING);
  return right > left && bottom > top ? new DOMRect(left, top, right - left, bottom - top) : undefined;
}

/**
 * The part of a whole region of the sidebar that shows, drawn in by the
 * highlight's padding, so the highlight sits on its edges rather than over
 * the controls beside it.
 */
export function regionBox(element: Element | null | undefined): DOMRect | undefined {
  const box = shownBox(element);
  if (!box || box.width <= STAGE_PADDING * 2 || box.height <= STAGE_PADDING * 2) return box;
  return new DOMRect(box.left + STAGE_PADDING, box.top + STAGE_PADDING, box.width - STAGE_PADDING * 2, box.height - STAGE_PADDING * 2);
}

/** The smallest box around every box given. */
export function boxAround(boxes: readonly (DOMRect | undefined)[]): DOMRect | undefined {
  const shown = boxes.filter((box): box is DOMRect => Boolean(box));
  if (shown.length === 0) return undefined;
  const left = Math.min(...shown.map((box) => box.left));
  const top = Math.min(...shown.map((box) => box.top));
  const right = Math.max(...shown.map((box) => box.right));
  const bottom = Math.max(...shown.map((box) => box.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}
