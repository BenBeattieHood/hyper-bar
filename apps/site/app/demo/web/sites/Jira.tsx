import { useState, type ReactNode } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  CircleHelp,
  Clock,
  Code,
  Equal,
  FileText,
  GitBranch,
  GitPullRequest,
  Grip,
  KanbanSquare,
  LayoutList,
  ListChecks,
  Paperclip,
  Plus,
  Search,
  Settings,
  Ship,
  Ellipsis,
  ChartColumn,
  Link as LinkIcon,
  Zap,
  Eye,
  Share2,
  ThumbsUp,
  GanttChart,
} from 'lucide-react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Jira.css';

const BOARD_URL = 'https://reservo.atlassian.net/jira/software/projects/RES/boards/1';
const ISSUE_URL = 'https://reservo.atlassian.net/browse/RES-128';
const PR_URL = 'https://github.com/reservo/reservo/pull/415';

type IssueType = 'story' | 'bug' | 'task' | 'epic' | 'subtask';
type Priority = 'highest' | 'high' | 'medium' | 'low';
type Status = 'To Do' | 'In Progress' | 'In Review' | 'Done';

interface Card {
  key: string;
  summary: string;
  type: IssueType;
  priority: Priority;
  assignee: string;
  points?: number;
  epic?: string;
}

const columns: [Status, Card[]][] = [
  ['To Do', [
    { key: 'RES-134', summary: 'Show waitlist position in the booking widget', type: 'story', priority: 'medium', assignee: 'Zainab Hussain', points: 3, epic: 'Waitlists' },
    { key: 'RES-136', summary: 'Rate-limit hold creation per customer', type: 'task', priority: 'high', assignee: 'Dmitri Kovac', points: 2 },
    { key: 'RES-137', summary: 'Spike: buffer time between bookings', type: 'task', priority: 'low', assignee: 'Marco Rossi', points: 1 },
    { key: 'RES-139', summary: 'Confirmation email is missing the time zone', type: 'bug', priority: 'medium', assignee: 'Tomas Alvarez', points: 1 },
  ]],
  ['In Progress', [
    { key: 'RES-130', summary: 'Lock the slot row while promoting from the waitlist', type: 'bug', priority: 'highest', assignee: 'Jun Park', points: 3, epic: 'Waitlists' },
    { key: 'RES-125', summary: "Generate slots in the resource's time zone", type: 'story', priority: 'high', assignee: 'Tomas Alvarez', points: 8, epic: 'Time zones' },
    { key: 'RES-133', summary: 'Document promotionHoldMinutes', type: 'subtask', priority: 'low', assignee: 'Priya Nair', points: 1 },
  ]],
  ['In Review', [
    { key: 'RES-128', summary: 'Promote the waitlist when a booking is cancelled', type: 'story', priority: 'high', assignee: 'Priya Nair', points: 5, epic: 'Waitlists' },
    { key: 'RES-127', summary: 'Explain hold lifetimes in the docs', type: 'task', priority: 'medium', assignee: 'Lena Fischer', points: 2 },
  ]],
  ['Done', [
    { key: 'RES-121', summary: 'Hold expiry uses the server clock', type: 'bug', priority: 'high', assignee: 'Jun Park', points: 3 },
    { key: 'RES-119', summary: 'Export booking types from the package root', type: 'task', priority: 'low', assignee: 'Lena Fischer', points: 1 },
    { key: 'RES-118', summary: 'Cancelling throws when the hold already lapsed', type: 'bug', priority: 'medium', assignee: 'Priya Nair', points: 2 },
  ]],
];

const team = ['Priya Nair', 'Jun Park', 'Tomas Alvarez', 'Lena Fischer', 'Dmitri Kovac', 'Sam Reid'];

/** A work item type's small coloured square. */
function TypeIcon({ type }: { type: IssueType }) {
  const glyph = {
    bug: <span className="site-jira-bug-dot" />,
    epic: <Zap size={10} strokeWidth={3} fill="currentColor" />,
    story: <Bookmark size={10} strokeWidth={3} fill="currentColor" />,
    subtask: <ListChecks size={10} strokeWidth={3} />,
    task: <Check size={10} strokeWidth={4} />,
  }[type];
  return <span className={`site-jira-type is-${type}`} aria-label={type} role="img">{glyph}</span>;
}

/** A priority's arrow or bars, in its colour. */
function PriorityIcon({ priority }: { priority: Priority }) {
  const Icon = { high: ChevronUp, highest: ChevronsUp, low: ChevronDown, medium: Equal }[priority];
  return <Icon className={`site-jira-priority is-${priority}`} size={16} strokeWidth={2.5} aria-label={`${priority} priority`} />;
}

/** A status lozenge: grey to do, blue in flight, green done. */
function Lozenge({ status }: { status: Status }) {
  const tone = status === 'Done' ? 'is-done' : status === 'To Do' ? 'is-todo' : 'is-progress';
  return <span className={`site-jira-lozenge ${tone}`}>{status}</span>;
}

/** Jira's blue top bar: app switcher, wordmark, menus, Create and search. */
function TopNav() {
  return (
    <header className="site-jira-nav">
      <button type="button" className="site-jira-nav-icon" aria-label="Switch apps"><Grip size={18} /></button>
      <a className="site-jira-wordmark" href={BOARD_URL}>Jira</a>
      <nav className="site-jira-nav-menus" aria-label="Jira">
        {['Your work', 'Projects', 'Filters', 'Dashboards', 'Teams', 'Apps'].map((item) => (
          <span key={item} className={item === 'Projects' ? 'is-current' : undefined}>{item}<ChevronDown size={14} /></span>
        ))}
      </nav>
      <button type="button" className="site-jira-create"><Plus size={16} />Create</button>
      <span className="site-jira-spacer" />
      <span className="site-jira-search"><Search size={16} />Search</span>
      <button type="button" className="site-jira-nav-icon has-badge" aria-label="Notifications"><Bell size={18} /></button>
      <button type="button" className="site-jira-nav-icon" aria-label="Help"><CircleHelp size={18} /></button>
      <button type="button" className="site-jira-nav-icon" aria-label="Settings"><Settings size={18} /></button>
      <span className="site-jira-nav-avatar"><Avatar name="Sam Reid" size={28} /></span>
    </header>
  );
}

/** The project's left sidebar, with the board selected. */
function ProjectSidebar({ current }: { current: 'board' | 'issue' }) {
  const planning: [string, ReactNode, string?][] = [
    ['Summary', <LayoutList key="i" size={16} />],
    ['Timeline', <GanttChart key="i" size={16} />],
    ['Backlog', <ListChecks key="i" size={16} />],
    ['Board', <KanbanSquare key="i" size={16} />, BOARD_URL],
    ['Reports', <ChartColumn key="i" size={16} />],
    ['Issues', <FileText key="i" size={16} />],
  ];
  return (
    <aside className="site-jira-sidebar">
      <div className="site-jira-project">
        <span className="site-jira-project-avatar" aria-hidden="true">R</span>
        <span>
          <strong>Reservo</strong>
          <small>Software project</small>
        </span>
      </div>
      <h3>Planning</h3>
      <nav aria-label="Planning">
        {planning.map(([label, icon, href]) => href
          ? <a key={label} href={href} className={current === 'board' ? 'is-selected' : undefined}>{icon}{label}</a>
          : <span key={label}>{icon}{label}</span>)}
      </nav>
      <h3>Development</h3>
      <nav aria-label="Development">
        <span><Code size={16} />Code</span>
        <span><Ship size={16} />Releases</span>
      </nav>
      <hr />
      <nav aria-label="Project">
        <span><FileText size={16} />Project pages</span>
        <span><Plus size={16} />Add shortcut</span>
        <span><Settings size={16} />Project settings</span>
      </nav>
      <p className="site-jira-sidebar-foot">You&apos;re in a team-managed project</p>
    </aside>
  );
}

/** One card on the board; RES-128's whole card opens its work item. */
function BoardCard({ card, done }: { card: Card; done: boolean }) {
  const body = (
    <>
      <span className="site-jira-card-summary">{card.summary}</span>
      {card.epic && <span className={`site-jira-epic is-${card.epic.replace(/\s+/g, '-').toLowerCase()}`}>{card.epic}</span>}
      <span className="site-jira-card-foot">
        <TypeIcon type={card.type} />
        <span className={`site-jira-card-key${done ? ' is-done' : ''}`}>{card.key}</span>
        <span className="site-jira-spacer" />
        {card.points !== undefined && <span className="site-jira-points">{card.points}</span>}
        <PriorityIcon priority={card.priority} />
        <Avatar name={card.assignee} size={24} />
      </span>
    </>
  );
  return card.key === 'RES-128'
    ? <a className="site-jira-card" href={ISSUE_URL}>{body}</a>
    : <div className="site-jira-card">{body}</div>;
}

/** The RES Sprint 14 board: four columns of cards. */
function Board() {
  const [mine, setMine] = useState(false);
  return (
    <main className="site-jira-main site-jira-board-page">
      <div className="site-jira-crumbs"><span>Projects</span>/<span>Reservo</span></div>
      <div className="site-jira-board-head">
        <h1>RES Sprint 14</h1>
        <span className="site-jira-spacer" />
        <span className="site-jira-remaining"><Clock size={16} />4 days remaining</span>
        <button type="button" className="site-jira-btn">Complete sprint</button>
        <button type="button" className="site-jira-btn is-icon" aria-label="More"><Ellipsis size={16} /></button>
      </div>
      <div className="site-jira-toolbar">
        <span className="site-jira-board-search"><Search size={16} />Search board</span>
        <span className="site-jira-avatars">
          {team.map((name) => <span key={name} title={name}><Avatar name={name} size={32} /></span>)}
          <span className="site-jira-avatar-add" aria-hidden="true"><Plus size={16} /></span>
        </span>
        <button type="button" className={`site-jira-btn is-quiet${mine ? ' is-selected' : ''}`} onClick={() => setMine(!mine)}>Only my issues</button>
        <button type="button" className="site-jira-btn is-quiet">Epic<ChevronDown size={14} /></button>
        <button type="button" className="site-jira-btn is-quiet">Type<ChevronDown size={14} /></button>
        <span className="site-jira-spacer" />
        <span className="site-jira-groupby">Group by <button type="button" className="site-jira-btn is-quiet">None<ChevronDown size={14} /></button></span>
      </div>
      <div className="site-jira-columns">
        {columns.map(([status, cards]) => {
          const shown = mine ? cards.filter((card) => card.assignee === 'Priya Nair') : cards;
          return (
            <section key={status} className="site-jira-column">
              <h2>{status}<span>{shown.length}</span>{status === 'Done' && <Check size={14} className="site-jira-done-tick" />}</h2>
              <div className="site-jira-cards">
                {shown.map((card) => <BoardCard key={card.key} card={card} done={status === 'Done'} />)}
                {status === 'To Do' && <button type="button" className="site-jira-add-card"><Plus size={16} />Create</button>}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

const children: { key: string; summary: string; priority: Priority; assignee: string; status: Status }[] = [
  { key: 'RES-131', summary: 'Emit slot.released when a booking is cancelled', priority: 'medium', assignee: 'Priya Nair', status: 'Done' },
  { key: 'RES-132', summary: 'Waitlist.promote places a promotion hold', priority: 'high', assignee: 'Priya Nair', status: 'Done' },
  { key: 'RES-133', summary: 'Document promotionHoldMinutes', priority: 'low', assignee: 'Priya Nair', status: 'In Progress' },
];

const comments: { author: string; age: string; body: ReactNode }[] = [
  {
    author: 'Sam Reid', age: '3 hours ago',
    body: <p>Approved the PR. Once the docs subtask is done we can merge and ship this in 2.4.</p>,
  },
  {
    author: 'Priya Nair', age: '2 days ago',
    body: <p>PR is up: <a href={PR_URL}>reservo/reservo#415</a>. Promotion holds last 15 minutes by default and can be configured per calendar.</p>,
  },
  {
    author: 'Dmitri Kovac', age: '4 days ago',
    body: <p>We should make sure promotion and expiry share a lock, otherwise this could hit the same race as RES-130.</p>,
  },
];

const history = [
  ['Priya Nair', 'changed the Status', 'In Progress', 'In Review', '2 days ago'],
  ['Priya Nair', 'linked a pull request', '', '#415', '2 days ago'],
  ['Priya Nair', 'changed the Status', 'To Do', 'In Progress', '5 days ago'],
  ['Sam Reid', 'changed the Sprint', 'RES Sprint 13', 'RES Sprint 14', '1 week ago'],
];

/** The RES-128 work item: description, child items and activity beside its details. */
function IssueView() {
  const [activity, setActivity] = useState<'All' | 'Comments' | 'History'>('Comments');
  const done = children.filter((child) => child.status === 'Done').length;
  return (
    <main className="site-jira-main site-jira-issue">
      <div className="site-jira-issue-body">
        <div className="site-jira-crumbs">
          <span>Projects</span>/<span>Reservo</span>/
          <span className="site-jira-crumb-item"><TypeIcon type="epic" />RES-120</span>/
          <a className="site-jira-crumb-item" href={ISSUE_URL}><TypeIcon type="story" />RES-128</a>
        </div>
        <h1>Promote the waitlist when a booking is cancelled</h1>
        <div className="site-jira-issue-actions">
          <button type="button" className="site-jira-btn"><Plus size={16} />Add<ChevronDown size={14} /></button>
          <button type="button" className="site-jira-btn"><Paperclip size={16} />Attach</button>
          <button type="button" className="site-jira-btn"><LinkIcon size={16} />Link work item</button>
        </div>
        <h2>Description</h2>
        <div className="site-jira-prose">
          <p>
            When a confirmed booking is cancelled, offer its slot to the first customer on that slot&apos;s waitlist
            before releasing it to everyone. The promoted customer gets a hold they can confirm within a time limit.
          </p>
          <h3>Acceptance criteria</h3>
          <ul>
            <li>Cancelling a booking with a non-empty waitlist places a hold for the first entry.</li>
            <li>The hold lasts 15 minutes by default and is configurable per calendar.</li>
            <li>If the hold lapses, the next entry is offered the slot; an empty list releases it.</li>
            <li>Promotion and hold expiry never both succeed for the same slot.</li>
          </ul>
          <p>Background in the <a href="https://docs.google.com/document/d/booking-api-spec/edit">Booking API spec</a>.</p>
        </div>
        <div className="site-jira-children">
          <div className="site-jira-children-head">
            <h2>Child work items</h2>
            <span className="site-jira-progress"><span style={{ width: `${(done / children.length) * 100}%` }} /></span>
            <span className="site-jira-muted">{Math.round((done / children.length) * 100)}% Done</span>
          </div>
          <div className="site-jira-child-list">
            {children.map((child) => (
              <div key={child.key} className="site-jira-child">
                <TypeIcon type="subtask" />
                <span className={`site-jira-child-key${child.status === 'Done' ? ' is-done' : ''}`}>{child.key}</span>
                <span className="site-jira-child-summary">{child.summary}</span>
                <PriorityIcon priority={child.priority} />
                <Avatar name={child.assignee} size={24} />
                <Lozenge status={child.status} />
              </div>
            ))}
          </div>
        </div>
        <div className="site-jira-linked">
          <h2>Linked work items</h2>
          <p className="site-jira-muted site-jira-small">relates to</p>
          <div className="site-jira-child">
            <TypeIcon type="bug" />
            <span className="site-jira-child-key">RES-130</span>
            <span className="site-jira-child-summary">Lock the slot row while promoting from the waitlist</span>
            <PriorityIcon priority="highest" />
            <Avatar name="Jun Park" size={24} />
            <Lozenge status="In Progress" />
          </div>
        </div>
        <h2>Activity</h2>
        <div className="site-jira-activity-tabs">
          <span className="site-jira-muted">Show:</span>
          {(['All', 'Comments', 'History'] as const).map((tab) => (
            <button key={tab} type="button" className={tab === activity ? 'is-selected' : undefined} onClick={() => setActivity(tab)}>{tab}</button>
          ))}
        </div>
        {activity !== 'History' && (
          <div className="site-jira-comment is-new">
            <Avatar name="Sam Reid" size={32} />
            <div>
              <span className="site-jira-comment-input">Add a comment...</span>
              <p className="site-jira-muted site-jira-small"><strong>Pro tip:</strong> press <kbd>M</kbd> to comment</p>
            </div>
          </div>
        )}
        {activity !== 'History' && comments.map((comment) => (
          <div key={comment.author + comment.age} className="site-jira-comment">
            <Avatar name={comment.author} size={32} />
            <div>
              <div><strong>{comment.author}</strong> <span className="site-jira-muted">{comment.age}</span></div>
              <div className="site-jira-prose">{comment.body}</div>
              <div className="site-jira-comment-tools"><ThumbsUp size={14} /><span>Edit</span>·<span>Delete</span></div>
            </div>
          </div>
        ))}
        {activity !== 'Comments' && history.map(([who, what, from, to, age]) => (
          <div key={`${what}${to}`} className="site-jira-comment">
            <Avatar name={who!} size={32} />
            <div>
              <div><strong>{who}</strong> {what} <span className="site-jira-muted">{age}</span></div>
              <div className="site-jira-history">
                {from && <><span>{from}</span><span className="site-jira-muted">→</span></>}<span>{to}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <aside className="site-jira-details">
        <div className="site-jira-details-top">
          <button type="button" className="site-jira-status-btn">In Review<ChevronDown size={16} /></button>
          <button type="button" className="site-jira-btn"><Zap size={16} />Actions</button>
          <span className="site-jira-spacer" />
          <button type="button" className="site-jira-btn is-icon" aria-label="Watchers"><Eye size={16} />3</button>
          <button type="button" className="site-jira-btn is-icon" aria-label="Share"><Share2 size={16} /></button>
        </div>
        <section className="site-jira-panel">
          <h3>Details<ChevronUp size={16} /></h3>
          <dl>
            <dt>Assignee</dt>
            <dd className="site-jira-person"><Avatar name="Priya Nair" size={24} />Priya Nair</dd>
            <dt>Reporter</dt>
            <dd className="site-jira-person"><Avatar name="Sam Reid" size={24} />Sam Reid</dd>
            <dt>Development</dt>
            <dd className="site-jira-dev">
              <span><GitBranch size={14} />1 branch</span>
              <span><Code size={14} />4 commits</span>
              <a href={PR_URL}><GitPullRequest size={14} />1 pull request</a>
              <span className="site-jira-lozenge is-progress">Open</span>
            </dd>
            <dt>Labels</dt>
            <dd className="site-jira-labels"><span>backend</span><span>waitlist</span></dd>
            <dt>Sprint</dt>
            <dd><a href={BOARD_URL}>RES Sprint 14</a></dd>
            <dt>Story point estimate</dt>
            <dd><span className="site-jira-points">5</span></dd>
            <dt>Fix versions</dt>
            <dd>2.4.0</dd>
            <dt>Priority</dt>
            <dd className="site-jira-person"><PriorityIcon priority="high" />High</dd>
            <dt>Parent</dt>
            <dd className="site-jira-person"><TypeIcon type="epic" />RES-120 Waitlists</dd>
          </dl>
        </section>
        <section className="site-jira-panel">
          <h3>Development<ChevronUp size={16} /></h3>
          <a className="site-jira-pr" href={PR_URL}>
            <GitPullRequest size={16} />
            <span>
              <strong>Promote the waitlist when a booking is cancelled</strong>
              <small>reservo/reservo #415 · waitlist-promotion</small>
            </span>
            <span className="site-jira-lozenge is-progress">Open</span>
          </a>
        </section>
        <p className="site-jira-muted site-jira-small site-jira-dates">Created December 4, 2026 at 10:12 AM<br />Updated 3 hours ago</p>
      </aside>
    </main>
  );
}

/** Jira Software for the Reservo project: its sprint board and the RES-128 work item. */
export default function Jira({ page }: SiteProps) {
  const isIssue = page.url.pathname === '/browse/RES-128';
  return (
    <div className="site-jira">
      <TopNav />
      <div className="site-jira-body">
        <ProjectSidebar current={isIssue ? 'issue' : 'board'} />
        {isIssue ? <IssueView /> : <Board />}
      </div>
    </div>
  );
}
