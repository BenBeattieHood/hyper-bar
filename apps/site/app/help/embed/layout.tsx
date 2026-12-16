import '@hyper/ui/styles.css';
import 'hyper-sidebar/demo.css';
import 'hyper-sidebar/demo/helpembed.css';
import type { Metadata } from 'next';

export const metadata: Metadata = { robots: { index: false } };

/** A help topic's embed: the demo sidebar, showing only the pieces the topic is about. */
export default function HelpEmbedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
