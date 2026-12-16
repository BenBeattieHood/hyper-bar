import { HELP_TOPIC_IDS, isHelpTopicId } from 'hyper-sidebar/help/topics';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HelpView from '../../HelpView';
import { helpMetadata } from '../../helpLinks';

interface HelpTopicPageProps {
  params: Promise<{ topic: string }>;
}

export const dynamicParams = false;

/** Every topic but the start one, which is the help home. */
export function generateStaticParams() {
  return HELP_TOPIC_IDS.filter((id) => id !== 'start').map((topic) => ({ topic }));
}

/** The topic's title and description, for search engines and link previews. */
export async function generateMetadata({ params }: HelpTopicPageProps): Promise<Metadata> {
  const { topic } = await params;
  return isHelpTopicId(topic) ? helpMetadata(topic) : {};
}

export default async function HelpTopicPage({ params }: HelpTopicPageProps) {
  const { topic } = await params;
  if (!isHelpTopicId(topic) || topic === 'start') notFound();
  return <HelpView topic={topic} />;
}
