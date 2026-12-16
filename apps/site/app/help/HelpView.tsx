'use client';

import { useSyncExternalStore } from 'react';
import { HelpPage } from 'hyper-sidebar/help';
import { currentPlatform, type HelpTopicId, type ShortcutPlatform } from 'hyper-sidebar/help/topics';
import { helpEmbedSrc, helpTopicHref } from './helpLinks';

/** A subscription that never fires, for a value that cannot change after the page loads. */
const subscribeNever = () => () => {};

/** A help topic as the website shows it, with keys for the visitor's platform and the demo sidebar in its embed. */
export default function HelpView({ topic }: { topic: HelpTopicId }) {
  // The prerendered page cannot know the platform, so it draws generic keys until it hydrates.
  const platform = useSyncExternalStore<ShortcutPlatform>(subscribeNever, () => currentPlatform, () => 'other');
  return (
    <HelpPage
      platform={platform}
      topic={topic}
      topicHref={helpTopicHref}
      renderEmbed={(embed) => <iframe src={helpEmbedSrc(embed.pieces)} title={embed.caption} />}
    />
  );
}
