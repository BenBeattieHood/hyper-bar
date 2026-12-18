/** The demo page's word to the site that its sidebar is up, so a tour can start. */
export const TOUR_READY = 'hyper-demo-tour-ready';

/** The site asking whether the demo page is ready, which answers with {@link TOUR_READY} once it is. */
export const TOUR_ASK = 'hyper-demo-tour-ask';

/** The site's request that the demo page start its tour. */
export const TOUR_START = 'hyper-demo-tour-start';

const TYPES = [TOUR_READY, TOUR_ASK, TOUR_START] as const;

export type TourMessage = { type: (typeof TYPES)[number] };

/** The tour message `event` carries from this site's own origin, if it carries one. */
export function tourMessage(event: MessageEvent): TourMessage | undefined {
  if (event.origin !== window.location.origin) return undefined;
  const data: unknown = event.data;
  if (typeof data !== 'object' || data === null) return undefined;
  const type = (data as { type?: unknown }).type;
  const known = TYPES.find((name) => name === type);
  return known ? { type: known } : undefined;
}
