'use client';

import { useEffect, useState, type ComponentType } from 'react';
import { connectDemoHelpEmbed, openDemoBrowserPort, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import { HELP_PIECES } from 'hyper-sidebar/help/topics';
import { FEATURE_PREVIEW_ASK } from '../../demo/featurePreviewMessages';
import { HELP_EMBED_CONNECT, HELP_EMBED_READY, type HelpEmbedConnectMessage } from '../helpEmbedMessages';

/** Whether this frame sits in a help tab of the demo's browser, rather than in a help page of its own. */
function insideDemo(): boolean {
  try {
    const top = window.top;
    return Boolean(top) && window.parent !== top && top!.location.origin === location.origin && top!.location.pathname.startsWith('/demo');
  } catch {
    return false;
  }
}

/**
 * Shows the pieces of Hyper's real sidebar a help topic asks for. In a help tab
 * of the demo it joins the demo's browser, so it shows the visitor's own demo
 * tabs, as the extension's embed shows the user's; on its own it starts a demo.
 */
export default function HelpEmbedClient() {
  const [Sidebar, setSidebar] = useState<ComponentType>();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const asked = params.get('pieces')?.split(',') ?? [];
    const sharedWithParent = params.has('shared');
    document.documentElement.dataset.helpPieces = HELP_PIECES.filter((piece) => asked.includes(piece)).join(' ');
    const featureFocus = params.get('featureFocus');
    if (featureFocus && ['spaces', 'tidy', 'favourites', 'media'].includes(featureFocus)) {
      document.documentElement.dataset.featureFocus = featureFocus;
    }
    let connecting = false;
    let live = true;
    let remote: RemoteFakeBrowser | undefined;
    let worker: Worker | undefined;
    const show = async (port: MessagePort, windowId?: number) => {
      connecting = true;
      remote = await connectDemoHelpEmbed(port, windowId);
      // The sidebar reads `browser` as it loads, so it loads only once the demo's is installed.
      const { HyperSidebar } = await import('hyper-sidebar/demo/sidebar');
      if (live) setSidebar(() => HyperSidebar);
    };
    const onMessage = (event: MessageEvent<HelpEmbedConnectMessage | { type: typeof FEATURE_PREVIEW_ASK }>) => {
      const source = sharedWithParent ? window.parent : window.top;
      if (!source || event.source !== source || event.origin !== location.origin) return;
      if (event.data?.type === FEATURE_PREVIEW_ASK && sharedWithParent) {
        source.postMessage({ type: HELP_EMBED_READY }, location.origin);
        return;
      }
      if (event.data?.type !== HELP_EMBED_CONNECT) return;
      const [port] = event.ports;
      if (port && !connecting) void show(port, event.data.windowId);
    };
    if (insideDemo() || sharedWithParent) {
      window.addEventListener('message', onMessage);
      const recipient = sharedWithParent ? window.parent : window.top!;
      recipient.postMessage({ type: HELP_EMBED_READY }, location.origin);
    } else {
      worker = new Worker(new URL('../../demo/demo.worker.ts', import.meta.url), { type: 'module' });
      void show(openDemoBrowserPort(worker));
    }
    const dispose = () => remote?.dispose();
    window.addEventListener('pagehide', dispose);
    return () => {
      live = false;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pagehide', dispose);
      dispose();
      worker?.terminate();
    };
  }, []);

  return Sidebar ? <Sidebar /> : null;
}
