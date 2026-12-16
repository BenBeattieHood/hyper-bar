'use client';

import { FaviconServiceContext } from '@hyper/ui';
import { useEffect, useState, type ComponentType } from 'react';
import { connectDemoBrowser, openDemoBrowserPort, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import FakeBrowser from './FakeBrowser';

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
    void (async () => {
      remote = await connectDemoBrowser(worker);
      // The sidebar reads `browser` as it loads, so it loads only once the demo's is installed.
      const { HyperSidebar } = await import('hyper-sidebar/demo/sidebar');
      if (live) setDemo({ openPort: () => openDemoBrowserPort(worker), remote, Sidebar: HyperSidebar });
    })();
    return () => {
      live = false;
      remote?.dispose();
      worker.terminate();
    };
  }, []);

  if (!demo) {
    return (
      <main className="loading-shell" aria-label="Loading Hyper demo">
        <span className="brand-mark" aria-hidden="true" />
      </main>
    );
  }
  // A website has no favicon service, so the browser chrome draws initials as the sidebar does.
  return (
    <FaviconServiceContext value={false}>
      <FakeBrowser openPort={demo.openPort} remote={demo.remote} Sidebar={demo.Sidebar} />
    </FaviconServiceContext>
  );
}
