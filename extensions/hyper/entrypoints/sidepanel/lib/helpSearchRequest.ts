/** Event fired in the sidebar document to ask Search to open in help mode. */
export const HELP_SEARCH_REQUEST_EVENT = 'hyper:show-help-search';

/** Asks the current Hyper sidebar to open Search scoped to help. */
export function requestHelpSearch(): void {
  window.dispatchEvent(new Event(HELP_SEARCH_REQUEST_EVENT));
}
