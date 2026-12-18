import { useEffect, type RefObject } from 'react';

/** The gap above and below the demo when it fills the viewport; equals `--demo-gap` in site-theme.css. */
const DEMO_GAP = 30;

/** How far the demo's top passes the top of the viewport before the header comes back. */
const HEADER_RETURNS_PAST = 100;

/**
 * Where the header is while someone scrolls past the demo:
 * - `pinned`: stuck to the top of the viewport, as everywhere else on the page.
 * - `released`: the demo has come within the gap below it, so it scrolls away with the page.
 * - `tucked`: scrolled fully away, held just above the viewport while the demo fills it.
 * - `returned`: the demo's top has scrolled well past the top of the viewport, so it slides back into view.
 */
type HeaderStage = 'pinned' | 'released' | 'tucked' | 'returned';

/**
 * The header's stage for the demo frame's place in the viewport, and while
 * released, how far below its own place in the page the header sits, so that
 * it stays where it was as it stops sticking. `headerFlowTop` is where in the
 * viewport that place is, at the top of the page.
 */
function headerStage(demo: { top: number }, headerHeight: number, headerFlowTop: number): { stage: HeaderStage; releasedTop: number } {
  if (demo.top <= -HEADER_RETURNS_PAST) return { stage: 'returned', releasedTop: 0 };
  // A pixel's grace, so a scroll that lands a fraction short of the gap leaves no sliver of header showing.
  if (demo.top <= DEMO_GAP + 1) return { stage: 'tucked', releasedTop: 0 };
  if (demo.top <= headerHeight + DEMO_GAP) return { stage: 'released', releasedTop: demo.top - DEMO_GAP - headerHeight - headerFlowTop };
  return { stage: 'pinned', releasedTop: 0 };
}

/**
 * Lets the sticky header scroll away while the demo comes up to fill the
 * viewport, and brings it back once the demo has scrolled past the top. The
 * header changes how it is positioned only as it passes each stage, so it
 * moves with the page rather than chasing scroll events.
 */
export function useHeaderMakesRoomForDemo(header: RefObject<HTMLElement | null>, demo: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const headerElement = header.current;
    const demoElement = demo.current;
    const page = headerElement?.parentElement;
    if (!headerElement || !demoElement || !page) return;
    let current: HeaderStage = 'pinned';
    let currentReleasedTop = '';
    const update = () => {
      const { stage, releasedTop } = headerStage(demoElement.getBoundingClientRect(), headerElement.offsetHeight, page.getBoundingClientRect().top);
      if (stage === 'released' && `${releasedTop}px` !== currentReleasedTop) {
        currentReleasedTop = `${releasedTop}px`;
        headerElement.style.setProperty('--header-released-top', currentReleasedTop);
      }
      if (stage === current) return;
      // Only tucking and returning slide; the header passes every other stage in step with the page.
      const slides = (current === 'tucked' && stage === 'returned') || (current === 'returned' && stage === 'tucked');
      headerElement.toggleAttribute('data-header-slides', slides);
      headerElement.dataset.demoStage = stage;
      current = stage;
    };
    update();
    const resizes = new ResizeObserver(update);
    resizes.observe(page);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      resizes.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      delete headerElement.dataset.demoStage;
      headerElement.removeAttribute('data-header-slides');
      headerElement.style.removeProperty('--header-released-top');
    };
  }, [demo, header]);
}
