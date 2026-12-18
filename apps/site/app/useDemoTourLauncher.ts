'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { TOUR_ASK, TOUR_READY, TOUR_START, tourMessage } from './demo/tour/tourMessages';

/** Remembers, per browser, that the visitor has had the tour, so it starts on its own only once. */
const SEEN_KEY = 'hyper-demo-tour-seen';

/** How much of the demo must show before the tour starts on its own. */
const IN_VIEW = 0.9;

/** Whether this browser has had the tour; storage that refuses counts as having had it. */
function hasSeenTour(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return true;
  }
}

/** Notes that this browser has had the tour. */
function markTourSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Without storage the tour may start on its own again next visit, which is fine.
  }
}

/**
 * Starts the live demo's tour: on its own the first time the demo comes fully
 * into view, and whenever the visitor asks with the function it returns.
 * `demo` holds the demo's frame.
 */
export function useDemoTourLauncher(demo: RefObject<HTMLElement | null>): () => void {
  const ready = useRef(false);
  const wanted = useRef(false);

  const frame = useCallback(() => demo.current?.querySelector('iframe') ?? null, [demo]);

  const send = useCallback(() => {
    if (!ready.current || !wanted.current) return;
    wanted.current = false;
    markTourSeen();
    frame()?.contentWindow?.postMessage({ type: TOUR_START }, window.location.origin);
  }, [frame]);

  useEffect(() => {
    const element = demo.current;
    const iframe = frame();
    if (!element || !iframe) return undefined;
    let inView = false;
    const autoStart = () => {
      if (!inView || !ready.current || hasSeenTour()) return;
      wanted.current = true;
      send();
    };
    // The demo says when it is ready, but may have said so before this listened.
    const ask = () => iframe.contentWindow?.postMessage({ type: TOUR_ASK }, window.location.origin);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || tourMessage(event)?.type !== TOUR_READY) return;
      ready.current = true;
      send();
      autoStart();
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = (entry?.intersectionRatio ?? 0) >= IN_VIEW;
      autoStart();
    }, { threshold: IN_VIEW });
    window.addEventListener('message', onMessage);
    iframe.addEventListener('load', ask);
    observer.observe(element);
    ask();
    return () => {
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', ask);
      observer.disconnect();
    };
  }, [demo, frame, send]);

  return useCallback(() => {
    demo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    wanted.current = true;
    send();
  }, [demo, send]);
}
