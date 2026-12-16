'use client';

import { useEffect, useState, type ComponentType } from 'react';
import { connectDemoNewTab, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import { NEW_TAB_CONNECT, NEW_TAB_READY, type NewTabConnectMessage } from '../web/newTabMessages';

/**
 * Asks the demo page around this frame for its tab, connects to the fake
 * browser as that tab's new tab page, then shows Hyper's real new tab.
 */
export default function NewTabClient() {
  const [NewTab, setNewTab] = useState<ComponentType>();

  useEffect(() => {
    let remote: RemoteFakeBrowser | undefined;
    let live = true;
    const onMessage = async (event: MessageEvent<NewTabConnectMessage>) => {
      if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== NEW_TAB_CONNECT) return;
      const [port] = event.ports;
      if (!port || remote) return;
      remote = await connectDemoNewTab(port, event.data.tabId, event.data.windowId);
      // The page reads `browser` as it loads, so it loads only once the demo's is installed.
      const { HyperNewTab } = await import('hyper-sidebar/demo/newtab');
      if (live) setNewTab(() => HyperNewTab);
    };
    const dispose = () => remote?.dispose();
    window.addEventListener('message', onMessage);
    window.addEventListener('pagehide', dispose);
    window.parent.postMessage({ type: NEW_TAB_READY }, location.origin);
    return () => {
      live = false;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pagehide', dispose);
      dispose();
    };
  }, []);

  return NewTab ? <NewTab /> : null;
}
