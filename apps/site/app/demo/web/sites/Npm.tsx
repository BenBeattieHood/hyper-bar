import { useState } from 'react';
import { Box, Check, Copy, FileCode, Folder, GitBranch, Link as LinkIcon, Search } from 'lucide-react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Npm.css';

const REPO_URL = 'https://github.com/reservo/reservo';

type Tab = 'readme' | 'code' | 'dependencies' | 'dependents' | 'versions';

const downloads = [11240, 12010, 11870, 12650, 13320, 12980, 13870, 14510, 14120, 15240, 15890, 15310, 16420, 17080, 16650, 17730, 18010, 17460, 18422];

const dependencies = ['temporal-polyfill', 'nanoid', 'p-limit', 'zod'];
const devDependencies = ['typescript', 'vitest', 'tsup', 'eslint', 'prettier', '@types/node', 'pg', 'testcontainers'];
const dependents = ['reservo-postgres', 'reservo-react', 'court-booker', 'clinic-slots', 'reservo-redis', 'studio-classes', 'tablewise', 'desk-hopper', 'reservo-cli', 'pitch-times'];

const versions = [
  ['2.3.0', '12,904', '9 days ago'],
  ['2.2.1', '4,377', 'a month ago'],
  ['2.2.0', '612', '2 months ago'],
  ['2.1.0', '208', '4 months ago'],
  ['2.0.0', '96', '6 months ago'],
  ['1.9.3', '225', '8 months ago'],
];

const footer: [heading: string, items: string[]][] = [
  ['Support', ['Help', 'Advisories', 'Status', 'Contact npm']],
  ['Company', ['About', 'Blog', 'Press']],
  ['Terms & Policies', ['Policies', 'Terms of Use', 'Code of Conduct', 'Privacy']],
];

/** The weekly downloads line, drawn from the last few months of counts. */
function Sparkline() {
  const width = 260;
  const height = 48;
  const max = Math.max(...downloads);
  const min = Math.min(...downloads) * 0.9;
  const points = downloads.map((count, index) => [
    (index / (downloads.length - 1)) * width,
    height - ((count - min) / (max - min)) * (height - 4) - 2,
  ]);
  const line = points.map(([x, y]) => `${x!.toFixed(1)},${y!.toFixed(1)}`).join(' ');
  return (
    <svg className="site-npm-sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,${height} ${line} ${width},${height}`} />
      <polyline points={line} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The package README, as npm renders it. */
function Readme() {
  return (
    <article className="site-npm-readme">
      <h1>reservo</h1>
      <p>
        Reservations for TypeScript apps. Generate bookable slots from opening hours, hold a slot while a customer
        checks out, confirm it as a booking and keep a fair waitlist for when plans change.
      </p>
      <h2>Install</h2>
      <pre><code>npm install reservo</code></pre>
      <h2>Usage</h2>
      <pre><code>{`import { createCalendar } from 'reservo';

const calendar = createCalendar({
  resource: 'court-1',
  timeZone: 'Europe/Lisbon',
  open: '07:00',
  close: '22:00',
  slotMinutes: 60,
});

// Every free slot on a day
const slots = await calendar.slots('2026-12-14');

// Hold one while the customer pays, then confirm it
const hold = await calendar.hold(slots[0], { customer: 'c_42' });
const booking = await hold.confirm();

// Full? Join the waitlist instead
await calendar.waitlist(slots[3]).join({ customer: 'c_77' });`}</code></pre>
      <h2>API</h2>
      <table>
        <thead><tr><th>Call</th><th>Returns</th></tr></thead>
        <tbody>
          <tr><td><code>createCalendar(options)</code></td><td>A calendar for one bookable resource</td></tr>
          <tr><td><code>calendar.slots(day)</code></td><td>The free slots on a day</td></tr>
          <tr><td><code>calendar.hold(slot, customer)</code></td><td>A hold that lapses after <code>holdMinutes</code></td></tr>
          <tr><td><code>hold.confirm()</code></td><td>A confirmed booking</td></tr>
          <tr><td><code>booking.cancel()</code></td><td>Frees the slot, offering it to the waitlist first</td></tr>
          <tr><td><code>calendar.waitlist(slot).join(customer)</code></td><td>The customer&apos;s place in the queue</td></tr>
        </tbody>
      </table>
      <h2>Stores</h2>
      <p>
        reservo keeps its state in a store. It ships with an in-memory store for tests and a Postgres store for
        production; both read time from the database clock so several workers agree on when a hold lapses.
      </p>
      <h2>License</h2>
      <p>MIT</p>
      <h3 className="site-npm-keywords-title">Keywords</h3>
      <p className="site-npm-keywords">
        {['booking', 'reservations', 'scheduling', 'slots', 'waitlist', 'calendar', 'typescript'].map((word) => <span key={word}>{word}</span>)}
      </p>
    </article>
  );
}

/** The selected tab's content. */
function TabBody({ tab }: { tab: Tab }) {
  if (tab === 'readme') return <Readme />;
  if (tab === 'code') {
    const files: [string, string, boolean][] = [
      ['dist', '', true], ['LICENSE', '1.07 kB', false], ['README.md', '4.81 kB', false], ['package.json', '1.42 kB', false],
    ];
    return (
      <div className="site-npm-panel">
        <p className="site-npm-panel-note"><Box size={16} /> reservo@2.3.0 · 86 files · 214 kB unpacked</p>
        <table className="site-npm-files">
          <tbody>
            {files.map(([name, size, dir]) => (
              <tr key={name}>
                <td>{dir ? <Folder size={16} /> : <FileCode size={16} />}<span>/{name}</span></td>
                <td>{dir ? 'folder' : 'text/plain'}</td>
                <td>{size}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (tab === 'dependencies') {
    return (
      <div className="site-npm-panel">
        <h3>Dependencies ({dependencies.length})</h3>
        <p className="site-npm-pills">{dependencies.map((name) => <span key={name}>{name}</span>)}</p>
        <h3>Dev Dependencies ({devDependencies.length})</h3>
        <p className="site-npm-pills">{devDependencies.map((name) => <span key={name}>{name}</span>)}</p>
      </div>
    );
  }
  if (tab === 'dependents') {
    return (
      <div className="site-npm-panel">
        <h3>Dependents (37)</h3>
        <p className="site-npm-pills">{dependents.map((name) => <span key={name}>{name}</span>)}<span className="is-more">and more...</span></p>
      </div>
    );
  }
  return (
    <div className="site-npm-panel">
      <h3>Current Tags</h3>
      <table className="site-npm-versions">
        <thead><tr><th>Version</th><th>Downloads (Last 7 Days)</th><th>Tag</th></tr></thead>
        <tbody>
          <tr><td>2.3.0</td><td>12,904</td><td>latest</td></tr>
          <tr><td>2.4.0-next.1</td><td>141</td><td>next</td></tr>
        </tbody>
      </table>
      <h3>Version History</h3>
      <table className="site-npm-versions">
        <thead><tr><th>Version</th><th>Downloads (Last 7 Days)</th><th>Published</th></tr></thead>
        <tbody>
          {versions.map(([version, count, age]) => <tr key={version}><td>{version}</td><td>{count}</td><td>{age}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** The npm registry's page for the reservo package. */
export default function Npm({ page }: SiteProps) {
  const [tab, setTab] = useState<Tab>('readme');
  const [copied, setCopied] = useState(false);
  const name = page.url.pathname.startsWith('/package/') ? decodeURIComponent(page.url.pathname.slice('/package/'.length)) || 'reservo' : 'reservo';
  const isReservo = name === 'reservo';
  const tabs: [Tab, string][] = [
    ['readme', 'Readme'],
    ['code', 'Code'],
    ['dependencies', `${dependencies.length} Dependencies`],
    ['dependents', '37 Dependents'],
    ['versions', '28 Versions'],
  ];
  return (
    <div className="site-npm">
      <div className="site-npm-stripe" />
      <div className="site-npm-topline">
        <span className="site-npm-tagline"><span aria-hidden="true">♥</span> Nimble Parcel Mover</span>
        <nav aria-label="Product">
          <span>Pro</span>
          <span>Teams</span>
          <span>Pricing</span>
          <span>Documentation</span>
        </nav>
      </div>
      <header className="site-npm-header">
        <span className="site-npm-wordmark">npm</span>
        <div className="site-npm-search" role="search">
          <Search size={18} />
          <input aria-label="Search packages" placeholder="Search packages" />
          <button type="button">Search</button>
        </div>
        <span className="site-npm-avatar"><Avatar name="Sam Reid" size={30} /></span>
      </header>
      <main className="site-npm-main">
        <div className="site-npm-title">
          <h1>{name}</h1>
          <p><span>2.3.0</span> • <span>Public</span> • <span>Published 9 days ago</span></p>
        </div>
        <nav className="site-npm-tabs" aria-label="Package">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" className={`is-${id}${tab === id ? ' is-selected' : ''}`} onClick={() => setTab(id)}>
              {label}{id === 'code' && <span className="site-npm-beta">Beta</span>}
            </button>
          ))}
        </nav>
        <div className="site-npm-layout">
          <div className="site-npm-content">
            {isReservo ? <TabBody tab={tab} /> : (
              <article className="site-npm-readme">
                <h1>{name}</h1>
                <p>This package does not have a README. Add a README to your package so that users know how to get started.</p>
              </article>
            )}
          </div>
          <aside className="site-npm-side">
            <h3>Install</h3>
            <button type="button" className="site-npm-install" onClick={() => setCopied(true)}>
              <span aria-hidden="true">›</span>
              <code>npm i {name}</code>
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
            {isReservo && (
              <>
                <h3>Repository</h3>
                <p className="site-npm-link"><GitBranch size={16} className="site-npm-link-icon" /><a href={REPO_URL}>github.com/reservo/reservo</a></p>
                <h3>Homepage</h3>
                <p className="site-npm-link"><LinkIcon size={16} className="site-npm-link-icon" /><a href={REPO_URL}>github.com/reservo/reservo#readme</a></p>
              </>
            )}
            <div className="site-npm-downloads">
              <h3>Weekly Downloads</h3>
              <div className="site-npm-downloads-row">
                <strong>{isReservo ? '18,422' : '0'}</strong>
                <Sparkline />
              </div>
            </div>
            <dl className="site-npm-facts">
              <div><dt>Version</dt><dd>2.3.0</dd></div>
              <div><dt>License</dt><dd>MIT</dd></div>
              <div><dt>Unpacked Size</dt><dd>214 kB</dd></div>
              <div><dt>Total Files</dt><dd>86</dd></div>
              {isReservo && (
                <>
                  <div><dt>Issues</dt><dd><a href={`${REPO_URL}/issues`}>6</a></dd></div>
                  <div><dt>Pull Requests</dt><dd><a href={`${REPO_URL}/pulls`}>5</a></dd></div>
                </>
              )}
              <div className="is-wide"><dt>Last publish</dt><dd>9 days ago</dd></div>
              <div className="is-wide">
                <dt>Collaborators</dt>
                <dd className="site-npm-collaborators">
                  {['Sam Reid', 'Priya Nair', 'Jun Park'].map((person) => <span key={person} title={person}><Avatar name={person} size={44} /></span>)}
                </dd>
              </div>
            </dl>
            <p className="site-npm-report"><span>Report malware</span></p>
          </aside>
        </div>
      </main>
      <footer className="site-npm-footer">
        <span className="site-npm-wordmark is-small">npm</span>
        {footer.map(([heading, items]) => (
          <div key={heading}>
            <h4>{heading}</h4>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </footer>
    </div>
  );
}
