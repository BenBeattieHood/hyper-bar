import type { CSSProperties, ReactNode } from 'react';
import { profilePages } from '../catalogue';

const profileUrls = new Set(profilePages.map((page) => page.url));

/** The address itself when the demo profile names it, so links only lead to pages the demo can draw. */
export const profileHref = (url: string) => (profileUrls.has(url) ? url : undefined);

export const GITHUB = 'https://github.com';

/** The signed-in visitor of the demo's GitHub. */
export const VIEWER = 'sam-reid';

/** Display names of the people the demo's GitHub knows, by login. */
export const PEOPLE: Record<string, string> = {
  'amara-okafor': 'Amara Okafor',
  'dependency-bot': 'Dependency Bot',
  'dmitri-kovac': 'Dmitri Kovac',
  'jun-park': 'Jun Park',
  'lena-fischer': 'Lena Fischer',
  'marco-rossi': 'Marco Rossi',
  'priya-nair': 'Priya Nair',
  'sam-reid': 'Sam Reid',
  'tomas-alvarez': 'Tomas Alvarez',
  'wei-chen': 'Wei Chen',
  'zainab-hussain': 'Zainab Hussain',
};

/** A login's display name, or the login when the demo does not know them. */
export const nameOf = (login: string) => PEOPLE[login] ?? login;

export type ThreadState = 'open' | 'closed' | 'merged' | 'draft' | 'completed';
export type CheckState = 'success' | 'failure' | 'pending';

/** A pull request or issue as a list row shows it. */
export interface ThreadRow {
  number: number;
  title: string;
  state: ThreadState;
  author: string;
  age: string;
  labels: string[];
  comments: number;
  review?: 'Approved' | 'Changes requested' | 'Review required' | 'Draft';
  checks?: CheckState;
  assignees?: string[];
}

export interface FileRow {
  name: string;
  dir?: boolean;
  message: string;
  age: string;
}

export interface WorkflowRun {
  title: string;
  workflow: string;
  number: number;
  trigger: string;
  branch: string;
  state: CheckState | 'queued';
  age: string;
  duration: string;
}

export interface Repo {
  owner: string;
  name: string;
  description: string;
  website?: string;
  topics: string[];
  languages: { name: string; share: number; color: string }[];
  stars: string;
  forks: string;
  watchers: number;
  branches: number;
  tags: number;
  license: string;
  release?: { tag: string; age: string; count: number };
  lastCommit: { author: string; message: string; sha: string; age: string; count: string };
  files: FileRow[];
  readme: () => ReactNode;
  pulls: ThreadRow[];
  closedPulls: number;
  issues: ThreadRow[];
  closedIssues: number;
  workflows: string[];
  runs: WorkflowRun[];
  contributors: string[];
}

/** The colours of a label, by its name; unknown names draw grey. */
export const LABELS: Record<string, string> = {
  animation: '#d4c5f9',
  bug: '#d73a4a',
  dependencies: '#0366d6',
  documentation: '#0075ca',
  enhancement: '#a2eeef',
  feature: '#a2eeef',
  game: '#c2e0c6',
  'good first issue': '#7057ff',
  holds: '#f9d0c4',
  'needs design': '#d4c5f9',
  'priority: high': '#b60205',
  timezones: '#fbca04',
  accessibility: '#1d76db',
  waitlist: '#c5def5',
};

/** A colour's hue in degrees and its saturation and lightness in percent. */
function toHsl(red: number, green: number, blue: number) {
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { hue: 0, saturation: 0, lightness: Math.round(lightness * 100) };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const sector = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { hue: Math.round(((sector * 60) + 360) % 360), saturation: Math.round(saturation * 100), lightness: Math.round(lightness * 100) };
}

/** A coloured issue label pill, its text dark or light to suit the colour; dark mode tints it the way GitHub does. */
export function Label({ name }: { name: string }) {
  const color = LABELS[name] ?? '#ededed';
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)) as [number, number, number];
  const light = red * 0.299 + green * 0.587 + blue * 0.114 > 150;
  const { hue, saturation, lightness } = toHsl(red, green, blue);
  const style = {
    '--label-r': red,
    '--label-g': green,
    '--label-b': blue,
    '--label-h': hue,
    '--label-s': saturation,
    '--label-l': lightness,
    '--label-fg': light ? '#1f2328' : '#fff',
  } as CSSProperties;
  return <span className="site-gh-label" style={style}>{name}</span>;
}

/** Paints a fenced code block in a README or comment. */
export function Code({ children }: { children: string }) {
  return <pre className="site-gh-pre"><code>{children}</code></pre>;
}

/** A link to `url` when the profile names it, else the same words as plain text. */
export function Linkish({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const target = profileHref(href);
  return target
    ? <a className={className} href={target}>{children}</a>
    : <span className={className}>{children}</span>;
}

const reservo: Repo = {
  owner: 'reservo',
  name: 'reservo',
  description: 'Reservations for TypeScript apps: bookable slots, checkout holds, confirmed bookings and fair waitlists.',
  website: 'reservo.dev',
  topics: ['typescript', 'booking', 'scheduling', 'reservations', 'calendar', 'waitlist'],
  languages: [
    { name: 'TypeScript', share: 96.1, color: '#3178c6' },
    { name: 'JavaScript', share: 2.7, color: '#f1e05a' },
    { name: 'Shell', share: 1.2, color: '#89e051' },
  ],
  stars: '2.4k',
  forks: '186',
  watchers: 41,
  branches: 14,
  tags: 28,
  license: 'MIT license',
  release: { tag: 'v2.3.0', age: '9 days ago', count: 28 },
  lastCommit: { author: 'jun-park', message: 'Hold expiry uses the server clock (#401)', sha: 'a91c3e2', age: '3 days ago', count: '1,284' },
  files: [
    { name: '.github/workflows', dir: true, message: 'ci: cache npm between jobs', age: '3 weeks ago' },
    { name: 'docs', dir: true, message: 'docs: describe hold lifetimes', age: '2 weeks ago' },
    { name: 'examples', dir: true, message: 'examples: add a tennis court booking flow', age: 'last month' },
    { name: 'src', dir: true, message: 'Hold expiry uses the server clock (#401)', age: '3 days ago' },
    { name: 'test', dir: true, message: 'test: cover two holds expiring in one tick', age: '3 days ago' },
    { name: '.editorconfig', message: 'chore: add editorconfig', age: '2 years ago' },
    { name: '.gitignore', message: 'chore: ignore coverage output', age: 'last year' },
    { name: 'CHANGELOG.md', message: 'chore(release): 2.3.0', age: '9 days ago' },
    { name: 'LICENSE', message: 'Initial commit', age: '2 years ago' },
    { name: 'README.md', message: 'docs: quick start uses createCalendar', age: '2 weeks ago' },
    { name: 'package.json', message: 'chore(release): 2.3.0', age: '9 days ago' },
    { name: 'tsconfig.json', message: 'build: target ES2022', age: '5 months ago' },
  ],
  readme: () => (
    <>
      <h1>reservo</h1>
      <p className="site-gh-badges">
        <a href="https://github.com/reservo/reservo/actions"><span>build</span><span className="is-green">passing</span></a>
        <a href="https://www.npmjs.com/package/reservo"><span>npm</span><span className="is-blue">v2.3.0</span></a>
        <span><span>license</span><span className="is-blue">MIT</span></span>
      </p>
      <p>
        Reservations for TypeScript apps. Generate bookable slots from opening hours, hold a slot while a customer
        checks out, confirm it as a booking and keep a fair waitlist for when plans change.
      </p>
      <h2>Install</h2>
      <Code>npm install reservo</Code>
      <h2>Quick start</h2>
      <Code>{`import { createCalendar } from 'reservo';

const calendar = createCalendar({
  resource: 'court-1',
  open: '07:00',
  close: '22:00',
  slotMinutes: 60,
});

const hold = await calendar.hold('2026-12-14T18:00', { customer: 'c_42' });
const booking = await hold.confirm();`}</Code>
      <h2>Concepts</h2>
      <ul>
        <li><strong>Slots</strong> are the bookable windows a resource offers, generated from its opening hours.</li>
        <li><strong>Holds</strong> reserve a slot for a few minutes while a customer pays, then lapse on their own.</li>
        <li><strong>Bookings</strong> are confirmed holds; cancelling one frees its slot.</li>
        <li><strong>Waitlists</strong> queue customers for a full slot and offer it to them in order.</li>
      </ul>
      <h2>Design notes</h2>
      <p>
        The <a href="https://docs.google.com/document/d/booking-api-spec/edit">Booking API spec</a> describes every
        call, and <a href="https://docs.google.com/document/d/availability-rules/edit">Availability rules</a> explains
        how opening hours, buffers and closures combine into slots.
      </p>
      <h2>Contributing</h2>
      <p>
        Bug reports and pull requests are welcome. Please read the open <a href="https://github.com/reservo/reservo/issues">issues</a> and
        run <code>npm test</code> before opening a <a href="https://github.com/reservo/reservo/pulls">pull request</a>.
      </p>
    </>
  ),
  pulls: [
    { number: 415, title: 'Promote the waitlist when a booking is cancelled', state: 'open', author: 'priya-nair', age: '2 days ago', labels: ['feature', 'waitlist'], comments: 6, review: 'Approved', checks: 'success', assignees: ['priya-nair'] },
    { number: 414, title: 'Bump typescript from 5.6.3 to 5.7.2', state: 'open', author: 'dependency-bot', age: '3 days ago', labels: ['dependencies'], comments: 1, review: 'Review required', checks: 'failure' },
    { number: 412, title: 'Add timezone-aware slot generation', state: 'open', author: 'tomas-alvarez', age: '5 days ago', labels: ['feature', 'timezones'], comments: 9, review: 'Changes requested', checks: 'failure', assignees: ['tomas-alvarez'] },
    { number: 410, title: 'Recurring slots from RRULE strings', state: 'draft', author: 'wei-chen', age: 'last week', labels: ['feature'], comments: 2, review: 'Draft', checks: 'pending' },
    { number: 407, title: 'Docs: explain hold lifetimes', state: 'open', author: 'lena-fischer', age: 'last week', labels: ['documentation'], comments: 3, review: 'Review required', checks: 'success' },
    { number: 401, title: 'Hold expiry uses the server clock', state: 'merged', author: 'jun-park', age: '3 days ago', labels: ['bug', 'holds'], comments: 2, checks: 'success', assignees: ['jun-park'] },
    { number: 399, title: 'Export booking types from the package root', state: 'merged', author: 'lena-fischer', age: '2 weeks ago', labels: ['enhancement'], comments: 1, checks: 'success' },
    { number: 396, title: 'Experimental Redis hold store', state: 'closed', author: 'wei-chen', age: '3 weeks ago', labels: ['feature'], comments: 8, checks: 'failure' },
  ],
  closedPulls: 41,
  issues: [
    { number: 411, title: 'Waitlist position is not returned from join()', state: 'open', author: 'marco-rossi', age: 'yesterday', labels: ['waitlist', 'enhancement'], comments: 2 },
    { number: 406, title: 'Support buffer time between bookings', state: 'open', author: 'zainab-hussain', age: '4 days ago', labels: ['enhancement', 'needs design'], comments: 7 },
    { number: 403, title: 'All-day slots are off by one day in DST weeks', state: 'open', author: 'tomas-alvarez', age: '5 days ago', labels: ['bug', 'timezones'], comments: 3, assignees: ['tomas-alvarez'] },
    { number: 398, title: 'Double booking when two holds expire at once', state: 'open', author: 'lena-fischer', age: '6 days ago', labels: ['bug', 'holds', 'priority: high'], comments: 4, assignees: ['jun-park'] },
    { number: 395, title: 'Document how to plug in a custom store', state: 'open', author: 'wei-chen', age: '2 weeks ago', labels: ['documentation', 'good first issue'], comments: 1 },
    { number: 390, title: 'Allow partial capacity bookings for group classes', state: 'open', author: 'marco-rossi', age: '3 weeks ago', labels: ['enhancement'], comments: 11 },
    { number: 392, title: 'Booking.cancel() throws when the hold already lapsed', state: 'completed', author: 'priya-nair', age: '2 weeks ago', labels: ['bug'], comments: 3 },
    { number: 388, title: 'Ship an ESM build alongside CommonJS', state: 'completed', author: 'dmitri-kovac', age: 'last month', labels: ['enhancement'], comments: 5 },
  ],
  closedIssues: 187,
  workflows: ['CI', 'Docs', 'Release', 'Security scan'],
  runs: [
    { title: 'Docs: explain hold lifetimes', workflow: 'Docs', number: 212, trigger: 'Pull request #407 synchronize by lena-fischer', branch: 'docs-hold-lifetimes', state: 'pending', age: 'now', duration: 'In progress' },
    { title: 'Promote the waitlist when a booking is cancelled', workflow: 'CI', number: 1284, trigger: 'Pull request #415 synchronize by priya-nair', branch: 'waitlist-promotion', state: 'success', age: '2 hours ago', duration: '3m 12s' },
    { title: 'Add timezone-aware slot generation', workflow: 'CI', number: 1283, trigger: 'Pull request #412 synchronize by tomas-alvarez', branch: 'tz-slots', state: 'failure', age: '5 hours ago', duration: '2m 48s' },
    { title: 'Security scan', workflow: 'Security scan', number: 340, trigger: 'Scheduled', branch: 'main', state: 'success', age: 'yesterday', duration: '4m 01s' },
    { title: 'Bump typescript from 5.6.3 to 5.7.2', workflow: 'CI', number: 1282, trigger: 'Pull request #414 opened by dependency-bot', branch: 'deps/typescript-5.7.2', state: 'failure', age: '3 days ago', duration: '1m 55s' },
    { title: 'Hold expiry uses the server clock (#401)', workflow: 'CI', number: 1281, trigger: 'Commit a91c3e2 pushed by sam-reid', branch: 'main', state: 'success', age: '3 days ago', duration: '3m 04s' },
    { title: 'Recurring slots from RRULE strings', workflow: 'CI', number: 1280, trigger: 'Pull request #410 synchronize by wei-chen', branch: 'rrule-slots', state: 'queued', age: '4 days ago', duration: 'Queued' },
    { title: 'Release v2.3.0', workflow: 'Release', number: 28, trigger: 'Release v2.3.0 published by sam-reid', branch: 'v2.3.0', state: 'success', age: '9 days ago', duration: '2m 37s' },
    { title: 'chore(release): 2.3.0', workflow: 'CI', number: 1276, trigger: 'Commit 6e0b9d4 pushed by sam-reid', branch: 'main', state: 'success', age: '9 days ago', duration: '3m 09s' },
  ],
  contributors: ['sam-reid', 'priya-nair', 'jun-park', 'tomas-alvarez', 'lena-fischer', 'dmitri-kovac', 'wei-chen'],
};

const mathsquest: Repo = {
  owner: 'mathsquest',
  name: 'web',
  description: 'Maths games for kids, built with React and animated with Rive.',
  website: 'mathsquest.app',
  topics: ['react', 'rive', 'education', 'maths', 'games', 'kids'],
  languages: [
    { name: 'TypeScript', share: 71.4, color: '#3178c6' },
    { name: 'CSS', share: 19.8, color: '#663399' },
    { name: 'JavaScript', share: 6.1, color: '#f1e05a' },
    { name: 'HTML', share: 2.7, color: '#e34c26' },
  ],
  stars: '312',
  forks: '27',
  watchers: 9,
  branches: 6,
  tags: 4,
  license: 'MIT license',
  release: { tag: 'v0.4.0', age: '3 weeks ago', count: 4 },
  lastCommit: { author: 'jun-park', message: 'Number line hop: bigger touch targets', sha: '4c7d2e8', age: 'yesterday', count: '219' },
  files: [
    { name: '.github/workflows', dir: true, message: 'ci: run tests on pull requests', age: '2 months ago' },
    { name: 'animations', dir: true, message: 'Add the pizza state machine file', age: '4 days ago' },
    { name: 'public', dir: true, message: 'Add favicon and app manifest', age: '3 months ago' },
    { name: 'src', dir: true, message: 'Number line hop: bigger touch targets', age: 'yesterday' },
    { name: 'tests', dir: true, message: 'test: times tables race scoring', age: '2 weeks ago' },
    { name: '.gitignore', message: 'Initial commit', age: '8 months ago' },
    { name: 'LICENSE', message: 'Initial commit', age: '8 months ago' },
    { name: 'README.md', message: 'docs: list the games and their ages', age: '3 weeks ago' },
    { name: 'index.html', message: 'Set the page language and theme colour', age: '3 months ago' },
    { name: 'package.json', message: 'Upgrade the Rive web runtime', age: '4 days ago' },
    { name: 'vite.config.ts', message: 'Serve .riv files with the right type', age: '4 days ago' },
  ],
  readme: () => (
    <>
      <h1>Maths Quest</h1>
      <p>
        Small, friendly maths games for children aged 5 to 11. Each game is a React component with its characters
        animated in Rive, so they react to every right and wrong answer.
      </p>
      <h2>Games</h2>
      <table>
        <thead><tr><th>Game</th><th>Ages</th><th>Practises</th></tr></thead>
        <tbody>
          <tr><td>Number line hop</td><td>5-7</td><td>Counting on and back</td></tr>
          <tr><td>Times tables race</td><td>7-9</td><td>Multiplication facts</td></tr>
          <tr><td>Shape sorter</td><td>5-8</td><td>2D and 3D shapes</td></tr>
          <tr><td>Fraction pizza (<a href="https://github.com/mathsquest/web/pull/57">#57</a>)</td><td>7-11</td><td>Equal parts and fractions</td></tr>
        </tbody>
      </table>
      <h2>Running locally</h2>
      <Code>{`npm install
npm run dev`}</Code>
      <h2>Animations</h2>
      <p>
        Animations live in <code>animations/</code> as <code>.riv</code> files. Each one exposes a state machine whose
        inputs the game drives; see the <a href="https://rive.app/docs/editor/state-machine/state-machine">state
        machine guide</a> and the <a href="https://rive.app/docs/runtimes/web/web-js">web runtime docs</a>.
      </p>
      <h2>Ideas welcome</h2>
      <p>
        Found a bug or have an idea for a game? Open an <a href="https://github.com/mathsquest/web/issues">issue</a>.
      </p>
    </>
  ),
  pulls: [
    { number: 58, title: 'Number line hop: bigger touch targets', state: 'open', author: 'jun-park', age: 'yesterday', labels: ['accessibility'], comments: 1, review: 'Review required', checks: 'success' },
    { number: 57, title: 'Fraction pizza game with a Rive animation', state: 'open', author: 'amara-okafor', age: '4 days ago', labels: ['game', 'animation'], comments: 5, review: 'Review required', checks: 'success', assignees: ['amara-okafor'] },
    { number: 55, title: 'Sound toggle in the game shell', state: 'draft', author: 'wei-chen', age: '2 weeks ago', labels: ['enhancement'], comments: 0, review: 'Draft', checks: 'pending' },
    { number: 54, title: 'Shape sorter: drag shapes with a keyboard', state: 'merged', author: 'lena-fischer', age: '3 weeks ago', labels: ['accessibility'], comments: 4, checks: 'success' },
  ],
  closedPulls: 49,
  issues: [
    { number: 56, title: 'Pizza slices should be colour-blind friendly', state: 'open', author: 'lena-fischer', age: '3 days ago', labels: ['accessibility', 'game'], comments: 2 },
    { number: 53, title: 'Times tables race freezes after 20 answers on older tablets', state: 'open', author: 'marco-rossi', age: 'last week', labels: ['bug'], comments: 4, assignees: ['jun-park'] },
    { number: 51, title: 'Add a parents page that explains each game', state: 'open', author: 'amara-okafor', age: '2 weeks ago', labels: ['documentation'], comments: 1 },
    { number: 47, title: 'Idea: a money game with coins and change', state: 'open', author: 'zainab-hussain', age: 'last month', labels: ['game', 'needs design'], comments: 6 },
    { number: 44, title: 'Number line hop skips 10 when counting back', state: 'completed', author: 'jun-park', age: 'last month', labels: ['bug'], comments: 2 },
  ],
  closedIssues: 38,
  workflows: ['CI', 'Preview'],
  runs: [
    { title: 'Number line hop: bigger touch targets', workflow: 'CI', number: 231, trigger: 'Pull request #58 opened by jun-park', branch: 'hop-touch-targets', state: 'success', age: 'yesterday', duration: '1m 21s' },
    { title: 'Fraction pizza game with a Rive animation', workflow: 'Preview', number: 88, trigger: 'Pull request #57 synchronize by amara-okafor', branch: 'fraction-pizza', state: 'success', age: '2 days ago', duration: '58s' },
    { title: 'Fraction pizza game with a Rive animation', workflow: 'CI', number: 229, trigger: 'Pull request #57 synchronize by amara-okafor', branch: 'fraction-pizza', state: 'success', age: '2 days ago', duration: '1m 34s' },
    { title: 'Sound toggle in the game shell', workflow: 'CI', number: 224, trigger: 'Pull request #55 synchronize by wei-chen', branch: 'sound-toggle', state: 'failure', age: '2 weeks ago', duration: '1m 02s' },
  ],
  contributors: ['amara-okafor', 'jun-park', 'wei-chen', 'lena-fischer'],
};

const repos = [reservo, mathsquest];

/** The repository at `owner/name`, or a plain one the demo invents so any address still draws. */
export function repoFor(owner: string, name: string): Repo {
  const known = repos.find((repo) => repo.owner === owner && repo.name === name);
  if (known) return known;
  return {
    owner,
    name,
    description: 'No description, website, or topics provided.',
    topics: [],
    languages: [{ name: 'TypeScript', share: 100, color: '#3178c6' }],
    stars: '0',
    forks: '0',
    watchers: 1,
    branches: 1,
    tags: 0,
    license: 'MIT license',
    lastCommit: { author: owner, message: 'Initial commit', sha: '1a2b3c4', age: 'last month', count: '1' },
    files: [
      { name: 'src', dir: true, message: 'Initial commit', age: 'last month' },
      { name: 'README.md', message: 'Initial commit', age: 'last month' },
      { name: 'package.json', message: 'Initial commit', age: 'last month' },
    ],
    readme: () => (
      <>
        <h1>{name}</h1>
        <p>This repository has no README yet.</p>
      </>
    ),
    pulls: [],
    closedPulls: 0,
    issues: [],
    closedIssues: 0,
    workflows: [],
    runs: [],
    contributors: [owner],
  };
}

/** Repositories the dashboard lists for the viewer. */
export const topRepos = repos;

/** A repository's address on the demo's GitHub. */
export const repoUrl = (repo: Repo, ...rest: (string | number)[]) =>
  [`${GITHUB}/${repo.owner}/${repo.name}`, ...rest].join('/');
