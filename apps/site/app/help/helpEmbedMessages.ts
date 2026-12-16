/** A help embed's first word, inside the demo, to the demo page: it is listening for the window it belongs to. */
export const HELP_EMBED_READY = 'hyper-demo-help-embed-ready';

/** The demo page's answer, carrying the embed's port to the fake browser and the window it is a sidebar of. */
export const HELP_EMBED_CONNECT = 'hyper-demo-help-embed-connect';

export interface HelpEmbedConnectMessage {
  type: typeof HELP_EMBED_CONNECT;
  windowId: number;
}
