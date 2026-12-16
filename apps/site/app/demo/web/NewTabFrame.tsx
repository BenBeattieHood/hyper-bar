'use client';

import { useEffect, useRef } from 'react';
import { NEW_TAB_CONNECT, NEW_TAB_READY, type NewTabConnectMessage } from './newTabMessages';
import type { BrowserTab } from './types';

interface NewTabFrameProps {
  active: boolean;
  /** Opens a port to the fake browser, for the frame's page to connect over. */
  openPort: () => MessagePort;
  tab: BrowserTab;
}

/**
 * A tab at the new tab address shows Hyper's real new tab page, which runs in a
 * frame of its own, since a realm has one `browser` and this page's is the sidebar's.
 */
export default function NewTabFrame({ active, openPort, tab }: NewTabFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame || event.data?.type !== NEW_TAB_READY) return;
      const message: NewTabConnectMessage = { tabId: tab.id, type: NEW_TAB_CONNECT, windowId: tab.windowId };
      const port = openPort();
      frame.postMessage(message, location.origin, [port]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [openPort, tab.id, tab.windowId]);

  return (
    <div className="web-viewport" hidden={!active}>
      <iframe ref={frameRef} className="web-newtab" src="/demo/newtab/" title="New Tab" />
    </div>
  );
}
