import { useState, type ReactNode } from 'react';
import {
  AtSign, Bell, Bold, Bookmark, ChevronDown, Clock, Code, Hash, Headphones, Home, Italic, Link as LinkIcon,
  List, ListOrdered, Lock, MessageSquare, MoreHorizontal, MoreVertical, Paperclip, Pencil, Plus, Search,
  SendHorizontal, Smile, SquarePen, Strikethrough, X,
} from 'lucide-react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Slack.css';

const PR_415 = 'https://github.com/reservo/reservo/pull/415';
const ISSUE_398 = 'https://github.com/reservo/reservo/issues/398';
const BOARD = 'https://reservo.atlassian.net/jira/software/projects/RES/boards/1';
const RES_128 = 'https://reservo.atlassian.net/browse/RES-128';
const NPM = 'https://www.npmjs.com/package/reservo';
const VIEWER = 'Sam Reid';

interface Reaction {
  emoji: string;
  count: number;
}

interface Message {
  id: string;
  author: string;
  time: string;
  body: ReactNode;
  bot?: boolean;
  unfurl?: ReactNode;
  reactions?: Reaction[];
  thread?: { replies: Message[]; last: string };
}

interface Channel {
  id: string;
  name: string;
  topic: string;
  members: string[];
  isPrivate?: boolean;
  unread?: boolean;
  messages: Message[];
}

const prUnfurl = (
  <div className="site-slack-unfurl">
    <span className="site-slack-unfurl-bar" />
    <div>
      <p className="site-slack-unfurl-site"><span className="site-slack-gh-mark">GH</span> GitHub</p>
      <a className="site-slack-unfurl-title" href={PR_415}>#415 Promote the waitlist when a booking is cancelled</a>
      <p>When a confirmed booking is cancelled, offer the freed slot to the first person on the waitlist and hold it for them for 15 minutes. Relates to RES-128.</p>
      <p className="site-slack-unfurl-meta">reservo/reservo · Priya Nair · <span className="site-slack-state">Open</span> · +312 -48</p>
    </div>
  </div>
);

const threadReplies: Message[] = [
  { id: 'r1', author: 'Jun Park', time: '10:21 AM', body: <>Looking at it after standup. Does the 15 minute hold use the server clock from <a href={ISSUE_398}>#398</a>&apos;s fix?</> },
  { id: 'r2', author: 'Priya Nair', time: '10:24 AM', body: <>Yes, it goes through <code>store.now()</code> so it agrees with the hold expiry job.</> },
  { id: 'r3', author: VIEWER, time: '11:02 AM', body: <>Approved 🎉 One nit about the event name, otherwise good to merge once checks are green.</> },
];

const channels: Channel[] = [
  {
    id: 'booking-app',
    name: 'booking-app',
    topic: 'Reservo booking library · Sprint 14 board in the bookmarks',
    members: ['Priya Nair', 'Jun Park', 'Tomas Alvarez', 'Lena Fischer', VIEWER, 'Dmitri Kovac', 'Wei Chen'],
    messages: [
      {
        id: 'm1', author: 'Lena Fischer', time: '9:02 AM',
        body: <>Morning all ☀️ Sprint 14 is half way. Board is here: <a href={BOARD}>RES Sprint 14</a>. Four things in review, let&apos;s try to get them over the line before Thursday.</>,
        reactions: [{ emoji: '👍', count: 4 }],
      },
      {
        id: 'm2', author: 'Priya Nair', time: '10:17 AM',
        body: <>Waitlist promotion is ready for review: <a href={PR_415}>reservo/reservo#415</a>. It covers <a href={RES_128}>RES-128</a>. Could someone take a look today?</>,
        unfurl: prUnfurl,
        reactions: [{ emoji: '👀', count: 2 }, { emoji: '🚀', count: 1 }],
        thread: { replies: threadReplies, last: 'Last reply today at 11:02 AM' },
      },
      {
        id: 'm3', author: 'Jun Park', time: '10:45 AM',
        body: <>Heads up: I can reproduce <a href={ISSUE_398}>#398</a> (double booking when two holds expire at once) locally with two workers. Taking a row lock on the slot fixes it, PR coming this afternoon.</>,
        reactions: [{ emoji: '🙏', count: 3 }],
      },
      {
        id: 'm4', author: 'Tomas Alvarez', time: '11:30 AM',
        body: <>Timezone slots (#412) still fails on the DST test, I&apos;m on it. Lisbon in March is cursed 😅</>,
        reactions: [{ emoji: '😂', count: 2 }],
      },
      {
        id: 'm5', author: 'GitHub', time: '11:48 AM', bot: true,
        body: <>✅ All checks have passed on <a href={PR_415}>#415 Promote the waitlist when a booking is cancelled</a></>,
      },
      {
        id: 'm6', author: VIEWER, time: '12:05 PM',
        body: <>Nice work everyone. Once #415 and the #398 fix land we can cut 2.4 and update <a href={NPM}>reservo on npm</a>.</>,
        reactions: [{ emoji: '🎉', count: 5 }],
      },
    ],
  },
  {
    id: 'general',
    name: 'general',
    topic: 'Company-wide announcements and work-based matters',
    members: ['Lena Fischer', 'Priya Nair', 'Jun Park', 'Tomas Alvarez', VIEWER, 'Amara Okafor', 'Marco Rossi', 'Zainab Hussain', 'Wei Chen', 'Dmitri Kovac'],
    messages: [
      { id: 'g1', author: 'Amara Okafor', time: '8:40 AM', body: <>Reminder: office lunch is on Friday, the form closes Wednesday 🍕</>, reactions: [{ emoji: '🍕', count: 7 }] },
      { id: 'g2', author: 'Marco Rossi', time: '9:15 AM', body: <>Welcome Zainab to the team! She&apos;s joining support and will be on the booking app too.</>, reactions: [{ emoji: '👋', count: 9 }] },
      { id: 'g3', author: 'Zainab Hussain', time: '9:20 AM', body: <>Thanks all, happy to be here 😊</> },
    ],
  },
  {
    id: 'releases',
    name: 'releases',
    topic: 'Release notes for every package we publish',
    members: [VIEWER, 'Priya Nair', 'Jun Park', 'Dmitri Kovac'],
    messages: [
      { id: 'v1', author: 'Dmitri Kovac', time: 'Yesterday', body: <>📦 <a href={NPM}>reservo 2.3.0</a> is out: holds now expire on the database clock, and slot generation is 40% faster.</>, reactions: [{ emoji: '🚀', count: 6 }] },
      { id: 'v2', author: VIEWER, time: 'Yesterday', body: <>Next up is 2.4 with waitlist promotion. Tracking it on the <a href={BOARD}>sprint board</a>.</> },
    ],
  },
  {
    id: 'random',
    name: 'random',
    topic: 'Non-work banter and water cooler conversation',
    members: ['Wei Chen', 'Tomas Alvarez', 'Amara Okafor', VIEWER],
    unread: true,
    messages: [
      { id: 'x1', author: 'Wei Chen', time: '7:55 AM', body: <>Who keeps booking the big meeting room with our own library and then cancelling it 🙃</>, reactions: [{ emoji: '😆', count: 5 }] },
      { id: 'x2', author: 'Tomas Alvarez', time: '8:03 AM', body: <>Testing the waitlist in production, obviously.</>, reactions: [{ emoji: '💀', count: 3 }] },
    ],
  },
];

const directMessages: [string, boolean][] = [
  ['Priya Nair', true], ['Jun Park', true], ['Lena Fischer', false], ['Tomas Alvarez', true],
];

/** A square Slack-style avatar. */
function SlackAvatar({ name, size = 36 }: { name: string; size?: number }) {
  return <span className="site-slack-avatar"><Avatar name={name} size={size} /></span>;
}

/** One message row with its reactions and thread summary. */
function MessageRow({ message, onThread }: { message: Message; onThread?: () => void }) {
  return (
    <div className="site-slack-message">
      {message.bot ? <span className="site-slack-bot">GH</span> : <SlackAvatar name={message.author} />}
      <div className="site-slack-message-body">
        <p className="site-slack-message-head">
          <strong>{message.author}</strong>
          {message.bot && <span className="site-slack-app">APP</span>}
          <span className="site-slack-time">{message.time}</span>
        </p>
        <div className="site-slack-text">{message.body}</div>
        {message.unfurl}
        {message.reactions && (
          <div className="site-slack-reactions">
            {message.reactions.map((reaction) => (
              <span key={reaction.emoji}><span aria-hidden="true">{reaction.emoji}</span> {reaction.count}</span>
            ))}
            <span className="site-slack-add-reaction" title="Add reaction"><Smile size={14} /></span>
          </div>
        )}
        {message.thread && onThread && (
          <button type="button" className="site-slack-thread-link" onClick={onThread}>
            {[...new Set(message.thread.replies.map((reply) => reply.author))].map((person) => <SlackAvatar key={person} name={person} size={22} />)}
            <span className="site-slack-thread-count">{message.thread.replies.length} replies</span>
            <span className="site-slack-thread-last">{message.thread.last}</span>
          </button>
        )}
      </div>
      <span className="site-slack-message-tools" aria-hidden="true">
        <Smile size={16} /><MessageSquare size={16} /><Bookmark size={16} /><MoreVertical size={16} />
      </span>
    </div>
  );
}

/** The message box with its formatting toolbar, posting messages locally. */
function Composer({ placeholder, onSend }: { placeholder: string; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <div className="site-slack-composer">
      <div className="site-slack-format" aria-hidden="true">
        <Bold size={16} /><Italic size={16} /><Strikethrough size={16} /><span className="site-slack-divider" />
        <LinkIcon size={16} /><ListOrdered size={16} /><List size={16} /><span className="site-slack-divider" /><Code size={16} />
      </div>
      <textarea
        aria-label={placeholder}
        placeholder={placeholder}
        rows={1}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            send();
          }
        }}
      />
      <div className="site-slack-composer-bar">
        <span className="site-slack-composer-tools" aria-hidden="true">
          <span className="site-slack-plus"><Plus size={16} /></span><Smile size={16} /><AtSign size={16} /><Paperclip size={16} />
        </span>
        <button type="button" className={`site-slack-send${text.trim() ? ' is-ready' : ''}`} onClick={send} aria-label="Send now">
          <SendHorizontal size={16} />
        </button>
      </div>
    </div>
  );
}

/** Slack's desktop client, open on the Reservo workspace. */
export default function Slack(_props: SiteProps) {
  const [channelId, setChannelId] = useState('booking-app');
  const [posted, setPosted] = useState<Record<string, Message[]>>({});
  const [threadOpen, setThreadOpen] = useState(false);
  const [threadPosted, setThreadPosted] = useState<Message[]>([]);
  const channel = channels.find((item) => item.id === channelId) ?? channels[0]!;
  const withReplies = (message: Message): Message => message.thread
    ? { ...message, thread: { replies: [...message.thread.replies, ...threadPosted], last: threadPosted.length ? 'Last reply just now' : message.thread.last } }
    : message;
  const messages = [...channel.messages.map(withReplies), ...(posted[channel.id] ?? [])];
  const threadParent = withReplies(channels[0]!.messages.find((message) => message.thread)!);
  const showThread = threadOpen && channel.id === 'booking-app';

  const now = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const post = (text: string) => setPosted((current) => ({
    ...current,
    [channel.id]: [...(current[channel.id] ?? []), { id: `p${Date.now()}`, author: VIEWER, time: now(), body: text }],
  }));

  return (
    <div className="site-slack">
      <div className="site-slack-topbar">
        <span className="site-slack-history" aria-hidden="true"><Clock size={16} /></span>
        <div className="site-slack-search"><Search size={14} /><span>Search Reservo</span></div>
        <span className="site-slack-help" aria-hidden="true"><SlackAvatar name={VIEWER} size={26} /></span>
      </div>
      <div className="site-slack-body">
        <nav className="site-slack-rail" aria-label="Workspaces">
          <span className="site-slack-workspace-icon">R</span>
          <span className="site-slack-rail-item is-selected"><span><Home size={20} /></span>Home</span>
          <span className="site-slack-rail-item"><span><MessageSquare size={20} /></span>DMs</span>
          <span className="site-slack-rail-item"><span><Bell size={20} /></span>Activity</span>
          <span className="site-slack-rail-item"><span><MoreHorizontal size={20} /></span>More</span>
          <span className="site-slack-rail-spacer" />
          <span className="site-slack-rail-add"><Plus size={18} /></span>
          <span className="site-slack-rail-me"><SlackAvatar name={VIEWER} size={34} /><span className="site-slack-presence" /></span>
        </nav>
        <aside className="site-slack-sidebar">
          <div className="site-slack-sidebar-head">
            <button type="button" className="site-slack-workspace">Reservo <ChevronDown size={16} /></button>
            <span className="site-slack-compose" aria-hidden="true"><SquarePen size={18} /></span>
          </div>
          <div className="site-slack-sidebar-scroll">
            <ul className="site-slack-list">
              <li><span className="site-slack-item"><MessageSquare size={16} /> Threads</span></li>
              <li><span className="site-slack-item"><Headphones size={16} /> Huddles</span></li>
              <li><span className="site-slack-item"><SendHorizontal size={16} /> Drafts &amp; sent</span></li>
            </ul>
            <p className="site-slack-section"><ChevronDown size={14} /> Channels</p>
            <ul className="site-slack-list">
              {channels.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`site-slack-item${item.id === channel.id ? ' is-selected' : ''}${item.unread ? ' is-unread' : ''}`}
                    onClick={() => setChannelId(item.id)}
                  >
                    {item.isPrivate ? <Lock size={15} /> : <Hash size={15} />} {item.name}
                  </button>
                </li>
              ))}
              <li><span className="site-slack-item is-muted"><Plus size={15} /> Add channels</span></li>
            </ul>
            <p className="site-slack-section"><ChevronDown size={14} /> Direct messages</p>
            <ul className="site-slack-list">
              {directMessages.map(([person, online]) => (
                <li key={person}>
                  <span className="site-slack-item">
                    <span className="site-slack-dm-avatar"><SlackAvatar name={person} size={20} /><span className={`site-slack-presence${online ? '' : ' is-away'}`} /></span>
                    {person}
                  </span>
                </li>
              ))}
              <li><span className="site-slack-item"><span className="site-slack-dm-avatar"><SlackAvatar name={VIEWER} size={20} /><span className="site-slack-presence" /></span>{VIEWER} <span className="site-slack-you">you</span></span></li>
            </ul>
          </div>
        </aside>
        <main className="site-slack-channel">
          <header className="site-slack-channel-head">
            <button type="button" className="site-slack-channel-name"><Hash size={18} /> {channel.name} <ChevronDown size={14} /></button>
            <span className="site-slack-members">
              {channel.members.slice(0, 3).map((person) => <SlackAvatar key={person} name={person} size={22} />)}
              <span>{channel.members.length}</span>
            </span>
            <span className="site-slack-head-icon" aria-hidden="true"><Headphones size={16} /></span>
            <span className="site-slack-head-icon" aria-hidden="true"><MoreVertical size={16} /></span>
          </header>
          <div className="site-slack-tabs">
            <span className="is-selected"><MessageSquare size={14} /> Messages</span>
            <span><Pencil size={14} /> Canvas</span>
            <span><Bookmark size={14} /> Pins</span>
            <span><Plus size={14} /></span>
          </div>
          <div className="site-slack-messages">
            <div className="site-slack-intro">
              <h2><Hash size={24} /> {channel.name}</h2>
              <p>{channel.topic}</p>
            </div>
            <div className="site-slack-date"><span>Today <ChevronDown size={12} /></span></div>
            {messages.map((message) => (
              <MessageRow key={message.id} message={message} onThread={message.thread ? () => setThreadOpen(true) : undefined} />
            ))}
          </div>
          <Composer key={channel.id} placeholder={`Message #${channel.name}`} onSend={post} />
        </main>
        {showThread && (
          <aside className="site-slack-thread">
            <header>
              <strong>Thread</strong>
              <span className="site-slack-thread-channel"># booking-app</span>
              <button type="button" aria-label="Close thread" onClick={() => setThreadOpen(false)}><X size={18} /></button>
            </header>
            <div className="site-slack-messages">
              <MessageRow message={{ ...threadParent, unfurl: undefined, reactions: undefined }} />
              <div className="site-slack-thread-divider"><span>{threadParent.thread!.replies.length} replies</span></div>
              {threadParent.thread!.replies.map((reply) => <MessageRow key={reply.id} message={reply} />)}
            </div>
            <Composer placeholder="Reply..." onSend={(text) => setThreadPosted((current) => [...current, { id: `t${Date.now()}`, author: VIEWER, time: now(), body: text }])} />
          </aside>
        )}
      </div>
    </div>
  );
}
