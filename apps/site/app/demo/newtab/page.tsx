'use client';

import dynamic from 'next/dynamic';

const NewTabClient = dynamic(() => import('./NewTabClient'), { ssr: false });

export default function HyperDemoNewTabPage() {
  return <NewTabClient />;
}
