'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { FEATURE_PREVIEW_ASK, FEATURE_PREVIEW_READY } from './demo/featurePreviewMessages';
import { DEMO_HELP_SEARCH_REQUEST } from './demo/helpSearchMessages';

/** Scrolls to the live demo and asks its sidebar to open the preconfigured help search. */
export function useDemoHelpSearchLauncher(
  frameRef: RefObject<HTMLIFrameElement | null>,
  scrollTargetRef: RefObject<HTMLElement | null>,
) {
  const ready = useRef(false);
  const pending = useRef(false);
  const sendRequest = useCallback(() => {
    const frame = frameRef.current?.contentWindow;
    if (!frame) return;
    frame.postMessage({ type: DEMO_HELP_SEARCH_REQUEST }, window.location.origin);
    pending.current = false;
  }, [frameRef]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const askReady = () => frame.contentWindow?.postMessage({ type: FEATURE_PREVIEW_ASK }, window.location.origin);
    const onLoad = () => {
      ready.current = false;
      askReady();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      if (event.data?.type !== FEATURE_PREVIEW_READY) return;
      ready.current = true;
      if (pending.current) sendRequest();
    };
    window.addEventListener('message', onMessage);
    frame.addEventListener('load', onLoad);
    askReady();
    return () => {
      window.removeEventListener('message', onMessage);
      frame.removeEventListener('load', onLoad);
    };
  }, [frameRef, sendRequest]);

  return useCallback(() => {
    pending.current = true;
    scrollTargetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (ready.current) sendRequest();
  }, [scrollTargetRef, sendRequest]);
}
