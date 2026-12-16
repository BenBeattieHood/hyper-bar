import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  File,
  Forward,
  Inbox,
  Mail,
  Menu,
  MoreVertical,
  Pencil,
  Printer,
  RotateCw,
  Reply,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Square,
  Star,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Gmail.css';

const INBOX_URL = 'https://mail.google.com/mail/u/0/';

type Category = 'Primary' | 'Promotions' | 'Social';

interface Message {
  id: string;
  category: Category;
  from: string;
  address: string;
  subject: string;
  preview: string;
  time: string;
  date: string;
  unread?: boolean;
  starred?: boolean;
  label?: string;
  body: ReactNode;
}

const MESSAGES: Message[] = [
  {
    id: 'review',
    category: 'Primary',
    from: 'Hana Kobayashi',
    address: 'notifications@github.com',
    subject: 'Re: [reservo/reservo] Promote the waitlist when a booking is cancelled (PR #415)',
    preview: 'Hana requested changes on this pull request. Looks close! One question about the transaction around promoteNext...',
    time: '9:41 am',
    date: 'Today, 9:41 am',
    unread: true,
    label: 'reservo',
    body: (
      <>
        <p><b>@hkobayashi</b> requested changes on this pull request.</p>
        <p>
          Looks close! One question about the transaction around <code>promoteNext</code>: if two cancellations land at the same time, can both promote the same waitlist entry?
          This feels related to the double booking in <a href="https://github.com/reservo/reservo/issues/398">#398</a>.
        </p>
        <p>Could we take a row lock on the waitlist entry, or reuse the approach from <a href="https://github.com/reservo/reservo/pull/401">#401</a>?</p>
        <p className="site-gmail-quiet">
          Reply to this email directly or <a href="https://github.com/reservo/reservo/pull/415">view it on GitHub</a>.
          Tracked in <a href="https://reservo.atlassian.net/browse/RES-128">RES-128</a>.
        </p>
      </>
    ),
  },
  {
    id: 'slack',
    category: 'Primary',
    from: 'Slack',
    address: 'feedback@slack.com',
    subject: 'Daily digest from Reservo',
    preview: 'You have 6 new messages in #booking-app. Marta: Sprint 14 review moved to Thursday 2pm...',
    time: '8:02 am',
    date: 'Today, 8:02 am',
    unread: true,
    body: (
      <>
        <p>Here is what you missed in Reservo yesterday.</p>
        <p><b>#booking-app</b> - 6 new messages</p>
        <ul>
          <li><b>Marta Silva:</b> Sprint 14 review moved to Thursday 2pm, same room.</li>
          <li><b>Tom Okoye:</b> Staging is green again after the hold expiry fix.</li>
          <li><b>Priya Raman:</b> Who can pair on the waitlist PR this afternoon?</li>
        </ul>
        <p>
          <a href="https://app.slack.com/client/T0RESERVO/C0BOOKING">Open #booking-app in Slack</a>
          {' - '}
          <a href="https://reservo.atlassian.net/jira/software/projects/RES/boards/1">View the sprint board</a>
        </p>
      </>
    ),
  },
  {
    id: 'school',
    category: 'Primary',
    from: 'Elmwood Primary School',
    address: 'office@elmwoodprimary.example',
    subject: 'Newsletter: Maths Week starts Monday!',
    preview: 'Dear families, next week is our whole-school Maths Week. Each class will play maths games, try puzzles and...',
    time: 'Yesterday',
    date: 'Yesterday, 4:15 pm',
    starred: true,
    label: 'School',
    body: (
      <>
        <p>Dear families,</p>
        <p>
          Next week is our whole-school Maths Week!
          Each class will play maths games, try puzzles and finish the week with a fractions picnic on Friday.
        </p>
        <p>If you would like to carry on the fun at home, our teachers recommend:</p>
        <ul>
          <li><a href="https://www.bbc.co.uk/bitesize/subjects/z826n39">BBC Bitesize maths games</a></li>
          <li><a href="https://nrich.maths.org/primary">NRICH problems for primary pupils</a></li>
          <li><a href="https://www.youcubed.org/week-inspirational-math/">youcubed&apos;s Week of Inspirational Math</a></li>
          <li><a href="https://www.mathsisfun.com/fractions.html">Fractions explained on Maths is Fun</a></li>
        </ul>
        <p>Swimming lessons continue as normal on Wednesday.</p>
        <p>Warm wishes,<br />Mrs Adeyemi, Head of Maths</p>
      </>
    ),
  },
  {
    id: 'booking',
    category: 'Primary',
    from: 'Booking.com',
    address: 'noreply@booking.example',
    subject: 'Your booking is confirmed: Casa do Largo, Lisbon',
    preview: 'Thanks! Your stay in Lisbon is confirmed. Check-in Sat 15:00, 3 nights, 2 adults, 2 children...',
    time: 'Dec 8',
    date: 'Mon 8 Dec, 7:32 pm',
    label: 'Travel',
    body: (
      <>
        <p><b>Thanks! Your booking in Lisbon is confirmed.</b></p>
        <table className="site-gmail-facts">
          <tbody>
            <tr><th>Property</th><td>Casa do Largo, Alfama</td></tr>
            <tr><th>Check-in</th><td>Saturday from 15:00</td></tr>
            <tr><th>Stay</th><td>3 nights, 2 adults, 2 children</td></tr>
            <tr><th>Confirmation</th><td>4417 2093 518</td></tr>
          </tbody>
        </table>
        <p>
          <a href="https://www.booking.com/city/pt/lisbon.html">Manage your booking</a>
          {' - '}
          <a href="https://www.lonelyplanet.com/portugal/lisbon/things-to-do">Things to do in Lisbon</a>
        </p>
      </>
    ),
  },
  {
    id: 'skyscanner',
    category: 'Promotions',
    from: 'Skyscanner',
    address: 'alerts@skyscanner.example',
    subject: 'Price alert: London to Lisbon is now £64',
    preview: 'Good news! The price for your tracked route has dropped by £21 since yesterday. Direct flights from...',
    time: '7:15 am',
    date: 'Today, 7:15 am',
    unread: true,
    label: 'Travel',
    body: (
      <>
        <p><b>Good news! London to Lisbon has dropped by £21.</b></p>
        <p className="site-gmail-price">£64 <span>return, per person</span></p>
        <p>Direct flights from three London airports, departing on your saved dates.</p>
        <p>
          <a className="site-gmail-cta" href="https://www.skyscanner.net/transport/flights/lond/lis/">See flights</a>
        </p>
        <p className="site-gmail-quiet">
          Also tracking: <a href="https://www.skyscanner.net/transport/flights/lond/nap/">London to Naples</a>.
        </p>
      </>
    ),
  },
  {
    id: 'goodfood',
    category: 'Promotions',
    from: 'BBC Good Food',
    address: 'newsletter@goodfood.example',
    subject: 'Weekend cooking with the kids',
    preview: 'Mini pizzas, banana pancakes and rainbow fruit skewers: easy recipes little hands can help with...',
    time: 'Dec 9',
    date: 'Tue 9 Dec, 6:00 am',
    body: (
      <>
        <p><b>Get the kids cooking this weekend</b></p>
        <p>Three easy recipes little hands can help with, from mixing to topping:</p>
        <ul>
          <li><a href="https://www.bbcgoodfood.com/recipes/mini-pizzas">Mini pizzas</a> - a fun way to talk about halves and quarters</li>
          <li><a href="https://www.bbcgoodfood.com/recipes/banana-pancakes">Banana pancakes</a></li>
          <li><a href="https://www.bbcgoodfood.com/recipes/rainbow-fruit-skewers">Rainbow fruit skewers</a></li>
        </ul>
        <p><a className="site-gmail-cta" href="https://www.bbcgoodfood.com/recipes/collection/kids-recipes">More kids recipes</a></p>
      </>
    ),
  },
  {
    id: 'github-actions',
    category: 'Primary',
    from: 'GitHub',
    address: 'notifications@github.com',
    subject: '[reservo/reservo] Run passed: CI - main',
    preview: 'All jobs have passed for commit 3f9c2ab on main. test (20.x), lint, build...',
    time: 'Dec 7',
    date: 'Sun 7 Dec, 11:20 pm',
    label: 'reservo',
    body: (
      <>
        <p>All jobs have passed for commit <code>3f9c2ab</code> on <b>main</b>.</p>
        <p><a href="https://github.com/reservo/reservo/actions">View workflow run</a></p>
      </>
    ),
  },
  {
    id: 'mathsquest',
    category: 'Social',
    from: 'Jonas Weber',
    address: 'jonas@mathsquest.example',
    subject: 'Pizza game animation',
    preview: 'Hey! I pushed the Rive file for the fraction pizza. The slices input drives the cut lines...',
    time: 'Dec 6',
    date: 'Sat 6 Dec, 10:05 am',
    body: (
      <>
        <p>Hey!</p>
        <p>
          I pushed the Rive file for the fraction pizza in <a href="https://github.com/mathsquest/web/pull/57">#57</a>.
          The <code>slices</code> number input drives the cut lines, and <code>eat</code> is a trigger.
        </p>
        <p>
          The <a href="https://rive.app/docs/runtimes/web/web-js">web runtime docs</a> cover wiring it up.
          Shout if the <a href="https://rive.app/docs/editor/state-machine/state-machine">state machine</a> needs tweaking.
        </p>
        <p>Jonas</p>
      </>
    ),
  },
];

const NAV: { icon: ReactNode; label: string; count?: number }[] = [
  { icon: <Inbox size={20} />, label: 'Inbox' },
  { icon: <Star size={20} />, label: 'Starred' },
  { icon: <Clock size={20} />, label: 'Snoozed' },
  { icon: <Send size={20} />, label: 'Sent' },
  { icon: <File size={20} />, label: 'Drafts', count: 2 },
  { icon: <ChevronDown size={20} />, label: 'More' },
];

const LABELS = [
  { color: '#16a765', name: 'reservo' },
  { color: '#4986e7', name: 'Travel' },
  { color: '#f691b2', name: 'School' },
  { color: '#ffad46', name: 'Receipts' },
];

const TAB_ICONS: Record<Category, ReactNode> = {
  Primary: <Inbox size={18} />,
  Promotions: <Tag size={18} />,
  Social: <Users size={18} />,
};

/** Calls `action` when Enter or Space is pressed, so a clickable row works from the keyboard. */
const onActivate = (action: () => void) => (event: KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
};

/** A label's coloured chip, as rows and the reading view show it. */
const LabelChip = ({ name }: { name: string }) => <span className="site-gmail-chip">{name}</span>;

/** One message in the reading view, with its header, body and reply buttons. */
function Reading({ message, starred, onBack, onStar }: { message: Message; starred: boolean; onBack: () => void; onStar: () => void }) {
  return (
    <div className="site-gmail-reading">
      <div className="site-gmail-toolbar">
        <button type="button" className="site-gmail-icon" aria-label="Back to Inbox" onClick={onBack}><ArrowLeft size={20} /></button>
        <span className="site-gmail-icon" aria-hidden="true"><Archive size={18} /></span>
        <span className="site-gmail-icon" aria-hidden="true"><Trash2 size={18} /></span>
        <span className="site-gmail-icon" aria-hidden="true"><Mail size={18} /></span>
        <span className="site-gmail-icon" aria-hidden="true"><Clock size={18} /></span>
        <span className="site-gmail-icon" aria-hidden="true"><MoreVertical size={18} /></span>
      </div>
      <div className="site-gmail-message">
        <div className="site-gmail-subject">
          <h2>{message.subject}</h2>
          <LabelChip name="Inbox" />
          {message.label && <LabelChip name={message.label} />}
          <span className="site-gmail-icon" aria-hidden="true"><Printer size={18} /></span>
        </div>
        <div className="site-gmail-sender">
          <Avatar name={message.from} size={40} />
          <div>
            <strong>{message.from}</strong> <span>&lt;{message.address}&gt;</span>
            <small>to me <ChevronDown size={12} /></small>
          </div>
          <span className="site-gmail-when">{message.date}</span>
          <button type="button" className="site-gmail-icon" aria-label={starred ? 'Unstar' : 'Star'} onClick={onStar}>
            <Star size={18} className={starred ? 'is-starred' : undefined} />
          </button>
          <span className="site-gmail-icon" aria-hidden="true"><Reply size={18} /></span>
        </div>
        <div className="site-gmail-text">{message.body}</div>
        <div className="site-gmail-replies">
          <button type="button"><Reply size={16} />Reply</button>
          <button type="button"><Forward size={16} />Forward</button>
        </div>
      </div>
    </div>
  );
}

/** Gmail's inbox: header, left nav with labels, category tabs and message rows that open into a reading view. */
export default function Gmail(_: SiteProps) {
  const [tab, setTab] = useState<Category>('Primary');
  const [openId, setOpenId] = useState<string>();
  const [read, setRead] = useState<Set<string>>(() => new Set());
  const [starred, setStarred] = useState<Set<string>>(() => new Set(MESSAGES.filter((message) => message.starred).map((message) => message.id)));

  const toggleStar = (id: string) => setStarred((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const open = (id: string) => {
    setOpenId(id);
    setRead((current) => new Set(current).add(id));
  };
  const isUnread = (message: Message) => Boolean(message.unread) && !read.has(message.id);
  const unreadIn = (category: Category) => MESSAGES.filter((message) => message.category === category && isUnread(message)).length;
  const opened = MESSAGES.find((message) => message.id === openId);
  const rows = MESSAGES.filter((message) => message.category === tab);

  return (
    <div className="site-gmail">
      <header className="site-gmail-header">
        <span className="site-gmail-icon" aria-hidden="true"><Menu size={22} /></span>
        <a className="site-gmail-wordmark" href={INBOX_URL}>Gmail</a>
        <div className="site-gmail-search" role="search">
          <Search size={20} />
          <input aria-label="Search mail" placeholder="Search mail" />
          <SlidersHorizontal size={20} />
        </div>
        <div className="site-gmail-header-tools">
          <span className="site-gmail-icon" aria-hidden="true"><CircleHelp size={22} /></span>
          <span className="site-gmail-icon" aria-hidden="true"><Settings size={22} /></span>
          <Avatar name="Sam Reid" size={32} />
        </div>
      </header>
      <div className="site-gmail-body">
        <nav className="site-gmail-nav" aria-label="Mailboxes">
          <button type="button" className="site-gmail-compose"><Pencil size={20} />Compose</button>
          <ul>
            {NAV.map((item) => (
              <li key={item.label}>
                {item.label === 'Inbox' ? (
                  <a href={INBOX_URL} className={!opened ? 'is-current' : 'is-bold'} onClick={() => setOpenId(undefined)}>
                    {item.icon}<span>Inbox</span><b>{unreadIn('Primary')}</b>
                  </a>
                ) : (
                  <span>{item.icon}<span>{item.label}</span>{item.count && <em>{item.count}</em>}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="site-gmail-labels-head">Labels</p>
          <ul>
            {LABELS.map((label) => (
              <li key={label.name}>
                <span><i style={{ borderColor: label.color }} aria-hidden="true" /><span>{label.name}</span></span>
              </li>
            ))}
          </ul>
        </nav>
        <main className="site-gmail-panel">
          {opened ? (
            <Reading message={opened} starred={starred.has(opened.id)} onBack={() => setOpenId(undefined)} onStar={() => toggleStar(opened.id)} />
          ) : (
            <>
              <div className="site-gmail-toolbar">
                <span className="site-gmail-icon" aria-hidden="true"><Square size={18} /><ChevronDown size={12} /></span>
                <span className="site-gmail-icon" aria-hidden="true"><RotateCw size={18} /></span>
                <span className="site-gmail-icon" aria-hidden="true"><MoreVertical size={18} /></span>
                <span className="site-gmail-range">1-50 of 1,284</span>
                <span className="site-gmail-icon is-muted" aria-hidden="true"><ChevronLeft size={18} /></span>
                <span className="site-gmail-icon" aria-hidden="true"><ChevronRight size={18} /></span>
              </div>
              <div className="site-gmail-tabs" role="tablist">
                {(Object.keys(TAB_ICONS) as Category[]).map((category) => {
                  const count = unreadIn(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={tab === category}
                      className={`is-${category.toLowerCase()}`}
                      onClick={() => setTab(category)}
                    >
                      {TAB_ICONS[category]}
                      <span>{category}</span>
                      {category !== 'Primary' && count > 0 && <em>{count} new</em>}
                    </button>
                  );
                })}
              </div>
              <div className="site-gmail-list" role="list">
                {rows.map((message) => {
                  const star = starred.has(message.id);
                  return (
                    <div
                      key={message.id}
                      role="listitem"
                      tabIndex={0}
                      className={`site-gmail-row${isUnread(message) ? ' is-unread' : ''}`}
                      onClick={() => open(message.id)}
                      onKeyDown={onActivate(() => open(message.id))}
                    >
                      <input type="checkbox" aria-label="Select" onClick={(event) => event.stopPropagation()} />
                      <button
                        type="button"
                        className="site-gmail-star"
                        aria-label={star ? 'Unstar' : 'Star'}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleStar(message.id);
                        }}
                      >
                        <Star size={18} className={star ? 'is-starred' : undefined} />
                      </button>
                      <span className="site-gmail-from">{message.from}</span>
                      <span className="site-gmail-summary">
                        {message.label && <LabelChip name={message.label} />}
                        <span className="site-gmail-row-subject">{message.subject}</span>
                        <span className="site-gmail-preview"> - {message.preview}</span>
                      </span>
                      <span className="site-gmail-time">{message.time}</span>
                    </div>
                  );
                })}
              </div>
              <p className="site-gmail-foot">0.4 GB of 15 GB used <span>Last account activity: 2 minutes ago</span></p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
