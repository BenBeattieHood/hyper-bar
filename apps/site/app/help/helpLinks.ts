import { helpDocumentTitle, helpPlainText, helpTopic, type HelpPiece, type HelpTopicId } from 'hyper-sidebar/help/topics';
import type { Metadata } from 'next';

/** A topic's page on the website; the start topic is the help home. */
export const helpTopicHref = (id: HelpTopicId): string => (id === 'start' ? '/help/' : `/help/${id}/`);

/** A topic's page, scrolled to a section of it when there is one. */
export const helpTargetHref = ({ section, topic }: { section?: string; topic: HelpTopicId }): string =>
  `${helpTopicHref(topic)}${section ? `#${section}` : ''}`;

/** The frame that shows a topic's live sidebar pieces. */
export const helpEmbedSrc = (pieces: readonly HelpPiece[]): string => `/help/embed/?pieces=${pieces.join(',')}`;

/** A topic page's title, description and canonical address. */
export function helpMetadata(id: HelpTopicId): Metadata {
  const title = helpDocumentTitle(id);
  const description = helpPlainText(helpTopic(id).summary, 'other');
  return {
    title,
    description,
    alternates: { canonical: helpTopicHref(id) },
    openGraph: { title, description, url: helpTopicHref(id), siteName: 'Hyper', type: 'article' },
  };
}
