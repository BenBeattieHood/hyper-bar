import { ChevronDown, Maximize2, Plus, Search, Star } from 'lucide-react';
import { useId, useState, type PointerEvent } from 'react';
import { Art, seed } from '../shared';
import type { SiteProps } from '../types';
import './Quote.css';

const NVDA = 'https://finance.yahoo.com/quote/NVDA/';
const AAPL = 'https://finance.yahoo.com/quote/AAPL/';
const CHART = 'https://www.tradingview.com/chart/';
const ARTICLE = 'https://www.bloomberg.com/news/articles/stocks-edge-higher-as-chipmakers-rally';
const BLOOMBERG = 'https://www.bloomberg.com/markets';
const REUTERS = 'https://www.reuters.com/markets/';
const CNBC = 'https://www.cnbc.com/markets/';
const FT = 'https://www.ft.com/markets';
const MARKETWATCH = 'https://www.marketwatch.com/';

const RANGES = ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'Max'] as const;
type Range = (typeof RANGES)[number];

/** Spreads `labels` evenly along an axis, each at the middle of its share. */
const even = (labels: string[]): [string, number][] => labels.map((label, index) => [label, (index + 0.5) / labels.length]);

/** How each range draws: how many points, how much it wanders and what its time axis reads. */
const RANGE_SHAPES: Record<Range, { points: number; wander: number; labels: [string, number][] }> = {
  // A trading day runs from 9:30 AM to 4 PM, 390 minutes.
  '1D': { points: 79, wander: 0.018, labels: [['10 AM', 30 / 390], ['11 AM', 90 / 390], ['12 PM', 150 / 390], ['1 PM', 210 / 390], ['2 PM', 270 / 390], ['3 PM', 330 / 390]] },
  '5D': { points: 130, wander: 0.03, labels: even(['Dec 4', 'Dec 7', 'Dec 8', 'Dec 9', 'Dec 10']) },
  '1M': { points: 22, wander: 0.05, labels: even(['Nov 13', 'Nov 20', 'Nov 27', 'Dec 4']) },
  '6M': { points: 126, wander: 0.1, labels: even(['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) },
  YTD: { points: 236, wander: 0.13, labels: even(['Feb', 'Apr', 'Jun', 'Aug', 'Oct', 'Dec']) },
  '1Y': { points: 252, wander: 0.14, labels: even(['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov']) },
  '5Y': { points: 260, wander: 0.28, labels: even(['2022', '2023', '2024', '2025', '2026']) },
  Max: { points: 300, wander: 0.45, labels: even(['2000', '2005', '2010', '2015', '2020', '2025']) },
};

interface NewsItem {
  source: string;
  href: string;
  minutes: number;
  headline: string;
}

interface Security {
  symbol: string;
  /** The company's name, or the symbol itself when the demo does not know it. */
  name: string;
  exchange: string;
  price: number;
  previousClose: number;
  afterHours: number;
  /** Key statistics, shown in two columns of eight. */
  stats: [string, string][];
  /** How far the price has risen over each range longer than a day, as a fraction. */
  returns: Record<Exclude<Range, '1D'>, number>;
  news: NewsItem[];
}

const NVIDIA: Security = {
  symbol: 'NVDA',
  name: 'NVIDIA Corporation',
  exchange: 'NasdaqGS - Nasdaq Real Time Price',
  price: 138.42,
  previousClose: 135.24,
  afterHours: 138.9,
  stats: [
    ['Previous Close', '135.24'],
    ['Open', '135.90'],
    ['Bid', '138.40 x 300'],
    ['Ask', '138.45 x 200'],
    ["Day's Range", '135.12 - 139.05'],
    ['52 Week Range', '86.62 - 152.89'],
    ['Volume', '212,483,904'],
    ['Avg. Volume', '245,118,320'],
    ['Market Cap (intraday)', '3.389T'],
    ['Beta (5Y Monthly)', '1.66'],
    ['PE Ratio (TTM)', '54.71'],
    ['EPS (TTM)', '2.53'],
    ['Earnings Date', 'Feb 24, 2027'],
    ['Forward Dividend & Yield', '0.04 (0.03%)'],
    ['Ex-Dividend Date', 'Dec 4, 2026'],
    ['1y Target Est', '168.20'],
  ],
  returns: { '5D': 0.041, '1M': 0.068, '6M': 0.214, YTD: 0.482, '1Y': 0.553, '5Y': 7.8, Max: 380 },
  news: [
    { source: 'Bloomberg', href: ARTICLE, minutes: 18, headline: 'Stocks edge higher as chipmakers rally' },
    { source: 'MarketWatch', href: MARKETWATCH, minutes: 34, headline: 'Nvidia shares lead chipmakers higher for a third session' },
    { source: 'CNBC', href: CNBC, minutes: 71, headline: 'Technical view: where the chip rally meets resistance' },
    { source: 'Reuters', href: REUTERS, minutes: 126, headline: 'Chip stocks extend gains as volumes stay firm on up days' },
    { source: 'Financial Times', href: FT, minutes: 215, headline: 'Why a narrow rally need not be a fragile one' },
    { source: 'Bloomberg', href: BLOOMBERG, minutes: 300, headline: 'Five charts that explain this year\'s market run' },
  ],
};

const APPLE: Security = {
  symbol: 'AAPL',
  name: 'Apple Inc.',
  exchange: 'NasdaqGS - Nasdaq Real Time Price',
  price: 241.86,
  previousClose: 242.3,
  afterHours: 242.05,
  stats: [
    ['Previous Close', '242.30'],
    ['Open', '242.71'],
    ['Bid', '241.80 x 400'],
    ['Ask', '241.92 x 300'],
    ["Day's Range", '240.95 - 243.62'],
    ['52 Week Range', '178.12 - 250.80'],
    ['Volume', '38,412,550'],
    ['Avg. Volume', '47,903,110'],
    ['Market Cap (intraday)', '3.656T'],
    ['Beta (5Y Monthly)', '1.24'],
    ['PE Ratio (TTM)', '39.73'],
    ['EPS (TTM)', '6.09'],
    ['Earnings Date', 'Jan 28, 2027'],
    ['Forward Dividend & Yield', '1.04 (0.43%)'],
    ['Ex-Dividend Date', 'Nov 9, 2026'],
    ['1y Target Est', '252.40'],
  ],
  returns: { '5D': -0.012, '1M': 0.031, '6M': 0.118, YTD: 0.093, '1Y': 0.142, '5Y': 1.04, Max: 1150 },
  news: [
    { source: 'MarketWatch', href: MARKETWATCH, minutes: 52, headline: 'Apple shares hold steady as the tech rally broadens' },
    { source: 'Bloomberg', href: ARTICLE, minutes: 18, headline: 'Stocks edge higher as chipmakers rally' },
    { source: 'Reuters', href: REUTERS, minutes: 104, headline: 'Hardware suppliers join the technology advance' },
    { source: 'CNBC', href: CNBC, minutes: 190, headline: 'Large technology names trade in a tight range into year end' },
    { source: 'Financial Times', href: FT, minutes: 260, headline: 'The quiet return of the patient shareholder' },
    { source: 'Bloomberg', href: BLOOMBERG, minutes: 345, headline: 'Retail traders return to options markets in growing numbers' },
  ],
};

/** A random number source that always gives the same numbers for the same `text`. */
function random(text: string): () => number {
  let state = seed(text) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plausible invented figures for a symbol the demo does not know. */
function inventedSecurity(symbol: string): Security {
  const next = random(symbol);
  const price = Math.round((15 + next() * 380) * 100) / 100;
  const previousClose = Math.round(price / (1 + (next() - 0.5) * 0.06) * 100) / 100;
  const low = price * (0.6 + next() * 0.2);
  const high = price * (1.05 + next() * 0.25);
  const volume = Math.round(2e6 + next() * 4e7);
  const money = (value: number) => value.toFixed(2);
  const name = symbol === '^GSPC' ? 'S&P 500' : symbol;
  return {
    symbol,
    name,
    exchange: symbol.startsWith('^') ? 'SNP - Real Time Price' : 'NYSE - Delayed Quote',
    price,
    previousClose,
    afterHours: Math.round(price * (1 + (next() - 0.5) * 0.01) * 100) / 100,
    stats: [
      ['Previous Close', money(previousClose)],
      ['Open', money((price + previousClose) / 2)],
      ['Bid', `${money(price - 0.02)} x 100`],
      ['Ask', `${money(price + 0.03)} x 200`],
      ["Day's Range", `${money(Math.min(price, previousClose) * 0.99)} - ${money(Math.max(price, previousClose) * 1.01)}`],
      ['52 Week Range', `${money(low)} - ${money(high)}`],
      ['Volume', volume.toLocaleString('en-US')],
      ['Avg. Volume', Math.round(volume * (0.8 + next() * 0.5)).toLocaleString('en-US')],
      ['Market Cap (intraday)', `${(5 + next() * 300).toFixed(3)}B`],
      ['Beta (5Y Monthly)', (0.6 + next() * 1.2).toFixed(2)],
      ['PE Ratio (TTM)', (8 + next() * 40).toFixed(2)],
      ['EPS (TTM)', (price / (8 + next() * 40)).toFixed(2)],
      ['Earnings Date', 'Feb 10, 2027'],
      ['Forward Dividend & Yield', 'N/A (N/A)'],
      ['Ex-Dividend Date', '--'],
      ['1y Target Est', money(price * (1.05 + next() * 0.2))],
    ],
    returns: {
      '5D': (next() - 0.45) * 0.08,
      '1M': (next() - 0.4) * 0.15,
      '6M': (next() - 0.35) * 0.4,
      YTD: (next() - 0.3) * 0.6,
      '1Y': (next() - 0.3) * 0.7,
      '5Y': next() * 2,
      Max: 2 + next() * 30,
    },
    news: [
      { source: 'Bloomberg', href: ARTICLE, minutes: 18, headline: 'Stocks edge higher as chipmakers rally' },
      { source: 'Reuters', href: REUTERS, minutes: 65, headline: `What to watch in ${name} as the year winds down` },
      { source: 'MarketWatch', href: MARKETWATCH, minutes: 140, headline: 'Small caps lag as investors favour the largest technology names' },
      { source: 'CNBC', href: CNBC, minutes: 260, headline: 'Retail traders return to options markets in growing numbers' },
    ],
  };
}

/** The security a quote address names: `/quote/NVDA/` is NVIDIA. */
function securityFor(url: URL): Security {
  const [first, second] = url.pathname.split('/').filter(Boolean);
  const symbol = first === 'quote' && second ? decodeURIComponent(second).toUpperCase() : '^GSPC';
  if (symbol === 'NVDA') return NVIDIA;
  if (symbol === 'AAPL') return APPLE;
  return inventedSecurity(symbol);
}

/**
 * Prices across a range: a pseudo-random walk seeded by the symbol and range,
 * pinned to start at `start` and end at `end`, wandering in proportion to the range's length.
 */
function series(key: string, points: number, wander: number, start: number, end: number): number[] {
  const next = random(key);
  const walk = [0];
  for (let index = 1; index < points; index += 1) walk.push(walk[index - 1]! + next() - 0.5);
  const last = walk[points - 1]!;
  const from = Math.log(start);
  const to = Math.log(end);
  return walk.map((step, index) => {
    const along = index / (points - 1);
    const bridge = ((step - last * along) / Math.sqrt(points)) * wander * 4;
    return Math.exp(from + (to - from) * along + bridge);
  });
}

/** A price with two decimals and thousands separators. */
const money = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A signed percentage change, such as `+2.35%`. */
const percentText = (from: number, to: number) => `${to >= from ? '+' : '-'}${Math.abs(((to - from) / from) * 100).toFixed(2)}%`;

/** A signed change and percentage, such as `+3.18 (+2.35%)`. */
const changeText = (from: number, to: number) => `${to >= from ? '+' : '-'}${money(Math.abs(to - from))} (${percentText(from, to)})`;

/** A tidy step for a price axis spanning `span` in about four steps. */
function axisStep(span: number): number {
  const raw = span / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((step) => step >= raw)!;
}

/** The time a point of a one-day chart stands for, at five minutes a point from 9:30 AM. */
function dayTime(index: number): string {
  const minutes = 9 * 60 + 30 + index * 5;
  const hour = Math.floor(minutes / 60);
  return `${hour > 12 ? hour - 12 : hour}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

/** The price chart: a line over the chosen range with a price axis, a time axis and a hover readout. */
function PriceChart({ security, range }: { security: Security; range: Range }) {
  const [hover, setHover] = useState<number>();
  const shape = RANGE_SHAPES[range];
  const start = range === '1D' ? security.previousClose : security.price / (1 + security.returns[range]);
  const values = series(`${security.symbol}:${range}`, shape.points, shape.wander, start, security.price);
  const up = security.price >= start;
  const low = Math.min(...values, start);
  const high = Math.max(...values, start);
  const pad = (high - low) * 0.08;
  const step = axisStep(high - low + pad * 2);
  const bottom = Math.floor((low - pad) / step) * step;
  const top = Math.ceil((high + pad) / step) * step;
  const y = (value: number) => ((top - value) / (top - bottom)) * 100;
  const x = (index: number) => (index / (values.length - 1)) * 100;
  const line = values.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(2)},${y(value).toFixed(2)}`).join('');
  const ticks: number[] = [];
  for (let tick = bottom; tick <= top + step / 2; tick += step) ticks.push(tick);
  const gradient = `site-quote-fill-${useId().replace(/:/g, '')}`;

  /** Picks the point under the pointer for the readout. */
  const track = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const along = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setHover(Math.round(along * (values.length - 1)));
  };

  return (
    <div className={`site-quote-chart ${up ? 'is-up' : 'is-down'}`}>
      <div className="site-quote-plot" onPointerMove={track} onPointerLeave={() => setHover(undefined)}>
        {ticks.map((tick) => <span key={tick} className="site-quote-grid" style={{ top: `${y(tick)}%` }} />)}
        {range === '1D' && <span className="site-quote-baseline" style={{ top: `${y(start)}%` }} />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label={`${security.symbol} price, ${range}`} role="img">
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line}L100,100L0,100Z`} fill={`url(#${gradient})`} stroke="none" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        {hover !== undefined && (
          <>
            <span className="site-quote-cursor" style={{ left: `${x(hover)}%` }} />
            <span className="site-quote-dot" style={{ left: `${x(hover)}%`, top: `${y(values[hover]!)}%` }} />
            <span className="site-quote-readout" style={{ left: `${Math.min(86, Math.max(14, x(hover)))}%` }}>
              <strong>{money(values[hover]!)}</strong>
              {range === '1D' && <span>{dayTime(hover)}</span>}
            </span>
          </>
        )}
      </div>
      <div className="site-quote-axis" aria-hidden="true">
        {ticks.map((tick) => <span key={tick} style={{ top: `${y(tick)}%` }}>{money(tick)}</span>)}
        <span className="site-quote-axis-price" style={{ top: `${y(security.price)}%` }}>{money(security.price)}</span>
      </div>
      <div className="site-quote-times" aria-hidden="true">
        {shape.labels.map(([label, along]) => <span key={label} style={{ left: `${along * 100}%` }}>{label}</span>)}
      </div>
    </div>
  );
}

/** A tiny line of a market's day, for the summary strip. */
function Spark({ name, up }: { name: string; up: boolean }) {
  const values = series(`strip:${name}`, 30, 0.02, 100, up ? 101 : 99);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const points = values.map((value, index) => `${((index / 29) * 56).toFixed(1)},${(22 - ((value - low) / (high - low)) * 20).toFixed(1)}`).join(' ');
  return (
    <svg className="site-quote-spark" viewBox="0 0 56 24" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </svg>
  );
}

const SUMMARY = [
  { name: 'S&P 500', value: '6,104.22', change: '+29.14 (+0.48%)', up: true },
  { name: 'Dow 30', value: '44,182.65', change: '+136.20 (+0.31%)', up: true },
  { name: 'Nasdaq', value: '20,118.40', change: '+173.55 (+0.87%)', up: true },
  { name: 'Russell 2000', value: '2,301.17', change: '-5.06 (-0.22%)', up: false },
  { name: 'Crude Oil', value: '71.24', change: '-0.78 (-1.08%)', up: false },
  { name: 'Gold', value: '2,684.50', change: '+9.70 (+0.36%)', up: true },
];

const PEERS = [
  { symbol: 'NVDA', name: 'NVIDIA Corporation', price: '138.42', percent: '+2.35%', up: true, href: NVDA },
  { symbol: 'AAPL', name: 'Apple Inc.', price: '241.86', percent: '-0.18%', up: false, href: AAPL },
  { symbol: 'AMD', name: 'Advanced Micro Devices', price: '131.07', percent: '+1.42%', up: true },
  { symbol: 'MSFT', name: 'Microsoft Corporation', price: '446.95', percent: '+0.37%', up: true },
  { symbol: 'AVGO', name: 'Broadcom Inc.', price: '172.38', percent: '+1.96%', up: true },
  { symbol: 'TSLA', name: 'Tesla, Inc.', price: '389.22', percent: '-0.86%', up: false },
];

const TABS = ['Summary', 'News', 'Research', 'Chart', 'Community', 'Statistics', 'Historical Data', 'Profile', 'Financials', 'Analysis', 'Options', 'Holders'];

/** How long ago a news item ran, as Yahoo words it. */
const ago = (minutes: number) => (minutes < 60 ? `${minutes} minutes ago` : `${Math.floor(minutes / 60)} hour${minutes >= 120 ? 's' : ''} ago`);

/** A Yahoo Finance quote page: price, a range-switchable chart, key statistics and related news. */
export default function Quote({ page }: SiteProps) {
  const security = securityFor(page.url);
  const [range, setRange] = useState<Range>('1D');
  const [following, setFollowing] = useState(false);
  const up = security.price >= security.previousClose;
  const rangeStart = range === '1D' ? security.previousClose : security.price / (1 + security.returns[range]);
  const heading = security.name === security.symbol ? security.symbol : `${security.name} (${security.symbol})`;
  return (
    <div className="site-quote">
      <header className="site-quote-header">
        <span className="site-quote-wordmark">yahoo<span>/</span>finance</span>
        <div className="site-quote-search" role="search">
          <input aria-label="Search for news, symbols or companies" placeholder="Search for news, symbols or companies" />
          <span className="site-quote-search-button"><Search size={18} strokeWidth={2.25} /></span>
        </div>
        <span className="site-quote-account">
          <span>News</span>
          <button type="button">Sign in</button>
        </span>
      </header>
      <nav className="site-quote-nav" aria-label="Finance">
        {['My Portfolio', 'News', 'Markets', 'Research', 'Personal Finance', 'Videos', 'Watch Now'].map((item) => <span key={item}>{item}</span>)}
      </nav>
      <div className="site-quote-summary" aria-label="Markets">
        {SUMMARY.map((entry) => (
          <span key={entry.name} className={`site-quote-index ${entry.up ? 'is-up' : 'is-down'}`}>
            <span>
              <strong>{entry.name}</strong>
              <span>{entry.value}</span>
              <span className="site-quote-move">{entry.change}</span>
            </span>
            <Spark name={entry.name} up={entry.up} />
          </span>
        ))}
      </div>
      <div className="site-quote-tabs" role="presentation">
        {TABS.map((tab, index) => <span key={tab} className={index === 0 ? 'is-current' : undefined}>{tab}</span>)}
      </div>
      <main className="site-quote-main">
        <section className="site-quote-title">
          <p className="site-quote-exchange">{security.exchange} • USD</p>
          <div className="site-quote-name">
            <h1>{heading}</h1>
            <button type="button" className={following ? 'is-following' : undefined} aria-pressed={following} onClick={() => setFollowing(!following)}>
              <Star size={15} strokeWidth={2} fill={following ? 'currentColor' : 'none'} /> {following ? 'Following' : 'Follow'}
            </button>
            <button type="button"><Plus size={15} strokeWidth={2} /> Compare</button>
          </div>
          <div className="site-quote-prices">
            <span className={up ? 'is-up' : 'is-down'}>
              <strong className="site-quote-price">{money(security.price)}</strong>
              <span className="site-quote-move is-big">{changeText(security.previousClose, security.price)}</span>
              <span className="site-quote-when">At close: December 10 at 4:00:00 PM EST</span>
            </span>
            <span className={security.afterHours >= security.price ? 'is-up' : 'is-down'}>
              <strong className="site-quote-after">{money(security.afterHours)}</strong>
              <span className="site-quote-move">{changeText(security.price, security.afterHours)}</span>
              <span className="site-quote-when">After hours: December 10 at 7:59:58 PM EST</span>
            </span>
          </div>
        </section>
        <div className="site-quote-columns">
          <div>
            <section className="site-quote-card">
              <div className="site-quote-toolbar">
                <div className="site-quote-ranges" role="tablist" aria-label="Chart range">
                  {RANGES.map((item) => (
                    <button key={item} type="button" role="tab" aria-selected={item === range} onClick={() => setRange(item)}>{item}</button>
                  ))}
                </div>
                <span className={`site-quote-range-move ${security.price >= rangeStart ? 'is-up' : 'is-down'}`}>
                  {range}: {percentText(rangeStart, security.price)}
                </span>
                <span className="site-quote-chart-type">Mountain <ChevronDown size={14} /></span>
                <a className="site-quote-advanced" href={CHART}><Maximize2 size={14} /> Advanced Chart</a>
              </div>
              <PriceChart key={range} security={security} range={range} />
            </section>
            <section className="site-quote-stats" aria-label="Key statistics">
              {[security.stats.slice(0, 8), security.stats.slice(8)].map((column, index) => (
                <dl key={index}>
                  {column.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              ))}
            </section>
            <section className="site-quote-news">
              <h2>Recent News: {security.symbol}</h2>
              <ul>
                {security.news.map((item) => (
                  <li key={item.headline}>
                    <a href={item.href}>
                      <Art seed={`yahoo-${item.headline}`} radius={8} className="site-quote-news-art" />
                      <span>
                        <span className="site-quote-news-headline">{item.headline}</span>
                        <span className="site-quote-news-meta">{item.source} • {ago(item.minutes)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <aside className="site-quote-side">
            <section className="site-quote-card">
              <h2>People Also Watch</h2>
              <table>
                <tbody>
                  {PEERS.filter((peer) => peer.symbol !== security.symbol).map((peer) => (
                    <tr key={peer.symbol}>
                      <td>
                        {peer.href ? <a href={peer.href}>{peer.symbol}</a> : <strong>{peer.symbol}</strong>}
                        <span>{peer.name}</span>
                      </td>
                      <td>{peer.price}</td>
                      <td className={peer.up ? 'is-up' : 'is-down'}><span className="site-quote-move">{peer.percent}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="site-quote-card">
              <h2>Markets Coverage</h2>
              <ul className="site-quote-links">
                <li><a href={BLOOMBERG}>Bloomberg Markets</a></li>
                <li><a href={REUTERS}>Reuters Markets</a></li>
                <li><a href={CNBC}>CNBC Markets</a></li>
                <li><a href={FT}>FT Markets</a></li>
                <li><a href={MARKETWATCH}>MarketWatch</a></li>
              </ul>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
