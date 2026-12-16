import {
  AlarmClock,
  Bell,
  Brush,
  CalendarDays,
  Camera,
  CandlestickChart,
  ChartLine,
  ChevronDown,
  Clock,
  Crosshair,
  Ellipsis,
  Eye,
  LayoutGrid,
  ListFilter,
  Lock,
  Magnet,
  Maximize2,
  Newspaper,
  Plus,
  Redo2,
  Ruler,
  Search,
  Settings,
  Shapes,
  Smile,
  Spline,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { useState, type PointerEvent, type ReactNode } from 'react';
import { seed } from '../shared';
import type { SiteProps } from '../types';
import './Chart.css';

const NVDA = 'https://finance.yahoo.com/quote/NVDA/';
const AAPL = 'https://finance.yahoo.com/quote/AAPL/';

const INTERVALS = ['1m', '5m', '15m', '1h', '4h', 'D', 'W', 'M'] as const;
type Interval = (typeof INTERVALS)[number];

/**
 * How each interval draws: minutes per bar for intraday ones, how far a bar wanders,
 * how much the price rose across the visible bars and a typical bar's volume.
 */
const INTERVAL_SHAPES: Record<Interval, { minutes?: number; wander: number; rise: number; volume: number; legend: string }> = {
  '1m': { minutes: 1, wander: 0.004, rise: 0.003, volume: 0.35e6, legend: '1' },
  '5m': { minutes: 5, wander: 0.007, rise: 0.012, volume: 1.6e6, legend: '5' },
  '15m': { minutes: 15, wander: 0.011, rise: 0.02, volume: 4.5e6, legend: '15' },
  '1h': { minutes: 60, wander: 0.018, rise: 0.04, volume: 18e6, legend: '1h' },
  '4h': { minutes: 240, wander: 0.03, rise: 0.07, volume: 60e6, legend: '4h' },
  D: { wander: 0.065, rise: 0.24, volume: 230e6, legend: '1D' },
  W: { wander: 0.14, rise: 1.2, volume: 1.1e9, legend: '1W' },
  M: { wander: 0.3, rise: 9, volume: 5e9, legend: '1M' },
};

/** The ranges along the chart's foot, each with the interval TradingView picks for it. */
const RANGES: [string, Interval][] = [['1D', '1m'], ['5D', '5m'], ['1M', '15m'], ['3M', '1h'], ['6M', '4h'], ['YTD', 'D'], ['1Y', 'D'], ['5Y', 'W'], ['All', 'M']];

const BARS = 96;
/** Empty bar slots kept to the right of the last bar. */
const MARGIN_BARS = 6;
const LAST_CLOSE = 138.42;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Bar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  time: Date;
}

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

/** The trading day `back` weekdays before Thursday, December 10, 2026. */
function tradingDay(back: number): Date {
  const day = new Date(Date.UTC(2026, 11, 10));
  for (let left = back; left > 0;) {
    day.setUTCDate(day.getUTCDate() - 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) left -= 1;
  }
  return day;
}

/** When the bar `back` bars before the last one opens, for `interval`. */
function barTime(interval: Interval, back: number): Date {
  if (interval === 'D') return tradingDay(back);
  if (interval === 'W') return new Date(Date.UTC(2026, 11, 7 - back * 7));
  if (interval === 'M') return new Date(Date.UTC(2026, 11 - back, 1));
  const minutes = INTERVAL_SHAPES[interval].minutes!;
  // A session runs from 9:30 AM to 4 PM; bars start every `minutes` within it.
  const perDay = Math.ceil(390 / minutes);
  const along = perDay - 1 - back;
  const days = Math.floor(along / perDay);
  const time = tradingDay(-days);
  time.setUTCHours(9, 30 + (along - days * perDay) * minutes);
  return time;
}

/** NVDA's bars for `interval`: a seeded random walk that ends at the day's close, with volume. */
function barsFor(interval: Interval): Bar[] {
  const { wander, rise, volume } = INTERVAL_SHAPES[interval];
  const next = random(`NVDA:${interval}`);
  const walk = [0];
  for (let index = 1; index < BARS; index += 1) walk.push(walk[index - 1]! + next() - 0.5);
  const last = walk[BARS - 1]!;
  const from = Math.log(LAST_CLOSE / (1 + rise));
  const to = Math.log(LAST_CLOSE);
  const closes = walk.map((step, index) => {
    const along = index / (BARS - 1);
    return Math.exp(from + (to - from) * along + (step - last * along) * wander);
  });
  const bars = closes.map((close, index): Bar => {
    const open = index ? closes[index - 1]! * (1 + (next() - 0.5) * wander * 0.25) : close * (1 - wander * 0.2);
    const body = Math.abs(close - open) / open;
    return {
      open,
      close,
      high: Math.max(open, close) * (1 + next() * wander * 0.45),
      low: Math.min(open, close) * (1 - next() * wander * 0.45),
      volume: volume * (0.45 + next() * 0.7) * (1 + body / wander),
      time: barTime(interval, BARS - 1 - index),
    };
  });
  // The daily chart's last bar is the session the quote pages report.
  if (interval === 'D') Object.assign(bars[BARS - 1]!, { open: 135.9, high: 139.05, low: 135.12, close: LAST_CLOSE, volume: 212_483_904 });
  return bars;
}

/** A price with two decimals. */
const price = (value: number) => value.toFixed(2);

/** A volume as TradingView abbreviates it: `212.48M`. */
function volumeText(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  return `${(value / 1e3).toFixed(2)}K`;
}

/** A tidy step for a price axis spanning `span` in about `count` steps. */
function axisStep(span: number, count: number): number {
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((step) => step >= raw)!;
}

/** The time axis's label for a bar: the month or year where one turns, otherwise the day or time. */
function axisLabel(interval: Interval, time: Date, previous: Date | undefined): string {
  const month = MONTHS[time.getUTCMonth()]!;
  if (interval === 'W' || interval === 'M') {
    return previous && previous.getUTCFullYear() === time.getUTCFullYear() ? month : String(time.getUTCFullYear());
  }
  if (interval === 'D') return previous && previous.getUTCMonth() === time.getUTCMonth() ? String(time.getUTCDate()) : month;
  if (previous && previous.getUTCDate() === time.getUTCDate()) {
    return `${String(time.getUTCHours()).padStart(2, '0')}:${String(time.getUTCMinutes()).padStart(2, '0')}`;
  }
  return String(time.getUTCDate());
}

/** A bar's full date, and time for intraday bars, as the crosshair shows it. */
function crosshairTime(interval: Interval, time: Date): string {
  const date = `${DAYS[time.getUTCDay()]} ${time.getUTCDate()} ${MONTHS[time.getUTCMonth()]} '${String(time.getUTCFullYear()).slice(2)}`;
  if (interval === 'W' || interval === 'M') return `${MONTHS[time.getUTCMonth()]} '${String(time.getUTCFullYear()).slice(2)}`;
  if (interval === 'D') return date;
  return `${date}  ${String(time.getUTCHours()).padStart(2, '0')}:${String(time.getUTCMinutes()).padStart(2, '0')}`;
}

interface WatchRow {
  symbol: string;
  last: string;
  change: string;
  percent: string;
  up: boolean;
  href?: string;
}

const WATCHLIST: [string, WatchRow[]][] = [
  ['Indices', [
    { symbol: 'SPX', last: '6104.22', change: '29.14', percent: '0.48%', up: true },
    { symbol: 'NDX', last: '21410.67', change: '188.02', percent: '0.89%', up: true },
    { symbol: 'DJI', last: '44182.65', change: '136.20', percent: '0.31%', up: true },
  ]],
  ['Stocks', [
    { symbol: 'NVDA', last: '138.42', change: '3.18', percent: '2.35%', up: true, href: NVDA },
    { symbol: 'AAPL', last: '241.86', change: '-0.44', percent: '-0.18%', up: false, href: AAPL },
    { symbol: 'AMD', last: '131.07', change: '1.83', percent: '1.42%', up: true },
    { symbol: 'MSFT', last: '446.95', change: '1.65', percent: '0.37%', up: true },
    { symbol: 'TSLA', last: '389.22', change: '-3.38', percent: '-0.86%', up: false },
  ]],
  ['Crypto', [{ symbol: 'BTCUSD', last: '98410', change: '1836', percent: '1.90%', up: true }]],
  ['Forex', [{ symbol: 'EURUSD', last: '1.0548', change: '-0.0013', percent: '-0.12%', up: false }]],
];

const TOOLS: [string, LucideIcon][] = [
  ['Cross', Crosshair],
  ['Trend line', TrendingUp],
  ['Fib retracement', Spline],
  ['Brush', Brush],
  ['Text', Type],
  ['Shapes', Shapes],
  ['Icons', Smile],
  ['Measure', Ruler],
  ['Zoom in', ZoomIn],
];

const TOOL_TOGGLES: [string, LucideIcon][] = [['Magnet mode', Magnet], ['Lock all drawings', Lock], ['Hide all drawings', Eye], ['Remove drawings', Trash2]];

const RAIL: [string, LucideIcon][] = [['Watchlist', ListFilter], ['Alerts', AlarmClock], ['News', Newspaper], ['Calendar', CalendarDays], ['Notifications', Bell], ['Layouts', LayoutGrid]];

/** An icon button in one of the chart's toolbars. */
function IconButton({ label, icon: Icon, selected, onClick }: { label: string; icon: LucideIcon; selected?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className="site-chart-icon" title={label} aria-label={label} aria-pressed={selected} onClick={onClick}>
      <Icon size={18} strokeWidth={1.6} />
    </button>
  );
}

/** A watchlist row, which links to its quote when the demo web has one. */
function WatchItem({ row, selected }: { row: WatchRow; selected: boolean }) {
  const cells: ReactNode = (
    <>
      <span className="site-chart-watch-symbol">
        <span className="site-chart-watch-badge" aria-hidden="true">{row.symbol[0]}</span>
        {row.symbol}
      </span>
      <span>{row.last}</span>
      <span className={row.up ? 'is-up' : 'is-down'}>{row.change}</span>
      <span className={row.up ? 'is-up' : 'is-down'}>{row.percent}</span>
    </>
  );
  const className = `site-chart-watch-row${selected ? ' is-selected' : ''}`;
  return row.href ? <a className={className} href={row.href}>{cells}</a> : <div className={className}>{cells}</div>;
}

/** The candlestick chart with volume, a price axis, a time axis and a crosshair that reads out the bar under it. */
function CandleChart({ interval, bars }: { interval: Interval; bars: Bar[] }) {
  const [hover, setHover] = useState<{ index: number; y: number }>();
  const low = Math.min(...bars.map((bar) => bar.low));
  const high = Math.max(...bars.map((bar) => bar.high));
  // Prices fill the band from 6% to 76% of the height; volume sits below it.
  const top = high + ((high - low) * 6) / 70;
  const bottom = low - ((high - low) * 24) / 70;
  const y = (value: number) => ((top - value) / (top - bottom)) * 100;
  const step = axisStep(top - bottom, 9);
  const ticks: number[] = [];
  for (let tick = Math.ceil(bottom / step) * step; tick < top; tick += step) {
    if (y(tick) > 3 && y(tick) < 97) ticks.push(tick);
  }
  const slots = BARS + MARGIN_BARS;
  const x = (index: number) => ((index + 0.5) / slots) * 100;
  const maxVolume = Math.max(...bars.map((bar) => bar.volume));
  const labels = bars.flatMap((bar, index) => ((BARS - 1 - index) % 12 === 6 ? [index] : []));
  const last = bars[BARS - 1]!;
  const shown = bars[hover?.index ?? BARS - 1]!;
  const previous = bars[(hover?.index ?? BARS - 1) - 1];
  const shownChange = shown.close - (previous?.close ?? shown.open);

  /** Moves the crosshair to the bar and price under the pointer. */
  const track = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.min(BARS - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * slots)));
    setHover({ index, y: Math.min(100, Math.max(0, ((event.clientY - box.top) / box.height) * 100)) });
  };

  return (
    <div className="site-chart-stage">
      <div className="site-chart-plot" onPointerMove={track} onPointerLeave={() => setHover(undefined)}>
        {ticks.map((tick) => <span key={tick} className="site-chart-hline" style={{ top: `${y(tick)}%` }} />)}
        {labels.map((index) => <span key={index} className="site-chart-vline" style={{ left: `${x(index)}%` }} />)}
        <svg viewBox={`0 0 ${slots * 10} 100`} preserveAspectRatio="none" aria-label={`NVDA candlestick chart, ${INTERVAL_SHAPES[interval].legend}`} role="img">
          {bars.map((bar, index) => {
            const volumeHeight = (bar.volume / maxVolume) * 18;
            return (
              <rect key={`v${index}`} className={bar.close >= bar.open ? 'site-chart-volume is-up' : 'site-chart-volume is-down'} x={index * 10 + 1.5} width={7} y={100 - volumeHeight} height={volumeHeight} />
            );
          })}
          {bars.map((bar, index) => {
            const up = bar.close >= bar.open;
            const bodyTop = y(Math.max(bar.open, bar.close));
            return (
              <g key={index} className={up ? 'site-chart-candle is-up' : 'site-chart-candle is-down'}>
                <line x1={index * 10 + 5} x2={index * 10 + 5} y1={y(bar.high)} y2={y(bar.low)} vectorEffect="non-scaling-stroke" />
                <rect x={index * 10 + 1.5} width={7} y={bodyTop} height={Math.max(0.2, y(Math.min(bar.open, bar.close)) - bodyTop)} />
              </g>
            );
          })}
        </svg>
        <span className={`site-chart-last-line ${last.close >= last.open ? 'is-up' : 'is-down'}`} style={{ top: `${y(last.close)}%` }} />
        {hover && (
          <>
            <span className="site-chart-cross-v" style={{ left: `${x(hover.index)}%` }} />
            <span className="site-chart-cross-h" style={{ top: `${hover.y}%` }} />
          </>
        )}
        <div className="site-chart-legend">
          <div className="site-chart-legend-title">
            <strong>NVIDIA Corporation · {INTERVAL_SHAPES[interval].legend} · NASDAQ</strong>
            <span className="site-chart-legend-dot" aria-hidden="true" />
            <span className={`site-chart-ohlc ${shown.close >= shown.open ? 'is-up' : 'is-down'}`}>
              <span>O<b>{price(shown.open)}</b></span>
              <span>H<b>{price(shown.high)}</b></span>
              <span>L<b>{price(shown.low)}</b></span>
              <span>C<b>{price(shown.close)}</b></span>
              <b>{shownChange >= 0 ? '+' : ''}{price(shownChange)} ({shownChange >= 0 ? '+' : ''}{((shownChange / (shown.close - shownChange)) * 100).toFixed(2)}%)</b>
            </span>
          </div>
          <div className="site-chart-legend-volume">
            Vol <b className={shown.close >= shown.open ? 'is-up' : 'is-down'}>{volumeText(shown.volume)}</b>
          </div>
        </div>
      </div>
      <div className="site-chart-prices" aria-hidden="true">
        {ticks.map((tick) => <span key={tick} style={{ top: `${y(tick)}%` }}>{price(tick)}</span>)}
        <span className={`site-chart-price-tag ${last.close >= last.open ? 'is-up' : 'is-down'}`} style={{ top: `${y(last.close)}%` }}>{price(last.close)}</span>
        {hover && <span className="site-chart-price-tag is-cross" style={{ top: `${hover.y}%` }}>{price(top - (hover.y / 100) * (top - bottom))}</span>}
      </div>
      <div className="site-chart-times" aria-hidden="true">
        {labels.map((index) => (
          <span key={index} style={{ left: `${x(index)}%` }}>{axisLabel(interval, bars[index]!.time, bars[index - 12]?.time)}</span>
        ))}
        {hover && <span className="site-chart-time-tag" style={{ left: `${x(hover.index)}%` }}>{crosshairTime(interval, bars[hover.index]!.time)}</span>}
      </div>
      <div className="site-chart-corner" aria-hidden="true"><Settings size={14} strokeWidth={1.6} /></div>
    </div>
  );
}

/** A TradingView chart of NVDA: toolbars, drawing tools, candles with volume and a watchlist. */
export default function Chart(_props: SiteProps) {
  const [interval, setBarInterval] = useState<Interval>('D');
  const [tool, setTool] = useState('Cross');
  const [toggles, setToggles] = useState<string[]>([]);
  const [range, setRange] = useState<string>();
  const bars = barsFor(interval);

  /** Shows `next` bars, forgetting a chosen range unless it picked them. */
  const pickInterval = (next: Interval, fromRange?: string) => {
    setBarInterval(next);
    setRange(fromRange);
  };

  return (
    <div className="site-chart">
      <header className="site-chart-top">
        <span className="site-chart-symbol"><Search size={16} strokeWidth={2} /> NVDA</span>
        <IconButton label="Compare or add symbol" icon={Plus} />
        <span className="site-chart-divider" />
        <div className="site-chart-intervals" role="group" aria-label="Interval">
          {INTERVALS.map((item) => (
            <button key={item} type="button" aria-pressed={item === interval} onClick={() => pickInterval(item)}>{item}</button>
          ))}
        </div>
        <span className="site-chart-divider" />
        <IconButton label="Candles" icon={CandlestickChart} />
        <button type="button" className="site-chart-text-button"><ChartLine size={18} strokeWidth={1.6} /> Indicators</button>
        <button type="button" className="site-chart-text-button"><AlarmClock size={18} strokeWidth={1.6} /> Alert</button>
        <button type="button" className="site-chart-text-button"><Undo2 size={18} strokeWidth={1.6} /> Replay</button>
        <span className="site-chart-top-end">
          <IconButton label="Undo" icon={Undo2} />
          <IconButton label="Redo" icon={Redo2} />
          <span className="site-chart-divider" />
          <button type="button" className="site-chart-text-button">Unnamed <ChevronDown size={14} /></button>
          <IconButton label="Settings" icon={Settings} />
          <IconButton label="Fullscreen" icon={Maximize2} />
          <IconButton label="Take a snapshot" icon={Camera} />
          <button type="button" className="site-chart-publish">Publish</button>
        </span>
      </header>
      <nav className="site-chart-tools" aria-label="Drawing tools">
        {TOOLS.map(([label, icon]) => <IconButton key={label} label={label} icon={icon} selected={tool === label} onClick={() => setTool(label)} />)}
        <span className="site-chart-tools-divider" />
        {TOOL_TOGGLES.map(([label, icon]) => (
          <IconButton
            key={label}
            label={label}
            icon={icon}
            selected={toggles.includes(label)}
            onClick={() => setToggles(toggles.includes(label) ? toggles.filter((item) => item !== label) : [...toggles, label])}
          />
        ))}
      </nav>
      <main className="site-chart-pane">
        <CandleChart key={interval} interval={interval} bars={bars} />
        <div className="site-chart-ranges">
          {RANGES.map(([label, picks]) => (
            <button key={label} type="button" aria-pressed={range === label} onClick={() => pickInterval(picks, label)}>{label}</button>
          ))}
          <span className="site-chart-divider" />
          <IconButton label="Go to" icon={CalendarDays} />
          <span className="site-chart-ranges-end">
            <span><Clock size={13} strokeWidth={1.8} /> 16:00:00 (UTC-5)</span>
            <span>ADJ</span>
            <span>%</span>
            <span>log</span>
            <span className="is-on">auto</span>
          </span>
        </div>
      </main>
      <footer className="site-chart-panels">
        {['Stock Screener', 'Pine Editor', 'Strategy Tester', 'Replay Trading', 'Trading Panel'].map((item) => <span key={item}>{item}</span>)}
      </footer>
      <aside className="site-chart-watch" aria-label="Watchlist">
        <div className="site-chart-watch-head">
          <span>Watchlist <ChevronDown size={14} /></span>
          <span className="site-chart-watch-actions">
            <IconButton label="Add symbol" icon={Plus} />
            <IconButton label="Advanced view" icon={LayoutGrid} />
            <IconButton label="More" icon={Ellipsis} />
          </span>
        </div>
        <div className="site-chart-watch-cols"><span>Symbol</span><span>Last</span><span>Chg</span><span>Chg%</span></div>
        <div className="site-chart-watch-list">
          {WATCHLIST.map(([group, rows]) => (
            <div key={group}>
              <span className="site-chart-watch-group">{group}</span>
              {rows.map((row) => <WatchItem key={row.symbol} row={row} selected={row.symbol === 'NVDA'} />)}
            </div>
          ))}
        </div>
        <section className="site-chart-details">
          <div className="site-chart-details-name">
            <span className="site-chart-watch-badge is-large" aria-hidden="true">N</span>
            <span>
              <a href={NVDA}>NVDA</a>
              <span>NVIDIA Corporation · NASDAQ</span>
            </span>
          </div>
          <div className="site-chart-details-price">
            <strong>138.42</strong><small>USD</small>
            <span className="is-up">+3.18 +2.35%</span>
          </div>
          <p className="site-chart-details-session"><span className="site-chart-closed" aria-hidden="true" /> Market closed</p>
          <p className="site-chart-details-post">Post-market 138.90 <span className="is-up">+0.48 +0.35%</span></p>
          <dl>
            <div><dt>Volume</dt><dd>212.48M</dd></div>
            <div><dt>Avg vol (30D)</dt><dd>245.12M</dd></div>
            <div><dt>Market cap</dt><dd>3.39T</dd></div>
            <div><dt>P/E</dt><dd>54.71</dd></div>
          </dl>
        </section>
      </aside>
      <nav className="site-chart-rail" aria-label="Panels">
        {RAIL.map(([label, icon], index) => <IconButton key={label} label={label} icon={icon} selected={index === 0} />)}
      </nav>
    </div>
  );
}
