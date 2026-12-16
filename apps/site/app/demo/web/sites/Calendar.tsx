import {
  AlignLeft,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  LayoutGrid,
  Mail,
  MapPin,
  Menu,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Calendar.css';

const HOUR = 48;
/** Line height of event text in pixels, matching `.site-cal-event` in the CSS. */
const LINE = 14;
const CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/r';
const BOARD_URL = 'https://reservo.atlassian.net/jira/software/projects/RES/boards/1';

interface CalendarEvent {
  id: string;
  /** Days after Monday of the shown week. */
  day: number;
  /** Minutes after midnight. */
  start: number;
  end: number;
  title: string;
  color: string;
  calendar: string;
  location?: string;
  description?: string;
  link?: { href: string; label: string };
}

/** Minutes after midnight for a time of day. */
const at = (hours: number, minutes = 0) => hours * 60 + minutes;

const STAND_UPS: CalendarEvent[] = [0, 1, 2, 3, 4].map((day) => ({
  id: `standup-${day}`,
  day,
  start: at(9, 30),
  end: at(9, 45),
  title: 'Daily stand-up',
  color: '#039be5',
  calendar: 'Reservo team',
  location: 'Google Meet',
  description: 'Yesterday, today, blockers. Keep it to fifteen minutes.',
  link: { href: BOARD_URL, label: 'Open the RES board' },
}));

const EVENTS: CalendarEvent[] = [
  ...STAND_UPS,
  {
    id: 'pr-review',
    day: 1,
    start: at(11),
    end: at(11, 45),
    title: 'Pair on waitlist PR #415',
    color: '#7986cb',
    calendar: 'Reservo team',
    location: 'Google Meet',
    description: 'Walk through the promotion transaction and the review comments.',
    link: { href: 'https://github.com/reservo/reservo/pull/415', label: 'Open PR #415' },
  },
  {
    id: 'spec',
    day: 2,
    start: at(13),
    end: at(14),
    title: 'Booking API spec walkthrough',
    color: '#039be5',
    calendar: 'Reservo team',
    location: 'Room 3B',
    link: { href: 'https://docs.google.com/document/d/booking-api-spec/edit', label: 'Booking API spec' },
  },
  {
    id: 'swimming',
    day: 2,
    start: at(16, 30),
    end: at(17, 15),
    title: 'Swimming lessons',
    color: '#33b679',
    calendar: 'Family',
    location: 'Riverside Leisure Centre',
    description: 'Bring goggles and a towel. Pick-up from the side entrance.',
  },
  {
    id: 'assembly',
    day: 3,
    start: at(8, 45),
    end: at(9, 15),
    title: 'Maths Week assembly',
    color: '#f6bf26',
    calendar: 'Family',
    location: 'Elmwood Primary School',
    description: 'Parents welcome. The children are presenting their fraction games.',
    link: { href: 'https://nrich.maths.org/primary', label: 'Maths Week ideas' },
  },
  {
    id: 'sprint-review',
    day: 3,
    start: at(14),
    end: at(15),
    title: 'Sprint 14 review',
    color: '#039be5',
    calendar: 'Reservo team',
    location: 'Room 3B and Google Meet',
    description: 'Demo the timezone-aware slots and the waitlist, then plan Sprint 15.',
    link: { href: BOARD_URL, label: 'Open the RES board' },
  },
  {
    id: 'dinner',
    day: 4,
    start: at(19, 30),
    end: at(21, 30),
    title: 'Dinner with Priya and Tom',
    color: '#f4511e',
    calendar: 'Sam Reid',
    location: 'The Olive Tree, High Street',
  },
  {
    id: 'flight',
    day: 5,
    start: at(7, 10),
    end: at(9, 55),
    title: 'Flight to Lisbon',
    color: '#8e24aa',
    calendar: 'Sam Reid',
    location: 'London Gatwick (LGW) to Lisbon (LIS)',
    description: 'Check in online 24 hours before. 2 adults, 2 children.',
    link: { href: 'https://www.skyscanner.net/transport/flights/lond/lis/', label: 'Flight details' },
  },
  {
    id: 'check-in',
    day: 5,
    start: at(15),
    end: at(16),
    title: 'Check in: Casa do Largo',
    color: '#8e24aa',
    calendar: 'Sam Reid',
    location: 'Alfama, Lisbon',
    link: { href: 'https://www.booking.com/city/pt/lisbon.html', label: 'Booking confirmation' },
  },
  {
    id: 'alfama',
    day: 6,
    start: at(10),
    end: at(12, 30),
    title: 'Explore Alfama',
    color: '#8e24aa',
    calendar: 'Sam Reid',
    location: 'Lisbon',
    link: { href: 'https://www.lonelyplanet.com/portugal/lisbon/things-to-do', label: 'Things to do in Lisbon' },
  },
];

const CALENDARS = [
  { color: '#039be5', name: 'Sam Reid' },
  { color: '#33b679', name: 'Family' },
  { color: '#7986cb', name: 'Reservo team' },
  { color: '#0b8043', name: 'Birthdays' },
  { color: '#3f51b5', name: 'Tasks' },
];

/** Midnight at the start of `date`'s Monday. */
function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** `date` moved by `days`. */
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Whether two dates fall on the same calendar day. */
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** A time of day as Google Calendar writes it in the UK: `9:30am`, or `9:30` when the period follows. */
function clock(minutes: number, period = true): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return `${twelve}${rest ? `:${String(rest).padStart(2, '0')}` : ''}${period ? (hours < 12 ? 'am' : 'pm') : ''}`;
}

/** An event's span, with the period written once when both ends share it. */
const span = (event: CalendarEvent) =>
  `${clock(event.start, (event.start < 720) !== (event.end < 720))} - ${clock(event.end)}`;

/** The month grid in the sidebar, with today circled and the shown week tinted. */
function MiniMonth({ today }: { today: Date }) {
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const start = mondayOf(first);
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const week = mondayOf(today);
  return (
    <div className="site-cal-mini">
      <div className="site-cal-mini-head">
        <strong>{today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
        <span className="site-cal-icon is-small" aria-hidden="true"><ChevronLeft size={16} /></span>
        <span className="site-cal-icon is-small" aria-hidden="true"><ChevronRight size={16} /></span>
      </div>
      <div className="site-cal-mini-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, index) => <span key={index} className="site-cal-mini-dow">{letter}</span>)}
        {days.map((day) => {
          const inWeek = day >= week && day < addDays(week, 7);
          const classes = [
            day.getMonth() !== today.getMonth() && 'is-other',
            sameDay(day, today) && 'is-today',
            inWeek && 'is-week',
          ].filter(Boolean).join(' ');
          return <span key={day.toISOString()} className={classes}>{day.getDate()}</span>;
        })}
      </div>
    </div>
  );
}

/** Where an open popover sits inside the week panel. */
interface Place {
  left: number;
  top: number;
  width: number;
}

/** Places a popover beside `block`, preferring its right, and keeps it inside `panel`. */
function placeBeside(block: DOMRect, panel: DOMRect): Place {
  const width = Math.min(320, panel.width - 16);
  const gap = 8;
  let left = block.right + gap - panel.left;
  if (left + width > panel.width - gap) left = block.left - gap - width - panel.left;
  left = Math.max(gap, Math.min(left, panel.width - width - gap));
  const top = Math.max(gap, Math.min(block.top - panel.top, panel.height - 320));
  return { left, top, width };
}

/** The details card for an event, beside its block. */
function Popover({ event, date, place, onClose }: { event: CalendarEvent; date: Date; place: Place; onClose: () => void }) {
  return (
    <div className="site-cal-popover" style={{ left: place.left, top: place.top, width: place.width }} role="dialog" aria-label={event.title}>
      <div className="site-cal-popover-tools">
        <span className="site-cal-icon" aria-hidden="true"><Pencil size={18} /></span>
        <span className="site-cal-icon" aria-hidden="true"><Trash2 size={18} /></span>
        <span className="site-cal-icon" aria-hidden="true"><Mail size={18} /></span>
        <span className="site-cal-icon" aria-hidden="true"><MoreVertical size={18} /></span>
        <button type="button" className="site-cal-icon" aria-label="Close" onClick={onClose}><X size={20} /></button>
      </div>
      <div className="site-cal-popover-row">
        <i style={{ '--site-cal-event': event.color } as CSSProperties} aria-hidden="true" />
        <div>
          <h3>{event.title}</h3>
          <p>{date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {span(event)}</p>
          {event.id.startsWith('standup') && <p>Weekly on weekdays</p>}
        </div>
      </div>
      {event.location && (
        <div className="site-cal-popover-row">
          <MapPin size={18} aria-hidden="true" />
          <p>{event.location}</p>
        </div>
      )}
      {event.description && (
        <div className="site-cal-popover-row">
          <AlignLeft size={18} aria-hidden="true" />
          <p>{event.description}</p>
        </div>
      )}
      {event.link && (
        <div className="site-cal-popover-row">
          <ExternalLink size={18} aria-hidden="true" />
          <p><a href={event.link.href}>{event.link.label}</a></p>
        </div>
      )}
      <div className="site-cal-popover-row">
        <CalendarDays size={18} aria-hidden="true" />
        <p>{event.calendar}</p>
      </div>
    </div>
  );
}

/** Google Calendar's week view: mini month and calendars on the left, a scrolling hour grid with event blocks and the current time. */
export default function Calendar(_: SiteProps) {
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState<{ id: string; place: Place }>();
  const gridRef = useRef<HTMLDivElement>(null);
  const weekRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollTop = HOUR * 7.5;
  }, []);

  const monday = mondayOf(now);
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const opened = EVENTS.find((event) => event.id === selected?.id);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const sunday = days[6]!;
  const range = monday.getMonth() === sunday.getMonth()
    ? monday.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : `${monday.toLocaleDateString('en-GB', { month: 'short' })} - ${sunday.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`;

  return (
    <div className="site-cal" onKeyDown={(event) => event.key === 'Escape' && setSelected(undefined)}>
      <header className="site-cal-header">
        <span className="site-cal-icon" aria-hidden="true"><Menu size={22} /></span>
        <a className="site-cal-wordmark" href={CALENDAR_URL}>Calendar</a>
        <button type="button" className="site-cal-today">Today</button>
        <span className="site-cal-icon" aria-hidden="true"><ChevronLeft size={20} /></span>
        <span className="site-cal-icon" aria-hidden="true"><ChevronRight size={20} /></span>
        <h1>{range}</h1>
        <div className="site-cal-header-tools">
          <span className="site-cal-icon" aria-hidden="true"><Search size={20} /></span>
          <span className="site-cal-icon" aria-hidden="true"><CircleHelp size={20} /></span>
          <span className="site-cal-icon" aria-hidden="true"><Settings size={20} /></span>
          <button type="button" className="site-cal-view">Week<ChevronDown size={16} /></button>
          <span className="site-cal-icon" aria-hidden="true"><LayoutGrid size={20} /></span>
          <Avatar name="Sam Reid" size={32} />
        </div>
      </header>
      <div className="site-cal-body">
        <aside className="site-cal-side">
          <button type="button" className="site-cal-create"><Plus size={22} />Create<ChevronDown size={16} /></button>
          <MiniMonth today={now} />
          <div className="site-cal-people">Search for people</div>
          <details className="site-cal-list" open>
            <summary>My calendars</summary>
            {CALENDARS.map((calendar) => (
              <label key={calendar.name}>
                <input type="checkbox" defaultChecked style={{ accentColor: calendar.color }} />
                {calendar.name}
              </label>
            ))}
          </details>
          <details className="site-cal-list" open>
            <summary>Other calendars</summary>
            <label><input type="checkbox" defaultChecked style={{ accentColor: '#0b8043' }} />Holidays in United Kingdom</label>
          </details>
        </aside>
        <main className="site-cal-week" ref={weekRef}>
          <div className="site-cal-days">
            <span className="site-cal-tz">GMT+00</span>
            {days.map((day) => (
              <div key={day.toISOString()} className={`site-cal-day-head${sameDay(day, now) ? ' is-today' : ''}`}>
                <small>{day.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</small>
                <strong>{day.getDate()}</strong>
              </div>
            ))}
          </div>
          <div className="site-cal-grid" ref={gridRef} onScroll={() => setSelected(undefined)}>
            <div className="site-cal-hours">
              {Array.from({ length: 24 }, (_, hour) => (
                <span key={hour} style={{ top: hour * HOUR }}>{hour === 0 ? '' : clock(hour * 60).toUpperCase().replace(/(AM|PM)/, ' $1')}</span>
              ))}
            </div>
            {days.map((day, index) => (
              <div key={day.toISOString()} className="site-cal-column" style={{ height: HOUR * 24 }}>
                {EVENTS.filter((event) => event.day === index).map((event) => {
                  const height = Math.max(((event.end - event.start) / 60) * HOUR - 2, 18);
                  const lines = Math.floor((height - 6) / LINE);
                  const short = lines < 2;
                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={`site-cal-event${short ? ' is-short' : ''}${lines >= 4 ? ' is-tall' : ''}${selected?.id === event.id ? ' is-selected' : ''}`}
                      style={{ top: (event.start / 60) * HOUR, height, '--site-cal-event': event.color } as CSSProperties}
                      onClick={(click) => setSelected(selected?.id === event.id ? undefined : {
                        id: event.id,
                        place: placeBeside(click.currentTarget.getBoundingClientRect(), weekRef.current!.getBoundingClientRect()),
                      })}
                    >
                      <strong>{event.title}{short ? ', ' : ''}</strong>
                      <span>{short ? clock(event.start) : span(event)}</span>
                      {lines >= 3 && event.location && <span className="site-cal-event-where">{event.location}</span>}
                    </button>
                  );
                })}
                {sameDay(day, now) && (
                  <div className="site-cal-now" style={{ top: (minutesNow / 60) * HOUR }} aria-label={`Now, ${clock(minutesNow)}`} />
                )}
              </div>
            ))}
          </div>
          {opened && (
            <Popover event={opened} date={days[opened.day]!} place={selected!.place} onClose={() => setSelected(undefined)} />
          )}
        </main>
        <aside className="site-cal-rail" aria-label="Side panel">
          <span className="site-cal-rail-dot is-yellow" />
          <span className="site-cal-rail-dot is-blue" />
          <span className="site-cal-rail-dot is-green" />
          <span className="site-cal-rail-plus"><Plus size={18} /></span>
        </aside>
      </div>
    </div>
  );
}
