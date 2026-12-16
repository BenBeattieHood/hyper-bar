'use client';

import dynamic from 'next/dynamic';

const HelpEmbedClient = dynamic(() => import('./HelpEmbedClient'), { ssr: false });

export default function HelpEmbedPage() {
  return <HelpEmbedClient />;
}
