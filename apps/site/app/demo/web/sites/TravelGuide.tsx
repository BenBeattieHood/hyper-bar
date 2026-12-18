import Image from 'next/image';
import { Bookmark, BedDouble, ChevronRight, Clock, Globe, MapPin, Menu, Plane, Search, Share2, Ship, Sun, Sunset, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { pathTitle } from '../catalogue';
import { Art, Avatar } from '../shared';
import type { SiteProps } from '../types';
import './TravelGuide.css';

const LISBON = 'https://www.lonelyplanet.com/portugal/lisbon';
const LISBON_THINGS = 'https://www.lonelyplanet.com/portugal/lisbon/things-to-do';
const AMALFI = 'https://www.lonelyplanet.com/italy/amalfi-coast';
const MALLORCA = 'https://www.lonelyplanet.com/spain/mallorca';
const SANTORINI = 'https://www.visitgreece.gr/islands/cyclades/santorini/';
const FLIGHTS_LISBON = 'https://www.skyscanner.net/transport/flights/lond/lis/';
const FLIGHTS_NAPLES = 'https://www.skyscanner.net/transport/flights/lond/nap/';
const HOTELS_LISBON = 'https://www.booking.com/city/pt/lisbon.html';
const STAYS_AMALFI = 'https://www.airbnb.co.uk/amalfi-coast-italy/stays';

interface Attraction {
  name: string;
  type: string;
  blurb: string;
}

interface PlanItem {
  icon: 'flight' | 'stay';
  label: string;
  detail: string;
  href?: string;
}

interface Destination {
  href: string;
  name: string;
  country: string;
  tagline: string;
  why: string[];
  attractions: Attraction[];
  things: string[];
  plan: PlanItem[];
  bestTime: string;
}

const DESTINATIONS: Destination[] = [
  {
    href: LISBON,
    name: 'Lisbon',
    country: 'Portugal',
    tagline: 'Seven hills, yellow trams and a river that turns gold at dusk.',
    why: [
      'Lisbon rewards anyone willing to walk uphill. Its old quarters tumble down to the Tagus in a jumble of tiled facades, washing lines and tiny squares where neighbours still gather on plastic chairs after dark.',
      'The city has grown into one of Europe\'s liveliest food and design capitals without losing its unhurried rhythm. Spend mornings in grand riverside museums, afternoons hopping between miradouros, and evenings over grilled fish and vinho verde in a crowded tasca.',
    ],
    attractions: [
      { name: 'Castelo de São Jorge', type: 'Castle', blurb: 'Hilltop ramparts with sweeping views over the Alfama rooftops and the river beyond.' },
      { name: 'Mosteiro dos Jerónimos', type: 'Monastery', blurb: 'A riot of carved limestone in Belém, built with the wealth of the age of exploration.' },
      { name: 'Alfama', type: 'Neighbourhood', blurb: 'Lisbon\'s oldest district, a maze of stairways where fado drifts out of tiny bars.' },
      { name: 'LX Factory', type: 'Arts centre', blurb: 'Former textile mills now filled with bookshops, studios, cafes and weekend markets.' },
      { name: 'Museu Nacional do Azulejo', type: 'Museum', blurb: 'Five centuries of hand-painted tiles inside a quiet former convent.' },
      { name: 'Miradouro da Senhora do Monte', type: 'Viewpoint', blurb: 'The city\'s highest lookout, best at sunset with a cold drink from the kiosk.' },
    ],
    things: [
      'Ride the vintage tram 28 through Graça and Alfama early in the morning',
      'Taste custard tarts still warm from the oven in Belém',
      'Catch a fado performance in a family-run Alfama tavern',
      'Take the train to the beaches of Cascais for an afternoon swim',
      'Browse the stalls of the Feira da Ladra flea market',
    ],
    plan: [
      { icon: 'flight', label: 'Flights to Lisbon', detail: 'From London in about 2h 45m', href: FLIGHTS_LISBON },
      { icon: 'stay', label: 'Hotels in Lisbon', detail: 'Compare 1,284 places to stay', href: HOTELS_LISBON },
    ],
    bestTime: 'Apr to Jun and Sep to Oct',
  },
  {
    href: AMALFI,
    name: 'Amalfi Coast',
    country: 'Italy',
    tagline: 'Pastel villages clinging to cliffs above an impossibly blue sea.',
    why: [
      'Few coastlines are as dramatic as this one. A single road threads along sheer limestone cliffs, linking villages stacked in pastel layers above coves where fishing boats bob beside sleek day yachts.',
      'Come for the lemon groves and terraced vineyards, stay for long lunches by the water and boat trips to hidden grottoes. Base yourself in one town and use ferries to explore the rest; the views from the water are often the best of all.',
    ],
    attractions: [
      { name: 'Positano', type: 'Village', blurb: 'The coast\'s postcard star, a vertical tumble of houses down to a pebbly beach.' },
      { name: 'Path of the Gods', type: 'Hiking trail', blurb: 'A high clifftop walk from Bomerano to Nocelle with views that stop you in your tracks.' },
      { name: 'Villa Rufolo', type: 'Gardens', blurb: 'Terraced gardens in Ravello that hang over the sea, home to summer concerts.' },
      { name: 'Duomo di Amalfi', type: 'Cathedral', blurb: 'A striped facade at the top of a broad staircase in the heart of Amalfi town.' },
      { name: 'Grotta dello Smeraldo', type: 'Sea cave', blurb: 'A cave lit an eerie green by sunlight filtering through the water.' },
      { name: 'Fiordo di Furore', type: 'Beach', blurb: 'A tiny beach wedged into a narrow gorge beneath a soaring road bridge.' },
    ],
    things: [
      'Hike the Path of the Gods before the midday heat',
      'Take a ferry between Amalfi, Positano and Capri',
      'Join a lemon grove tour and taste homemade limoncello',
      'Swim from the rocks at Marina di Praia',
      'Watch a sunset concert from the gardens of Ravello',
    ],
    plan: [
      { icon: 'flight', label: 'Flights to Naples', detail: 'The nearest airport, about 2h 40m from London', href: FLIGHTS_NAPLES },
      { icon: 'stay', label: 'Stays on the Amalfi Coast', detail: 'Clifftop homes and sea-view apartments', href: STAYS_AMALFI },
    ],
    bestTime: 'May to Jun and Sep',
  },
  {
    href: MALLORCA,
    name: 'Mallorca',
    country: 'Spain',
    tagline: 'Turquoise coves, mountain villages and a stylish island capital.',
    why: [
      'Beyond its busy resorts, Mallorca is an island of surprising variety. The Serra de Tramuntana mountains shelter stone villages and olive terraces, while the south and east hide coves of startlingly clear water.',
      'Palma, the capital, pairs a golden Gothic cathedral with lively tapas bars and a seafront made for evening strolls. Rent a car or take the vintage train inland, and you can be swimming in the sea and hiking in the hills on the same day.',
    ],
    attractions: [
      { name: 'La Seu', type: 'Cathedral', blurb: 'Palma\'s golden Gothic cathedral, glowing above the harbour walls.' },
      { name: 'Serra de Tramuntana', type: 'Mountains', blurb: 'A rugged range of trails, terraces and switchback roads along the northwest coast.' },
      { name: 'Valldemossa', type: 'Village', blurb: 'Honey-coloured lanes, potted geraniums and a historic monastery.' },
      { name: 'Caló des Moro', type: 'Beach', blurb: 'A tiny cove of glassy water framed by pines and pale rock.' },
      { name: 'Cap de Formentor', type: 'Headland', blurb: 'A dramatic peninsula ending at a lighthouse high above the sea.' },
      { name: 'Coves del Drac', type: 'Caves', blurb: 'Vast caverns with an underground lake and a short boat ride.' },
    ],
    things: [
      'Ride the wooden train from Palma to Sóller',
      'Hike a section of the GR221 dry stone route',
      'Snorkel in the clear coves of the southeast',
      'Wander the Saturday market in Santanyí',
      'Watch the sun go down from the Formentor lighthouse',
    ],
    plan: [
      { icon: 'flight', label: 'Flights to Palma', detail: 'Around 2h 20m from London' },
      { icon: 'stay', label: 'Places to stay in Mallorca', detail: 'Fincas, beach hotels and city stays' },
    ],
    bestTime: 'May to Jun and Sep to Oct',
  },
];

interface Thing {
  title: string;
  area: string;
  text: string;
}

const LISBON_TOP_THINGS: Thing[] = [
  { title: 'Ride tram 28 through the old town', area: 'Graça to Estrela', text: 'The rattling yellow carriages squeeze through lanes barely wider than the tram itself. Board at the Martim Moniz terminus before 9am to grab a window seat, and hop off at Largo das Portas do Sol for the view.' },
  { title: 'Get lost in Alfama', area: 'Alfama', text: 'Leave the map in your pocket and follow the stairways downhill. You will pass tiny chapels, grilled sardine stands in summer and doorways framed by tiles that are centuries old.' },
  { title: 'Eat custard tarts in Belém', area: 'Belém', text: 'Crisp pastry, a just-set custard and a dusting of cinnamon. Queue with everyone else, then walk them over to the riverside gardens to eat while they are still warm.' },
  { title: 'Hear fado in a neighbourhood tavern', area: 'Alfama and Mouraria', text: 'Fado is best heard up close. Small family-run houses seat a few dozen people, dim the lights and fall silent as the singer begins. Book ahead at weekends.' },
  { title: 'Watch sunset from a miradouro', area: 'Graça', text: 'Lisbon is built for lookouts. Senhora do Monte and Graça face west over the castle and river, and the kiosks sell cold drinks as the sky changes colour.' },
  { title: 'Spend an afternoon at LX Factory', area: 'Alcântara', text: 'An old industrial complex under the bridge, now home to a sprawling bookshop, design stores, studios and rooftop bars. Sundays bring a lively market.' },
  { title: 'Discover tiles at the Azulejo museum', area: 'Xabregas', text: 'A quiet convent holds the story of Portugal\'s favourite art form, from intricate geometric panels to a vast tiled panorama of the city before the 1755 earthquake.' },
  { title: 'Take the train to the beach', area: 'Cascais', text: 'Trains run along the river and coast from Cais do Sodré. In 40 minutes you can swap cobbled hills for sandy bays, seafood lunches and a swim in the Atlantic.' },
];

/** The text wordmark and navigation Lonely Planet pages share. */
function LonelyPlanetHeader() {
  return (
    <header className="site-travel-lp-header">
      <a className="site-travel-lp-brand" href={LISBON} aria-label="Lonely Planet home">
        <span className="site-travel-lp-brand-mark" aria-hidden="true">lp</span>
        <span className="site-travel-lp-wordmark">lonely planet</span>
      </a>
      <nav aria-label="Site">
        <span>Destinations</span>
        <span>Travel advice</span>
        <span>Stories</span>
        <span>Trip planner</span>
        <span>Shop</span>
      </nav>
      <div className="site-travel-lp-actions">
        <button type="button" aria-label="Search"><Search size={20} /></button>
        <button type="button" aria-label="Saved places"><Bookmark size={19} /></button>
        <button type="button" className="site-travel-lp-signin"><User size={18} /> Sign in</button>
      </div>
    </header>
  );
}

/** The dark footer under every Lonely Planet page, with links to the guides the demo draws. */
function LonelyPlanetFooter() {
  return (
    <footer className="site-travel-lp-footer">
      <div>
        <span className="site-travel-lp-wordmark">lonely planet</span>
        <p>Guides, stories and ideas for travellers who like to wander a little further.</p>
      </div>
      <div>
        <h4>Top destinations</h4>
        <a href={LISBON}>Lisbon</a>
        <a href={AMALFI}>Amalfi Coast</a>
        <a href={MALLORCA}>Mallorca</a>
      </div>
      <div>
        <h4>Company</h4>
        <span>About us</span>
        <span>Careers</span>
        <span>Contact</span>
      </div>
    </footer>
  );
}

/** The trail of places above a guide, with an optional link on each step. */
function Breadcrumb({ steps }: { steps: { label: string; href?: string }[] }) {
  return (
    <nav className="site-travel-lp-crumbs" aria-label="Breadcrumb">
      {steps.map((step, index) => (
        <span key={step.label}>
          {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
          {step.href ? <a href={step.href}>{step.label}</a> : <span>{step.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** Title case for words from an address: `amalfi coast` reads "Amalfi Coast". */
const titleCase = (text: string) => text.replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase());

/** A destination the demo has no copy for, filled in from its address. */
function inventedDestination(url: URL, title: string): Destination {
  const steps = url.pathname.split('/').filter(Boolean);
  const name = titleCase(title.replace(/ (travel guide )?- Lonely ?planet$/i, '').trim() || pathTitle(url));
  const country = steps.length > 1 ? titleCase(steps[0]!.replace(/-/g, ' ')) : 'Europe';
  return {
    href: url.href,
    name,
    country,
    tagline: `Our writers' pick of the best of ${name}.`,
    why: [
      `${name} is full of places worth slowing down for, from busy markets and old streets to quiet corners locals keep to themselves.`,
      'Our guide is being refreshed by writers on the ground. Check back soon for their latest recommendations.',
    ],
    attractions: ['Old town', 'Central market', 'City museum'].map((type) => ({ name: `${name} ${type.toLowerCase()}`, type, blurb: `A favourite stop for first-time visitors to ${name}.` })),
    things: ['Take a walking tour of the historic centre', 'Try the local speciality at a family-run restaurant', 'Find a viewpoint for sunset'],
    plan: [
      { icon: 'flight', label: `Flights to ${name}`, detail: 'Compare fares from London' },
      { icon: 'stay', label: `Places to stay in ${name}`, detail: 'Hotels, apartments and guesthouses' },
    ],
    bestTime: 'Spring and autumn',
  };
}

/** One row of the plan-your-trip rail: a link when the demo draws its page, plain text otherwise. */
function PlanLink({ item }: { item: PlanItem }) {
  const content = (
    <>
      <span className="site-travel-lp-plan-icon">{item.icon === 'flight' ? <Plane size={18} /> : <BedDouble size={18} />}</span>
      <span className="site-travel-lp-plan-text">
        <strong>{item.label}</strong>
        <span>{item.detail}</span>
      </span>
      <ChevronRight size={18} className="site-travel-lp-plan-chevron" />
    </>
  );
  return item.href
    ? <a className="site-travel-lp-plan-item" href={item.href}>{content}</a>
    : <span className="site-travel-lp-plan-item">{content}</span>;
}

/** A Lonely Planet destination guide: hero, why go, sights, things to do and a plan-your-trip rail. */
function DestinationGuide({ destination }: { destination: Destination }) {
  const others = DESTINATIONS.filter((other) => other.href !== destination.href);
  const isLisbon = destination.href === LISBON;
  return (
    <main className="site-travel-lp-main">
      <Breadcrumb steps={[{ label: 'Europe' }, { label: destination.country }, { label: destination.name }]} />
      <h1 className="site-travel-lp-title">{destination.name}</h1>
      {isLisbon ? (
        <div className="site-travel-lp-hero">
          <Image
            className="site-travel-lp-hero-image"
            src="/media/lisbon-hero.jpg"
            alt="Lisbon's rooftops and the Tagus at sunset"
            fill
            sizes="(max-width: 800px) 100vw, 1120px"
            unoptimized
          />
          <span className="site-travel-lp-credit">Lisbon, Portugal</span>
        </div>
      ) : (
        <Art className="site-travel-lp-hero" seed={`lp-${destination.name}`} radius={16}>
          <span className="site-travel-lp-credit">{destination.name}, {destination.country}</span>
        </Art>
      )}
      <div className="site-travel-lp-columns">
        <article className="site-travel-lp-article">
          <section>
            <h2>Why go</h2>
            <p className="site-travel-lp-lede">{destination.tagline}</p>
            {destination.why.map((paragraph) => <p key={paragraph.slice(0, 32)}>{paragraph}</p>)}
            <dl className="site-travel-lp-facts">
              <div><dt><Sun size={16} /> Best time to visit</dt><dd>{destination.bestTime}</dd></div>
              <div><dt><Globe size={16} /> Country</dt><dd>{destination.country}</dd></div>
            </dl>
          </section>
          <section>
            <div className="site-travel-lp-section-head">
              <h2>Must-see attractions</h2>
              <span className="site-travel-lp-more">View all</span>
            </div>
            <div className="site-travel-lp-cards">
              {destination.attractions.map((attraction) => (
                <div key={attraction.name} className="site-travel-lp-card">
                  <Art className="site-travel-lp-card-art" seed={attraction.name} radius={12}>
                    <button type="button" className="site-travel-lp-save" aria-label={`Save ${attraction.name}`}><Bookmark size={16} /></button>
                  </Art>
                  <span className="site-travel-lp-card-type">{attraction.type}</span>
                  <h3>{attraction.name}</h3>
                  <p>{attraction.blurb}</p>
                </div>
              ))}
            </div>
          </section>
          <section>
            <div className="site-travel-lp-section-head">
              <h2>Best things to do</h2>
              {isLisbon && <a className="site-travel-lp-more" href={LISBON_THINGS}>See all things to do</a>}
            </div>
            <ol className="site-travel-lp-things">
              {destination.things.map((thing, index) => (
                <li key={thing}>
                  <span className="site-travel-lp-number">{index + 1}</span>
                  {isLisbon ? <a href={LISBON_THINGS}>{thing}</a> : <span>{thing}</span>}
                </li>
              ))}
            </ol>
          </section>
        </article>
        <aside className="site-travel-lp-rail" aria-label="Plan your trip">
          <div className="site-travel-lp-plan">
            <h2>Plan your trip</h2>
            {destination.plan.map((item) => <PlanLink key={item.label} item={item} />)}
          </div>
          <div className="site-travel-lp-newsletter">
            <h3>Get inspired</h3>
            <p>Travel ideas and expert tips, delivered to your inbox every week.</p>
            <button type="button">Sign up</button>
          </div>
        </aside>
      </div>
      <section className="site-travel-lp-others">
        <h2>Other destinations</h2>
        <div className="site-travel-lp-other-grid">
          {others.map((other) => (
            <a key={other.href} href={other.href} className="site-travel-lp-other">
              <Art className="site-travel-lp-other-art" seed={`lp-${other.name}`} radius={12} />
              <span>{other.country}</span>
              <strong>{other.name}</strong>
            </a>
          ))}
          <a href={SANTORINI} className="site-travel-lp-other">
            <Art className="site-travel-lp-other-art" seed="lp-Santorini" radius={12} />
            <span>Greece</span>
            <strong>Santorini</strong>
          </a>
        </div>
      </section>
    </main>
  );
}

/** Lonely Planet's numbered "things to do in Lisbon" article. */
function LisbonThingsToDo() {
  return (
    <main className="site-travel-lp-main site-travel-lp-listicle">
      <Breadcrumb steps={[{ label: 'Europe' }, { label: 'Portugal' }, { label: 'Lisbon', href: LISBON }, { label: 'Things to do' }]} />
      <span className="site-travel-lp-kicker">Activities</span>
      <h1 className="site-travel-lp-headline">The 8 best things to do in Lisbon</h1>
      <div className="site-travel-lp-byline">
        <Avatar name="Inês Carvalho" size={40} />
        <span className="site-travel-lp-byline-text">
          <strong>Inês Carvalho</strong>
          <span><Clock size={13} /> 9 min read · Updated 3 Dec 2026</span>
        </span>
        <span className="site-travel-lp-byline-actions">
          <button type="button" aria-label="Save"><Bookmark size={18} /></button>
          <button type="button" aria-label="Share"><Share2 size={18} /></button>
        </span>
      </div>
      <Art className="site-travel-lp-hero" seed="lp-lisbon-things" radius={16} />
      <p className="site-travel-lp-lede">
        Lisbon packs a lot into its seven hills. Here is how a local writer would spend a week in the city, from early tram rides to late-night fado.
        For the bigger picture, start with our <a href={LISBON}>Lisbon travel guide</a>.
      </p>
      <ol className="site-travel-lp-numbered">
        {LISBON_TOP_THINGS.map((thing, index) => (
          <li key={thing.title}>
            <h2><span>{index + 1}.</span> {thing.title}</h2>
            <span className="site-travel-lp-area"><MapPin size={14} /> {thing.area}</span>
            <Art className="site-travel-lp-numbered-art" seed={`lisbon-${thing.title}`} radius={12} />
            <p>{thing.text}</p>
          </li>
        ))}
      </ol>
      <div className="site-travel-lp-plan site-travel-lp-plan-inline">
        <h2>Plan your trip to Lisbon</h2>
        <PlanLink item={{ icon: 'flight', label: 'Find flights', detail: 'London to Lisbon', href: FLIGHTS_LISBON }} />
        <PlanLink item={{ icon: 'stay', label: 'Find a hotel', detail: 'Hotels in Lisbon', href: HOTELS_LISBON }} />
      </div>
    </main>
  );
}

/** Lonely Planet: a destination guide, the Lisbon things-to-do article, or a guide invented from the address. */
function LonelyPlanet({ page }: SiteProps) {
  const path = page.url.pathname.replace(/\/$/, '');
  const known = DESTINATIONS.find((destination) => new URL(destination.href).pathname === path);
  return (
    <div className="site-travel-lp">
      <LonelyPlanetHeader />
      {path === new URL(LISBON_THINGS).pathname
        ? <LisbonThingsToDo />
        : <DestinationGuide destination={known ?? inventedDestination(page.url, page.title)} />}
      <LonelyPlanetFooter />
    </div>
  );
}

interface Feature {
  name: string;
  text: string;
}

const VILLAGES: Feature[] = [
  { name: 'Oia', text: 'Whitewashed houses and blue domes on the northern tip, famed for its evening views.' },
  { name: 'Fira', text: 'The lively capital on the caldera rim, with museums, shops and the cable car to the old port.' },
  { name: 'Imerovigli', text: 'The quiet "balcony of the Aegean", perched at the highest point of the caldera.' },
  { name: 'Pyrgos', text: 'A hilltop village of winding lanes around a Venetian castle, away from the crowds.' },
];

const BEACHES: Feature[] = [
  { name: 'Red Beach', text: 'Dramatic rust-coloured cliffs above dark sand near ancient Akrotiri.' },
  { name: 'Perissa', text: 'A long black-sand beach with clear water and tavernas under the tamarisk trees.' },
  { name: 'Kamari', text: 'An easygoing seafront promenade at the foot of Mesa Vouno mountain.' },
  { name: 'Vlychada', text: 'Wind-sculpted pale cliffs and a calm marina on the south coast.' },
];

/** A heading in Visit Greece's style: a small blue overline above a large title. */
function GreeceHeading({ overline, children }: { overline: string; children: ReactNode }) {
  return (
    <div className="site-travel-vg-heading">
      <span>{overline}</span>
      <h2>{children}</h2>
    </div>
  );
}

/** Visit Greece, the tourism board site: its Santorini page, or the same layout for any other address. */
function VisitGreece({ page }: SiteProps) {
  const isSantorini = page.url.pathname.includes('/santorini');
  const name = isSantorini ? 'Santorini' : titleCase(page.title.replace(/ - Visit ?greece$/i, '').trim() || pathTitle(page.url));
  return (
    <div className="site-travel-vg">
      <header className="site-travel-vg-header">
        <span className="site-travel-vg-wordmark">
          <strong>VISIT GREECE</strong>
          <span>Official tourism portal</span>
        </span>
        <nav aria-label="Site">
          <span>Destinations</span>
          <span>Experiences</span>
          <span>Plan your trip</span>
          <span>Inspiration</span>
        </nav>
        <div className="site-travel-vg-tools">
          <button type="button" aria-label="Search"><Search size={18} /></button>
          <span className="site-travel-vg-lang">EN</span>
          <button type="button" aria-label="Menu"><Menu size={20} /></button>
        </div>
      </header>
      <Art className="site-travel-vg-hero" seed={`vg-${name}`}>
        <div className="site-travel-vg-hero-text">
          <span>{isSantorini ? 'Islands · Cyclades' : 'Destinations'}</span>
          <h1>{name}</h1>
          <p>{isSantorini ? 'An island shaped by a volcano, crowned with white villages and washed in Aegean light.' : `Discover ${name}, one of the many places waiting to be explored in Greece.`}</p>
        </div>
      </Art>
      <nav className="site-travel-vg-subnav" aria-label="On this page">
        <span className="is-active">Overview</span>
        {isSantorini && <><span>Villages</span><span>Beaches</span><span>Sunsets</span><span>Getting there</span></>}
      </nav>
      <main className="site-travel-vg-main">
        <section className="site-travel-vg-intro">
          <GreeceHeading overline="Overview">{isSantorini ? 'A crescent of land above a sunken caldera' : name}</GreeceHeading>
          {isSantorini ? (
            <>
              <p>Santorini was born of fire. A colossal eruption thousands of years ago left behind a flooded crater ringed by cliffs of red, black and white rock, and villages were built right along their edge.</p>
              <p>Today the island combines unforgettable views with ancient history, volcanic wines and a coastline of unusually coloured beaches. Visit in spring or early autumn for warm seas and quieter lanes.</p>
            </>
          ) : (
            <p>Content for this destination is being prepared by our editorial team. In the meantime, explore our featured islands and regions.</p>
          )}
        </section>
        {isSantorini && (
          <>
            <section>
              <GreeceHeading overline="Villages">Clifftop settlements</GreeceHeading>
              <div className="site-travel-vg-grid">
                {VILLAGES.map((village) => (
                  <div key={village.name} className="site-travel-vg-card">
                    <Art className="site-travel-vg-card-art" seed={`vg-${village.name}`} />
                    <div className="site-travel-vg-card-body">
                      <h3>{village.name}</h3>
                      <p>{village.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <GreeceHeading overline="Beaches">Sand in every colour</GreeceHeading>
              <ul className="site-travel-vg-beaches">
                {BEACHES.map((beach) => (
                  <li key={beach.name}>
                    <Art className="site-travel-vg-beach-art" seed={`vg-${beach.name}`} radius={999} />
                    <span><strong>{beach.name}</strong>{beach.text}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="site-travel-vg-sunset">
              <Art className="site-travel-vg-sunset-art" seed="vg-sunset-oia" />
              <div className="site-travel-vg-sunset-text">
                <GreeceHeading overline="Sunsets">The island&apos;s evening ritual</GreeceHeading>
                <p>Every evening, people gather along the caldera rim to watch the sun sink behind Thirassia. Oia is the classic spot, but the castle in Pyrgos and the path between Fira and Imerovigli are just as beautiful and far calmer.</p>
                <p><Sunset size={16} aria-hidden="true" /> Arrive an hour early, bring water, and stay a little after sunset, when the sky turns pink over the sea.</p>
              </div>
            </section>
            <section>
              <GreeceHeading overline="Getting there">Plan your journey</GreeceHeading>
              <div className="site-travel-vg-transport">
                <div><Plane size={24} /><h3>By air</h3><p>Santorini airport has year-round flights from Athens in about 45 minutes, and seasonal direct flights from many European cities.</p></div>
                <div><Ship size={24} /><h3>By sea</h3><p>Ferries from Piraeus and Rafina take five to eight hours; high-speed boats link Santorini with Mykonos, Naxos and Crete.</p></div>
                <div><MapPin size={24} /><h3>Getting around</h3><p>Local buses run from Fira to most villages and beaches. Cars, quad bikes and taxis are easy to hire in summer.</p></div>
              </div>
            </section>
          </>
        )}
      </main>
      <footer className="site-travel-vg-footer">
        <strong>VISIT GREECE</strong>
        <span>National tourism portal</span>
        <span className="site-travel-vg-legal">Terms of use · Privacy · Accessibility</span>
      </footer>
    </div>
  );
}

/** Travel guides: Lonely Planet's editorial guides and Visit Greece's tourism board pages. */
export default function TravelGuide(props: SiteProps) {
  return props.page.url.hostname.endsWith('visitgreece.gr') ? <VisitGreece {...props} /> : <LonelyPlanet {...props} />;
}
