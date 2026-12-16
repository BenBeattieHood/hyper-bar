import { ChevronDown, ChevronRight, Copy, Search, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SiteProps } from '../types';
import './Docs.css';

const STATE_MACHINE_URL = 'https://rive.app/docs/editor/state-machine/state-machine';
const WEB_JS_URL = 'https://rive.app/docs/runtimes/web/web-js';
const EXAMPLES_URL = 'https://www.google.com/search?q=rive+animation+examples';

interface NavItem {
  label: string;
  href?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface NavSection {
  label: string;
  groups: NavGroup[];
}

const NAV: NavSection[] = [
  {
    label: 'Editor',
    groups: [
      { label: 'Getting started', items: [{ label: 'Introduction' }, { label: 'Interface overview' }, { label: 'Artboards' }] },
      { label: 'Animate mode', items: [{ label: 'Timeline' }, { label: 'Keys and interpolation' }] },
      {
        label: 'State Machine',
        items: [
          { label: 'State machine', href: STATE_MACHINE_URL },
          { label: 'Inputs' },
          { label: 'Listeners' },
          { label: 'Layers' },
          { label: 'Transitions' },
        ],
      },
    ],
  },
  {
    label: 'Runtimes',
    groups: [
      { label: 'Overview', items: [{ label: 'Choosing a runtime' }, { label: 'Feature support' }] },
      {
        label: 'Web',
        items: [
          { label: 'Web (JS)', href: WEB_JS_URL },
          { label: 'React' },
          { label: 'Canvas vs WebGL' },
          { label: 'Preloading WASM' },
        ],
      },
      { label: 'Mobile', items: [{ label: 'iOS' }, { label: 'Android' }, { label: 'Flutter' }] },
    ],
  },
];

interface Heading {
  id: string;
  label: string;
  depth?: 3;
}

interface DocPage {
  section: string;
  group: string;
  title: string;
  lead: string;
  headings: Heading[];
  body: ReactNode;
  previous?: NavItem;
  next?: NavItem;
}

/** Colours a JavaScript snippet: strings, comments, keywords and numbers, enough to read like the real docs. */
function highlight(code: string): ReactNode[] {
  const pattern = /(\/\/[^\n]*)|('[^'\n]*'|"[^"\n]*")|\b(import|from|const|let|new|function|return|if|true|false|await|async|export)\b|\b(\d+)\b/g;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    const index = match.index;
    if (index > last) parts.push(code.slice(last, index));
    const kind = match[1] ? 'comment' : match[2] ? 'string' : match[3] ? 'keyword' : 'number';
    parts.push(<span key={index} className={`site-docs-tok-${kind}`}>{match[0]}</span>);
    last = index + match[0].length;
  }
  if (last < code.length) parts.push(code.slice(last));
  return parts;
}

/** A code sample with its language tab and a copy button, as the docs show every snippet. */
function CodeBlock({ code, language }: { code: string; language: string }) {
  return (
    <div className="site-docs-code">
      <div className="site-docs-code-bar">
        <span>{language}</span>
        <button type="button" aria-label="Copy code"><Copy size={14} /></button>
      </div>
      <pre><code>{highlight(code)}</code></pre>
    </div>
  );
}

/** A tinted aside for tips and notes. */
function Callout({ tone, children }: { tone: 'note' | 'tip'; children: ReactNode }) {
  return (
    <div className={`site-docs-callout is-${tone}`}>
      <strong>{tone === 'note' ? 'Note' : 'Tip'}</strong>
      <div>{children}</div>
    </div>
  );
}

/** A diagram of a button's state machine: Entry, Idle, Hover and Pressed states joined by transition arrows. */
function StateDiagram() {
  return (
    <figure className="site-docs-diagram">
      <svg viewBox="0 0 640 260" role="img" aria-label="A state machine with Entry, Any State, Idle, Hover and Pressed states">
        <defs>
          <marker id="site-docs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="#8b8b99" />
          </marker>
          <pattern id="site-docs-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#2a2a33" />
          </pattern>
        </defs>
        <rect width="640" height="260" fill="url(#site-docs-grid)" />
        <g stroke="#8b8b99" strokeWidth="1.6" fill="none" markerEnd="url(#site-docs-arrow)">
          <path d="M118 130 H184" />
          <path d="M300 116 C340 70 380 62 430 62" />
          <path d="M434 78 C392 90 352 108 304 128" />
          <path d="M498 86 V172" />
          <path d="M432 198 C370 198 330 176 302 148" />
          <path d="M118 196 C170 210 210 190 232 156" strokeDasharray="4 4" />
        </g>
        <g fill="#a5a5b4" fontSize="11" fontFamily="ui-monospace, Menlo, monospace">
          <text x="306" y="56">isHover = true</text>
          <text x="352" y="122">isHover = false</text>
          <text x="506" y="134">press</text>
          <text x="318" y="208">exit time 100%</text>
          <text x="130" y="226">reset</text>
        </g>
        <g fontSize="13" fontWeight="600" textAnchor="middle">
          <rect x="30" y="112" width="88" height="36" rx="18" fill="#1f6f43" />
          <text x="74" y="135" fill="#dff7e8">Entry</text>
          <rect x="30" y="178" width="88" height="36" rx="18" fill="#3a2f5c" />
          <text x="74" y="201" fill="#e6defc">Any State</text>
          <rect x="186" y="108" width="114" height="44" rx="8" fill="#23232b" stroke="#6b6bff" strokeWidth="2" />
          <text x="243" y="135" fill="#f2f2f7">Idle</text>
          <rect x="434" y="40" width="128" height="44" rx="8" fill="#23232b" stroke="#3a3a46" />
          <text x="498" y="67" fill="#f2f2f7">Hover</text>
          <rect x="434" y="176" width="128" height="44" rx="8" fill="#23232b" stroke="#3a3a46" />
          <text x="498" y="203" fill="#f2f2f7">Pressed</text>
        </g>
      </svg>
      <figcaption>A button&apos;s state machine. The outlined state is the one playing now.</figcaption>
    </figure>
  );
}

const STATE_MACHINE: DocPage = {
  section: 'Editor',
  group: 'State Machine',
  title: 'State machines',
  lead: 'A state machine connects your timeline animations with logic, so a single file can react to the people using it.',
  headings: [
    { id: 'overview', label: 'Overview' },
    { id: 'states', label: 'States' },
    { id: 'special-states', label: 'Entry, Exit and Any State', depth: 3 },
    { id: 'transitions', label: 'Transitions' },
    { id: 'conditions', label: 'Conditions', depth: 3 },
    { id: 'inputs', label: 'Inputs' },
    { id: 'playing-at-runtime', label: 'Playing at runtime' },
  ],
  body: (
    <>
      <h2 id="overview">Overview</h2>
      <p>
        Timelines describe how things move. A state machine decides <em>which</em> timeline plays and when.
        You draw it as a graph: each box is a state, each arrow is a transition, and a handful of inputs feed it the information it needs to choose a path.
      </p>
      <p>
        Because the logic lives in the file, developers do not need to rebuild it in code.
        They load the file, start the state machine by name and set its inputs.
      </p>
      <StateDiagram />
      <h2 id="states">States</h2>
      <p>
        Most states play a single timeline animation.
        Drag an animation from the Animations list onto the graph to create one, or right-click the graph and choose <strong>Add state</strong>.
        A state can also hold a blend, which mixes two or more animations by the value of a number input.
      </p>
      <h3 id="special-states">Entry, Exit and Any State</h3>
      <p>Every layer starts with three special states that you cannot delete:</p>
      <ul>
        <li><strong>Entry</strong> is where the layer begins. Connect it to the state you want to play first.</li>
        <li><strong>Exit</strong> stops the layer. Anything connected to it ends that layer&apos;s playback.</li>
        <li><strong>Any State</strong> can leave from wherever the layer currently is. Use it for resets and interruptions.</li>
      </ul>
      <h2 id="transitions">Transitions</h2>
      <p>
        A transition moves the layer from one state to another.
        Select an arrow to set its duration, its easing and whether it waits for the current animation to reach an exit time before leaving.
      </p>
      <h3 id="conditions">Conditions</h3>
      <p>
        Without conditions, a transition fires as soon as it can.
        Add a condition to make it wait for an input: a boolean being true, a number crossing a threshold, or a trigger firing.
        When several conditions are set on one transition, all of them must pass.
      </p>
      <Callout tone="tip">
        Keep a short exit time on transitions out of looping states, so the motion finishes its cycle before changing and never snaps.
      </Callout>
      <h2 id="inputs">Inputs</h2>
      <p>Inputs are the state machine&apos;s public controls. There are three kinds:</p>
      <table className="site-docs-table">
        <thead>
          <tr><th>Type</th><th>Holds</th><th>Typical use</th></tr>
        </thead>
        <tbody>
          <tr><td><code>Boolean</code></td><td>true or false</td><td>Hover, toggled, loading</td></tr>
          <tr><td><code>Number</code></td><td>any number</td><td>Progress, score, slice count</td></tr>
          <tr><td><code>Trigger</code></td><td>a one-off event</td><td>Press, success, reveal</td></tr>
        </tbody>
      </table>
      <p>
        Listeners can set inputs for you when the pointer enters, leaves or clicks a shape, which covers most simple interactions without any code at all.
      </p>
      <h2 id="playing-at-runtime">Playing at runtime</h2>
      <p>
        Give your state machine a clear name, such as <code>Button</code>, and name inputs the way a developer would read them.
        The <a href={WEB_JS_URL}>Web (JS) runtime</a> guide shows how to start the machine and drive its inputs from a page.
      </p>
      <Callout tone="note">
        Looking for ideas? People share plenty of <a href={EXAMPLES_URL}>Rive animation examples</a> built on a single state machine.
      </Callout>
    </>
  ),
  previous: { label: 'Keys and interpolation' },
  next: { label: 'Web (JS)', href: WEB_JS_URL },
};

const INSTALL = `npm install @rive-app/canvas`;

const LOAD = `import { Rive } from '@rive-app/canvas';

const pizza = new Rive({
  src: '/animations/pizza.riv',
  canvas: document.getElementById('pizza'),
  stateMachines: 'Pizza',
  autoplay: true,
  onLoad: () => {
    // Match the drawing surface to the canvas size on screen
    pizza.resizeDrawingSurfaceToCanvas();
  },
});`;

const INPUTS = `const inputs = pizza.stateMachineInputs('Pizza');
const slices = inputs.find((input) => input.name === 'slices');
const eat = inputs.find((input) => input.name === 'eat');

slices.value = 8;   // Number input
eat.fire();         // Trigger input`;

const CLEANUP = `// When the canvas leaves the page
pizza.cleanup();`;

const WEB_JS: DocPage = {
  section: 'Runtimes',
  group: 'Web',
  title: 'Web (JS)',
  lead: 'Play Rive files in any web page with a small JavaScript package that draws to a canvas.',
  headings: [
    { id: 'installation', label: 'Installation' },
    { id: 'loading-a-file', label: 'Loading a .riv file' },
    { id: 'layout', label: 'Layout and fit', depth: 3 },
    { id: 'driving-inputs', label: 'Driving inputs' },
    { id: 'cleaning-up', label: 'Cleaning up' },
  ],
  body: (
    <>
      <h2 id="installation">Installation</h2>
      <p>Add the canvas package to your project with your package manager of choice:</p>
      <CodeBlock code={INSTALL} language="bash" />
      <p>
        The package bundles its own WebAssembly renderer, so there is nothing else to install.
        Choose the WebGL package instead when you need heavier effects such as large meshes.
      </p>
      <h2 id="loading-a-file">Loading a .riv file</h2>
      <p>
        Point a new <code>Rive</code> instance at your exported file and at a canvas element.
        Name the state machine you built in the editor to start it straight away.
      </p>
      <CodeBlock code={LOAD} language="JavaScript" />
      <h3 id="layout">Layout and fit</h3>
      <p>
        By default the artboard is scaled to fit inside the canvas and centred.
        Pass a <code>layout</code> to cover, fill or align it differently, and size the canvas with CSS like any other element.
      </p>
      <h2 id="driving-inputs">Driving inputs</h2>
      <p>
        Inputs are how the page talks to the <a href={STATE_MACHINE_URL}>state machine</a>.
        Find each one by name, then set a number or boolean through its <code>value</code>, or call <code>fire()</code> on a trigger.
      </p>
      <CodeBlock code={INPUTS} language="JavaScript" />
      <Callout tone="tip">
        Input names are case sensitive. Agree on them with your designer before wiring up buttons.
      </Callout>
      <h2 id="cleaning-up">Cleaning up</h2>
      <p>Single-page apps should release the renderer when the canvas is removed:</p>
      <CodeBlock code={CLEANUP} language="JavaScript" />
    </>
  ),
  previous: { label: 'State machine', href: STATE_MACHINE_URL },
  next: { label: 'React' },
};

/** The docs page at `url`: one of the two written pages, or a short stand-in named by the tab's title. */
function docFor(url: URL, title: string): DocPage {
  const path = url.pathname.replace(/\/$/, '');
  if (path === '/docs/editor/state-machine/state-machine') return STATE_MACHINE;
  if (path === '/docs/runtimes/web/web-js') return WEB_JS;
  const first = url.pathname.split('/').filter(Boolean)[1];
  const name = title.replace(/\s+-\s+Rive$/i, '');
  return {
    section: first ? first.charAt(0).toUpperCase() + first.slice(1) : 'Docs',
    group: 'Guides',
    title: name,
    lead: `How ${name.toLowerCase()} works in Rive, from the editor to the runtimes.`,
    headings: [{ id: 'overview', label: 'Overview' }, { id: 'next-steps', label: 'Next steps' }],
    body: (
      <>
        <h2 id="overview">Overview</h2>
        <p>
          This guide is still being written.
          In the meantime, most projects start with a <a href={STATE_MACHINE_URL}>state machine</a> in the editor and play it with the <a href={WEB_JS_URL}>Web (JS) runtime</a>.
        </p>
        <h2 id="next-steps">Next steps</h2>
        <ul>
          <li><a href={STATE_MACHINE_URL}>State machines</a></li>
          <li><a href={WEB_JS_URL}>Web (JS) runtime</a></li>
        </ul>
      </>
    ),
  };
}

/** The left navigation tree, with the group holding the current page open and the page marked. */
function Sidebar({ current }: { current: string }) {
  return (
    <nav className="site-docs-sidebar" aria-label="Documentation">
      {NAV.map((section) => (
        <div key={section.label} className="site-docs-nav-section">
          <p className="site-docs-nav-heading">{section.label}</p>
          {section.groups.map((group) => {
            const open = group.items.some((item) => item.href === current);
            return (
              <div key={group.label} className="site-docs-nav-group">
                <span className="site-docs-nav-group-label">
                  {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  {group.label}
                </span>
                {open && (
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.label}>
                        {item.href ? (
                          <a href={item.href} className={item.href === current ? 'is-current' : undefined}>{item.label}</a>
                        ) : <span>{item.label}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** A previous or next card at the foot of an article; a plain card when its page is not in the demo. */
function PagerCard({ item, direction }: { item?: NavItem; direction: 'Previous' | 'Next' }) {
  if (!item) return <span />;
  const content = (
    <>
      <small>{direction}</small>
      <strong>{item.label}</strong>
    </>
  );
  const className = `site-docs-pager-card${direction === 'Next' ? ' is-next' : ''}`;
  return item.href ? <a className={className} href={item.href}>{content}</a> : <span className={className}>{content}</span>;
}

/** Rive's documentation: a dark three-column docs site with a nav tree, an article and an outline. */
export default function Docs({ page }: SiteProps) {
  const current = `${page.url.origin}${page.url.pathname}`;
  const doc = docFor(page.url, page.title);
  return (
    <div className="site-docs">
      <header className="site-docs-top">
        <a className="site-docs-wordmark" href={STATE_MACHINE_URL}>rive<span>docs</span></a>
        <div className="site-docs-search" role="search">
          <Search size={15} />
          <span>Search the docs...</span>
          <kbd>⌘K</kbd>
        </div>
        <nav className="site-docs-topnav" aria-label="Site">
          <a href={STATE_MACHINE_URL}>Editor</a>
          <a href={WEB_JS_URL}>Runtimes</a>
          <span>Community</span>
          <span className="site-docs-cta">Open Rive</span>
        </nav>
      </header>
      <div className="site-docs-layout">
        <Sidebar current={current} />
        <main className="site-docs-article">
          <p className="site-docs-crumbs">{doc.section}<ChevronRight size={13} />{doc.group}</p>
          <h1>{doc.title}</h1>
          <p className="site-docs-lead">{doc.lead}</p>
          {doc.body}
          <div className="site-docs-feedback">
            <span>Was this page helpful?</span>
            <button type="button"><ThumbsUp size={14} />Yes</button>
            <button type="button"><ThumbsDown size={14} />No</button>
          </div>
          <div className="site-docs-pager">
            <PagerCard item={doc.previous} direction="Previous" />
            <PagerCard item={doc.next} direction="Next" />
          </div>
        </main>
        <aside className="site-docs-outline" aria-label="On this page">
          <p>On this page</p>
          <ul>
            {doc.headings.map((heading) => (
              <li key={heading.id} className={heading.depth === 3 ? 'is-nested' : undefined}>
                <a href={`#${heading.id}`}>{heading.label}</a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
