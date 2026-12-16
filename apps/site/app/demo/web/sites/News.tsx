import { Bookmark, Clock, Gift, Menu, Play, Search, Share2, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Art, Avatar, seed } from '../shared';
import type { SiteProps } from '../types';
import './News.css';

const BLOOMBERG = 'https://www.bloomberg.com/markets';
const ARTICLE = 'https://www.bloomberg.com/news/articles/stocks-edge-higher-as-chipmakers-rally';
const REUTERS = 'https://www.reuters.com/markets/';
const CNBC = 'https://www.cnbc.com/markets/';
const FT = 'https://www.ft.com/markets';
const MARKETWATCH = 'https://www.marketwatch.com/';
const NVDA = 'https://finance.yahoo.com/quote/NVDA/';
const AAPL = 'https://finance.yahoo.com/quote/AAPL/';
const CHART = 'https://www.tradingview.com/chart/';

type Outlet = 'bloomberg' | 'reuters' | 'cnbc' | 'ft' | 'marketwatch';

const OUTLETS: { outlet: Outlet; name: string; href: string }[] = [
  { outlet: 'bloomberg', name: 'Bloomberg', href: BLOOMBERG },
  { outlet: 'reuters', name: 'Reuters', href: REUTERS },
  { outlet: 'ft', name: 'Financial Times', href: FT },
  { outlet: 'cnbc', name: 'CNBC', href: CNBC },
  { outlet: 'marketwatch', name: 'MarketWatch', href: MARKETWATCH },
];

type Ticker = 'NVDA' | 'AAPL';

const QUOTES: Record<Ticker, { href: string; name: string; price: string; change: string; percent: string; up: boolean }> = {
  NVDA: { href: NVDA, name: 'NVIDIA Corp', price: '138.42', change: '+3.18', percent: '+2.35%', up: true },
  AAPL: { href: AAPL, name: 'Apple Inc', price: '241.86', change: '-0.44', percent: '-0.18%', up: false },
};

const TICKERS = Object.keys(QUOTES) as Ticker[];

/** Stocks the pages list beside NVDA and AAPL, which have no page of their own. */
const OTHER_STOCKS: { symbol: string; price: string; percent: string; up: boolean }[] = [
  { symbol: 'AMD', price: '131.07', percent: '+1.42%', up: true },
  { symbol: 'TSLA', price: '389.22', percent: '-0.86%', up: false },
  { symbol: 'MSFT', price: '446.95', percent: '+0.37%', up: true },
  { symbol: 'INTC', price: '20.41', percent: '+0.94%', up: true },
];

interface Market {
  name: string;
  short: string;
  group: 'Stocks' | 'Commodities' | 'Rates & Bonds' | 'Currencies' | 'Crypto';
  value: string;
  change: string;
  percent: string;
  up: boolean;
}

const MARKETS: Market[] = [
  { name: 'S&P 500', short: 'S&P 500', group: 'Stocks', value: '6,104.22', change: '+29.14', percent: '+0.48%', up: true },
  { name: 'Dow Jones Industrial Average', short: 'Dow', group: 'Stocks', value: '44,182.65', change: '+136.20', percent: '+0.31%', up: true },
  { name: 'Nasdaq Composite', short: 'Nasdaq', group: 'Stocks', value: '20,118.40', change: '+173.55', percent: '+0.87%', up: true },
  { name: 'Russell 2000', short: 'Russell 2000', group: 'Stocks', value: '2,301.17', change: '-5.06', percent: '-0.22%', up: false },
  { name: 'Stoxx Europe 600', short: 'Stoxx 600', group: 'Stocks', value: '521.36', change: '+0.94', percent: '+0.18%', up: true },
  { name: 'FTSE 100', short: 'FTSE 100', group: 'Stocks', value: '8,412.30', change: '+12.41', percent: '+0.15%', up: true },
  { name: 'Nikkei 225', short: 'Nikkei', group: 'Stocks', value: '39,880.12', change: '-163.70', percent: '-0.41%', up: false },
  { name: 'Gold spot', short: 'Gold', group: 'Commodities', value: '2,684.50', change: '+9.70', percent: '+0.36%', up: true },
  { name: 'WTI crude', short: 'Crude oil', group: 'Commodities', value: '71.24', change: '-0.78', percent: '-1.08%', up: false },
  { name: 'Brent crude', short: 'Brent', group: 'Commodities', value: '74.91', change: '-0.69', percent: '-0.91%', up: false },
  { name: 'Copper', short: 'Copper', group: 'Commodities', value: '4.182', change: '+0.047', percent: '+1.14%', up: true },
  { name: 'US 10-year yield', short: '10-yr yield', group: 'Rates & Bonds', value: '4.212%', change: '+0.021', percent: '+0.50%', up: true },
  { name: 'US 2-year yield', short: '2-yr yield', group: 'Rates & Bonds', value: '4.087%', change: '+0.012', percent: '+0.29%', up: true },
  { name: 'UK 10-year gilt', short: 'Gilt 10-yr', group: 'Rates & Bonds', value: '4.364%', change: '-0.008', percent: '-0.18%', up: false },
  { name: 'EUR/USD', short: 'EUR/USD', group: 'Currencies', value: '1.0548', change: '-0.0013', percent: '-0.12%', up: false },
  { name: 'USD/JPY', short: 'USD/JPY', group: 'Currencies', value: '151.84', change: '+0.42', percent: '+0.28%', up: true },
  { name: 'GBP/USD', short: 'GBP/USD', group: 'Currencies', value: '1.2731', change: '+0.0021', percent: '+0.17%', up: true },
  { name: 'Bitcoin', short: 'Bitcoin', group: 'Crypto', value: '98,410.00', change: '+1,836.00', percent: '+1.90%', up: true },
  { name: 'Ether', short: 'Ether', group: 'Crypto', value: '3,872.15', change: '+61.30', percent: '+1.61%', up: true },
];

/** The market a strip or table names by its short name. */
const market = (short: string) => MARKETS.find((entry) => entry.short === short)!;

interface Story {
  id: string;
  section: string;
  headline: string;
  dek?: string;
  /** The page the headline opens, if the demo web has one. */
  href?: string;
  /** How long ago it was published. */
  minutes: number;
  author: string;
  tickers?: Ticker[];
  /** The running time of the story's video, if it has one. */
  video?: string;
}

const STORIES: Story[] = [
  {
    id: 'rally',
    section: 'Markets',
    headline: 'Stocks edge higher as chipmakers rally',
    dek: 'Semiconductor shares led a broad advance while bond yields held in a narrow range ahead of next week\'s inflation data.',
    href: ARTICLE,
    minutes: 18,
    author: 'Priya Raman',
    tickers: ['NVDA'],
    video: '03:12',
  },
  {
    id: 'nvda',
    section: 'Technology',
    headline: 'Nvidia shares lead chipmakers higher for a third session',
    dek: 'The chip index has added about 6% this month as traders rotate back into the year\'s strongest performers.',
    href: NVDA,
    minutes: 34,
    author: 'Tomás Herrera',
    tickers: ['NVDA'],
    video: '02:41',
  },
  {
    id: 'yields',
    section: 'Rates',
    headline: 'Treasury yields inch up ahead of next week\'s inflation print',
    dek: 'Two-year notes were little changed as investors kept positions light before the data.',
    minutes: 40,
    author: 'Daniel Osei',
  },
  {
    id: 'aapl',
    section: 'Technology',
    headline: 'Apple shares hold steady as the tech rally broadens',
    dek: 'Large technology names traded in a tight range as gains spread to hardware suppliers and software makers.',
    href: AAPL,
    minutes: 52,
    author: 'Hannah Lindqvist',
    tickers: ['AAPL'],
    video: '01:58',
  },
  {
    id: 'oil',
    section: 'Commodities',
    headline: 'Oil slips as stockpiles build for a third straight week',
    dek: 'Crude futures fell about 1% after inventory figures came in above forecasts.',
    minutes: 65,
    author: 'Lucía Fernández',
  },
  {
    id: 'chart',
    section: 'Markets',
    headline: 'Technical view: where the chip rally meets resistance',
    dek: 'Momentum gauges look stretched, but volume has stayed firm on up days.',
    href: CHART,
    minutes: 71,
    author: 'Kwame Mensah',
    tickers: ['NVDA'],
    video: '04:05',
  },
  { id: 'dollar', section: 'Currencies', headline: 'Dollar eases against the euro as traders trim rate bets', minutes: 88, author: 'Mei Tanaka' },
  {
    id: 'gold',
    section: 'Commodities',
    headline: 'Gold holds near its highs as central-bank buying continues',
    dek: 'Bullion has risen in five of the past six weeks.',
    minutes: 104,
    author: 'Aisha Bello',
    video: '02:20',
  },
  { id: 'europe', section: 'Europe', headline: 'European shares close little changed in thin pre-holiday trade', minutes: 126, author: 'Lars Eriksen' },
  { id: 'asia', section: 'Asia', headline: 'Asian markets mixed as exporters weigh a firmer yen', minutes: 190, author: 'Ji-woo Park' },
  { id: 'smallcaps', section: 'Stocks', headline: 'Small caps lag as investors favour the largest technology names', minutes: 215, author: 'Rachel Cohen' },
  { id: 'bondfunds', section: 'Funds', headline: 'Bond funds draw their biggest weekly inflows since the summer', minutes: 260, author: 'Samuel Adeyemi' },
  { id: 'copper', section: 'Commodities', headline: 'Copper rises on signs of firmer construction demand', minutes: 300, author: 'Ana Costa' },
  {
    id: 'options',
    section: 'Stocks',
    headline: 'Retail traders return to options markets in growing numbers',
    minutes: 345,
    author: 'Imran Qureshi',
    video: '03:47',
  },
  { id: 'ipo', section: 'Deals', headline: 'Listings pipeline fills up as volatility cools', minutes: 410, author: 'Elena Petrova' },
  { id: 'charts', section: 'Markets', headline: 'Five charts that explain this year\'s market run', minutes: 480, author: 'Oliver Grant', video: '05:30' },
];

/** The story with `id`. */
const story = (id: string) => STORIES.find((entry) => entry.id === id)!;

/** How long ago a story ran, in the house style of `outlet`. */
function ago(minutes: number, outlet: Outlet): string {
  const hours = Math.floor(minutes / 60);
  switch (outlet) {
    case 'cnbc': return minutes < 60 ? `${minutes} Min Ago` : `${hours} Hour${hours > 1 ? 's' : ''} Ago`;
    case 'marketwatch': {
      // The page reads as of 4:30 p.m. Eastern.
      const total = 16 * 60 + 30 - minutes;
      const hour = Math.floor(total / 60);
      return `${hour > 12 ? hour - 12 : hour}:${String(total % 60).padStart(2, '0')} ${hour >= 12 ? 'p.m.' : 'a.m.'} ET`;
    }
    case 'ft': return minutes < 60 ? `${minutes} minutes ago` : `${hours} hour${hours > 1 ? 's' : ''} ago`;
    case 'reuters': return minutes < 60 ? `${minutes} mins ago` : `${hours} hour${hours > 1 ? 's' : ''} ago`;
    default: return minutes < 60 ? `${minutes} min ago` : `${hours} hr ago`;
  }
}

/** A link when there is a page to open, otherwise the same words as plain text. */
function MaybeLink({ href, className, children }: { href?: string; className?: string; children: ReactNode }) {
  return href
    ? <a className={className} href={href}>{children}</a>
    : <span className={className}>{children}</span>;
}

/** A headline that links to its page; only Bloomberg links to its own article. */
function Headline({ story: entry, outlet, className }: { story: Story; outlet: Outlet; className?: string }) {
  const href = entry.href === ARTICLE && outlet !== 'bloomberg' ? undefined : entry.href;
  return <MaybeLink href={href} className={className}>{entry.headline}</MaybeLink>;
}

/** A market move coloured green when it rose and red when it fell. */
function Move({ up, children }: { up: boolean; children: ReactNode }) {
  return <span className={`site-news-move ${up ? 'is-up' : 'is-down'}`}>{children}</span>;
}

/** Small chips naming a story's stocks, each linking to its quote. */
function TickerChips({ tickers }: { tickers?: Ticker[] }) {
  if (!tickers?.length) return null;
  return (
    <span className="site-news-chips">
      {tickers.map((symbol) => (
        <a key={symbol} className="site-news-chip" href={QUOTES[symbol].href}>
          {symbol} <Move up={QUOTES[symbol].up}>{QUOTES[symbol].percent}</Move>
        </a>
      ))}
    </span>
  );
}

/** A tiny line chart of a market's day: a pseudo-random walk seeded by `name`, drifting the way it closed. */
function Sparkline({ name, up }: { name: string; up: boolean }) {
  let state = seed(name) || 1;
  const values = [0];
  for (let index = 1; index < 28; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    values.push(values[index - 1]! + (state / 4294967296 - 0.5) * 2 + (up ? 0.3 : -0.3));
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const points = values.map((value, index) => `${((index / (values.length - 1)) * 60).toFixed(1)},${(18 - ((value - low) / (high - low || 1)) * 16).toFixed(1)}`).join(' ');
  return (
    <svg className={`site-news-spark ${up ? 'is-up' : 'is-down'}`} viewBox="0 0 60 20" aria-hidden="true">
      <polyline points={points} fill="none" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** A table row for NVDA or AAPL, linking to its quote. */
function QuoteRow({ symbol, label, sparkline }: { symbol: Ticker; label: string; sparkline?: string }) {
  const quote = QUOTES[symbol];
  return (
    <tr>
      <td><a href={quote.href}>{label}</a></td>
      <td>{quote.price}</td>
      <td><Move up={quote.up}>{quote.percent}</Move></td>
      {sparkline && <td><Sparkline name={`${sparkline}-${symbol}`} up={quote.up} /></td>}
    </tr>
  );
}

/** Links to the other outlets' markets pages, the quotes and the chart, for the foot of a page. */
function Elsewhere({ outlet }: { outlet: Outlet }) {
  return (
    <aside className="site-news-elsewhere" aria-label="More markets coverage">
      <strong>More markets coverage</strong>
      {OUTLETS.filter((entry) => entry.outlet !== outlet).map((entry) => <a key={entry.outlet} href={entry.href}>{entry.name}</a>)}
      <a href={NVDA}>NVDA quote</a>
      <a href={AAPL}>AAPL quote</a>
      <a href={CHART}>NVDA chart</a>
    </aside>
  );
}

/** The section a page shows, from the first step of its path: `/markets` reads "Markets". */
function sectionOf(url: URL): string {
  const step = url.pathname.split('/').filter(Boolean)[0];
  if (!step) return 'Markets';
  const words = decodeURIComponent(step).replace(/[-_]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A page's headline from its tab title, without the site's name. */
const titleHeadline = (title: string) => title.replace(/\s+[-|]\s+(Bloomberg|Reuters|CNBC|Financial Times|MarketWatch)$/i, '');

/** A news site's markets pages, each outlet drawn in its own style. */
export default function News({ page }: SiteProps) {
  const host = page.url.hostname.replace(/^www\./, '');
  if (host === 'bloomberg.com') {
    return page.url.pathname.startsWith('/news/')
      ? <BloombergArticle headline={titleHeadline(page.title)} />
      : <BloombergMarkets section={sectionOf(page.url)} />;
  }
  if (host === 'reuters.com') return <Reuters section={sectionOf(page.url)} />;
  if (host === 'cnbc.com') return <Cnbc section={sectionOf(page.url)} />;
  if (host === 'ft.com') return <FinancialTimes section={sectionOf(page.url)} />;
  return <MarketWatch />;
}

/** A row of section names in which only Markets has a page. */
function SectionNav({ items, home, label = 'Sections' }: { items: string[]; home: string; label?: string }) {
  return (
    <nav aria-label={label}>
      {items.map((item) => item === 'Markets'
        ? <a key={item} href={home} className="is-current">{item}</a>
        : <span key={item}>{item}</span>)}
    </nav>
  );
}

/* Bloomberg */

/** Bloomberg's black masthead with its wordmark and sections. */
function BloombergHeader() {
  return (
    <header className="site-news-bb-header">
      <span className="site-news-bb-menu"><Menu size={18} strokeWidth={2} /></span>
      <a className="site-news-bb-wordmark" href={BLOOMBERG}>Bloomberg</a>
      <SectionNav items={['Markets', 'Economics', 'Industries', 'Tech', 'AI', 'Politics', 'Wealth', 'Pursuits', 'Opinion', 'Businessweek']} home={BLOOMBERG} />
      <span className="site-news-bb-actions">
        <Search size={17} strokeWidth={2} />
        <span>Sign In</span>
        <button type="button">Subscribe</button>
      </span>
    </header>
  );
}

/** Bloomberg's strip of index levels under the masthead. */
function BloombergTicker() {
  return (
    <div className="site-news-bb-ticker" aria-label="Markets">
      {['S&P 500', 'Nasdaq', 'Dow', 'Stoxx 600', 'Nikkei', '10-yr yield', 'Crude oil', 'Gold', 'EUR/USD', 'Bitcoin'].map((short) => {
        const entry = market(short);
        return (
          <span key={short} className="site-news-bb-tick">
            <span>{entry.short}</span>
            <strong>{entry.value}</strong>
            <Move up={entry.up}>{entry.percent}</Move>
          </span>
        );
      })}
    </div>
  );
}

const DATA_TABS = ['Stocks', 'Commodities', 'Rates & Bonds', 'Currencies', 'Crypto'] as const;

/** Bloomberg's markets front: ticker, lead story, headline grid and a data table. */
function BloombergMarkets({ section }: { section: string }) {
  const [tab, setTab] = useState<(typeof DATA_TABS)[number]>('Stocks');
  const lead = story('rally');
  const side = ['nvda', 'yields', 'aapl', 'oil'].map(story);
  const grid = ['chart', 'dollar', 'gold', 'europe', 'asia', 'smallcaps', 'bondfunds', 'options'].map(story);
  return (
    <div className="site-news site-news-bb">
      <BloombergHeader />
      <BloombergTicker />
      <main className="site-news-bb-main">
        <div className="site-news-bb-heading">
          <h1>{section}</h1>
          <nav aria-label={`${section} topics`}>
            {['Deals', 'ETFs', 'FX', 'Rates', 'Commodities', 'Crypto', 'Fixed Income', 'Asia Markets'].map((item) => <span key={item}>{item}</span>)}
          </nav>
        </div>
        <section className="site-news-bb-top">
          <article className="site-news-bb-lead">
            <a href={lead.href}>
              <Art seed="bloomberg-chip-rally" className="site-news-bb-lead-art" />
              <h2>{lead.headline}</h2>
            </a>
            <p>{lead.dek}</p>
            <span className="site-news-bb-meta">{lead.author} · {ago(lead.minutes, 'bloomberg')}</span>
          </article>
          <ol className="site-news-bb-side">
            {side.map((entry) => (
              <li key={entry.id}>
                <span className="site-news-bb-kicker">{entry.section}</span>
                <Headline story={entry} outlet="bloomberg" className="site-news-bb-headline" />
                <span className="site-news-bb-meta">{ago(entry.minutes, 'bloomberg')}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="site-news-bb-grid" aria-label="More markets news">
          {grid.map((entry) => (
            <article key={entry.id}>
              <Art seed={`bloomberg-${entry.id}`} className="site-news-bb-thumb" />
              <span className="site-news-bb-kicker">{entry.section}</span>
              <Headline story={entry} outlet="bloomberg" className="site-news-bb-headline" />
              <span className="site-news-bb-meta">{ago(entry.minutes, 'bloomberg')}</span>
            </article>
          ))}
        </section>
        <section className="site-news-bb-data">
          <h2>Markets data</h2>
          <div className="site-news-bb-tabs" role="tablist" aria-label="Asset classes">
            {DATA_TABS.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={item === tab} onClick={() => setTab(item)}>{item}</button>
            ))}
          </div>
          <table>
            <thead>
              <tr><th>Name</th><th>Value</th><th>Net change</th><th>% change</th><th>Day</th><th>Time (EST)</th></tr>
            </thead>
            <tbody>
              {MARKETS.filter((entry) => entry.group === tab).map((entry) => (
                <tr key={entry.name}>
                  <td>{entry.name}</td>
                  <td>{entry.value}</td>
                  <td><Move up={entry.up}>{entry.change}</Move></td>
                  <td><Move up={entry.up}>{entry.percent}</Move></td>
                  <td><Sparkline name={`bloomberg-${entry.name}`} up={entry.up} /></td>
                  <td>4:30 PM</td>
                </tr>
              ))}
              {tab === 'Stocks' && TICKERS.map((symbol) => (
                <tr key={symbol}>
                  <td><a href={QUOTES[symbol].href}>{QUOTES[symbol].name} ({symbol})</a></td>
                  <td>{QUOTES[symbol].price}</td>
                  <td><Move up={QUOTES[symbol].up}>{QUOTES[symbol].change}</Move></td>
                  <td><Move up={QUOTES[symbol].up}>{QUOTES[symbol].percent}</Move></td>
                  <td><Sparkline name={`bloomberg-${symbol}`} up={QUOTES[symbol].up} /></td>
                  <td>4:00 PM</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <Elsewhere outlet="bloomberg" />
      </main>
    </div>
  );
}

const MORE_FROM_MARKETS: { kicker: string; text: string; href: string }[] = [
  { kicker: 'Markets', text: 'The latest markets news, data and analysis', href: BLOOMBERG },
  { kicker: 'Quote', text: 'NVIDIA Corp (NVDA) price and key statistics', href: NVDA },
  { kicker: 'Quote', text: 'Apple Inc (AAPL) price and key statistics', href: AAPL },
  { kicker: 'Chart', text: 'NVDA daily candles with volume', href: CHART },
  { kicker: 'Reuters', text: 'Markets news from around the world', href: REUTERS },
  { kicker: 'Financial Times', text: 'Equities, bonds and capital flows', href: FT },
  { kicker: 'CNBC', text: 'Stock market news and video', href: CNBC },
  { kicker: 'MarketWatch', text: 'Latest news and a market snapshot', href: MARKETWATCH },
];

/** A Bloomberg story: headline, summary, byline, picture, copy and a rail of more markets pages. */
function BloombergArticle({ headline }: { headline: string }) {
  return (
    <div className="site-news site-news-bb">
      <BloombergHeader />
      <BloombergTicker />
      <main className="site-news-bb-article">
        <article>
          <a className="site-news-bb-kicker" href={BLOOMBERG}>Markets</a>
          <h1>{headline}</h1>
          <ul className="site-news-bb-dek">
            <li>Chip index climbs for a third day, led by the largest designers</li>
            <li>Treasury yields steady ahead of next week&apos;s inflation report</li>
          </ul>
          <div className="site-news-bb-byline">
            <span className="site-news-bb-avatars">
              <Avatar name="Priya Raman" size={36} />
              <Avatar name="Tomás Herrera" size={36} />
            </span>
            <span className="site-news-bb-authors">
              <span>By <strong>Priya Raman</strong> and <strong>Tomás Herrera</strong></span>
              <time>December 10, 2026 at 4:21 PM EST</time>
            </span>
            <span className="site-news-bb-tools">
              <button type="button"><Gift size={15} /> Gift this article</button>
              <button type="button" aria-label="Share"><Share2 size={15} /></button>
              <button type="button" aria-label="Save"><Bookmark size={15} /></button>
            </span>
          </div>
          <figure>
            <Art seed="bloomberg-article-trading-floor" className="site-news-bb-figure" />
            <figcaption>Screens on a trading floor track the day&apos;s moves.</figcaption>
          </figure>
          <div className="site-news-bb-body">
            <p>
              US stocks rose for a second day as chipmakers extended their recent run, helping the Nasdaq Composite
              outpace the other major gauges in a session marked by light volume and few surprises.
            </p>
            <p>
              The S&amp;P 500 added 0.5% and the Nasdaq Composite gained 0.9%. A gauge of semiconductor shares climbed
              1.8%, with <a href={NVDA}>Nvidia</a> rising 2.4%. The Dow Jones Industrial Average advanced 0.3%, while
              the small-cap Russell 2000 slipped 0.2%.
            </p>
            <p>
              &ldquo;The leadership is still narrow, but it is broadening at the edges,&rdquo; said Maya Okafor, a
              strategist at Harbourline Capital. &ldquo;Hardware suppliers and software names are starting to join in,
              and that tends to make a move more durable.&rdquo;
            </p>
            <p>
              Treasuries were little changed, with the 10-year yield holding near 4.21%. Traders kept positions light
              before next week&apos;s consumer price report, which economists expect to show inflation easing slightly
              from the prior month.
            </p>
            <p>
              Among other large technology companies, <a href={AAPL}>Apple</a> was little changed, and an index of the
              biggest tech names finished 0.6% higher. Energy shares lagged as West Texas Intermediate crude fell about
              1% after stockpiles rose for a third week.
            </p>
            <p>
              Elsewhere, the dollar eased against the euro and gold held near $2,680 an ounce. Bitcoin rose about 1.9%.
              Volumes across US exchanges ran roughly 10% below their 20-day average, a pattern that often sets in as
              the year draws to a close.
            </p>
            <p>
              Chart watchers are focused on whether the chip index can hold above its November peak. A close above
              that level would mark its strongest monthly run since the spring, and <a href={CHART}>the daily
              chart</a> shows volume rising on up days.
            </p>
          </div>
        </article>
        <aside className="site-news-bb-rail">
          <h2>More from markets</h2>
          <ol>
            {MORE_FROM_MARKETS.map((item) => (
              <li key={item.href}>
                <span className="site-news-bb-kicker">{item.kicker}</span>
                <a className="site-news-bb-headline" href={item.href}>{item.text}</a>
              </li>
            ))}
          </ol>
          <div className="site-news-bb-rail-quotes">
            {TICKERS.map((symbol) => (
              <a key={symbol} href={QUOTES[symbol].href}>
                <strong>{symbol}</strong>
                <span>{QUOTES[symbol].price}</span>
                <Move up={QUOTES[symbol].up}>{QUOTES[symbol].percent}</Move>
              </a>
            ))}
          </div>
        </aside>
      </main>
    </div>
  );
}

/* Reuters */

/** Reuters' markets front: white with orange accents and dense, timestamped headline lists. */
function Reuters({ section }: { section: string }) {
  const lead = story('rally');
  const top = ['nvda', 'yields', 'oil', 'aapl'].map(story);
  const river = STORIES.filter((entry) => !['rally', 'nvda', 'yields', 'oil', 'aapl'].includes(entry.id));
  return (
    <div className="site-news site-news-rt">
      <header className="site-news-rt-header">
        <a className="site-news-rt-wordmark" href={REUTERS}>Reuters</a>
        <SectionNav items={['World', 'Business', 'Markets', 'Sustainability', 'Legal', 'Breakingviews', 'Technology', 'Investigations']} home={REUTERS} />
        <span className="site-news-rt-actions">
          <Search size={18} strokeWidth={2} />
          <span>Sign In</span>
          <button type="button">Register</button>
        </span>
      </header>
      <div className="site-news-rt-strip">
        {['S&P 500', 'Dow', 'Nasdaq', 'FTSE 100', 'Nikkei', 'Crude oil', 'Gold', 'EUR/USD'].map((short) => {
          const entry = market(short);
          return <span key={short}><strong>{entry.short}</strong> {entry.value} <Move up={entry.up}>{entry.percent}</Move></span>;
        })}
      </div>
      <main className="site-news-rt-main">
        <h1>{section}</h1>
        <nav className="site-news-rt-topics" aria-label={`${section} topics`}>
          {['Asian Markets', 'Commodities', 'Currencies', 'Deals', 'Emerging Markets', 'ETFs', 'Funds', 'Rates & Bonds', 'Stocks', 'Wealth'].map((item) => <span key={item}>{item}</span>)}
        </nav>
        <section className="site-news-rt-top">
          <article className="site-news-rt-lead">
            <Art seed="reuters-chip-rally" className="site-news-rt-lead-art" />
            <span className="site-news-rt-kicker">Stocks</span>
            <h2><Headline story={lead} outlet="reuters" /></h2>
            <p>{lead.dek}</p>
            <span className="site-news-rt-time">{ago(lead.minutes, 'reuters')} <TickerChips tickers={lead.tickers} /></span>
          </article>
          <ul className="site-news-rt-list">
            {top.map((entry) => (
              <li key={entry.id}>
                <span className="site-news-rt-kicker">{entry.section}</span>
                <Headline story={entry} outlet="reuters" className="site-news-rt-headline" />
                {entry.dek && <p>{entry.dek}</p>}
                <span className="site-news-rt-time">{ago(entry.minutes, 'reuters')}</span>
              </li>
            ))}
          </ul>
          <aside className="site-news-rt-data">
            <h2>Most active</h2>
            <table>
              <tbody>
                {TICKERS.map((symbol) => <QuoteRow key={symbol} symbol={symbol} label={`${symbol}.O`} />)}
                {OTHER_STOCKS.map((stock) => (
                  <tr key={stock.symbol}>
                    <td>{stock.symbol}.O</td>
                    <td>{stock.price}</td>
                    <td><Move up={stock.up}>{stock.percent}</Move></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a className="site-news-rt-more" href={CHART}>See the NVDA chart</a>
          </aside>
        </section>
        <section className="site-news-rt-river" aria-label="Latest">
          <h2>Latest</h2>
          <ul>
            {river.map((entry) => (
              <li key={entry.id}>
                <div>
                  <span className="site-news-rt-kicker">{entry.section}</span>
                  <Headline story={entry} outlet="reuters" className="site-news-rt-headline" />
                  <span className="site-news-rt-time">{ago(entry.minutes, 'reuters')} <TickerChips tickers={entry.tickers} /></span>
                </div>
                <Art seed={`reuters-${entry.id}`} className="site-news-rt-thumb" />
              </li>
            ))}
          </ul>
        </section>
        <Elsewhere outlet="reuters" />
      </main>
    </div>
  );
}

/* CNBC */

/** CNBC's markets front: a dark-blue header, a banner of index cards and video-led stories. */
function Cnbc({ section }: { section: string }) {
  const lead = story('nvda');
  const videos = STORIES.filter((entry) => entry.video && entry.id !== 'nvda').slice(0, 4);
  const latest = STORIES.filter((entry) => !entry.video).slice(0, 8);
  return (
    <div className="site-news site-news-cn">
      <header className="site-news-cn-header">
        <a className="site-news-cn-wordmark" href={CNBC}>CNBC</a>
        <SectionNav items={['Markets', 'Business', 'Investing', 'Tech', 'Politics', 'Video', 'Watchlist', 'Investing Club', 'Pro']} home={CNBC} />
        <span className="site-news-cn-actions">
          <Search size={18} strokeWidth={2.25} />
          <span><User size={16} strokeWidth={2.25} /> Sign In</span>
          <button type="button">Create free account</button>
        </span>
      </header>
      <div className="site-news-cn-banner" aria-label="Markets">
        {['Dow', 'S&P 500', 'Nasdaq', 'Russell 2000', '10-yr yield', 'Crude oil', 'Gold', 'Bitcoin'].map((short) => {
          const entry = market(short);
          return (
            <span key={short} className="site-news-cn-card">
              <span className="site-news-cn-card-name">{entry.short.toUpperCase()}</span>
              <span className="site-news-cn-card-value">{entry.value}</span>
              <Move up={entry.up}>{entry.change} ({entry.percent})</Move>
              <Sparkline name={`cnbc-${entry.name}`} up={entry.up} />
            </span>
          );
        })}
      </div>
      <main className="site-news-cn-main">
        <h1>{section}</h1>
        <section className="site-news-cn-top">
          <a className="site-news-cn-feature" href={lead.href}>
            <Art seed="cnbc-chip-leaders" className="site-news-cn-feature-art">
              <span className="site-news-cn-play"><Play size={22} fill="currentColor" /></span>
              <span className="site-news-cn-duration">VIDEO {lead.video}</span>
            </Art>
            <h2>{lead.headline}</h2>
            <p>{lead.dek}</p>
          </a>
          <div className="site-news-cn-keys">
            <h2>Top news</h2>
            <ul>
              {['rally', 'aapl', 'yields', 'oil', 'dollar'].map(story).map((entry) => (
                <li key={entry.id}>
                  <Headline story={entry} outlet="cnbc" className="site-news-cn-headline" />
                  <span className="site-news-cn-time">{ago(entry.minutes, 'cnbc')} <TickerChips tickers={entry.tickers} /></span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="site-news-cn-videos">
          <h2>Markets video</h2>
          <div>
            {videos.map((entry) => (
              <article key={entry.id}>
                <MaybeLink href={entry.href === ARTICLE ? undefined : entry.href} className="site-news-cn-video">
                  <Art seed={`cnbc-video-${entry.id}`} className="site-news-cn-video-art">
                    <span className="site-news-cn-play is-small"><Play size={14} fill="currentColor" /></span>
                    <span className="site-news-cn-duration">{entry.video}</span>
                  </Art>
                  <span className="site-news-cn-headline">{entry.headline}</span>
                </MaybeLink>
                <span className="site-news-cn-time">{ago(entry.minutes, 'cnbc')}</span>
              </article>
            ))}
          </div>
        </section>
        <section className="site-news-cn-latest">
          <h2>Latest news</h2>
          <ul>
            {latest.map((entry) => (
              <li key={entry.id}>
                <span className="site-news-cn-time">{ago(entry.minutes, 'cnbc')}</span>
                <Headline story={entry} outlet="cnbc" className="site-news-cn-headline" />
              </li>
            ))}
          </ul>
        </section>
        <Elsewhere outlet="cnbc" />
      </main>
    </div>
  );
}

/* Financial Times */

const FT_OPINION = [
  { author: 'Clara Nyström', headline: 'Why a narrow rally need not be a fragile one' },
  { author: 'Rohan Mehta', headline: 'Bond investors are pricing a gentler year ahead' },
  { author: 'Grace Mwangi', headline: 'The quiet return of the patient shareholder' },
];

/** The FT's markets front: salmon paper, serif headlines and a ruled newspaper grid. */
function FinancialTimes({ section }: { section: string }) {
  const lead = story('rally');
  const column = ['nvda', 'yields', 'aapl'].map(story);
  const row = ['oil', 'dollar', 'gold', 'europe'].map(story);
  return (
    <div className="site-news site-news-ft">
      <header className="site-news-ft-header">
        <div className="site-news-ft-top">
          <span className="site-news-ft-icons"><Menu size={20} /><Search size={20} /></span>
          <a className="site-news-ft-wordmark" href={FT}>FINANCIAL TIMES</a>
          <span className="site-news-ft-actions">
            <button type="button">Subscribe</button>
            <span>Sign In</span>
          </span>
        </div>
        <SectionNav items={['Home', 'World', 'US', 'Companies', 'Tech', 'Markets', 'Climate', 'Opinion', 'Lex', 'Work & Careers', 'Life & Arts']} home={FT} />
      </header>
      <div className="site-news-ft-strip">
        {['S&P 500', 'FTSE 100', 'Stoxx 600', 'Nikkei', 'Gilt 10-yr', 'GBP/USD', 'Brent', 'Gold'].map((short) => {
          const entry = market(short);
          return <span key={short}>{entry.short} <strong>{entry.value}</strong> <Move up={entry.up}>{entry.percent}</Move></span>;
        })}
      </div>
      <main className="site-news-ft-main">
        <div className="site-news-ft-heading">
          <h1>{section}</h1>
          <nav aria-label={`${section} topics`}>
            {['Alphaville', 'Markets Data', 'Capital Markets', 'Commodities', 'Currencies', 'Equities', 'Wealth Management', 'Moral Money'].map((item) => <span key={item}>{item}</span>)}
          </nav>
        </div>
        <section className="site-news-ft-top">
          <article className="site-news-ft-lead">
            <Art seed="ft-chip-rally" className="site-news-ft-lead-art" />
            <span className="site-news-ft-kicker">US equities</span>
            <h2><Headline story={lead} outlet="ft" className="site-news-ft-headline" /></h2>
            <p>{lead.dek}</p>
            <span className="site-news-ft-time">{ago(lead.minutes, 'ft')}</span>
          </article>
          <div className="site-news-ft-column">
            {column.map((entry) => (
              <article key={entry.id}>
                <span className="site-news-ft-kicker">{entry.section}</span>
                <h3><Headline story={entry} outlet="ft" className="site-news-ft-headline" /></h3>
                {entry.dek && <p>{entry.dek}</p>}
                <span className="site-news-ft-time">{ago(entry.minutes, 'ft')}</span>
              </article>
            ))}
          </div>
          <div className="site-news-ft-opinion">
            <h2>Opinion</h2>
            {FT_OPINION.map((item) => (
              <article key={item.author}>
                <Avatar name={item.author} size={44} />
                <span>
                  <span className="site-news-ft-author">{item.author}</span>
                  <h3><span className="site-news-ft-headline">{item.headline}</span></h3>
                </span>
              </article>
            ))}
            <a className="site-news-ft-lex" href={CHART}>
              <span className="site-news-ft-kicker">Lex</span>
              <span className="site-news-ft-headline">Chipmakers: the chart that matters</span>
            </a>
          </div>
        </section>
        <section className="site-news-ft-row">
          {row.map((entry) => (
            <article key={entry.id}>
              <Art seed={`ft-${entry.id}`} className="site-news-ft-thumb" />
              <span className="site-news-ft-kicker">{entry.section}</span>
              <h3><Headline story={entry} outlet="ft" className="site-news-ft-headline" /></h3>
              <span className="site-news-ft-time">{ago(entry.minutes, 'ft')}</span>
            </article>
          ))}
        </section>
        <section className="site-news-ft-data">
          <h2>Markets data</h2>
          <table>
            <thead><tr><th>Index</th><th>Price</th><th>Change</th><th>Day</th></tr></thead>
            <tbody>
              {MARKETS.filter((entry) => entry.group === 'Stocks').map((entry) => (
                <tr key={entry.name}>
                  <td>{entry.name}</td>
                  <td>{entry.value}</td>
                  <td><Move up={entry.up}>{entry.percent}</Move></td>
                  <td><Sparkline name={`ft-${entry.name}`} up={entry.up} /></td>
                </tr>
              ))}
              {TICKERS.map((symbol) => <QuoteRow key={symbol} symbol={symbol} label={QUOTES[symbol].name} sparkline="ft" />)}
            </tbody>
          </table>
        </section>
        <Elsewhere outlet="ft" />
      </main>
    </div>
  );
}

/* MarketWatch */

/** MarketWatch's front page: white and green, top stories, a Latest News river and a market snapshot. */
function MarketWatch() {
  const lead = story('nvda');
  const top = ['rally', 'aapl', 'chart'].map(story);
  return (
    <div className="site-news site-news-mw">
      <header className="site-news-mw-header">
        <div className="site-news-mw-top">
          <span className="site-news-mw-date"><Clock size={13} /> Thursday, December 10, 2026</span>
          <a className="site-news-mw-wordmark" href={MARKETWATCH}>MarketWatch</a>
          <span className="site-news-mw-actions">
            <span>Sign In</span>
            <button type="button">Subscribe</button>
          </span>
        </div>
        <nav aria-label="Sections">
          {['Latest News', 'Watchlist', 'Markets', 'Investing', 'Personal Finance', 'Retirement', 'Economy', 'Real Estate', 'Newsletters'].map((item) => <span key={item}>{item}</span>)}
          <span className="site-news-mw-search" aria-label="Search"><Search size={16} strokeWidth={2.25} /></span>
        </nav>
      </header>
      <div className="site-news-mw-strip">
        {['Dow', 'S&P 500', 'Nasdaq', 'Gold', 'Crude oil', '10-yr yield'].map((short) => {
          const entry = market(short);
          return <span key={short}><strong>{entry.short}</strong> {entry.value} <Move up={entry.up}>{entry.percent}</Move></span>;
        })}
      </div>
      <main className="site-news-mw-main">
        <section className="site-news-mw-stories">
          <article className="site-news-mw-lead">
            <Art seed="marketwatch-chip-leaders" className="site-news-mw-lead-art" />
            <Headline story={lead} outlet="marketwatch" className="site-news-mw-lead-headline" />
            <p>{lead.dek}</p>
            <span className="site-news-mw-byline">By {lead.author} <TickerChips tickers={lead.tickers} /></span>
          </article>
          {top.map((entry) => (
            <article key={entry.id} className="site-news-mw-story">
              <div>
                <Headline story={entry} outlet="marketwatch" className="site-news-mw-headline" />
                <p>{entry.dek}</p>
                <TickerChips tickers={entry.tickers} />
              </div>
              <Art seed={`marketwatch-${entry.id}`} className="site-news-mw-thumb" />
            </article>
          ))}
        </section>
        <section className="site-news-mw-river">
          <h2>Latest News</h2>
          <ul>
            {STORIES.map((entry) => (
              <li key={entry.id}>
                <time>{ago(entry.minutes, 'marketwatch')}</time>
                <Headline story={entry} outlet="marketwatch" className="site-news-mw-headline" />
              </li>
            ))}
          </ul>
        </section>
        <aside className="site-news-mw-side">
          <div className="site-news-mw-snapshot">
            <h2>Market Snapshot</h2>
            <table>
              <tbody>
                {['Dow', 'S&P 500', 'Nasdaq', 'Russell 2000', 'Stoxx 600', 'Nikkei', 'Gold', 'Crude oil', '10-yr yield', 'Bitcoin'].map((short) => {
                  const entry = market(short);
                  return (
                    <tr key={short}>
                      <td>{entry.short}</td>
                      <td>{entry.value}</td>
                      <td><Move up={entry.up}>{entry.percent}</Move></td>
                      <td><Sparkline name={`mw-${entry.name}`} up={entry.up} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="site-news-mw-snapshot">
            <h2>Trending Tickers</h2>
            <table>
              <tbody>
                {TICKERS.map((symbol) => <QuoteRow key={symbol} symbol={symbol} label={symbol} sparkline="mw" />)}
                {OTHER_STOCKS.slice(0, 3).map((stock) => (
                  <tr key={stock.symbol}>
                    <td>{stock.symbol}</td>
                    <td>{stock.price}</td>
                    <td><Move up={stock.up}>{stock.percent}</Move></td>
                    <td><Sparkline name={`mw-${stock.symbol}`} up={stock.up} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a className="site-news-mw-more" href={CHART}>Advanced charting</a>
          </div>
        </aside>
      </main>
      <div className="site-news-mw-foot"><Elsewhere outlet="marketwatch" /></div>
    </div>
  );
}
