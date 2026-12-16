'use client';

import { helpDocumentTitle, type HelpTopicId } from 'hyper-sidebar/help/topics';
import { useEffect, useRef } from 'react';
import { HELP_EMBED_CONNECT, HELP_EMBED_READY, type HelpEmbedConnectMessage } from '../../help/helpEmbedMessages';
import { helpTargetHref } from '../../help/helpLinks';
import type { BrowserTab } from './types';

interface HelpFrameProps {
  active: boolean;
  /** Opens a port to the fake browser, for the help page's embed to connect over. */
  openPort: () => MessagePort;
  tab: BrowserTab;
  target: { section?: string; topic: HelpTopicId };
}

/**
 * A tab at Hyper's help address shows the website's help page for its topic.
 * The page's embed asks this page for the demo's browser, so it shows the
 * visitor's own demo tabs, as the extension's help shows the user's.
 */
export default function HelpFrame({ active, openPort, tab, target }: HelpFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const page = frameRef.current?.contentWindow;
      const embed = event.source as Window | null;
      if (!page || embed?.parent !== page || event.origin !== location.origin || event.data?.type !== HELP_EMBED_READY) return;
      const message: HelpEmbedConnectMessage = { type: HELP_EMBED_CONNECT, windowId: tab.windowId };
      embed.postMessage(message, location.origin, [openPort()]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [openPort, tab.windowId]);

  return (
    <div className="web-viewport" hidden={!active}>
      <iframe ref={frameRef} className="web-help" src={helpTargetHref(target)} title={helpDocumentTitle(target.topic)} />
    </div>
  );
}
