'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { TOUR_ASK, TOUR_READY, TOUR_START, tourMessage } from './demo/tour/tourMessages';

/**
 * Starts the live demo's tour whenever the visitor asks with the function it
 * returns. `demo` holds the demo's frame.
 */
export function useDemoTourLauncher(demo: RefObject<HTMLElement | null>): () => void {
  const ready = useRef(false);
  const wanted = useRef(false);

  const frame = useCallback(() => demo.current?.querySelector('iframe') ?? null, [demo]);

  const send = useCallback(() => {
    if (!ready.current || !wanted.current) return;
    wanted.current = false;
    frame()?.contentWindow?.postMessage({ type: TOUR_START }, window.location.origin);
  }, [frame]);

  useEffect(() => {
    const element = demo.current;
    const iframe = frame();
    if (!element || !iframe) return undefined;
    // The demo says when it is ready, but may have said so before this listened.
    const ask = () => iframe.contentWindow?.postMessage({ type: TOUR_ASK }, window.location.origin);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || tourMessage(event)?.type !== TOUR_READY) return;
      ready.current = true;
      send();
    };
    window.addEventListener('message', onMessage);
    iframe.addEventListener('load', ask);
    ask();
    return () => {
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', ask);
    };
  }, [demo, frame, send]);

  return useCallback(() => {
    demo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    wanted.current = true;
    send();
  }, [demo, send]);
}
