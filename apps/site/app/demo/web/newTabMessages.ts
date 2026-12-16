/** The new tab frame's first word to the demo page: it is listening for its tab. */
export const NEW_TAB_READY = 'hyper-demo-new-tab-ready';

/** The demo page's answer, carrying the frame's port to the fake browser and the tab it shows. */
export const NEW_TAB_CONNECT = 'hyper-demo-new-tab-connect';

export interface NewTabConnectMessage {
  tabId: number;
  type: typeof NEW_TAB_CONNECT;
  windowId: number;
}
