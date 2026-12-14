'use client';

// Keep the real Hyper viewport isolated from the marketing page's CSS and document sizing.
export default function HyperDemo({ theme }: { theme?: 'dark' | 'light' }) {
  return (
    <iframe
      className="hyper-production-demo"
      src={theme ? `/demo?theme=${theme}` : '/demo'}
      title="Hyper browser extension live demo"
      allow="clipboard-read; clipboard-write"
    />
  );
}
