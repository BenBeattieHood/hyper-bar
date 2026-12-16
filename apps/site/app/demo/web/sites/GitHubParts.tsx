import {
  BookOpen,
  ChartLine,
  ChevronDown,
  CircleCheck,
  CircleDot,
  CirclePlay,
  CircleX,
  Code as CodeIcon,
  Eye,
  GitFork,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Inbox,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Star,
  Table2,
} from 'lucide-react';
import { Avatar } from '../shared';
import { GITHUB, Linkish, nameOf, repoUrl, VIEWER, type CheckState, type Repo, type ThreadState } from './GitHubData';

export type RepoTab = 'code' | 'issues' | 'pulls' | 'actions' | 'projects' | 'wiki' | 'security' | 'insights' | 'settings';

/** A person's round avatar on the demo's GitHub, by login. */
export function UserAvatar({ login, size = 20 }: { login: string; size?: number }) {
  return <Avatar name={nameOf(login)} size={size} />;
}

/** The icon a pull request or issue shows for its state, in its state's colour. */
export function StateIcon({ kind, state, size = 16 }: { kind: 'pull' | 'issue'; state: ThreadState; size?: number }) {
  const className = `site-gh-state-icon is-${state}`;
  if (kind === 'issue') {
    return state === 'open'
      ? <CircleDot className={className} size={size} strokeWidth={2} />
      : <CircleCheck className={className} size={size} strokeWidth={2} />;
  }
  const Icon = { closed: GitPullRequestClosed, completed: GitMerge, draft: GitPullRequestDraft, merged: GitMerge, open: GitPullRequest }[state];
  return <Icon className={className} size={size} strokeWidth={2} />;
}

/** The pill beside a pull request or issue title that names its state. */
export function StateBadge({ kind, state }: { kind: 'pull' | 'issue'; state: ThreadState }) {
  const word = { closed: 'Closed', completed: 'Closed', draft: 'Draft', merged: 'Merged', open: 'Open' }[state];
  return (
    <span className={`site-gh-state-badge is-${state}`}>
      <StateIcon kind={kind} state={state} size={16} />
      {word}
    </span>
  );
}

/** A tick, cross or pulsing dot for a check or workflow run. */
export function CheckIcon({ state, size = 16 }: { state: CheckState | 'queued'; size?: number }) {
  if (state === 'success') return <CircleCheck className="site-gh-check is-success" size={size} strokeWidth={2.25} aria-label="Success" />;
  if (state === 'failure') return <CircleX className="site-gh-check is-failure" size={size} strokeWidth={2.25} aria-label="Failure" />;
  return <span className={`site-gh-check-dot is-${state}`} style={{ width: size, height: size }} aria-label={state === 'queued' ? 'Queued' : 'In progress'} />;
}

/** GitHub's global bar: menu, wordmark, where you are, search and your account. */
export function GitHubHeader({ repo, tab }: { repo?: Repo; tab?: RepoTab }) {
  return (
    <header className="site-gh-header">
      <div className="site-gh-header-top">
        <button type="button" className="site-gh-icon-button" aria-label="Open global navigation menu"><Menu size={16} /></button>
        <a className="site-gh-wordmark" href={`${GITHUB}/`}>GitHub</a>
        {repo ? (
          <nav className="site-gh-crumbs" aria-label="Breadcrumbs">
            <span>{repo.owner}</span>
            <span className="site-gh-crumb-slash">/</span>
            <Linkish href={repoUrl(repo)} className="is-repo">{repo.name}</Linkish>
          </nav>
        ) : (
          <span className="site-gh-crumbs"><strong>Dashboard</strong></span>
        )}
        <span className="site-gh-header-spacer" />
        <span className="site-gh-search">
          <Search size={16} />
          <span>Type <kbd>/</kbd> to search</span>
        </span>
        <span className="site-gh-header-divider" />
        <button type="button" className="site-gh-icon-button is-wide" aria-label="Create something new"><Plus size={16} /><ChevronDown size={12} /></button>
        <button type="button" className="site-gh-icon-button" aria-label="Your issues"><CircleDot size={16} /></button>
        <button type="button" className="site-gh-icon-button" aria-label="Your pull requests"><GitPullRequest size={16} /></button>
        <button type="button" className="site-gh-icon-button has-dot" aria-label="You have unread notifications"><Inbox size={16} /></button>
        <span className="site-gh-header-avatar"><UserAvatar login={VIEWER} size={32} /></span>
      </div>
      {repo && tab && <RepoTabs repo={repo} tab={tab} />}
    </header>
  );
}

/** The repository's underline tabs, from Code to Settings. */
function RepoTabs({ repo, tab }: { repo: Repo; tab: RepoTab }) {
  const openPulls = repo.pulls.filter((pull) => pull.state === 'open' || pull.state === 'draft').length;
  const openIssues = repo.issues.filter((issue) => issue.state === 'open').length;
  const tabs: [RepoTab, string, typeof CodeIcon, string, number?][] = [
    ['code', 'Code', CodeIcon, repoUrl(repo)],
    ['issues', 'Issues', CircleDot, repoUrl(repo, 'issues'), openIssues],
    ['pulls', 'Pull requests', GitPullRequest, repoUrl(repo, 'pulls'), openPulls],
    ['actions', 'Actions', CirclePlay, repoUrl(repo, 'actions')],
    ['projects', 'Projects', Table2, repoUrl(repo, 'projects'), 1],
    ['wiki', 'Wiki', BookOpen, repoUrl(repo, 'wiki')],
    ['security', 'Security', Shield, repoUrl(repo, 'security')],
    ['insights', 'Insights', ChartLine, repoUrl(repo, 'pulse')],
    ['settings', 'Settings', Settings, repoUrl(repo, 'settings')],
  ];
  return (
    <nav className="site-gh-repo-tabs" aria-label="Repository">
      {tabs.map(([id, label, Icon, href, count]) => (
        <Linkish key={id} href={href} className={`site-gh-repo-tab${id === tab ? ' is-selected' : ''}`}>
          <Icon size={16} />
          <span>{label}</span>
          {count !== undefined && count > 0 && <span className="site-gh-counter">{count}</span>}
        </Linkish>
      ))}
    </nav>
  );
}

/** The repository's name line with its Watch, Fork and Star buttons. */
export function RepoTitle({ repo }: { repo: Repo }) {
  return (
    <div className="site-gh-repo-title">
      <span className="site-gh-repo-avatar" aria-hidden="true">{repo.owner[0]!.toUpperCase()}</span>
      <strong><Linkish href={repoUrl(repo)}>{repo.name}</Linkish></strong>
      <span className="site-gh-pill">Public</span>
      <span className="site-gh-header-spacer" />
      <span className="site-gh-repo-actions">
        <button type="button" className="site-gh-btn"><Eye size={16} />Watch<span className="site-gh-counter">{repo.watchers}</span><ChevronDown size={14} /></button>
        <button type="button" className="site-gh-btn"><GitFork size={16} />Fork<span className="site-gh-counter">{repo.forks}</span><ChevronDown size={14} /></button>
        <button type="button" className="site-gh-btn"><Star size={16} />Star<span className="site-gh-counter">{repo.stars}</span><ChevronDown size={14} /></button>
      </span>
    </div>
  );
}
