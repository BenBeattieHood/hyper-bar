/**
 * Hyper's frames inside webpages, the in-page sidebar and the page Search overlay,
 * take input only while the user can see them.
 * A page can fade, filter or cover those frames while leaving them under the
 * pointer, then draw bait where Hyper's controls lie, so a click on the bait would
 * land on Hyper instead. IntersectionObserver v2 tells a frame whether an element
 * is painted in plain view, and this gate drops input the user could not have
 * aimed at Hyper.
 * See docs/decisions/75-hyper-frames-in-pages-act-only-when-seen.md.
 */

/** How long a frame must have been in plain view before a press counts, so a page cannot reveal Hyper just as the user clicks. */
export const VISIBLE_BEFORE_INPUT_MS = 500;
/** How long a frame must have been covered before keys stop, so typing straight after Search opens, while it fades in, still lands. */
export const COVERED_BEFORE_KEYS_STOP_MS = 500;

/** The part of an IntersectionObserver v2 entry the gate reads. */
export interface VisibilityEntry {
  isIntersecting: boolean;
  isVisible: boolean;
  time: number;
}

/** The frame's view, as its observer last reported it. */
export interface VisibilityGate {
  /** Records the observer's latest view of the frame. */
  observe(entry: VisibilityEntry): void;
  /** When the frame will have been in plain view for `VISIBLE_BEFORE_INPUT_MS`, if it is in view. */
  seenFrom(): number | undefined;
  /** Whether a press at `now` counts: the frame has been in plain view long enough. */
  pressCounts(now: number): boolean;
  /** Whether the frame has been on screen but covered since before `now - COVERED_BEFORE_KEYS_STOP_MS`. */
  coveredAt(now: number): boolean;
}

/** Tracks when the frame last came into plain view, and when it was last on screen but covered. */
export function createVisibilityGate(): VisibilityGate {
  let visibleSince: number | undefined;
  let coveredSince: number | undefined;
  const seenFrom = () => visibleSince === undefined ? undefined : visibleSince + VISIBLE_BEFORE_INPUT_MS;
  return {
    observe({ isIntersecting, isVisible, time }) {
      if (isVisible) {
        visibleSince ??= time;
        coveredSince = undefined;
        return;
      }
      visibleSince = undefined;
      coveredSince = isIntersecting ? coveredSince ?? time : undefined;
    },
    seenFrom,
    pressCounts: (now) => {
      const from = seenFrom();
      return from !== undefined && now >= from;
    },
    coveredAt: (now) => coveredSince !== undefined && now - coveredSince >= COVERED_BEFORE_KEYS_STOP_MS,
  };
}

/** The rest of a pointer gesture after its `pointerdown`, including a drag it starts. */
const pressParts = [
  'mousedown', 'touchstart', 'dragstart', 'pointerup', 'mouseup', 'touchend',
  'click', 'dblclick', 'auxclick', 'contextmenu',
] as const;
const keys = ['keydown', 'keypress', 'keyup', 'beforeinput'] as const;
const NOTICE_MS = 3_000;

const noticeCss = `
  position: fixed; left: 12px; right: 12px; bottom: 12px; z-index: 2147483647;
  padding: 10px 12px; border-radius: 8px;
  background: rgba(32, 36, 38, 0.92); color: #fff;
  font: 13px / 1.4 system-ui, sans-serif; text-align: center;
  pointer-events: none;`;

/*
 * Chrome counts anything painted over the observed element as covering it, even
 * the element's own focused field or popovers, and judges the page's cover for the
 * frame as a whole. So the gate watches an empty sentinel spread over the frame
 * above all of Hyper's content: only the page, or effects on the frame, hide it.
 */
const sentinelCss = `
  position: fixed; inset: 0; z-index: 2147483647;
  margin: 0; padding: 0; border: 0; background: none;
  pointer-events: none;`;

/**
 * Drops trusted presses, clicks, drags and keys that the user could not have
 * aimed at Hyper, before Hyper's own handlers see them. A press the page covered
 * says so briefly at the foot of the frame. While presses count, the root carries
 * `data-hyper-seen`. Escape always passes, since closing Hyper is safe.
 * Browsers without IntersectionObserver v2 cannot tell, so there input passes as before.
 */
export function gateInputOnVisibility(view: Window & typeof globalThis = window): void {
  const root = view.document.documentElement;
  if (!('isVisible' in view.IntersectionObserverEntry.prototype)) {
    root.dataset.hyperSeen = 'true';
    return;
  }
  const gate = createVisibilityGate();
  const sentinel = view.document.createElement('div');
  sentinel.dataset.hyperVisibilitySentinel = 'true';
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = sentinelCss;
  root.append(sentinel);

  let seenTimer: ReturnType<typeof setTimeout> | undefined;
  /** Marks the root while presses count, and arranges to mark it once they will. */
  const showSeen = () => {
    clearTimeout(seenTimer);
    const seenFrom = gate.seenFrom();
    const wait = seenFrom === undefined ? undefined : seenFrom - view.performance.now();
    if (wait !== undefined && wait <= 0) root.dataset.hyperSeen = 'true';
    else delete root.dataset.hyperSeen;
    if (wait !== undefined && wait > 0) seenTimer = setTimeout(showSeen, wait);
  };
  new view.IntersectionObserver((entries) => {
    for (const entry of entries) gate.observe(entry as IntersectionObserverEntry & VisibilityEntry);
    showSeen();
  }, { delay: 100, threshold: [0, 1], trackVisibility: true } as IntersectionObserverInit).observe(sentinel);

  let notice: HTMLElement | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const showCoveredNotice = () => {
    if (!notice) {
      notice = view.document.createElement('div');
      notice.setAttribute('role', 'status');
      notice.dataset.hyperCoveredNotice = 'true';
      notice.style.cssText = noticeCss;
      notice.textContent = 'Something on this page is covering Hyper, so Hyper will ignore clicks until you can see it again.';
    }
    view.document.body.append(notice);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice?.remove(), NOTICE_MS);
  };
  const drop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const keysAllowed = (event: Event, now: number) =>
    (event as KeyboardEvent).key === 'Escape' || !gate.coveredAt(now);

  // A press decides for its whole gesture, so revealing Hyper between press and release cannot complete it.
  let gestureAllowed = false;
  view.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted) return;
    const now = view.performance.now();
    gestureAllowed = gate.pressCounts(now);
    if (gestureAllowed) return;
    drop(event);
    if (gate.coveredAt(now)) showCoveredNotice();
  }, true);
  for (const type of pressParts) {
    view.addEventListener(type, (event) => {
      if (!event.isTrusted) return;
      const now = view.performance.now();
      // Enter and Space click without a press, so they follow the keys' rule.
      const allowed = type === 'click' && (event as MouseEvent).detail === 0
        ? keysAllowed(event, now)
        : gestureAllowed && gate.pressCounts(now);
      if (!allowed) drop(event);
    }, true);
  }
  // A drag from the page or another app never pressed in this frame.
  view.addEventListener('drop', (event) => {
    if (event.isTrusted && !gate.pressCounts(view.performance.now())) drop(event);
  }, true);
  for (const type of keys) {
    view.addEventListener(type, (event) => {
      if (event.isTrusted && !keysAllowed(event, view.performance.now())) drop(event);
    }, true);
  }
}
