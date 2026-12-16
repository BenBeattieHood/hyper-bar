import { ArrowLeftRight, ArrowRight, BedDouble, Calendar, CircleHelp, Globe, Heart, Plane, User } from 'lucide-react';
import { useState } from 'react';
import { Art, hueFor, seed } from '../shared';
import type { SiteProps } from '../types';
import './Flights.css';

const FLIGHTS = 'https://www.skyscanner.net/transport/flights/';

interface Destination {
  city: string;
  code: string;
  /** Minutes the destination's clock is ahead of London's. */
  offset: number;
  /** A direct flight's length in minutes. */
  minutes: number;
  depart: string;
  back: string;
  guide?: { label: string; href: string };
  stay?: { label: string; href: string };
}

const DESTINATIONS: Record<string, Destination> = {
  lis: {
    city: 'Lisbon',
    code: 'LIS',
    offset: 0,
    minutes: 165,
    depart: 'Sat, 10 Jul 2027',
    back: 'Sat, 17 Jul 2027',
    guide: { label: 'Explore Lisbon', href: 'https://www.lonelyplanet.com/portugal/lisbon' },
    stay: { label: 'Hotels in Lisbon', href: 'https://www.booking.com/city/pt/lisbon.html' },
  },
  nap: {
    city: 'Naples',
    code: 'NAP',
    offset: 60,
    minutes: 160,
    depart: 'Sat, 17 Jul 2027',
    back: 'Sat, 24 Jul 2027',
    guide: { label: 'Explore the Amalfi Coast', href: 'https://www.lonelyplanet.com/italy/amalfi-coast' },
    stay: { label: 'Stays on the Amalfi Coast', href: 'https://www.airbnb.co.uk/amalfi-coast-italy/stays' },
  },
};

const CITY_NAMES: Record<string, string> = { lond: 'London', pmi: 'Palma', jtr: 'Santorini', ath: 'Athens', mad: 'Madrid', bcn: 'Barcelona', rome: 'Rome' };

const AIRLINES = ['Tejo Air', 'Bluewing', 'Atlantica', 'Skylark Airways', 'Northgate Air', 'Aurelia'];
const LONDON_AIRPORTS = ['LHR', 'LGW', 'STN', 'LTN', 'LCY'];
const HUBS = ['MAD', 'BCN', 'AMS', 'FRA', 'ZRH', 'CDG'];

type Sort = 'best' | 'cheapest' | 'fastest';
type Stops = 'direct' | 'one' | 'two';

interface Leg {
  from: string;
  to: string;
  depart: number;
  minutes: number;
  stops: number;
  via?: string;
  /** Minutes the arrival clock is ahead of the departure clock. */
  offset: number;
}

interface Flight {
  id: number;
  airline: string;
  out: Leg;
  back: Leg;
  price: number;
  deals: number;
}

/** A repeatable stream of numbers from 0 to 1, so the same route always lists the same flights. */
function random(text: string): () => number {
  let state = seed(text);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clock time from minutes after midnight: 545 reads "09:05". */
const clock = (minutes: number) => {
  const day = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`;
};

/** A length of time as Skyscanner prints it: 165 reads "2h 45". */
const duration = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}`;

/** How long the round trip spends in the air, in minutes. */
const total = (flight: Flight) => flight.out.minutes + flight.back.minutes;
/** Whether the round trip flies direct both ways, or stops on at least one leg. */
const stopsOf = (flight: Flight): Stops => (Math.max(flight.out.stops, flight.back.stops) === 0 ? 'direct' : 'one');

const SORTS: Record<Sort, (a: Flight, b: Flight) => number> = {
  best: (a, b) => a.price + total(a) * 0.35 - (b.price + total(b) * 0.35),
  cheapest: (a, b) => a.price - b.price,
  fastest: (a, b) => total(a) - total(b),
};

/**
 * The flights for a route: mostly direct, a few with a change, at prices and times that vary sensibly.
 * City airports are quicker but dearer, and the cheapest fare is never also the fastest, so the
 * Best, Cheapest and Fastest tabs always tell different stories.
 */
function flightsFor(route: string, destination: Destination): Flight[] {
  const next = random(route);
  const pick = <T,>(list: T[]) => list[Math.floor(next() * list.length)]!;
  const steps = (range: number) => Math.round((next() * range) / 5) * 5;
  const leg = (from: string, to: string, stops: number, offset: number, city: boolean): Leg => ({
    from,
    to,
    depart: 6 * 60 + steps(14 * 60),
    minutes: destination.minutes + (stops ? 100 + steps(180) : city ? steps(10) - 5 : 5 + steps(20)),
    stops,
    via: stops ? pick(HUBS) : undefined,
    offset,
  });
  const flights = Array.from({ length: 9 }, (_, id): Flight => {
    const stops = id < 2 ? 0 : next() < 0.68 ? 0 : 1;
    const london = pick(LONDON_AIRPORTS);
    const city = london === 'LHR' || london === 'LCY';
    const out = leg(london, destination.code, stops, destination.offset, city);
    const back = leg(destination.code, london, stops ? Math.round(next()) : 0, -destination.offset, city);
    const price = Math.round(64 + next() * 130 - (stops ? 22 : 0) + (city ? 35 : 0));
    return { id, airline: pick(AIRLINES), out, back, price, deals: 1 + Math.floor(next() * 7) };
  });
  const cheapest = [...flights].sort(SORTS.cheapest)[0]!;
  const quickest = Math.min(...flights.filter((flight) => flight !== cheapest).map(total));
  const slowdown = quickest + 15 - total(cheapest);
  if (slowdown > 0) {
    cheapest.out.minutes += Math.ceil(slowdown / 10) * 5;
    cheapest.back.minutes += Math.floor(slowdown / 10) * 5 + 5;
  }
  return flights;
}

/** One way of a trip: departure, a line with its stops, and arrival. */
function LegRow({ leg }: { leg: Leg }) {
  const arrive = leg.depart + leg.minutes + leg.offset;
  return (
    <div className="site-flights-leg">
      <div className="site-flights-time">
        <strong>{clock(leg.depart)}</strong>
        <span>{leg.from}</span>
      </div>
      <div className="site-flights-path">
        <span className="site-flights-duration">{duration(leg.minutes)}</span>
        <span className="site-flights-line">
          {leg.stops > 0 && <i aria-hidden="true" />}
          <Plane size={14} aria-hidden="true" />
        </span>
        {leg.stops ? <span className="site-flights-stops is-stop">1 stop <em>{leg.via}</em></span> : <span className="site-flights-stops">Direct</span>}
      </div>
      <div className="site-flights-time">
        <strong>{clock(arrive)}{arrive >= 1440 && <sup>+1</sup>}</strong>
        <span>{leg.to}</span>
      </div>
    </div>
  );
}

/** A small airline mark: the airline's name in its own colour, as no logos are drawn. */
function AirlineMark({ name }: { name: string }) {
  return (
    <span className="site-flights-airline" style={{ color: `hsl(${hueFor(name)} 60% 38%)` }}>
      <span className="site-flights-airline-badge" style={{ background: `hsl(${hueFor(name)} 70% 92%)` }}>
        {name.split(' ').map((word) => word[0]).join('')}
      </span>
      {name}
    </span>
  );
}

/** One search field in the header: a small label above its value. */
function Field({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`site-flights-field ${className ?? ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/** Skyscanner's flight results for a route from London: search header, filters, sort tabs and result cards. */
export default function Flights({ page }: SiteProps) {
  const [, , , fromCode = 'lond', toCode = 'lis'] = page.url.pathname.split('/');
  const known = DESTINATIONS[toCode.toLowerCase()];
  const destination: Destination = known ?? {
    city: CITY_NAMES[toCode.toLowerCase()] ?? toCode.toUpperCase(),
    code: toCode.slice(0, 3).toUpperCase(),
    offset: 0,
    minutes: 120 + (seed(toCode) % 150),
    depart: 'Sat, 10 Jul 2027',
    back: 'Sat, 17 Jul 2027',
  };
  const origin = CITY_NAMES[fromCode.toLowerCase()] ?? fromCode.toUpperCase();
  const flights = flightsFor(`${fromCode}-${toCode}`, destination);
  const airlines = [...new Set(flights.map((flight) => flight.airline))].sort();
  const otherRoute = Object.entries(DESTINATIONS).find(([code]) => code !== toCode.toLowerCase());

  const [sort, setSort] = useState<Sort>('best');
  const [stops, setStops] = useState<Set<Stops>>(() => new Set(['direct', 'one', 'two']));
  const [hiddenAirlines, setHiddenAirlines] = useState<Set<string>>(() => new Set());

  const toggle = <T,>(set: Set<T>, value: T) => {
    const copy = new Set(set);
    if (copy.has(value)) copy.delete(value);
    else copy.add(value);
    return copy;
  };

  const shown = flights
    .filter((flight) => stops.has(stopsOf(flight)) && !hiddenAirlines.has(flight.airline))
    .sort(SORTS[sort]);
  const leaders = Object.fromEntries((Object.keys(SORTS) as Sort[]).map((key) => [key, [...shown].sort(SORTS[key])[0]]));
  const cheapestWith = (kind: Stops) => flights.filter((flight) => stopsOf(flight) === kind).reduce<number | undefined>((low, flight) => (low === undefined || flight.price < low ? flight.price : low), undefined);
  const cheapestOf = (airline: string) => Math.min(...flights.filter((flight) => flight.airline === airline).map((flight) => flight.price));

  return (
    <div className="site-flights">
      <header className="site-flights-header">
        <div className="site-flights-top">
          <span className="site-flights-wordmark">Skyscanner</span>
          <div className="site-flights-top-actions">
            <button type="button"><CircleHelp size={18} /> Help</button>
            <button type="button"><Globe size={18} /> English (UK) · £ GBP</button>
            <button type="button" aria-label="Saved"><Heart size={18} /></button>
            <button type="button" className="site-flights-login"><User size={16} /> Log in</button>
          </div>
        </div>
        <nav className="site-flights-modes" aria-label="Travel types">
          <span className="is-active"><Plane size={16} /> Flights</span>
          <span><BedDouble size={16} /> Hotels</span>
          <span>Car hire</span>
        </nav>
        <div className="site-flights-search">
          <div className="site-flights-route">
            <Field label="From" value={`${origin} (Any)`} />
            <button type="button" className="site-flights-swap" aria-label="Swap origin and destination"><ArrowLeftRight size={16} /></button>
            <Field label="To" value={`${destination.city} (${destination.code})`} />
          </div>
          <Field label="Depart" value={destination.depart} className="is-depart" />
          <Field label="Return" value={destination.back} />
          <Field label="Travellers and cabin class" value="2 adults, Economy" className="is-wide" />
          <button type="button" className="site-flights-submit">Search</button>
        </div>
      </header>

      <div className="site-flights-body">
        <p className="site-flights-summary">
          <strong>{shown.length} results</strong> · {origin} to {destination.city} · {destination.depart.replace(/ \d{4}$/, '')} - {destination.back.replace(/ \d{4}$/, '')}
        </p>
        <div className="site-flights-layout">
          <aside className="site-flights-filters" aria-label="Filters">
            <section>
              <h3>Stops</h3>
              {([['direct', 'Direct'], ['one', '1 stop'], ['two', '2+ stops']] as [Stops, string][]).map(([kind, label]) => {
                const low = cheapestWith(kind);
                return (
                  <label key={kind} className={low === undefined ? 'is-empty' : undefined}>
                    <input type="checkbox" checked={stops.has(kind)} disabled={low === undefined} onChange={() => setStops(toggle(stops, kind))} />
                    <span>{label}</span>
                    <em>{low === undefined ? 'No flights' : `from £${low}`}</em>
                  </label>
                );
              })}
            </section>
            <section>
              <h3>Departure times</h3>
              <span className="site-flights-range-label">Outbound</span>
              <span className="site-flights-range-value">00:00 - 23:59</span>
              <span className="site-flights-range" aria-hidden="true"><i /><i /></span>
              <span className="site-flights-range-label">Return</span>
              <span className="site-flights-range-value">00:00 - 23:59</span>
              <span className="site-flights-range" aria-hidden="true"><i /><i /></span>
            </section>
            <section>
              <h3>Airlines</h3>
              {airlines.map((airline) => (
                <label key={airline}>
                  <input type="checkbox" checked={!hiddenAirlines.has(airline)} onChange={() => setHiddenAirlines(toggle(hiddenAirlines, airline))} />
                  <span>{airline}</span>
                  <em>£{cheapestOf(airline)}</em>
                </label>
              ))}
            </section>
            {otherRoute && (
              <section className="site-flights-also">
                <h3>Also consider</h3>
                <a href={`${FLIGHTS}lond/${otherRoute[0]}/`}>
                  <Plane size={16} />
                  <span>London to {otherRoute[1].city}<em>Return flights</em></span>
                  <ArrowRight size={16} />
                </a>
              </section>
            )}
          </aside>

          <main className="site-flights-results">
            <div className="site-flights-tabs" role="tablist" aria-label="Sort by">
              {(['best', 'cheapest', 'fastest'] as Sort[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={sort === key}
                  className={sort === key ? 'is-active' : undefined}
                  onClick={() => setSort(key)}
                >
                  <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                  {leaders[key] ? <strong>£{leaders[key].price}</strong> : <strong>-</strong>}
                  {leaders[key] && <em>{duration(Math.round(total(leaders[key]) / 2))} (average)</em>}
                </button>
              ))}
            </div>

            {shown.length === 0 && (
              <div className="site-flights-empty">
                <strong>No results match your filters</strong>
                <span>Try selecting more stops or airlines.</span>
              </div>
            )}

            {shown.map((flight, index) => (
              <div key={flight.id} className="site-flights-result-wrap">
                {index === 3 && destination.guide && (
                  <a className="site-flights-promo" href={destination.guide.href}>
                    <Art className="site-flights-promo-art" seed={`sky-${destination.city}`} radius={8} />
                    <span className="site-flights-promo-text">
                      <em>Travel guide</em>
                      <strong>{destination.guide.label}</strong>
                      <span>Where to go, what to eat and what to see, from the writers at Lonely Planet.</span>
                    </span>
                    <ArrowRight size={20} />
                  </a>
                )}
                <article className="site-flights-card">
                  <div className="site-flights-card-main">
                    {index === 0 && <span className={`site-flights-tag is-${sort}`}>{sort === 'best' ? 'Best' : sort === 'cheapest' ? 'Cheapest' : 'Fastest'}</span>}
                    <div className="site-flights-legs">
                      <AirlineMark name={flight.airline} />
                      <LegRow leg={flight.out} />
                      <AirlineMark name={flight.airline} />
                      <LegRow leg={flight.back} />
                    </div>
                  </div>
                  <div className="site-flights-price">
                    <span>{flight.deals} {flight.deals === 1 ? 'deal' : 'deals'} from</span>
                    <strong>£{flight.price}</strong>
                    <span>£{flight.price * 2} total</span>
                    <button type="button">Select <ArrowRight size={16} /></button>
                  </div>
                </article>
              </div>
            ))}

            {destination.stay && (
              <a className="site-flights-hotel" href={destination.stay.href}>
                <BedDouble size={22} />
                <span><strong>{destination.stay.label}</strong>Find somewhere to stay for {destination.depart.replace(/ \d{4}$/, '')} - {destination.back.replace(/ \d{4}$/, '')}</span>
                <ArrowRight size={18} />
              </a>
            )}
          </main>
        </div>
      </div>
      <footer className="site-flights-footer">
        <span><Calendar size={14} /> Prices shown are estimates per adult for a return trip, including taxes and charges.</span>
        <span>Cookie policy · Privacy · Terms of service</span>
      </footer>
    </div>
  );
}
