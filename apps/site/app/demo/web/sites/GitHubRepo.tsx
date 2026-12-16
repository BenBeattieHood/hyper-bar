import { useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  Code as CodeIcon,
  Ellipsis,
  File,
  Folder,
  GitBranch,
  GitFork,
  History,
  Link as LinkIcon,
  MessageSquare,
  Plus,
  Scale,
  Search,
  Star,
  Tag,
  Timer,
  Workflow,
} from 'lucide-react';
import {
  Label,
  Linkish,
  nameOf,
  repoUrl,
  type Repo,
  type ThreadRow,
  type WorkflowRun,
} from './GitHubData';
import { CheckIcon, RepoTitle, StateIcon, UserAvatar } from './GitHubParts';

/** A repository's front page: its files, README and About panel. */
export function RepoHome({ repo, notice }: { repo: Repo; notice?: string }) {
  return (
    <div className="site-gh-container">
      <RepoTitle repo={repo} />
      <div className="site-gh-repo-layout">
        <main className="site-gh-repo-main">
          {notice && <BlankSlate title={notice} />}
          <div className="site-gh-branch-bar">
            <button type="button" className="site-gh-btn"><GitBranch size={16} /><strong>main</strong><ChevronDown size={14} /></button>
            <span className="site-gh-muted-link"><GitBranch size={16} /><strong>{repo.branches}</strong> Branches</span>
            <span className="site-gh-muted-link"><Tag size={16} /><strong>{repo.tags}</strong> Tags</span>
            <span className="site-gh-header-spacer" />
            <span className="site-gh-goto"><Search size={16} />Go to file<kbd>t</kbd></span>
            <button type="button" className="site-gh-btn is-icon" aria-label="Add file"><Plus size={16} /></button>
            <button type="button" className="site-gh-btn is-primary"><CodeIcon size={16} />Code<ChevronDown size={14} /></button>
          </div>
          <div className="site-gh-box">
            <div className="site-gh-box-header site-gh-commit-bar">
              <UserAvatar login={repo.lastCommit.author} />
              <strong>{repo.lastCommit.author}</strong>
              <span className="site-gh-commit-message">{repo.lastCommit.message}</span>
              <span className="site-gh-header-spacer" />
              <span className="site-gh-muted"><code className="site-gh-sha">{repo.lastCommit.sha}</code> · {repo.lastCommit.age}</span>
              <span className="site-gh-muted-link"><History size={16} /><strong>{repo.lastCommit.count}</strong> Commits</span>
            </div>
            <table className="site-gh-files">
              <tbody>
                {repo.files.map((file) => (
                  <tr key={file.name}>
                    <td className="site-gh-file-name">
                      {file.dir
                        ? <Folder className="site-gh-folder" size={16} fill="currentColor" strokeWidth={1} />
                        : <File className="site-gh-file" size={16} />}
                      <span>{file.name}</span>
                    </td>
                    <td className="site-gh-file-message">{file.message}</td>
                    <td className="site-gh-file-age">{file.age}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="site-gh-box site-gh-readme">
            <div className="site-gh-readme-tabs">
              <span className="is-selected"><BookOpen size={16} />README</span>
              <span><Scale size={16} />{repo.license}</span>
            </div>
            <article className="site-gh-markdown">{repo.readme()}</article>
          </div>
        </main>
        <aside className="site-gh-repo-side">
          <section>
            <h2>About</h2>
            <p className="site-gh-about">{repo.description}</p>
            {repo.website && <p className="site-gh-website"><LinkIcon size={16} /><span>{repo.website}</span></p>}
            {repo.topics.length > 0 && (
              <p className="site-gh-topics">{repo.topics.map((topic) => <span key={topic}>{topic}</span>)}</p>
            )}
            <ul className="site-gh-about-meta">
              <li><BookOpen size={16} />Readme</li>
              <li><Scale size={16} />{repo.license}</li>
              <li><Star size={16} /><strong>{repo.stars}</strong> stars</li>
              <li><GitFork size={16} /><strong>{repo.forks}</strong> forks</li>
            </ul>
          </section>
          {repo.release && (
            <section>
              <h2>Releases <span className="site-gh-counter">{repo.release.count}</span></h2>
              <div className="site-gh-release">
                <Tag size={16} className="site-gh-release-icon" />
                <div>
                  <strong>{repo.release.tag}</strong> <span className="site-gh-latest">Latest</span>
                  <div className="site-gh-muted">{repo.release.age}</div>
                </div>
              </div>
            </section>
          )}
          <section>
            <h2>Contributors <span className="site-gh-counter">{repo.contributors.length}</span></h2>
            <p className="site-gh-contributors">
              {repo.contributors.map((login) => <span key={login} title={nameOf(login)}><UserAvatar login={login} size={32} /></span>)}
            </p>
          </section>
          <section>
            <h2>Languages</h2>
            <div className="site-gh-lang-bar">
              {repo.languages.map((language) => (
                <span key={language.name} style={{ width: `${language.share}%`, background: language.color }} />
              ))}
            </div>
            <ul className="site-gh-langs">
              {repo.languages.map((language) => (
                <li key={language.name}>
                  <span className="site-gh-lang-dot" style={{ background: language.color }} />
                  <strong>{language.name}</strong> <span className="site-gh-muted">{language.share}%</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** A blank-slate box for pages of a repository the demo does not draw. */
export function BlankSlate({ title }: { title: string }) {
  return (
    <div className="site-gh-box site-gh-blank">
      <BookOpen size={24} />
      <h2>{title}</h2>
      <p>There is nothing here yet. Check back once the team has added something.</p>
    </div>
  );
}

/** Whether a pull request still awaits merging: open or in draft. */
const pullIsOpen = (row: ThreadRow) => row.state === 'open' || row.state === 'draft';

/** What a list row says under its title: number, who opened it and when. */
function rowMeta(kind: 'pull' | 'issue', row: ThreadRow) {
  if (row.state === 'merged') return <>#{row.number} by {row.author} was merged {row.age}</>;
  if (row.state === 'closed' || row.state === 'completed') return <>#{row.number} by {row.author} was closed {row.age}</>;
  return (
    <>
      #{row.number} opened {row.age} by {row.author}
      {kind === 'pull' && row.review && <> · <span className={row.review === 'Changes requested' ? 'is-danger' : undefined}>{row.review}</span></>}
    </>
  );
}

/** The issues or pull requests of a repository, with an Open and Closed toggle. */
export function ThreadList({ repo, kind }: { repo: Repo; kind: 'pull' | 'issue' }) {
  const [showClosed, setShowClosed] = useState(false);
  const rows = kind === 'pull' ? repo.pulls : repo.issues;
  const isOpen = kind === 'pull' ? pullIsOpen : (row: ThreadRow) => row.state === 'open';
  const open = rows.filter(isOpen);
  const closed = rows.filter((row) => !isOpen(row));
  const shown = showClosed ? closed : open;
  const closedTotal = kind === 'pull' ? repo.closedPulls : repo.closedIssues;
  const segment = kind === 'pull' ? 'pull' : 'issues';
  return (
    <div className="site-gh-container">
      <div className="site-gh-list-bar">
        <span className="site-gh-filter">
          <Search size={16} />
          <span>{kind === 'pull' ? 'is:pr' : 'is:issue'} is:{showClosed ? 'closed' : 'open'}</span>
        </span>
        <span className="site-gh-btn-group">
          <button type="button" className="site-gh-btn"><Tag size={16} />Labels<span className="site-gh-counter">12</span></button>
          <button type="button" className="site-gh-btn">Milestones<span className="site-gh-counter">3</span></button>
        </span>
        <button type="button" className="site-gh-btn is-primary">New {kind === 'pull' ? 'pull request' : 'issue'}</button>
      </div>
      <div className="site-gh-box">
        <div className="site-gh-box-header site-gh-list-header">
          <button type="button" className={`site-gh-list-toggle${showClosed ? '' : ' is-selected'}`} onClick={() => setShowClosed(false)}>
            <StateIcon kind={kind} state="open" />{open.length} Open
          </button>
          <button type="button" className={`site-gh-list-toggle${showClosed ? ' is-selected' : ''}`} onClick={() => setShowClosed(true)}>
            <StateIcon kind={kind} state="completed" />{closedTotal} Closed
          </button>
          <span className="site-gh-header-spacer" />
          <span className="site-gh-list-filters">
            {['Author', 'Labels', 'Projects', 'Milestones', ...(kind === 'pull' ? ['Reviews'] : ['Types']), 'Assignee', 'Sort'].map((filter) => (
              <span key={filter}>{filter}<ChevronDown size={14} /></span>
            ))}
          </span>
        </div>
        {shown.length === 0 && <div className="site-gh-empty-list">No results matched your search.</div>}
        {shown.map((row) => (
          <div key={row.number} className="site-gh-list-row">
            <StateIcon kind={kind} state={row.state} />
            <div className="site-gh-list-main">
              <div className="site-gh-list-title">
                <Linkish href={repoUrl(repo, segment, row.number)} className="site-gh-row-link">{row.title}</Linkish>
                {row.checks && <CheckIcon state={row.checks} size={14} />}
                {row.labels.map((label) => <Label key={label} name={label} />)}
              </div>
              <div className="site-gh-list-meta">{rowMeta(kind, row)}</div>
            </div>
            <div className="site-gh-list-side">
              <span className="site-gh-list-assignees">
                {row.assignees?.map((login) => <UserAvatar key={login} login={login} />)}
              </span>
              <span className="site-gh-list-comments">
                {row.comments > 0 && <><MessageSquare size={16} />{row.comments}</>}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="site-gh-protip">
        <strong>ProTip!</strong> Add <code>no:assignee</code> to see everything that is not assigned.
      </p>
    </div>
  );
}

/** A run's trigger, linking the pull request it ran for when the demo draws it. */
function RunTrigger({ repo, run }: { repo: Repo; run: WorkflowRun }) {
  const match = /^(.*?)(Pull request #(\d+))(.*)$/.exec(run.trigger);
  const prefix = <><strong>{run.workflow} #{run.number}</strong>: </>;
  if (!match) return <>{prefix}{run.trigger}</>;
  return <>{prefix}{match[1]}<Linkish href={repoUrl(repo, 'pull', match[3]!)}>{match[2]}</Linkish>{match[4]}</>;
}

/** The repository's workflow runs, newest first, with a list of its workflows. */
export function ActionsPage({ repo }: { repo: Repo }) {
  const [workflow, setWorkflow] = useState<string>();
  const runs = repo.runs.filter((run) => !workflow || run.workflow === workflow);
  return (
    <div className="site-gh-container site-gh-actions">
      <aside className="site-gh-actions-side">
        <div className="site-gh-actions-side-head">
          <h2>Actions</h2>
          <button type="button" className="site-gh-btn is-small">New workflow</button>
        </div>
        <nav aria-label="Workflows">
          <button type="button" className={workflow ? undefined : 'is-selected'} onClick={() => setWorkflow(undefined)}>All workflows</button>
          {repo.workflows.map((name) => (
            <button key={name} type="button" className={workflow === name ? 'is-selected' : undefined} onClick={() => setWorkflow(name)}>
              <Workflow size={14} />{name}
            </button>
          ))}
        </nav>
        <h3>Management</h3>
        <nav aria-label="Management">
          <span>Caches</span>
          <span>Deployments</span>
          <span>Runners</span>
        </nav>
      </aside>
      <main className="site-gh-actions-main">
        <h2>{workflow ?? 'All workflows'}</h2>
        <p className="site-gh-muted">Showing runs from {workflow ? `the ${workflow} workflow` : 'all workflows'}</p>
        <span className="site-gh-filter is-wide"><Search size={16} /><span>Filter workflow runs</span></span>
        <div className="site-gh-box">
          <div className="site-gh-box-header site-gh-list-header">
            <strong>{workflow ? runs.length : 284} workflow runs</strong>
            <span className="site-gh-header-spacer" />
            <span className="site-gh-list-filters">
              {['Event', 'Status', 'Branch', 'Actor'].map((filter) => <span key={filter}>{filter}<ChevronDown size={14} /></span>)}
            </span>
          </div>
          {runs.map((run) => (
            <div key={`${run.workflow}${run.number}`} className="site-gh-run">
              <CheckIcon state={run.state} />
              <div className="site-gh-run-main">
                <strong className="site-gh-run-title">{run.title}</strong>
                <div className="site-gh-list-meta"><RunTrigger repo={repo} run={run} /></div>
              </div>
              <span className="site-gh-branch">{run.branch}</span>
              <div className="site-gh-run-times">
                <span><Calendar size={14} />{run.age}</span>
                <span><Timer size={14} />{run.duration}</span>
              </div>
              <button type="button" className="site-gh-icon-button" aria-label="Run actions"><Ellipsis size={16} /></button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
