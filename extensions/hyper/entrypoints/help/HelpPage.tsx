import {
  Archive,
  Check,
  Compass,
  Copy,
  CopyX,
  History,
  Info,
  Layers,
  Lightbulb,
  MousePointerClick,
  PanelLeft,
  Search,
  ShieldCheck,
  SquareTerminal,
  Undo2,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import {
  HELP_TOPICS,
  helpKeyAction,
  helpKeyChoices,
  helpSectionId,
  helpTopic,
  parseHelpInline,
  type HelpEmbed,
  type HelpKey,
  type HelpMessage,
  type HelpMessageKind,
  type HelpTopic,
  type HelpTopicId,
} from '../lib/helpTopics';
import type { ShortcutPlatform } from '../lib/shortcuts';

const TOPIC_ICONS: Readonly<Record<HelpTopicId, LucideIcon>> = {
  archive: Archive,
  automations: WandSparkles,
  commands: SquareTerminal,
  duplicates: CopyX,
  privacy: ShieldCheck,
  search: Search,
  'select-and-drag': MousePointerClick,
  sessions: History,
  spaces: Layers,
  start: Compass,
  'tabs-and-bookmarks': PanelLeft,
  tips: Lightbulb,
};

const MESSAGE_BUTTONS: Readonly<Record<HelpMessageKind, { icon: LucideIcon; label: string }>> = {
  feedback: { icon: Copy, label: 'Copy' },
  'opt-in': { icon: Check, label: 'Tick' },
  'opt-out': { icon: X, label: 'Cross' },
  undo: { icon: Undo2, label: 'Undo' },
};

export interface HelpPageProps {
  /** Draws the live sidebar pieces a topic shows. Without it, a topic shows none. */
  renderEmbed?(embed: HelpEmbed, topic: HelpTopic): ReactNode;
  platform: ShortcutPlatform;
  /** The section that answers what the reader searched for, marked so the eye lands on it. */
  section?: string;
  topic: HelpTopicId;
  topicHref(topic: HelpTopicId): string;
}

/** One help page: its topic list, text, live embed, keys and timed messages. */
export function HelpPage({ platform, renderEmbed, section: answer, topic: topicId, topicHref }: HelpPageProps) {
  const topic = helpTopic(topicId);
  const TopicIcon = TOPIC_ICONS[topic.id];
  const inline = (line: string) => <HelpInlineText line={line} platform={platform} topicHref={topicHref} />;
  const embedded = topic.embed && renderEmbed;
  return (
    <div className="help-shell">
      <nav className="help-nav" aria-label="Help topics">
        <a className="help-home" href={topicHref('start')}>
          <span className="newtab-brand" aria-hidden="true"><span className="hyper-mark-ink" /></span>
          <span>Hyper help</span>
        </a>
        <ul>
          {HELP_TOPICS.map((entry) => {
            const Icon = TOPIC_ICONS[entry.id];
            return (
              <li key={entry.id}>
                <a href={topicHref(entry.id)} aria-current={entry.id === topic.id ? 'page' : undefined}>
                  <Icon size={16} strokeWidth={2} aria-hidden="true" />
                  {entry.title}
                </a>
              </li>
            );
          })}
        </ul>
        <p className="help-nav-tip">
          Type <kbd>help:</kbd> in Search to find these pages.
        </p>
      </nav>
      <main className={`help-main${embedded ? ' has-embed' : ''}`}>
        <header className="help-header">
          <span className="help-topic-icon" aria-hidden="true">
            <TopicIcon size={22} strokeWidth={2} />
          </span>
          <h1>{topic.title}</h1>
          <p className="help-intro">{inline(topic.intro)}</p>
        </header>
        {topic.embed && renderEmbed && (
          <figure className="help-embed">
            <div className="help-embed-frame" style={{ height: topic.embed.height }}>
              {renderEmbed(topic.embed, topic)}
            </div>
            <figcaption>{topic.embed.caption}</figcaption>
          </figure>
        )}
        <article className="help-article">
          {topic.sections.map((section) => {
            const id = helpSectionId(section);
            return (
              <section key={id} id={id} className={`help-section${id === answer ? ' is-answer' : ''}`}>
                <h2>{section.title}</h2>
                <HelpLines lines={section.text} render={inline} />
              </section>
            );
          })}
          {topic.keys.length > 0 && (
            <section className="help-section">
              <h2>Keys and clicks</h2>
              <HelpKeys keys={topic.keys} platform={platform} />
            </section>
          )}
          <HelpUndo
            messages={topic.messages}
            noUndo={topic.noUndo ?? []}
            render={inline}
            seeAlso={topic.id === 'automations' ? undefined : topicHref('automations')}
          />
        </article>
      </main>
    </div>
  );
}

/** Paragraphs, with each run of `- ` lines as one list. */
function HelpLines({ lines, render }: { lines: readonly string[]; render(line: string): ReactNode }) {
  const blocks: Array<{ items: string[]; kind: 'list' } | { kind: 'text'; text: string }> = [];
  for (const line of lines) {
    const previous = blocks.at(-1);
    if (!line.startsWith('- ')) blocks.push({ kind: 'text', text: line });
    else if (previous?.kind === 'list') previous.items.push(line.slice(2));
    else blocks.push({ items: [line.slice(2)], kind: 'list' });
  }
  return blocks.map((block, index) => block.kind === 'text'
    ? <p key={index}>{render(block.text)}</p>
    : <ul key={index}>{block.items.map((item) => <li key={item}>{render(item)}</li>)}</ul>);
}

/** A line of help text, with its labels, keys and links drawn. */
function HelpInlineText({ line, platform, topicHref }: {
  line: string;
  platform: ShortcutPlatform;
  topicHref(topic: HelpTopicId): string;
}) {
  return parseHelpInline(line, platform).map((part, index) => {
    switch (part.kind) {
      case 'label': return <strong key={index}>{part.text}</strong>;
      case 'key': return <kbd key={index}>{part.text}</kbd>;
      case 'link': return <a key={index} href={topicHref(part.topic)}>{part.text}</a>;
      case 'source': return <a key={index} href={part.url} target="_blank" rel="noreferrer">{part.text}</a>;
      default: return <Fragment key={index}>{part.text}</Fragment>;
    }
  });
}

/** A topic's keys and gestures, each beside what it does. */
function HelpKeys({ keys, platform }: { keys: readonly HelpKey[]; platform: ShortcutPlatform }) {
  return (
    <table className="help-keys">
      <tbody>
        {keys.map((key) => {
          const { joiner, labels } = helpKeyChoices(key, platform);
          const action = helpKeyAction(key);
          return (
            <tr key={`${labels.join()}:${action}`}>
              <td>
                {labels.map((label, index) => (
                  <Fragment key={label}>
                    {index > 0 && <span className="help-key-joiner"> {joiner} </span>}
                    <kbd>{label}</kbd>
                  </Fragment>
                ))}
              </td>
              <td>{action}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The info block every page ends with: which timed messages its actions show, and what cannot be undone. */
function HelpUndo({ messages, noUndo, render, seeAlso }: {
  messages: readonly HelpMessage[];
  noUndo: readonly string[];
  render(line: string): ReactNode;
  seeAlso?: string;
}) {
  const undoable = messages.some((message) => message.kind === 'undo');
  return (
    <aside className="help-info" aria-labelledby="help-undo-title">
      <h2 id="help-undo-title">
        <Info size={18} strokeWidth={2} aria-hidden="true" />
        {undoable ? 'Changed your mind?' : 'Timed messages'}
      </h2>
      {messages.length > 0 ? (
        <>
          <p>
            {undoable
              ? 'These actions show a timed message in the top bar. Press its button before the ring runs out.'
              : 'These show a timed message in the top bar, with one button.'}
          </p>
          <ul className="help-messages">
            {messages.map((message) => {
              const button = MESSAGE_BUTTONS[message.kind];
              const Icon = button.icon;
              return (
                <li key={`${message.text}:${message.when}`}>
                  <span className="help-message">
                    <span className="help-message-text">{message.text}</span>
                    <span className={`help-message-button is-${message.kind}`} title={button.label}>
                      <Icon size={11} strokeWidth={2.75} aria-label={button.label} />
                    </span>
                  </span>
                  <span className="help-message-when">{render(message.when)}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p>
          Nothing here needs undoing. Elsewhere, moving, closing or deleting things shows a timed message with <strong>Undo</strong>.
        </p>
      )}
      {noUndo.length > 0 && (
        <>
          <p className="help-no-undo-title">No undo for:</p>
          <ul className="help-no-undo">
            {noUndo.map((line) => <li key={line}>{render(line)}</li>)}
          </ul>
        </>
      )}
      {seeAlso && <p className="help-see-also"><a href={seeAlso}>Every timed message, explained</a></p>}
    </aside>
  );
}
