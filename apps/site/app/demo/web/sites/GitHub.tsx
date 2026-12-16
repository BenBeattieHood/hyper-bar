import type { SiteProps } from '../types';
import { repoFor } from './GitHubData';
import { Dashboard } from './GitHubDashboard';
import { GitHubHeader, type RepoTab } from './GitHubParts';
import { ActionsPage, RepoHome, ThreadList } from './GitHubRepo';
import { inventConversation, ThreadPage } from './GitHubThread';
import { conversationFor } from './GitHubThreads';
import './GitHub.css';

const tabsBySegment: Record<string, RepoTab> = {
  actions: 'actions',
  graphs: 'insights',
  issues: 'issues',
  projects: 'projects',
  pull: 'pulls',
  pulls: 'pulls',
  pulse: 'insights',
  security: 'security',
  settings: 'settings',
  wiki: 'wiki',
};

/** GitHub, signed in: the dashboard, repository pages, pull requests, issues and workflow runs. */
export default function GitHub({ page }: SiteProps) {
  const segments = page.url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const [owner, name, section, id] = segments;
  if (!owner || !name) {
    return (
      <div className="site-gh">
        <GitHubHeader />
        <Dashboard />
      </div>
    );
  }
  const repo = repoFor(owner, name);
  const tab = (section && tabsBySegment[section]) || 'code';
  const number = Number(id);
  let body;
  if ((section === 'pull' || section === 'issues') && Number.isInteger(number) && number > 0) {
    const kind = section === 'pull' ? 'pull' : 'issue';
    const conversation = conversationFor(`${owner}/${name}/${section}/${number}`) ?? inventConversation(repo, kind, number, page.title);
    body = <ThreadPage key={page.url.href} repo={repo} conversation={conversation} />;
  } else if (section === 'pulls' && !id) {
    body = <ThreadList repo={repo} kind="pull" />;
  } else if (section === 'issues' && !id) {
    body = <ThreadList repo={repo} kind="issue" />;
  } else if (section === 'actions') {
    body = <ActionsPage repo={repo} />;
  } else if (section) {
    const rest = segments.slice(2).join(' / ');
    const notice = page.title !== `${owner}/${name}` ? page.title : rest.charAt(0).toUpperCase() + rest.slice(1);
    body = <RepoHome repo={repo} notice={notice} />;
  } else {
    body = <RepoHome repo={repo} />;
  }
  return (
    <div className="site-gh">
      <GitHubHeader repo={repo} tab={tab} />
      {body}
    </div>
  );
}
