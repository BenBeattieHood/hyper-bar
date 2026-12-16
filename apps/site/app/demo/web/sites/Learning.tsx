import { Check, ChevronRight, Circle, CirclePlay, FileText, Lock, Menu, Minus, PencilLine, Plus, Search, Star, UserRound } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Art } from '../shared';
import type { SiteProps } from '../types';
import './Learning.css';

const URLS = {
  bitesize: 'https://www.bbc.co.uk/bitesize/subjects/z826n39',
  fractions: 'https://www.mathsisfun.com/fractions.html',
  gameBased: 'https://en.wikipedia.org/wiki/Game-based_learning',
  khan: 'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic',
  nrich: 'https://nrich.maths.org/primary',
  numberSense: 'https://en.wikipedia.org/wiki/Number_sense',
  play: 'https://en.wikipedia.org/wiki/Learning_through_play',
  puzzles: 'https://www.mathsisfun.com/puzzles/index.html',
  youcubed: 'https://www.youcubed.org/week-inspirational-math/',
};

/** The page's own name, without the site's suffix after the last " - ". */
const shortTitle = (title: string) => title.replace(/\s+-\s+[^-]+$/, '');

/* ------------------------------------------------------------------ Maths is Fun */

/** One pizza slice as an SVG wedge path, from `index` of `count` around a circle of radius `r` at (cx, cy). */
function wedge(index: number, count: number, cx: number, cy: number, r: number): string {
  const angle = (step: number) => ((step / count) * 360 - 90) * (Math.PI / 180);
  const [a0, a1] = [angle(index), angle(index + 1)];
  const large = 360 / count > 180 ? 1 : 0;
  return `M${cx} ${cy} L${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} Z`;
}

/** A pizza cut into equal slices, some of them topped, with buttons to change both counts and the fraction it shows. */
function PizzaFraction() {
  const [slices, setSlices] = useState(8);
  const [shaded, setShaded] = useState(3);
  const changeSlices = (next: number) => {
    const count = Math.min(12, Math.max(2, next));
    setSlices(count);
    setShaded((current) => Math.min(current, count));
  };
  return (
    <div className="site-learn-mif-pizza">
      <svg className="site-learn-mif-pie" viewBox="0 0 240 240" role="img" aria-label={`A pizza with ${shaded} of ${slices} slices topped`}>
        <circle cx="120" cy="120" r="112" fill="#e0a458" />
        {Array.from({ length: slices }, (_, index) => (
          <path
            key={index}
            d={wedge(index, slices, 120, 120, 100)}
            className={index < shaded ? 'is-shaded' : undefined}
            onClick={() => setShaded(index + 1 === shaded ? index : index + 1)}
          />
        ))}
        {Array.from({ length: shaded }, (_, index) => {
          const middle = ((index + 0.5) / slices) * 2 * Math.PI - Math.PI / 2;
          return <circle key={index} cx={120 + 62 * Math.cos(middle)} cy={120 + 62 * Math.sin(middle)} r={Math.min(12, 70 / slices + 4)} fill="#b3261e" pointerEvents="none" />;
        })}
      </svg>
      <div className="site-learn-mif-controls">
        <div className="site-learn-mif-fraction" aria-live="polite">
          <span>{shaded}</span>
          <span>{slices}</span>
        </div>
        <p><b>{shaded}</b> out of <b>{slices}</b> slices have pepperoni.</p>
        <div className="site-learn-mif-stepper">
          <span>Slices</span>
          <button type="button" aria-label="Fewer slices" onClick={() => changeSlices(slices - 1)} disabled={slices <= 2}><Minus size={16} /></button>
          <b>{slices}</b>
          <button type="button" aria-label="More slices" onClick={() => changeSlices(slices + 1)} disabled={slices >= 12}><Plus size={16} /></button>
        </div>
        <div className="site-learn-mif-stepper">
          <span>Shaded</span>
          <button type="button" aria-label="Fewer shaded" onClick={() => setShaded(Math.max(0, shaded - 1))} disabled={shaded <= 0}><Minus size={16} /></button>
          <b>{shaded}</b>
          <button type="button" aria-label="More shaded" onClick={() => setShaded(Math.min(slices, shaded + 1))} disabled={shaded >= slices}><Plus size={16} /></button>
        </div>
        <small>Tip: click a slice to shade up to it.</small>
      </div>
    </div>
  );
}

/** A bar split into `parts` equal pieces with `filled` of them coloured, for comparing equivalent fractions. */
function FractionBar({ parts, filled }: { parts: number; filled: number }) {
  return (
    <div className="site-learn-mif-bar">
      {Array.from({ length: parts }, (_, index) => <span key={index} className={index < filled ? 'is-filled' : undefined} />)}
      <b>{filled}/{parts}</b>
    </div>
  );
}

/** Maths is Fun's fractions lesson: the pizza, numerator and denominator, and equivalent fractions. */
function MifFractions() {
  return (
    <>
      <h1>Fractions</h1>
      <p className="site-learn-mif-intro">A fraction is a part of a whole. Slice a pizza and you get fractions!</p>
      <PizzaFraction />
      <h2>Top and Bottom</h2>
      <p>We write a fraction as two numbers, one above the other:</p>
      <ul>
        <li>The top number is the <b>Numerator</b>. It says how many slices we have.</li>
        <li>The bottom number is the <b>Denominator</b>. It says how many equal slices the whole pizza was cut into.</li>
      </ul>
      <p className="site-learn-mif-remember">Remember: the slices must all be the <b>same size</b>!</p>
      <h2>Equivalent Fractions</h2>
      <p>Some fractions look different but are really the same amount. Each bar below is half filled:</p>
      <div className="site-learn-mif-bars">
        <FractionBar parts={2} filled={1} />
        <FractionBar parts={4} filled={2} />
        <FractionBar parts={8} filled={4} />
      </div>
      <p>So 1/2 = 2/4 = 4/8. We can multiply (or divide) the top and bottom by the same number and the amount does not change.</p>
      <h2>Have a Go</h2>
      <p>
        Practise with the <a href={URLS.khan}>fractions course on Khan Academy</a>, play some <a href={URLS.bitesize}>maths games on BBC Bitesize</a>,
        or try a tricky problem from <a href={URLS.nrich}>NRICH</a>. Then have a go at our <a href={URLS.puzzles}>puzzles</a>.
      </p>
    </>
  );
}

const PUZZLES = [
  { level: 1, name: 'Pizza Fractions', note: 'Share a pizza fairly between friends.', href: URLS.fractions },
  { level: 1, name: 'Magic Square', note: 'Make every row, column and diagonal add to 15.' },
  { level: 2, name: 'Matchstick Squares', note: 'Move three sticks to make three squares.' },
  { level: 2, name: 'River Crossing', note: 'Get the fox, the goose and the corn across.' },
  { level: 2, name: 'Four Fours', note: 'Make every number from 1 to 20 with four 4s.' },
  { level: 3, name: 'Coin Weighing', note: 'Find the fake coin in only two weighings.' },
  { level: 3, name: 'Tower Puzzle', note: 'Move the stack one disc at a time.' },
  { level: 1, name: 'Dots and Boxes', note: 'A classic game for two players.' },
  { level: 3, name: 'Number Snake', note: 'Join the numbers in order without crossing.' },
];

/** Maths is Fun's puzzle index: a grid of colourful puzzle cards with difficulty stars. */
function MifPuzzles() {
  return (
    <>
      <h1>Maths Puzzles</h1>
      <p className="site-learn-mif-intro">Puzzles to make you think! Start with one star and work your way up.</p>
      <div className="site-learn-mif-puzzles">
        {PUZZLES.map((puzzle) => {
          const card = (
            <>
              <Art seed={puzzle.name} className="site-learn-mif-puzzle-art" radius={6} />
              <strong>{puzzle.name}</strong>
              <span>{puzzle.note}</span>
              <em aria-label={`Difficulty ${puzzle.level} of 3`}>
                {[1, 2, 3].map((star) => <Star key={star} size={14} className={star <= puzzle.level ? 'is-on' : undefined} />)}
              </em>
            </>
          );
          return puzzle.href
            ? <a key={puzzle.name} className="site-learn-mif-puzzle" href={puzzle.href}>{card}</a>
            : <span key={puzzle.name} className="site-learn-mif-puzzle">{card}</span>;
        })}
      </div>
      <p>Like puzzles? <a href={URLS.nrich}>NRICH</a> has hundreds more, sorted by age.</p>
    </>
  );
}

/** Maths is Fun: a classic light site with a menu bar, a left nav and the page's lesson or puzzles. */
function MathsIsFun({ page }: SiteProps) {
  const path = page.url.pathname;
  const isFractions = path === '/fractions.html';
  const isPuzzles = path.startsWith('/puzzles');
  return (
    <div className="site-learn site-learn-mif">
      <header className="site-learn-mif-header">
        <a className="site-learn-mif-wordmark" href={URLS.fractions}>
          <span>Maths</span> <span>is</span> <span>Fun</span>
        </a>
        <div className="site-learn-mif-search" role="search"><input aria-label="Search" placeholder="Search" /><Search size={16} /></div>
      </header>
      <nav className="site-learn-mif-menu" aria-label="Main">
        <span>Home</span><span>Algebra</span><span>Data</span><span>Geometry</span><span>Measure</span>
        <a href={URLS.fractions} className={isFractions ? 'is-current' : undefined}>Numbers</a>
        <a href={URLS.puzzles} className={isPuzzles ? 'is-current' : undefined}>Puzzles</a>
        <span>Games</span><span>Dictionary</span><span>Worksheets</span>
      </nav>
      <div className="site-learn-mif-layout">
        <aside className="site-learn-mif-side">
          <p>Numbers</p>
          <ul>
            <li><span>Counting</span></li>
            <li><span>Place Value</span></li>
            <li><a href={URLS.fractions} className={isFractions ? 'is-current' : undefined}>Fractions</a></li>
            <li><span>Decimals</span></li>
            <li><span>Percentages</span></li>
          </ul>
          <p>Activities</p>
          <ul>
            <li><a href={URLS.puzzles} className={isPuzzles ? 'is-current' : undefined}>Puzzles</a></li>
            <li><span>Games</span></li>
            <li><span>Worksheets</span></li>
          </ul>
        </aside>
        <main className="site-learn-mif-main">
          {isFractions ? <MifFractions /> : isPuzzles ? <MifPuzzles /> : (
            <>
              <h1>{shortTitle(page.title)}</h1>
              <p className="site-learn-mif-intro">This page is coming soon. While you wait, why not learn about <a href={URLS.fractions}>fractions</a> or try a <a href={URLS.puzzles}>puzzle</a>?</p>
            </>
          )}
        </main>
      </div>
      <footer className="site-learn-mif-footer">Copyright © 2026 Maths is Fun · Privacy · Contact · Cite this page</footer>
    </div>
  );
}

/* ------------------------------------------------------------------ NRICH */

const PROBLEMS = [
  { age: '5 to 7', level: 1, name: 'Biscuit Sharing', note: 'Four friends and ten biscuits. How can they share fairly?' },
  { age: '5 to 7', level: 2, name: 'Teddy Town', note: 'Place the teddies in the houses so that no two look alike in a row.' },
  { age: '7 to 11', level: 1, name: 'Pizza Halves', note: 'How many different ways can you cut a square pizza in half?' },
  { age: '7 to 11', level: 2, name: 'Number Detective', note: 'Use the clues to track down the mystery number.' },
  { age: '7 to 11', level: 3, name: 'Fraction Wall Race', note: 'A game for two: who will be first to build a complete wall?' },
  { age: '5 to 11', level: 2, name: 'Dotty Patterns', note: 'Continue the pattern of dots. What do you notice?' },
];

/** A row of up to three stars showing a problem's challenge level. */
const ChallengeLevel = ({ level }: { level: number }) => (
  <span className="site-learn-nrich-level" aria-label={`Challenge level ${level}`}>
    Challenge level {[1, 2, 3].map((star) => <Star key={star} size={13} className={star <= level ? 'is-on' : undefined} />)}
  </span>
);

/** NRICH's primary hub: a tidy academic page of problem cards filtered by age range. */
function Nrich({ page }: SiteProps) {
  const [age, setAge] = useState('All ages');
  const heading = page.url.pathname.replace(/\/$/, '') === '/primary' ? 'Fun maths problems' : shortTitle(page.title);
  const shown = PROBLEMS.filter((problem) => {
    if (age === 'All ages') return true;
    const [low, high] = problem.age.split(' to ').map(Number) as [number, number];
    const [from, to] = age.replace('Ages ', '').split(' to ').map(Number) as [number, number];
    return low < to && high > from;
  });
  return (
    <div className="site-learn site-learn-nrich">
      <header className="site-learn-nrich-header">
        <a className="site-learn-nrich-wordmark" href={URLS.nrich}>NRICH<small>enriching mathematics</small></a>
        <div className="site-learn-nrich-search" role="search"><Search size={16} /><input aria-label="Search NRICH" placeholder="Search NRICH" /></div>
      </header>
      <nav className="site-learn-nrich-nav" aria-label="Main">
        <a href={URLS.nrich} className="is-current">Primary</a>
        <span>Secondary</span><span>Post-16</span><span>Teachers</span><span>Families</span><span>About</span>
      </nav>
      <main className="site-learn-nrich-main">
        <p className="site-learn-nrich-crumbs">Home <ChevronRight size={12} /> Primary</p>
        <h1>{heading}</h1>
        <p className="site-learn-nrich-lede">
          Problems with more than one answer and more than one way in. Each one comes with notes for adults and solutions sent in by pupils.
        </p>
        <div className="site-learn-nrich-filters" role="group" aria-label="Age range">
          {['All ages', 'Ages 5 to 7', 'Ages 7 to 11'].map((option) => (
            <button key={option} type="button" aria-pressed={age === option} onClick={() => setAge(option)}>{option}</button>
          ))}
        </div>
        <div className="site-learn-nrich-layout">
          <div className="site-learn-nrich-cards">
            {shown.map((problem) => (
              <article key={problem.name} className="site-learn-nrich-card">
                <Art seed={`nrich ${problem.name}`} className="site-learn-nrich-art" />
                <div className="site-learn-nrich-body">
                  <h2>{problem.name}</h2>
                  <p>{problem.note}</p>
                  <footer>
                    <span className="site-learn-nrich-age">Age {problem.age}</span>
                    <ChallengeLevel level={problem.level} />
                  </footer>
                </div>
              </article>
            ))}
          </div>
          <aside className="site-learn-nrich-aside">
            <h2>For families</h2>
            <p>Short games and puzzles to enjoy together at home. Try sharing a <a href={URLS.fractions}>pizza in fractions</a> first.</p>
            <h2>Why problem solving?</h2>
            <ul>
              <li><a href={URLS.numberSense}>Number sense</a></li>
              <li><a href={URLS.play}>Learning through play</a></li>
              <li><a href={URLS.youcubed}>A Week of Inspirational Math</a></li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ Khan Academy */

const UNITS = [
  { name: 'Intro to multiplication', progress: 100 },
  { name: 'Multiply 1- and 2-digit numbers', progress: 100 },
  { name: 'Intro to division', progress: 80 },
  { name: 'Fraction arithmetic', progress: 35, current: true },
  { name: 'Decimals', progress: 0 },
  { name: 'Negative numbers', progress: 0 },
];

const LESSONS = [
  {
    name: 'Adding and subtracting fractions with like denominators',
    items: [
      { kind: 'video', name: 'Adding fractions with like denominators', done: true },
      { kind: 'video', name: 'Subtracting fractions with like denominators', done: true },
      { kind: 'exercise', name: 'Add and subtract fractions: like denominators', done: true },
    ],
  },
  {
    name: 'Mixed numbers',
    items: [
      { kind: 'article', name: 'Writing mixed numbers as fractions', done: false },
      { kind: 'exercise', name: 'Add and subtract mixed numbers', done: false },
    ],
  },
  {
    name: 'Multiplying fractions by whole numbers',
    items: [
      { kind: 'video', name: 'Multiplying a fraction by a whole number', done: false },
      { kind: 'exercise', name: 'Multiply fractions by whole numbers', done: false },
    ],
  },
];

const SKILLS = [
  { level: 'Proficient', name: 'Add and subtract fractions: like denominators' },
  { level: 'Not started', name: 'Add and subtract mixed numbers' },
  { level: 'Not started', name: 'Multiply fractions by whole numbers' },
];

/** The icon Khan Academy shows beside a lesson item of `kind`. */
function KhanItemIcon({ kind }: { kind: string }) {
  if (kind === 'video') return <CirclePlay size={18} />;
  if (kind === 'article') return <FileText size={18} />;
  return <PencilLine size={18} />;
}

/** Khan Academy's unit page: a course sidebar with progress, a mastery bar, "Up next" skills and lessons. */
function Khan({ page }: SiteProps) {
  const unit = page.url.pathname.includes('fraction') ? 'Fraction arithmetic' : shortTitle(page.title);
  return (
    <div className="site-learn site-learn-khan">
      <header className="site-learn-khan-header">
        <span className="site-learn-khan-explore">Explore <ChevronRight size={14} /></span>
        <div className="site-learn-khan-search" role="search"><Search size={16} /><input aria-label="Search" placeholder="Search" /></div>
        <a className="site-learn-khan-wordmark" href={URLS.khan}>Khan Academy</a>
        <span className="site-learn-khan-link">Donate</span>
        <span className="site-learn-khan-user"><UserRound size={18} />Alex</span>
      </header>
      <div className="site-learn-khan-layout">
        <aside className="site-learn-khan-side">
          <div className="site-learn-khan-course">
            <small>Math</small>
            <strong>Arithmetic</strong>
            <span>4,200 possible mastery points</span>
          </div>
          <ol>
            {UNITS.map((item, index) => (
              <li key={item.name} className={item.current ? 'is-current' : undefined}>
                {item.current ? <a href={URLS.khan}><small>Unit {index + 1}</small>{item.name}</a> : <span><small>Unit {index + 1}</small>{item.name}</span>}
                <i style={{ '--progress': `${item.progress}%` } as CSSProperties} aria-hidden="true" />
              </li>
            ))}
          </ol>
        </aside>
        <main className="site-learn-khan-main">
          <p className="site-learn-khan-crumbs">Arithmetic <ChevronRight size={12} /> Unit 4</p>
          <h1>{unit}</h1>
          <div className="site-learn-khan-mastery">
            <div>
              <strong>Unit mastery: 35%</strong>
              <span>Level up on all the skills in this unit and collect up to 600 mastery points!</span>
            </div>
            <div className="site-learn-khan-bar" aria-hidden="true">
              <i className="is-mastered" style={{ flex: 1 }} />
              <i className="is-proficient" style={{ flex: 2 }} />
              <i className="is-familiar" style={{ flex: 1 }} />
              <i className="is-attempted" style={{ flex: 1 }} />
              <i className="is-none" style={{ flex: 5 }} />
            </div>
            <ul className="site-learn-khan-legend">
              <li><i className="is-mastered" />Mastered</li>
              <li><i className="is-proficient" />Proficient</li>
              <li><i className="is-familiar" />Familiar</li>
              <li><i className="is-attempted" />Attempted</li>
              <li><i className="is-none" />Not started</li>
            </ul>
          </div>
          <h2>Up next for you</h2>
          <div className="site-learn-khan-next">
            {SKILLS.map((skill, index) => (
              <div key={skill.name} className="site-learn-khan-skill">
                <small>{skill.level}</small>
                <strong>{skill.name}</strong>
                <span>Get 3 of 4 questions to level up!</span>
                <button type="button" className={index === 1 ? 'is-primary' : undefined}>{index === 1 ? 'Start' : 'Practice'}</button>
              </div>
            ))}
          </div>
          {LESSONS.map((lesson) => (
            <section key={lesson.name} className="site-learn-khan-lesson">
              <h3>{lesson.name}</h3>
              <ul>
                {lesson.items.map((item) => (
                  <li key={item.name}>
                    <KhanItemIcon kind={item.kind} />
                    <span>{item.name}</span>
                    {item.done ? <Check size={16} className="is-done" /> : <Circle size={14} className="is-todo" />}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section className="site-learn-khan-lesson">
            <h3>Unit test</h3>
            <ul>
              <li><Lock size={18} /><span>Test your knowledge of all skills in this unit</span><Circle size={14} className="is-todo" /></li>
            </ul>
          </section>
          <p className="site-learn-khan-more">
            Want a picture of what a fraction is first? See <a href={URLS.fractions}>fractions on Maths is Fun</a>, or warm up with <a href={URLS.bitesize}>Bitesize games</a>.
          </p>
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ BBC Bitesize */

const GAMES = [
  { key: 'KS2', name: 'Fraction Pizza Party', note: 'Top pizzas with the right fraction before the oven pings.', color: '#ff5a36' },
  { key: 'KS2', name: 'Times Table Tumble', note: 'Catch the falling answers in the right basket.', color: '#7a3cf0' },
  { key: 'KS1', name: 'Shape Explorers', note: 'Find hidden 2D and 3D shapes in a jungle.', color: '#00a37a' },
  { key: 'KS2', name: 'Number Line Leap', note: 'Help the frog hop to each decimal.', color: '#0d7cf2' },
  { key: 'KS1', name: 'Coin Count Café', note: 'Give customers the right change.', color: '#f5a300' },
  { key: 'KS2', name: 'Pattern Rocket', note: 'Fuel the rocket by finishing each sequence.', color: '#e7337a' },
  { key: 'KS2', name: 'Measure Maze', note: 'Convert units to unlock each door.', color: '#14869b' },
  { key: 'KS1', name: 'Counting Carnival', note: 'Count, add and win prizes at the fair.', color: '#9c2f9f' },
];

/** BBC Bitesize's maths games page: a bold dark header and a grid of colourful game tiles. */
function Bitesize({ page }: SiteProps) {
  const [stage, setStage] = useState<'All' | 'KS1' | 'KS2'>('All');
  const heading = page.url.pathname.startsWith('/bitesize/subjects/z826n39') ? 'Maths games' : shortTitle(page.title);
  return (
    <div className="site-learn site-learn-bite">
      <div className="site-learn-bite-bbc">
        <span className="site-learn-bite-bbc-word">BBC</span>
        <nav aria-label="BBC">
          <span>Home</span><span>News</span><span>Sport</span><span>Weather</span><span>iPlayer</span><span>Sounds</span>
          <span className="is-current">Bitesize</span>
        </nav>
        <span className="site-learn-bite-bbc-search"><Search size={16} />Search BBC</span>
      </div>
      <header className="site-learn-bite-header">
        <a className="site-learn-bite-wordmark" href={URLS.bitesize}>Bitesize</a>
        <nav aria-label="Bitesize">
          <span>Primary</span><span>Secondary</span><span>Study support</span><span>Careers</span><span>Teachers</span>
        </nav>
        <Menu size={22} className="site-learn-bite-menu" />
      </header>
      <section className="site-learn-bite-hero">
        <p>KS1 and KS2 <ChevronRight size={14} /> Maths</p>
        <h1>{heading}</h1>
        <span>Play games that bring numbers, shapes and measures to life.</span>
      </section>
      <main className="site-learn-bite-main">
        <div className="site-learn-bite-filters" role="group" aria-label="Key stage">
          {(['All', 'KS1', 'KS2'] as const).map((option) => (
            <button key={option} type="button" aria-pressed={stage === option} onClick={() => setStage(option)}>
              {option === 'All' ? 'All games' : option}
            </button>
          ))}
        </div>
        <div className="site-learn-bite-grid">
          {GAMES.filter((game) => stage === 'All' || game.key === stage).map((game, index) => (
            <span key={game.name} className="site-learn-bite-tile" style={{ background: game.color }}>
              <span className="site-learn-bite-shapes" aria-hidden="true">
                <i style={{ left: `${10 + ((index * 23) % 50)}%` }} />
                <i />
                <i />
              </span>
              <span className="site-learn-bite-tile-text">
                <small>GAME · {game.key}</small>
                <strong>{game.name}</strong>
                <span>{game.note}</span>
              </span>
            </span>
          ))}
        </div>
        <section className="site-learn-bite-more">
          <h2>More maths to explore</h2>
          <div>
            <a href={URLS.fractions}>What are fractions?</a>
            <a href={URLS.nrich}>Maths problems to solve together</a>
            <a href={URLS.youcubed}>A week of inspiring maths</a>
            <a href={URLS.gameBased}>Why games help us learn</a>
          </div>
        </section>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ youcubed */

const BANDS = ['K-2', '3-5', '6-8', '9-12'] as const;

const DAYS = [
  { title: 'Every brain can grow', task: 'Build a growing pattern with cubes and describe how it changes.', color: '#ff6b4a' },
  { title: 'Picture it', task: 'Draw a fraction three different ways and compare drawings with a partner.', color: '#ffb020' },
  { title: 'Learning from mistakes', task: 'Find the most interesting mistake in a solution and explain it.', color: '#2bb673' },
  { title: 'Deep, not fast', task: 'Spend a whole lesson on one open question about squares.', color: '#2a9df4' },
  { title: 'Spotting patterns', task: 'Explore the hidden patterns in a 100 grid with colours.', color: '#9b5de5' },
];

/** youcubed's Week of Inspirational Math: a bright hero, grade bands and day-by-day lesson cards. */
function Youcubed({ page }: SiteProps) {
  const [band, setBand] = useState<(typeof BANDS)[number]>('3-5');
  const isWeek = page.url.pathname.startsWith('/week-inspirational-math');
  return (
    <div className="site-learn site-learn-yc">
      <header className="site-learn-yc-header">
        <a className="site-learn-yc-wordmark" href={URLS.youcubed}>you<span>cubed</span></a>
        <nav aria-label="Main">
          <span>Tasks</span><span>Courses</span><span>Research</span>
          <a href={URLS.youcubed} className="is-current">Week of Inspirational Math</a>
          <span>Resources</span>
        </nav>
        <span className="site-learn-yc-cta">Join our community</span>
      </header>
      <section className="site-learn-yc-hero">
        <h1>{isWeek ? 'Week of Inspirational Math' : shortTitle(page.title)}</h1>
        <p>Five free lessons that open up maths as visual, creative and connected. Pick a grade band and start any day.</p>
        <div className="site-learn-yc-bands" role="group" aria-label="Grade band">
          {BANDS.map((option) => (
            <button key={option} type="button" aria-pressed={band === option} onClick={() => setBand(option)}>Grades {option}</button>
          ))}
        </div>
      </section>
      <main className="site-learn-yc-main">
        <h2>Week 1 · Grades {band}</h2>
        <div className="site-learn-yc-cards">
          {DAYS.map((day, index) => (
            <article key={day.title} className="site-learn-yc-card">
              <div className="site-learn-yc-card-top" style={{ background: day.color }}>
                <span>Day {index + 1}</span>
                <i aria-hidden="true" />
              </div>
              <div className="site-learn-yc-card-body">
                <small>Week 1 Day {index + 1}</small>
                <h3>{day.title}</h3>
                <p>{day.task}</p>
                <footer><span>Grades {band}</span><span>{40 + index * 5} min</span></footer>
              </div>
            </article>
          ))}
        </div>
        <section className="site-learn-yc-research">
          <h2>The ideas behind the week</h2>
          <p>
            These lessons build <a href={URLS.numberSense}>number sense</a> through visual, playful tasks, in the spirit of <a href={URLS.play}>learning through play</a>.
            Want more? Try <a href={URLS.nrich}>problems from NRICH</a> or <a href={URLS.puzzles}>a puzzle a day</a>.
          </p>
        </section>
      </main>
    </div>
  );
}

/** A learning site by host: Maths is Fun, NRICH, Khan Academy, BBC Bitesize or youcubed, each in its own look. */
export default function Learning(props: SiteProps) {
  const host = props.page.url.hostname.replace(/^www\./, '');
  if (host === 'mathsisfun.com') return <MathsIsFun {...props} />;
  if (host === 'khanacademy.org') return <Khan {...props} />;
  if (host === 'bbc.co.uk') return <Bitesize {...props} />;
  if (host === 'youcubed.org') return <Youcubed {...props} />;
  return <Nrich {...props} />;
}
