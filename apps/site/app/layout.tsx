import type { Metadata } from 'next';
import extensionIcon from '../../../extensions/hyper/public/icon/128.png';
import './root.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://hyperbar.app'),
  title: 'Hyper | Calm, Searchable Browser Spaces',
  description: 'Tame tab clutter with vertical tabs, durable Spaces, bookmarks, and fast global search. Free, open source, and local to your browser.',
  icons: {
    icon: extensionIcon.src,
  },
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Hyper | Calm, Searchable Browser Spaces',
    description: 'Hyper brings your tabs, bookmarks, and history into one calm, searchable space.',
    url: '/',
    siteName: 'Hyper',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Hyper | Calm, Searchable Browser Spaces',
    description: 'Hyper brings your tabs, bookmarks, and history into one calm, searchable space.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
