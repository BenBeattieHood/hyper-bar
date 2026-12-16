import { BookMarked, ChevronDown, CircleDot, GitMerge, GitPullRequest, ListFilter, MessageSquare, Star, Tag } from 'lucide-react';
import type { ReactNode } from 'react';
import { GITHUB, Label, Linkish, repoUrl, topRepos } from './GitHubData';
import { UserAvatar } from './GitHubParts';

interface FeedItem {
  actor: string;
  action: string;
  age: string;
  repo: string;
  icon: ReactNode;
  title: string;
  href: string;
  number?: number;
  body: string;
  labels?: string[];
  comments?: number;
}

const feed: FeedItem[] = [
  {
    actor: 'priya-nair', action: 'opened a pull request', age: '2 days ago', repo: 'reservo/reservo',
    icon: <GitPullRequest className="site-gh-state-icon is-open" size={16} />,
    title: 'Promote the waitlist when a booking is cancelled', number: 415, href: `${GITHUB}/reservo/reservo/pull/415`,
    body: 'When a confirmed booking is cancelled, its slot now goes to the first person on the waitlist instead of straight back into general availability.',
    labels: ['feature', 'waitlist'], comments: 6,
  },
  {
    actor: 'amara-okafor', action: 'opened a pull request', age: '4 days ago', repo: 'mathsquest/web',
    icon: <GitPullRequest className="site-gh-state-icon is-open" size={16} />,
    title: 'Fraction pizza game with a Rive animation', number: 57, href: `${GITHUB}/mathsquest/web/pull/57`,
    body: 'Adds a fractions game: children cut a pizza into equal slices, then tap the slices that make the fraction they are asked for.',
    labels: ['game', 'animation'], comments: 5,
  },
  {
    actor: 'sam-reid', action: 'merged a pull request', age: '3 days ago', repo: 'reservo/reservo',
    icon: <GitMerge className="site-gh-state-icon is-merged" size={16} />,
    title: 'Hold expiry uses the server clock', number: 401, href: `${GITHUB}/reservo/reservo/pull/401`,
    body: 'Hold expiry now reads the time from the store, so two workers can no longer disagree about whether a hold has lapsed.',
    labels: ['bug', 'holds'], comments: 2,
  },
  {
    actor: 'lena-fischer', action: 'opened an issue', age: '6 days ago', repo: 'reservo/reservo',
    icon: <CircleDot className="site-gh-state-icon is-open" size={16} />,
    title: 'Double booking when two holds expire at once', number: 398, href: `${GITHUB}/reservo/reservo/issues/398`,
    body: 'When two holds on the same slot lapse within the same second, both waitlisted customers can be offered the slot and it ends up double booked.',
    labels: ['bug', 'holds', 'priority: high'], comments: 4,
  },
  {
    actor: 'tomas-alvarez', action: 'opened a pull request', age: '5 days ago', repo: 'reservo/reservo',
    icon: <GitPullRequest className="site-gh-state-icon is-open" size={16} />,
    title: 'Add timezone-aware slot generation', number: 412, href: `${GITHUB}/reservo/reservo/pull/412`,
    body: "Slots are now generated in the resource's own time zone instead of the server's.",
    labels: ['feature', 'timezones'], comments: 9,
  },
  {
    actor: 'sam-reid', action: 'published a release', age: '9 days ago', repo: 'reservo/reservo',
    icon: <Tag className="site-gh-state-icon is-open" size={16} />,
    title: 'v2.3.0', href: `${GITHUB}/reservo/reservo`,
    body: 'Adds store.now(), exports booking types from the package root and fixes cancelling a booking whose hold already lapsed.',
  },
];

const changes = [
  ['3 days ago', 'Saved filters now sync across issue and pull request lists'],
  ['last week', 'Review comments can suggest changes across several lines'],
  ['last week', 'Workflow run logs load faster for long jobs'],
  ['2 weeks ago', 'Repository topics show on more search results'],
];

/** The signed-in home page: top repositories, an activity feed and recent changes. */
export function Dashboard() {
  return (
    <div className="site-gh-dashboard">
      <aside className="site-gh-dash-left">
        <div className="site-gh-dash-left-head">
          <h2>Top repositories</h2>
          <button type="button" className="site-gh-btn is-small is-primary"><BookMarked size={14} />New</button>
        </div>
        <span className="site-gh-filter is-wide is-small"><span>Find a repository...</span></span>
        <ul className="site-gh-dash-repos">
          {topRepos.map((repo) => (
            <li key={`${repo.owner}/${repo.name}`}>
              <span className="site-gh-repo-avatar is-small" aria-hidden="true">{repo.owner[0]!.toUpperCase()}</span>
              <Linkish href={repoUrl(repo)}>{repo.owner}/{repo.name}</Linkish>
            </li>
          ))}
          <li><span className="site-gh-repo-avatar is-small" aria-hidden="true">S</span><span className="site-gh-plain-repo">sam-reid/dotfiles</span></li>
          <li><span className="site-gh-repo-avatar is-small" aria-hidden="true">R</span><span className="site-gh-plain-repo">reservo/examples</span></li>
        </ul>
        <span className="site-gh-muted-link is-small">Show more</span>
        <h2 className="site-gh-dash-subhead">Recent activity</h2>
        <ul className="site-gh-dash-recent">
          <li><GitPullRequest size={14} className="site-gh-state-icon is-open" /><Linkish href={`${GITHUB}/reservo/reservo/pull/415`}>Promote the waitlist when a booking is cancelled</Linkish></li>
          <li><CircleDot size={14} className="site-gh-state-icon is-open" /><Linkish href={`${GITHUB}/reservo/reservo/issues/398`}>Double booking when two holds expire at once</Linkish></li>
        </ul>
      </aside>
      <main className="site-gh-dash-feed">
        <div className="site-gh-dash-feed-head">
          <h2>Home</h2>
          <button type="button" className="site-gh-btn is-small"><ListFilter size={14} />Filter<ChevronDown size={14} /></button>
        </div>
        {feed.map((item) => (
          <article key={`${item.repo}${item.title}`} className="site-gh-feed-item">
            <div className="site-gh-feed-actor">
              <UserAvatar login={item.actor} size={32} />
              <span><strong>{item.actor}</strong> {item.action} <span className="site-gh-muted">· {item.age}</span></span>
            </div>
            <div className="site-gh-box site-gh-feed-card">
              <div className="site-gh-feed-repo">{item.repo}</div>
              <div className="site-gh-feed-title">
                {item.icon}
                <Linkish href={item.href}>{item.title}</Linkish>
                {item.number && <span className="site-gh-muted">#{item.number}</span>}
              </div>
              <p>{item.body}</p>
              {(item.labels || item.comments) && (
                <div className="site-gh-feed-foot">
                  {item.labels?.map((label) => <Label key={label} name={label} />)}
                  <span className="site-gh-header-spacer" />
                  {item.comments !== undefined && <span className="site-gh-muted"><MessageSquare size={14} /> {item.comments}</span>}
                </div>
              )}
            </div>
          </article>
        ))}
        <article className="site-gh-feed-item">
          <div className="site-gh-feed-actor">
            <UserAvatar login="wei-chen" size={32} />
            <span><strong>wei-chen</strong> starred a repository <span className="site-gh-muted">· last week</span></span>
          </div>
          <div className="site-gh-box site-gh-feed-card">
            <div className="site-gh-feed-title"><span className="site-gh-repo-avatar is-small" aria-hidden="true">M</span><Linkish href={`${GITHUB}/mathsquest/web`}>mathsquest/web</Linkish></div>
            <p>Maths games for kids, built with React and animated with Rive.</p>
            <div className="site-gh-feed-foot">
              <span className="site-gh-lang-dot" style={{ background: '#3178c6' }} /> TypeScript
              <span className="site-gh-muted"><Star size={14} /> 312</span>
              <span className="site-gh-header-spacer" />
              <button type="button" className="site-gh-btn is-small"><Star size={14} />Star</button>
            </div>
          </div>
        </article>
      </main>
      <aside className="site-gh-dash-right">
        <div className="site-gh-box site-gh-changes">
          <h2>Latest changes</h2>
          <ul>
            {changes.map(([age, text]) => (
              <li key={text}><span className="site-gh-muted">{age}</span><span>{text}</span></li>
            ))}
          </ul>
          <span className="site-gh-muted-link is-small">View changelog</span>
        </div>
      </aside>
    </div>
  );
}
