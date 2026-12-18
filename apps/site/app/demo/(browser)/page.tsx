'use client';

import dynamic from 'next/dynamic';
import DemoLoading from '../DemoLoading';

const DemoClient = dynamic(() => import('../DemoClient'), {
  ssr: false,
  loading: () => <DemoLoading />,
});

export default function HyperDemoPage() {
  return <DemoClient />;
}
