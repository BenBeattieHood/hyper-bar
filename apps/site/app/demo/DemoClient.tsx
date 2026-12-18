'use client';

import { FaviconServiceContext, FaviconSourceContext } from '@hyper/ui';
import { useEffect, useState, type ComponentType } from 'react';
import { connectDemoBrowser, demoFaviconSource, openDemoBrowserPort, requestHelpSearch, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import {
  FEATURE_PREVIEW_ASK,
  FEATURE_PREVIEW_PORT,
  FEATURE_PREVIEW_PORT_REQUEST,
  FEATURE_PREVIEW_READY,
  type FeaturePreviewPortRequest,
} from './featurePreviewMessages';
import DemoLoading from './DemoLoading';
import FakeBrowser from './FakeBrowser';
import { DEMO_HELP_SEARCH_REQUEST } from './helpSearchMessages';

interface Demo {
  openPort: () => MessagePort;
  remote: RemoteFakeBrowser;
  Sidebar: ComponentType;
}

/** Starts Hyper's background in a worker, then shows its sidebar once this page is connected to it. */
export default function DemoClient() {
  const [demo, setDemo] = useState<Demo>();

  useEffect(() => {
    const worker = new Worker(new URL('./demo.worker.ts', import.meta.url), { type: 'module' });
    let remote: RemoteFakeBrowser | undefined;
    let live = true;
    let browserReady = false;
    const announceReady = () => window.parent.postMessage({ type: FEATURE_PREVIEW_READY }, location.origin);
    const onParentMessage = (event: MessageEvent<FeaturePreviewPortRequest | { type: typeof FEATURE_PREVIEW_ASK } | { type: typeof DEMO_HELP_SEARCH_REQUEST }>) => {
      if (event.source !== window.parent || event.origin !== location.origin) return;
      if (event.data?.type === FEATURE_PREVIEW_ASK) {
        if (browserReady) announceReady();
        return;
      }
      if (event.data?.type === DEMO_HELP_SEARCH_REQUEST) {
        if (browserReady) requestHelpSearch();
        return;
      }
      if (event.data?.type !== FEATURE_PREVIEW_PORT_REQUEST || !browserReady || typeof event.data.requestId !== 'string') return;
      window.parent.postMessage(
        { type: FEATURE_PREVIEW_PORT, requestId: event.data.requestId },
        location.origin,
        [openDemoBrowserPort(worker)],
      );
    };
    window.addEventListener('message', onParentMessage);
    void (async () => {
      remote = await connectDemoBrowser(worker);
      // The sidebar reads `browser` as it loads, so it loads only once the demo's is installed.
      const { HyperSidebar } = await import('hyper-sidebar/demo/sidebar');
      if (live) {
        setDemo({ openPort: () => openDemoBrowserPort(worker), remote, Sidebar: HyperSidebar });
        browserReady = true;
        announceReady();
      }
    })();
    return () => {
      live = false;
      window.removeEventListener('message', onParentMessage);
      remote?.dispose();
      worker.terminate();
    };
  }, []);

  if (!demo) {
    return <DemoLoading />;
  }
  // The fake browser has no favicon service; use the mocked sites' real root favicons instead.
  return (
    <FaviconSourceContext value={demoFaviconSource}>
      <FaviconServiceContext value={false}>
        <FakeBrowser openPort={demo.openPort} remote={demo.remote} Sidebar={demo.Sidebar} />
      </FaviconServiceContext>
    </FaviconSourceContext>
  );
}
