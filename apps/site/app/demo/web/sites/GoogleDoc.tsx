import {
  AlignLeft, Baseline, Bold, Check, ChevronDown, ChevronUp, CloudCheck, FolderInput, Highlighter, History, Image, IndentDecrease,
  IndentIncrease, Italic, Link2, List, ListChecks, ListOrdered, Lock, MessageSquare, MessageSquarePlus, Minus, PaintRoller,
  Pencil, Plus, Printer, Redo2, RemoveFormatting, Search, SpellCheck2, Star, Underline, Undo2, Video,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Avatar } from '../shared';
import type { SiteProps } from '../types';
import './GoogleDoc.css';

const LINKS = {
  lisbonGuide: 'https://www.lonelyplanet.com/portugal/lisbon',
  amalfiGuide: 'https://www.lonelyplanet.com/italy/amalfi-coast',
  lisbonFlights: 'https://www.skyscanner.net/transport/flights/lond/lis/',
  naplesFlights: 'https://www.skyscanner.net/transport/flights/lond/nap/',
  lisbonHotels: 'https://www.booking.com/city/pt/lisbon.html',
  amalfiStays: 'https://www.airbnb.co.uk/amalfi-coast-italy/stays',
  repo: 'https://github.com/reservo/reservo',
  pulls: 'https://github.com/reservo/reservo/pulls',
  timezonePr: 'https://github.com/reservo/reservo/pull/412',
  waitlistPr: 'https://github.com/reservo/reservo/pull/415',
  holdExpiryPr: 'https://github.com/reservo/reservo/pull/401',
  doubleBooking: 'https://github.com/reservo/reservo/issues/398',
  ticket: 'https://reservo.atlassian.net/browse/RES-128',
  board: 'https://reservo.atlassian.net/jira/software/projects/RES/boards/1',
  npm: 'https://www.npmjs.com/package/reservo',
  apiSpec: 'https://docs.google.com/document/d/booking-api-spec/edit',
  availability: 'https://docs.google.com/document/d/availability-rules/edit',
};

const MENUS = ['File', 'Edit', 'View', 'Insert', 'Format', 'Tools', 'Extensions', 'Help'];

/** A table as Docs draws one: thin black borders, an optional shaded header row. */
function DocTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="site-gdoc-table">
      <thead>
        <tr>{head.map((cell) => <th key={cell}>{cell}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}
      </tbody>
    </table>
  );
}

/** A Docs code block: a grey panel of monospaced text. */
function Code({ children }: { children: string }) {
  return <pre className="site-gdoc-code"><code>{children}</code></pre>;
}

/** A Docs checklist whose boxes tick and strike through locally. */
function Checklist({ items, done = [] }: { items: ReactNode[]; done?: number[] }) {
  const [ticked, setTicked] = useState(() => new Set(done));
  return (
    <ul className="site-gdoc-checklist">
      {items.map((item, index) => (
        <li key={index} className={ticked.has(index) ? 'is-done' : undefined}>
          <button
            type="button"
            role="checkbox"
            aria-checked={ticked.has(index)}
            aria-label="Toggle item"
            onClick={() => {
              const next = new Set(ticked);
              if (next.has(index)) next.delete(index);
              else next.add(index);
              setTicked(next);
            }}
          >
            {ticked.has(index) && <Check size={12} strokeWidth={3} />}
          </button>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The summer trip packing checklist, split into sections. */
function PackingList() {
  return (
    <>
      <h1 className="site-gdoc-title">Summer packing list</h1>
      <p className="site-gdoc-subtitle">Lisbon 10-17 Jul, then the Amalfi Coast 17-24 Jul</p>
      <p>
        Two weeks, one carry-on each plus a shared hold bag. Flights are booked for <a href={LINKS.lisbonFlights}>London to Lisbon</a> and
        {' '}<a href={LINKS.naplesFlights}>London to Naples</a>; we stay at the <a href={LINKS.lisbonHotels}>hotel in Alfama</a> and
        then the <a href={LINKS.amalfiStays}>house in Positano</a>. Tick things off as they go in the bag.
      </p>
      <h2>Documents and money</h2>
      <Checklist
        done={[0, 2]}
        items={[
          'Passports (both valid until 2029)',
          'Travel insurance policy, printed and saved offline',
          'Boarding passes in the wallet app',
          'Hotel and Airbnb confirmations',
          'Some euros in cash for trams, ferries and beach clubs',
          'Driving licence, just in case we hire a car near Sorrento',
        ]}
      />
      <h2>Clothes</h2>
      <Checklist
        done={[0]}
        items={[
          'Linen shirts x3 and T-shirts x5',
          'Shorts x2 and one pair of light trousers',
          'Something smarter for the dinner in Ravello',
          'Swimwear x2 and a quick-dry towel',
          'Light jacket for windy evenings on the miradouros',
          'Comfortable walking shoes - Lisbon is all hills and cobbles',
          'Sandals and trail shoes for the Path of the Gods',
        ]}
      />
      <h2>Toiletries and health</h2>
      <Checklist
        items={[
          'Sunscreen SPF 50 and after-sun',
          'Travel-size toiletries in a clear bag',
          'Plasters and blister pads',
          'Motion sickness tablets for the ferries',
          'Insect repellent',
        ]}
      />
      <h2>Tech</h2>
      <Checklist
        done={[1]}
        items={['Phone chargers and a power bank', 'EU plug adaptors x2', 'Headphones', 'Kindle with the books downloaded']}
      />
      <h2>Before we leave</h2>
      <ul className="site-gdoc-bullets">
        <li>Download offline maps for Lisbon and the Amalfi Coast.</li>
        <li>Check in online 24 hours before each flight.</li>
        <li>Book the fado dinner - ideas in the <a href={LINKS.lisbonGuide}>Lisbon guide</a>.</li>
        <li>Check ferry times from Positano to Amalfi - see the <a href={LINKS.amalfiGuide}>Amalfi Coast guide</a>.</li>
        <li>Ask a neighbour to water the plants.</li>
      </ul>
    </>
  );
}

/** The Reservo booking API spec: endpoints, a request and response, and error codes. */
function BookingApiSpec() {
  return (
    <>
      <h1 className="site-gdoc-title">Reservo Booking API</h1>
      <p className="site-gdoc-subtitle">Version 2 specification - draft for review</p>
      <DocTable
        head={['Status', 'Owners', 'Links']}
        rows={[[
          'In review',
          'Priya Nair, Tomás Silva',
          <><a href={LINKS.repo}>reservo/reservo</a>, <a href={LINKS.ticket}>RES-128</a>, <a href={LINKS.npm}>npm package</a></>,
        ]]}
      />
      <h2>1. Overview</h2>
      <p>
        The Booking API lets venues and partner apps list bookable slots, place short holds while a guest checks out, and confirm,
        change or cancel bookings. Every request is scoped to one venue. Slot generation follows the
        {' '}<a href={LINKS.availability}>availability rules</a>.
      </p>
      <h2>2. Authentication</h2>
      <p>
        Requests carry a bearer token in the <span className="site-gdoc-inline">Authorization</span> header. Tokens are issued per partner
        and scoped to the venues they manage. All timestamps are ISO 8601 with an explicit offset.
      </p>
      <h2>3. Endpoints</h2>
      <DocTable
        head={['Method', 'Path', 'Description']}
        rows={[
          ['GET', '/v2/venues/{venueId}/slots', 'Bookable slots for a date range and party size'],
          ['POST', '/v2/holds', 'Hold a slot for 10 minutes while the guest checks out'],
          ['POST', '/v2/bookings', 'Confirm a booking from an active hold'],
          ['GET', '/v2/bookings/{bookingId}', 'Fetch a booking and its status'],
          ['PATCH', '/v2/bookings/{bookingId}', 'Change party size, time or notes'],
          ['DELETE', '/v2/bookings/{bookingId}', 'Cancel a booking and promote the waitlist'],
          ['POST', '/v2/waitlist', 'Join the waitlist for a full slot'],
        ].map((row) => row.map((cell, index) => (index < 2 ? <span className="site-gdoc-inline">{cell}</span> : cell)))}
      />
      <h2>4. Create a booking</h2>
      <p>Confirms an active hold. The hold must belong to the caller and must not have expired.</p>
      <h3>Request</h3>
      <Code>{`POST /v2/bookings
Authorization: Bearer <token>
Content-Type: application/json

{
  "holdId": "hld_8f2k1q",
  "guest": {
    "name": "Amara Osei",
    "email": "amara@example.com",
    "phone": "+44 7700 900123"
  },
  "partySize": 4,
  "notes": "Window table if possible"
}`}</Code>
      <h3>Response</h3>
      <Code>{`201 Created

{
  "id": "bkg_3m9x7d",
  "status": "confirmed",
  "venueId": "ven_lisboa_01",
  "start": "2027-07-12T19:30:00+01:00",
  "end": "2027-07-12T21:30:00+01:00",
  "partySize": 4,
  "createdAt": "2026-12-04T10:15:22Z"
}`}</Code>
      <h2>5. Cancellations and the waitlist</h2>
      <p>
        Cancelling a booking frees its capacity and offers the slot to the first party on the waitlist, who then gets a 10 minute hold.
        This is tracked in <a href={LINKS.ticket}>RES-128</a> and implemented in <a href={LINKS.waitlistPr}>PR #415</a>.
      </p>
      <h2>6. Error codes</h2>
      <DocTable
        head={['HTTP status', 'Code', 'Meaning']}
        rows={[
          ['400', 'invalid_request', 'A field is missing or malformed'],
          ['401', 'unauthorized', 'The token is missing, expired or revoked'],
          ['404', 'not_found', 'No booking, hold or venue with that id'],
          ['409', 'slot_unavailable', 'The slot filled up before the hold was placed'],
          ['410', 'hold_expired', 'The hold timed out; place a new one'],
          ['422', 'outside_availability', 'The time falls outside opening hours or in a blackout'],
          ['429', 'rate_limited', 'Too many requests; retry after the given delay'],
        ].map((row) => row.map((cell, index) => (index === 1 ? <span className="site-gdoc-inline">{cell}</span> : cell)))}
      />
      <h2>7. Open questions</h2>
      <ul className="site-gdoc-bullets">
        <li>Hold expiry now uses the server clock (<a href={LINKS.holdExpiryPr}>PR #401</a>); do clients still need the expiry time?</li>
        <li>Two holds expiring together can double book a slot - see <a href={LINKS.doubleBooking}>issue #398</a>.</li>
        <li>Slots should respect each venue&apos;s timezone, as in <a href={LINKS.timezonePr}>PR #412</a>.</li>
        <li>Open review threads are on the <a href={LINKS.pulls}>pull requests page</a>.</li>
      </ul>
    </>
  );
}

/** The rules that decide which slots are bookable: hours, buffers, blackouts and capacity. */
function AvailabilityRules() {
  return (
    <>
      <h1 className="site-gdoc-title">Availability rules</h1>
      <p className="site-gdoc-subtitle">How Reservo decides which slots a guest can book</p>
      <p>
        These rules feed the <span className="site-gdoc-inline">GET /slots</span> endpoint in the
        {' '}<a href={LINKS.apiSpec}>Booking API spec</a>. Work on them is tracked on the <a href={LINKS.board}>RES board</a>.
      </p>
      <h2>1. Opening hours</h2>
      <p>
        Each venue has a weekly schedule in its own timezone. Slots start on the hour and half hour, and the last seating is the latest
        start time that still lets a booking finish before closing. Timezone handling lands in <a href={LINKS.timezonePr}>PR #412</a>.
      </p>
      <DocTable
        head={['Day', 'Opens', 'Closes', 'Last seating']}
        rows={[
          ['Monday', 'Closed', '-', '-'],
          ['Tuesday to Thursday', '12:00', '22:30', '20:30'],
          ['Friday and Saturday', '12:00', '23:30', '21:30'],
          ['Sunday', '12:00', '17:00', '15:00'],
        ]}
      />
      <h2>2. Buffers</h2>
      <ul className="site-gdoc-bullets">
        <li>A 15 minute buffer follows every booking so the table can be reset.</li>
        <li>Groups of 7 or more get a 30 minute buffer instead.</li>
        <li>Buffers never extend past closing time; they are simply cut short.</li>
      </ul>
      <h2>3. Blackout dates</h2>
      <p>
        A blackout removes every slot in a date range, for holidays, private events or maintenance. Existing bookings inside a new
        blackout are not cancelled automatically; staff are notified to contact the guests.
      </p>
      <ul className="site-gdoc-bullets">
        <li>24 to 26 December - closed</li>
        <li>1 January - closed</li>
        <li>Private events are added by staff in the venue dashboard</li>
      </ul>
      <h2>4. Capacity</h2>
      <p>
        Capacity is counted in covers per slot, not tables. A slot is bookable while the covers already booked plus active holds plus the
        requested party size stay within the limit. Expired holds must release their covers exactly once; see
        {' '}<a href={LINKS.doubleBooking}>issue #398</a> for the race this prevents.
      </p>
      <h2>5. Order of evaluation</h2>
      <ol className="site-gdoc-numbers">
        <li>Is the venue open at this time, in its own timezone?</li>
        <li>Does the date fall inside a blackout?</li>
        <li>Does the booking and its buffer finish before closing?</li>
        <li>Is there enough capacity once holds are counted?</li>
      </ol>
    </>
  );
}

/** Any other document: its title from the tab, with a few placeholder paragraphs. */
function UntitledDocument({ title }: { title: string }) {
  return (
    <>
      <h1 className="site-gdoc-title">{title}</h1>
      <p>
        This document is still a rough draft. Notes, ideas and links collect here until there is time to turn them into something
        tidier.
      </p>
      <p>
        Add headings from the Format menu to build an outline, and share the document when it is ready for comments.
      </p>
      <p className="site-gdoc-muted">Last edited a few days ago.</p>
    </>
  );
}

/** A toolbar icon button. */
function Tool({ icon, label }: { icon: ReactNode; label: string }) {
  return <button type="button" className="site-gdoc-tool" aria-label={label}>{icon}</button>;
}

/** Google Docs: the editor's chrome around one document page, keyed by the document id in the address. */
export default function GoogleDoc({ page }: SiteProps) {
  const id = page.url.pathname.match(/\/document\/d\/([^/]+)/)?.[1] ?? '';
  const title = page.title.replace(/ - Google Docs$/, '') || 'Untitled document';
  const [starred, setStarred] = useState(false);
  const body = id === 'summer-packing-list' ? <PackingList />
    : id === 'booking-api-spec' ? <BookingApiSpec />
      : id === 'availability-rules' ? <AvailabilityRules />
        : <UntitledDocument title={title} />;
  const icon = 18;
  return (
    <div className="site-gdoc">
      <header className="site-gdoc-header">
        <span className="site-gdoc-icon" aria-hidden="true"><i /><i /><i /><i /></span>
        <div className="site-gdoc-heading">
          <div className="site-gdoc-title-row">
            <span className="site-gdoc-name">{title}</span>
            <button type="button" className={`site-gdoc-mini${starred ? ' is-starred' : ''}`} aria-label="Star" aria-pressed={starred} onClick={() => setStarred(!starred)}>
              <Star size={17} />
            </button>
            <button type="button" className="site-gdoc-mini" aria-label="Move"><FolderInput size={17} /></button>
            <span className="site-gdoc-mini" aria-label="Saved to Drive"><CloudCheck size={17} /></span>
          </div>
          <nav className="site-gdoc-menus" aria-label="Menu bar">
            {MENUS.map((menu) => <span key={menu}>{menu}</span>)}
          </nav>
        </div>
        <div className="site-gdoc-actions">
          <button type="button" className="site-gdoc-round" aria-label="Version history"><History size={20} /></button>
          <button type="button" className="site-gdoc-round" aria-label="Comments"><MessageSquare size={20} /></button>
          <button type="button" className="site-gdoc-meet" aria-label="Join a call"><Video size={20} /><ChevronDown size={14} /></button>
          <button type="button" className="site-gdoc-share"><Lock size={16} /> Share</button>
          <Avatar name="Sam Reid" size={32} />
        </div>
      </header>
      <div className="site-gdoc-toolbar" role="toolbar" aria-label="Formatting">
        <div className="site-gdoc-tools">
          <Tool icon={<Search size={icon} />} label="Search the menus" />
          <Tool icon={<Undo2 size={icon} />} label="Undo" />
          <Tool icon={<Redo2 size={icon} />} label="Redo" />
          <Tool icon={<Printer size={icon} />} label="Print" />
          <Tool icon={<SpellCheck2 size={icon} />} label="Spelling and grammar" />
          <Tool icon={<PaintRoller size={icon} />} label="Paint format" />
          <span className="site-gdoc-select">100% <ChevronDown size={14} /></span>
          <i className="site-gdoc-sep" />
          <span className="site-gdoc-select is-style">Normal text <ChevronDown size={14} /></span>
          <i className="site-gdoc-sep" />
          <span className="site-gdoc-select is-font">Arial <ChevronDown size={14} /></span>
          <i className="site-gdoc-sep" />
          <Tool icon={<Minus size={icon} />} label="Decrease font size" />
          <span className="site-gdoc-size">11</span>
          <Tool icon={<Plus size={icon} />} label="Increase font size" />
          <i className="site-gdoc-sep" />
          <Tool icon={<Bold size={icon} />} label="Bold" />
          <Tool icon={<Italic size={icon} />} label="Italic" />
          <Tool icon={<Underline size={icon} />} label="Underline" />
          <Tool icon={<Baseline size={icon} />} label="Text colour" />
          <Tool icon={<Highlighter size={icon} />} label="Highlight colour" />
          <i className="site-gdoc-sep" />
          <Tool icon={<Link2 size={icon} />} label="Insert link" />
          <Tool icon={<MessageSquarePlus size={icon} />} label="Add comment" />
          <Tool icon={<Image size={icon} />} label="Insert image" />
          <i className="site-gdoc-sep" />
          <Tool icon={<AlignLeft size={icon} />} label="Align" />
          <Tool icon={<ListChecks size={icon} />} label="Checklist" />
          <Tool icon={<List size={icon} />} label="Bulleted list" />
          <Tool icon={<ListOrdered size={icon} />} label="Numbered list" />
          <Tool icon={<IndentDecrease size={icon} />} label="Decrease indent" />
          <Tool icon={<IndentIncrease size={icon} />} label="Increase indent" />
          <Tool icon={<RemoveFormatting size={icon} />} label="Clear formatting" />
        </div>
        <div className="site-gdoc-mode">
          <span className="site-gdoc-select"><Pencil size={16} /> Editing <ChevronDown size={14} /></span>
          <Tool icon={<ChevronUp size={icon} />} label="Hide the menus" />
        </div>
      </div>
      <div className="site-gdoc-canvas">
        <div className="site-gdoc-ruler" aria-hidden="true"><span /></div>
        <article className="site-gdoc-page">{body}</article>
      </div>
    </div>
  );
}
