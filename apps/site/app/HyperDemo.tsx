'use client';

import type { RefObject } from 'react';

// Keep the real Hyper viewport isolated from the marketing page's CSS and document sizing.
export default function HyperDemo({ frameRef }: { frameRef: RefObject<HTMLIFrameElement | null> }) {
  return (
    <iframe
      ref={frameRef}
      className="hyper-production-demo"
      src="/demo"
      title="Hyper browser extension live demo"
      allow="clipboard-read; clipboard-write"
    />
  );
}
