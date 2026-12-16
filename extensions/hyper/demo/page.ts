import { connectFakeBrowser, openFakeBrowserPort, type Endpoint, type RemoteFakeBrowser } from '@hyper/fake-browser';
import { DEMO_WINDOW_ID } from './profile';

/** Opens a port to the demo browser at `endpoint`, for another realm, such as a new tab's frame, to connect over. */
export const openDemoBrowserPort = (endpoint: Endpoint): MessagePort => openFakeBrowserPort(endpoint);

/**
 * Connects this realm to the demo browser served at `endpoint` as the side
 * panel of `windowId`, and installs it as the realm's `browser`, so Hyper's
 * views run against it unchanged. A realm has one `browser`, so each sidebar
 * needs a realm, such as an iframe, of its own.
 */
export async function connectDemoBrowser(endpoint: Endpoint, windowId = DEMO_WINDOW_ID): Promise<RemoteFakeBrowser> {
  const remote = await connectFakeBrowser(openFakeBrowserPort(endpoint), {
    kind: 'page',
    url: '/sidepanel.html',
    windowId,
  });
  remote.install(globalThis);
  return remote;
}

/**
 * Connects this realm, a frame showing tab `tabId`, over `port` as Hyper's new
 * tab page in that tab, and installs it as the realm's `browser`.
 */
export async function connectDemoNewTab(port: MessagePort, tabId: number, windowId = DEMO_WINDOW_ID): Promise<RemoteFakeBrowser> {
  const remote = await connectFakeBrowser(port, { kind: 'page', tabId, url: '/newtab.html', windowId });
  remote.install(globalThis);
  return remote;
}

/**
 * Connects this realm, a help page's embed frame, over `port` as a sidebar of
 * `windowId` that shows only some pieces, and installs it as the realm's `browser`.
 */
export async function connectDemoHelpEmbed(port: MessagePort, windowId = DEMO_WINDOW_ID): Promise<RemoteFakeBrowser> {
  const remote = await connectFakeBrowser(port, { kind: 'page', url: '/helpembed.html', windowId });
  remote.install(globalThis);
  return remote;
}
