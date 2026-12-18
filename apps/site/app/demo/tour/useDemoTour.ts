'use client';

import { driver, type Driver } from 'driver.js';
import type { RemoteFakeBrowser } from 'hyper-sidebar/demo';
import { useCallback, useEffect, useRef } from 'react';
import { waitFor } from './drive';
import { Spotlight, STAGE_PADDING } from './spotlight';
import { TOUR_ASK, TOUR_READY, TOUR_START, tourMessage } from './tourMessages';
import { iconMarkup, rememberDemo, tourStops, type TourStop } from './tourStops';

/**
 * Walks the visitor through Hyper's features, stop by stop, driving the demo
 * to show each one and putting it back after. `onEnd` hears once it ends.
 */
function runTour(remote: RemoteFakeBrowser, onEnd: () => void): () => void {
  const stops = tourStops().filter((stop) => stop.shows?.() ?? true);
  let index = -1;
  let busy = false;
  let ended = false;
  let playing = new AbortController();
  let played: Promise<void> | undefined;
  const putBack = rememberDemo(remote);
  const context = () => ({ putBack, remote, signal: playing.signal });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spotlight = new Spotlight(() => tour.refresh());

  /** Leaves the stop the tour is at, putting the demo back as it was. */
  const leave = async () => {
    playing.abort();
    await played;
    const stop: TourStop | undefined = stops[index];
    index = -1;
    await stop?.leave?.(context());
  };

  /** Enters stop `next` and shows it, or puts it back if the tour ended meanwhile. */
  const arrive = async (next: number, show: () => void) => {
    const stop = stops[next]!;
    playing = new AbortController();
    await stop.enter?.(context());
    if (ended) {
      await stop.leave?.(context());
      return;
    }
    spotlight.cover(stop.spot);
    index = next;
    show();
    played = stop.play?.(context()).catch(() => undefined);
  };

  /** Marks the popover as waiting while the demo is put back between stops. */
  const setBusy = (waiting: boolean) => {
    const popover = document.querySelector('.driver-popover.hyper-tour');
    if (waiting) popover?.setAttribute('aria-busy', 'true');
    else popover?.removeAttribute('aria-busy');
  };

  /** Moves to stop `next`, or ends the tour past the last. */
  const go = async (next: number) => {
    if (busy || next < 0) return;
    busy = true;
    setBusy(true);
    try {
      await leave();
      if (next >= stops.length) tour.destroy();
      else await arrive(next, () => tour.moveTo(next));
    } finally {
      busy = false;
      setBusy(false);
    }
  };

  const tour: Driver = driver({
    animate: !reduceMotion,
    // The demo sits in the site's page, which scrolling or focusing here would scroll.
    scrollIntoView: false,
    focus: 'none',
    overlayOpacity: 0.5,
    stagePadding: STAGE_PADDING,
    stageRadius: 10,
    popoverClass: 'hyper-tour',
    popoverOffset: 12,
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    closeBtnLabel: 'Close the tour',
    steps: stops.map((stop) => ({
      element: () => spotlight.element,
      popover: { title: `${iconMarkup(stop.icon, 'tour-title-icon')}<span>${stop.title}</span>`, description: stop.description, side: stop.side ?? 'left', align: stop.side === 'top' ? 'center' : 'start' },
    })),
    onNextClick: () => void go(index + 1),
    onDoneClick: () => void go(stops.length),
    onPrevClick: () => void go(index - 1),
    onPopoverRender: (popover) => {
      requestAnimationFrame(() => popover.nextButton.focus({ preventScroll: true }));
    },
    onDestroyed: () => {
      ended = true;
      spotlight.dispose();
      void leave().then(() => putBack()).finally(onEnd);
    },
  });

  void (async () => {
    busy = true;
    try {
      await arrive(0, () => tour.drive(0));
    } finally {
      busy = false;
    }
  })();
  return () => {
    if (tour.isActive()) tour.destroy();
    else {
      ended = true;
      spotlight.dispose();
    }
  };
}

/**
 * Lets the site start the demo's tour: tells it once the sidebar is up, and
 * whenever it asks after, and starts the tour when it asks for that, waiting
 * for the sidebar first. `/demo?tour` starts it on its own.
 */
export function useDemoTour(remote: RemoteFakeBrowser, onStart: () => void): () => void {
  const startTour = useRef<() => void>(() => undefined);

  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    const ready = waitFor(() => document.querySelector('.tabs-section'), 30_000).then(Boolean);
    const sayReady = () => {
      void ready.then((isReady) => {
        if (live && isReady && window.parent !== window) window.parent.postMessage({ type: TOUR_READY }, window.location.origin);
      });
    };
    const start = () => {
      onStart();
      void ready.then((isReady) => {
        if (!live || !isReady || stop) return;
        stop = runTour(remote, () => {
          stop = undefined;
        });
      });
    };
    startTour.current = start;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const type = tourMessage(event)?.type;
      if (type === TOUR_ASK) sayReady();
      if (type === TOUR_START) start();
    };
    window.addEventListener('message', onMessage);
    sayReady();
    if (new URLSearchParams(window.location.search).has('tour')) start();
    return () => {
      live = false;
      startTour.current = () => undefined;
      window.removeEventListener('message', onMessage);
      stop?.();
    };
  }, [onStart, remote]);

  return useCallback(() => startTour.current(), []);
}
