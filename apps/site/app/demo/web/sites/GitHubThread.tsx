import { useState, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  CircleDot,
  Copy,
  Ellipsis,
  Eye,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  ListChecks,
  MessageSquare,
  Smile,
  Tag,
  UserRound,
} from 'lucide-react';
import { Label, Linkish, nameOf, repoUrl, VIEWER, type Repo, type ThreadRow } from './GitHubData';
import { CheckIcon, StateBadge, UserAvatar } from './GitHubParts';
import type { ChangedFile, Commit, Conversation, TimelineItem } from './GitHubThreads';

type PullTab = 'conversation' | 'commits' | 'checks' | 'files';

/** A conversation for a pull request or issue the demo has not written, from its list row when there is one. */
export function inventConversation(repo: Repo, kind: 'pull' | 'issue', number: number, title: string): Conversation {
  const row: ThreadRow | undefined = (kind === 'pull' ? repo.pulls : repo.issues).find((item) => item.number === number);
  return {
    kind,
    number,
    title: row?.title ?? title,
    state: row?.state ?? 'open',
    author: row?.author ?? repo.owner,
    age: row?.age ?? 'last week',
    base: 'main',
    head: `patch-${number}`,
    timeline: [{ type: 'comment', author: row?.author ?? repo.owner, age: row?.age ?? 'last week', body: <p className="site-gh-muted"><em>No description provided.</em></p> }],
    assignees: row?.assignees ?? [],
    labels: row?.labels ?? [],
    development: [],
    checks: row?.checks ? [{ name: 'CI / test', detail: row.checks === 'success' ? 'Successful in 1m 40s' : row.checks === 'failure' ? 'Failing after 1m 12s' : 'In progress', state: row.checks }] : [],
    files: [],
  };
}

/** A diff as a table of numbered old and new lines. */
function Diff({ file, tail }: { file: ChangedFile; tail?: number }) {
  let before = 0;
  let after = 0;
  const rows = file.lines.map(([kind, text]) => {
    if (kind === '@') {
      const match = /-(\d+)(?:,\d+)? \+(\d+)/.exec(text);
      before = Number(match?.[1] ?? 1) - 1;
      after = Number(match?.[2] ?? 1) - 1;
      return { kind, text, before: '', after: '' };
    }
    if (kind !== '+') before += 1;
    if (kind !== '-') after += 1;
    return { kind, text, before: kind === '+' ? '' : String(before), after: kind === '-' ? '' : String(after) };
  });
  const shown = tail ? rows.slice(-tail) : rows;
  return (
    <table className="site-gh-diff">
      <tbody>
        {shown.map((row, index) => (
          <tr key={index} className={`is-${{ ' ': 'context', '+': 'add', '-': 'remove', '@': 'hunk' }[row.kind]}`}>
            <td className="site-gh-diff-num">{row.before}</td>
            <td className="site-gh-diff-num">{row.after}</td>
            <td className="site-gh-diff-code"><span className="site-gh-diff-sign">{row.kind === '@' || row.kind === ' ' ? ' ' : row.kind}</span>{row.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** How many lines a file's diff adds and removes. */
const diffStat = (files: ChangedFile[]) => ({
  added: files.flatMap((file) => file.lines).filter(([kind]) => kind === '+').length,
  removed: files.flatMap((file) => file.lines).filter(([kind]) => kind === '-').length,
});

/** A comment box with its author's avatar to the left. */
function CommentBox({ author, age, role, isAuthor, reactions, children }: {
  author: string; age: string; role?: string; isAuthor?: boolean; reactions?: [string, number][]; children: ReactNode;
}) {
  return (
    <div className="site-gh-comment">
      <span className="site-gh-comment-avatar"><UserAvatar login={author} size={40} /></span>
      <div className={`site-gh-comment-box${isAuthor ? ' is-author' : ''}`}>
        <div className="site-gh-comment-head">
          <span><strong>{author}</strong> <span className="site-gh-muted">commented {age}</span></span>
          <span className="site-gh-comment-tools">
            {isAuthor && <span className="site-gh-role">Author</span>}
            {role && <span className="site-gh-role">{role}</span>}
            <Ellipsis size={16} />
          </span>
        </div>
        <div className="site-gh-markdown site-gh-comment-body">{children}</div>
        <div className="site-gh-reactions">
          <button type="button" className="site-gh-reaction is-add" aria-label="Add reaction"><Smile size={16} /></button>
          {reactions?.map(([emoji, count]) => (
            <button key={emoji} type="button" className="site-gh-reaction">{emoji} <span>{count}</span></button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A small timeline row: a badge icon, an actor and what they did. */
function TimelineEvent({ badge, badgeClass, author, age, children }: {
  badge: ReactNode; badgeClass?: string; author: string; age: string; children: ReactNode;
}) {
  return (
    <div className="site-gh-event">
      <span className={`site-gh-event-badge${badgeClass ? ` ${badgeClass}` : ''}`}>{badge}</span>
      <span className="site-gh-event-text">
        <UserAvatar login={author} size={20} /> <strong>{author}</strong> {children} <span className="site-gh-muted">{age}</span>
      </span>
    </div>
  );
}

/** The commits a push added, one per row. */
function CommitList({ commits }: { commits: Commit[] }) {
  return (
    <ul className="site-gh-commit-list">
      {commits.map((commit) => (
        <li key={commit.sha}>
          <GitCommitHorizontal size={16} className="site-gh-muted" />
          <UserAvatar login={commit.author} size={16} />
          <span className="site-gh-commit-text">{commit.message}</span>
          <CheckIcon state={commit.checks} size={14} />
          <code className="site-gh-sha">{commit.sha}</code>
        </li>
      ))}
    </ul>
  );
}

const verdicts = {
  approved: { badge: <Check size={16} />, className: 'is-success', text: 'approved these changes' },
  changes: { badge: <FileDiff size={16} />, className: 'is-danger', text: 'requested changes' },
  commented: { badge: <Eye size={16} />, className: undefined, text: 'reviewed' },
} as const;

/** One entry of a conversation's timeline. */
function TimelineEntry({ item, opener }: { item: TimelineItem; opener: string }) {
  switch (item.type) {
    case 'comment':
      return <CommentBox author={item.author} age={item.age} role={item.role} isAuthor={item.author === opener} reactions={item.reactions}>{item.body}</CommentBox>;
    case 'commits':
      return (
        <div className="site-gh-event-block">
          <TimelineEvent badge={<GitCommitHorizontal size={16} />} author={item.author} age={item.age}>
            added {item.commits.length} commit{item.commits.length === 1 ? '' : 's'}
          </TimelineEvent>
          <CommitList commits={item.commits} />
        </div>
      );
    case 'review': {
      const verdict = verdicts[item.verdict];
      return (
        <div className="site-gh-event-block">
          <TimelineEvent badge={verdict.badge} badgeClass={verdict.className} author={item.author} age={item.age}>{verdict.text}</TimelineEvent>
          {(item.body || item.thread) && (
            <div className="site-gh-review-body">
              {item.body && <div className="site-gh-markdown">{item.body}</div>}
              {item.thread && (
                <div className="site-gh-review-thread">
                  <div className="site-gh-review-file">{item.thread.file.path}</div>
                  <Diff file={item.thread.file} tail={4} />
                  {item.thread.replies.map((reply, index) => (
                    <div key={index} className="site-gh-review-reply">
                      <UserAvatar login={reply.author} size={24} />
                      <div>
                        <div><strong>{reply.author}</strong> <span className="site-gh-muted">{reply.age}</span></div>
                        <div className="site-gh-markdown">{reply.body}</div>
                      </div>
                    </div>
                  ))}
                  <div className="site-gh-review-reply-input"><UserAvatar login={VIEWER} size={24} /><span>Reply...</span></div>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }
    case 'event': {
      const badges = {
        branch: <GitBranch size={16} />,
        eye: <Eye size={16} />,
        label: <Tag size={16} />,
        merged: <GitMerge size={16} />,
        person: <UserRound size={16} />,
        ref: <GitPullRequest size={16} />,
      };
      return (
        <TimelineEvent badge={badges[item.icon]} badgeClass={item.icon === 'merged' ? 'is-merged' : undefined} author={item.author} age={item.age}>
          {item.text}
        </TimelineEvent>
      );
    }
  }
}

/** The box at the foot of an open pull request that says whether it can merge. */
function MergeBox({ conversation }: { conversation: Conversation }) {
  const [showChecks, setShowChecks] = useState(false);
  if (conversation.state === 'merged') {
    return (
      <div className="site-gh-merge">
        <span className="site-gh-merge-icon is-merged"><GitMerge size={20} /></span>
        <div className="site-gh-box site-gh-merge-box">
          <div className="site-gh-merge-row">
            <div>
              <strong>Pull request successfully merged and closed</strong>
              <p className="site-gh-muted">You&apos;re all set - the <span className="site-gh-branch">{conversation.head}</span> branch has been merged and deleted.</p>
            </div>
            <button type="button" className="site-gh-btn">Restore branch</button>
          </div>
        </div>
      </div>
    );
  }
  const checks = conversation.checks ?? [];
  const failing = checks.filter((check) => check.state === 'failure').length;
  const reviewVerdicts = conversation.reviewers?.map((reviewer) => reviewer.verdict) ?? [];
  const review = reviewVerdicts.includes('changes')
    ? { state: 'failure' as const, title: 'Changes requested', detail: '1 review requesting changes by reviewers with write access.' }
    : reviewVerdicts.includes('approved')
      ? { state: 'success' as const, title: 'Changes approved', detail: `${reviewVerdicts.filter((verdict) => verdict === 'approved').length} approving review by reviewers with write access.` }
      : { state: 'pending' as const, title: 'Review required', detail: 'At least 1 approving review is required by reviewers with write access.' };
  const ready = review.state === 'success' && failing === 0;
  return (
    <div className="site-gh-merge">
      <span className={`site-gh-merge-icon${ready ? ' is-ready' : ''}`}><GitMerge size={20} /></span>
      <div className="site-gh-box site-gh-merge-box">
        <div className="site-gh-merge-row">
          <CheckIcon state={review.state} size={20} />
          <div>
            <strong>{review.title}</strong>
            <p className="site-gh-muted">{review.detail}</p>
          </div>
        </div>
        <div className="site-gh-merge-row">
          <CheckIcon state={failing ? 'failure' : 'success'} size={20} />
          <div>
            <strong>{failing ? 'Some checks were not successful' : 'All checks have passed'}</strong>
            <p className="site-gh-muted">{failing ? `${failing} failing, ` : ''}{checks.length - failing} successful checks</p>
          </div>
          <button type="button" className="site-gh-link-button" onClick={() => setShowChecks(!showChecks)}>
            {showChecks ? 'Hide all checks' : 'Show all checks'}
          </button>
        </div>
        {showChecks && (
          <ul className="site-gh-merge-checks">
            {checks.map((check) => (
              <li key={check.name}>
                <CheckIcon state={check.state} size={14} />
                <strong>{check.name}</strong>
                <span className="site-gh-muted">{check.detail}</span>
                <span className="site-gh-header-spacer" />
                <span className="site-gh-muted-link">Details</span>
              </li>
            ))}
          </ul>
        )}
        <div className="site-gh-merge-row">
          <CheckIcon state="success" size={20} />
          <div>
            <strong>This branch has no conflicts with the base branch</strong>
            <p className="site-gh-muted">Merging can be performed automatically.</p>
          </div>
        </div>
        <div className="site-gh-merge-row is-action">
          <span className="site-gh-btn-group">
            <button type="button" className={`site-gh-btn${ready ? ' is-primary' : ''}`}>Merge pull request</button>
            <button type="button" className={`site-gh-btn is-icon${ready ? ' is-primary' : ''}`} aria-label="Select merge method"><ChevronDown size={16} /></button>
          </span>
          <span className="site-gh-muted">You can also merge this with the command line.</span>
        </div>
      </div>
    </div>
  );
}

/** The "Add a comment" box at the foot of a conversation, which posts locally. */
function Composer({ kind, onComment }: { kind: 'pull' | 'issue'; onComment: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="site-gh-comment">
      <span className="site-gh-comment-avatar"><UserAvatar login={VIEWER} size={40} /></span>
      <div className="site-gh-comment-box site-gh-composer">
        <div className="site-gh-composer-tabs"><span className="is-selected">Write</span><span>Preview</span></div>
        <textarea
          aria-label="Add a comment"
          placeholder="Use Markdown to format your comment"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="site-gh-composer-foot">
          <span className="site-gh-muted">Markdown is supported</span>
          <span className="site-gh-header-spacer" />
          <button type="button" className="site-gh-btn">Close {kind === 'pull' ? 'pull request' : 'issue'}</button>
          <button
            type="button"
            className="site-gh-btn is-primary"
            disabled={!text.trim()}
            onClick={() => { onComment(text.trim()); setText(''); }}
          >Comment</button>
        </div>
      </div>
    </div>
  );
}

/** The right-hand column of a conversation: reviewers, assignees, labels and links. */
function ThreadSidebar({ conversation }: { conversation: Conversation }) {
  const participants = [...new Set(conversation.timeline.map((item) => item.author))];
  return (
    <aside className="site-gh-thread-side">
      {conversation.kind === 'pull' && (
        <section>
          <h3>Reviewers</h3>
          {conversation.reviewers?.length ? conversation.reviewers.map((reviewer) => (
            <div key={reviewer.login} className="site-gh-side-person">
              <UserAvatar login={reviewer.login} /> <span>{reviewer.login}</span>
              <span className="site-gh-header-spacer" />
              {reviewer.verdict === 'approved' && <Check size={16} className="site-gh-check is-success" aria-label="Approved" />}
              {reviewer.verdict === 'changes' && <FileDiff size={16} className="site-gh-check is-failure" aria-label="Requested changes" />}
              {reviewer.verdict === 'commented' && <MessageSquare size={16} className="site-gh-muted" aria-label="Commented" />}
              {reviewer.verdict === 'pending' && <span className="site-gh-check-dot is-pending" style={{ width: 10, height: 10 }} aria-label="Awaiting review" />}
            </div>
          )) : <p className="site-gh-muted">No reviews</p>}
        </section>
      )}
      <section>
        <h3>Assignees</h3>
        {conversation.assignees.length ? conversation.assignees.map((login) => (
          <div key={login} className="site-gh-side-person"><UserAvatar login={login} /> <span>{login}</span></div>
        )) : <p className="site-gh-muted">No one assigned</p>}
      </section>
      <section>
        <h3>Labels</h3>
        {conversation.labels.length
          ? <p className="site-gh-side-labels">{conversation.labels.map((label) => <Label key={label} name={label} />)}</p>
          : <p className="site-gh-muted">None yet</p>}
      </section>
      <section>
        <h3>Projects</h3>
        {conversation.project
          ? <p className="site-gh-side-project"><ListChecks size={16} />{conversation.project}<span className="site-gh-pill">{conversation.kind === 'pull' ? 'In review' : 'In progress'}</span></p>
          : <p className="site-gh-muted">None yet</p>}
      </section>
      <section>
        <h3>Milestone</h3>
        {conversation.milestone ? (
          <>
            <div className="site-gh-progress"><span style={{ width: '64%' }} /></div>
            <p>{conversation.milestone}</p>
          </>
        ) : <p className="site-gh-muted">No milestone</p>}
      </section>
      <section>
        <h3>Development</h3>
        {conversation.development.length ? conversation.development.map((link) => (
          <div key={link.href} className="site-gh-side-dev">
            {link.kind === 'jira' && <span className="site-gh-jira-mark" aria-hidden="true">J</span>}
            {link.kind === 'pull' && <GitMerge size={16} className="site-gh-state-icon is-merged" />}
            {link.kind === 'issue' && <CircleDot size={16} className="site-gh-state-icon is-open" />}
            <div>
              <Linkish href={link.href}>{link.text}</Linkish>
              <div className="site-gh-muted">{link.detail}</div>
            </div>
          </div>
        )) : <p className="site-gh-muted">{conversation.kind === 'pull' ? 'Successfully merging this pull request may close these issues.' : 'No branches or pull requests'}</p>}
      </section>
      <section>
        <h3>Notifications</h3>
        <button type="button" className="site-gh-btn is-block">Unsubscribe</button>
        <p className="site-gh-muted site-gh-small">You&apos;re receiving notifications because you were mentioned.</p>
      </section>
      <section>
        <h3>{participants.length} participant{participants.length === 1 ? '' : 's'}</h3>
        <p className="site-gh-side-participants">{participants.map((login) => <span key={login} title={nameOf(login)}><UserAvatar login={login} size={26} /></span>)}</p>
      </section>
    </aside>
  );
}

/** A pull request or issue: title, state, tabs and its timeline beside the sidebar. */
export function ThreadPage({ repo, conversation }: { repo: Repo; conversation: Conversation }) {
  const [tab, setTab] = useState<PullTab>('conversation');
  const [posted, setPosted] = useState<string[]>([]);
  const isPull = conversation.kind === 'pull';
  const commits = conversation.timeline.flatMap((item) => (item.type === 'commits' ? item.commits : []));
  const files = conversation.files ?? [];
  const stat = diffStat(files);
  const comments = conversation.timeline.filter((item) => item.type === 'comment' || item.type === 'review').length + posted.length;
  const branches = <><span className="site-gh-branch">{conversation.base}</span> from <span className="site-gh-branch">{conversation.head}</span></>;
  const tabs: [PullTab, string, ReactNode, number][] = [
    ['conversation', 'Conversation', <MessageSquare key="icon" size={16} />, comments],
    ['commits', 'Commits', <GitCommitHorizontal key="icon" size={16} />, commits.length],
    ['checks', 'Checks', <ListChecks key="icon" size={16} />, conversation.checks?.length ?? 0],
    ['files', 'Files changed', <FileDiff key="icon" size={16} />, files.length],
  ];
  return (
    <div className="site-gh-container">
      <div className="site-gh-thread-head">
        <div className="site-gh-thread-title">
          <h1>{conversation.title} <span>#{conversation.number}</span></h1>
          <span className="site-gh-thread-buttons">
            <button type="button" className="site-gh-btn is-small">Edit</button>
            {isPull
              ? <button type="button" className="site-gh-btn is-small is-primary">Code<ChevronDown size={14} /></button>
              : <button type="button" className="site-gh-btn is-small is-primary">New issue</button>}
          </span>
        </div>
        <div className="site-gh-thread-meta">
          <StateBadge kind={conversation.kind} state={conversation.state} />
          <span>
            {isPull && conversation.state === 'merged' && <><strong>{conversation.mergedBy}</strong> merged {commits.length} commits into {branches} {conversation.timeline.at(-1)?.age}</>}
            {isPull && conversation.state !== 'merged' && <><strong>{conversation.author}</strong> wants to merge {commits.length} commit{commits.length === 1 ? '' : 's'} into {branches}<Copy size={14} className="site-gh-copy" /></>}
            {!isPull && <><strong>{conversation.author}</strong> opened this issue {conversation.age} · {comments - 1} comments</>}
          </span>
        </div>
      </div>
      {isPull && (
        <nav className="site-gh-thread-tabs" aria-label="Pull request">
          {tabs.map(([id, label, icon, count]) => (
            <button key={id} type="button" className={id === tab ? 'is-selected' : undefined} onClick={() => setTab(id)}>
              {icon}{label}<span className="site-gh-counter">{count}</span>
            </button>
          ))}
          <span className="site-gh-header-spacer" />
          <span className="site-gh-diffstat">
            <span className="is-add">+{stat.added}</span> <span className="is-remove">-{stat.removed}</span>
            <span className="site-gh-diffstat-boxes" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((index) => {
                const total = stat.added + stat.removed || 1;
                const green = Math.round((stat.added / total) * 5);
                return <span key={index} className={index < green ? 'is-add' : 'is-remove'} />;
              })}
            </span>
          </span>
        </nav>
      )}
      {tab === 'conversation' && (
        <div className="site-gh-thread-layout">
          <div className="site-gh-timeline">
            <div className="site-gh-timeline-items">
              {conversation.timeline.map((item, index) => <TimelineEntry key={index} item={item} opener={conversation.author} />)}
              {posted.map((text, index) => (
                <CommentBox key={`posted${index}`} author={VIEWER} age="now" role="Owner"><p>{text}</p></CommentBox>
              ))}
            </div>
            {isPull && conversation.state !== 'closed' && <MergeBox conversation={conversation} />}
            <Composer kind={conversation.kind} onComment={(text) => setPosted([...posted, text])} />
            <p className="site-gh-protip"><strong>ProTip!</strong> Add comments to specific lines under <span>Files changed</span>.</p>
            <p className="site-gh-back"><Linkish href={repoUrl(repo, isPull ? 'pulls' : 'issues')}>Back to {isPull ? 'pull requests' : 'issues'}</Linkish></p>
          </div>
          <ThreadSidebar conversation={conversation} />
        </div>
      )}
      {tab === 'commits' && (
        <div className="site-gh-tab-body">
          <h3 className="site-gh-commits-day"><GitCommitHorizontal size={16} />Commits on Dec 9, 2026</h3>
          <div className="site-gh-box">
            {commits.map((commit) => (
              <div key={commit.sha} className="site-gh-commit-row">
                <div>
                  <strong>{commit.message}</strong>
                  <div className="site-gh-list-meta"><UserAvatar login={commit.author} size={16} /> <strong>{commit.author}</strong> committed</div>
                </div>
                <span className="site-gh-header-spacer" />
                <CheckIcon state={commit.checks} />
                <code className="site-gh-sha is-boxed">{commit.sha}</code>
                <Copy size={16} className="site-gh-muted" />
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'checks' && (
        <div className="site-gh-tab-body site-gh-checks">
          <div className="site-gh-box">
            {(conversation.checks ?? []).map((check) => (
              <div key={check.name} className="site-gh-check-row">
                <CheckIcon state={check.state} />
                <strong>{check.name}</strong>
                <span className="site-gh-muted">{check.detail}</span>
              </div>
            ))}
            {!conversation.checks?.length && <div className="site-gh-empty-list">No checks have run on this pull request.</div>}
          </div>
        </div>
      )}
      {tab === 'files' && (
        <div className="site-gh-tab-body">
          {files.map((file) => {
            const one = diffStat([file]);
            return (
              <div key={file.path} className="site-gh-box site-gh-file-diff">
                <div className="site-gh-box-header">
                  <ChevronDown size={16} />
                  <strong className="site-gh-mono">{file.path}</strong>
                  <span className="site-gh-diffstat"><span className="is-add">+{one.added}</span> <span className="is-remove">-{one.removed}</span></span>
                  <span className="site-gh-header-spacer" />
                  <label className="site-gh-viewed"><input type="checkbox" /> Viewed</label>
                </div>
                <Diff file={file} />
              </div>
            );
          })}
          {files.length === 0 && <div className="site-gh-box site-gh-empty-list">No files changed.</div>}
        </div>
      )}
    </div>
  );
}

