import { BedDouble, CalendarDays, Car, ChevronDown, Flame, Gem, Globe, Heart, House, LayoutGrid, List, Map as MapIcon, MapPin, Menu, Mountain, Plane, Sailboat, Search, SlidersHorizontal, Sparkles, Star, Trees, Waves } from 'lucide-react';
import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { pathTitle } from '../catalogue';
import { Art, Avatar } from '../shared';
import type { SiteProps } from '../types';
import './Stays.css';

const LISBON_GUIDE = 'https://www.lonelyplanet.com/portugal/lisbon';
const LISBON_FLIGHTS = 'https://www.skyscanner.net/transport/flights/lond/lis/';
const AMALFI_GUIDE = 'https://www.lonelyplanet.com/italy/amalfi-coast';
const NAPLES_FLIGHTS = 'https://www.skyscanner.net/transport/flights/lond/nap/';

/** Title case for words from an address: `amalfi coast italy` reads "Amalfi Coast Italy". */
const titleCase = (text: string) => text.replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase());

interface Property {
  name: string;
  stars: number;
  area: string;
  distance: string;
  room: string;
  perk?: string;
  score: number;
  reviews: number;
  price: number;
  was?: number;
  left?: number;
}

const LISBON_PROPERTIES: Property[] = [
  { name: 'Casa do Largo Boutique Hotel', stars: 4, area: 'Alfama', distance: '0.8 km from centre', room: 'Superior Double Room with River View', perk: 'Breakfast included', score: 9.2, reviews: 1204, price: 1386, left: 2 },
  { name: 'Miradouro Suites', stars: 0, area: 'Graça', distance: '1.4 km from centre', room: 'One-Bedroom Apartment', perk: 'Free cancellation', score: 9.0, reviews: 642, price: 1120, was: 1288 },
  { name: 'Hotel Rossio Azul', stars: 3, area: 'Baixa', distance: '0.2 km from centre', room: 'Standard Double Room', score: 8.4, reviews: 3318, price: 924 },
  { name: 'Tejo Riverside Hotel', stars: 5, area: 'Cais do Sodré', distance: '0.9 km from centre', room: 'Deluxe King Room with Balcony', perk: 'Breakfast included', score: 9.4, reviews: 2087, price: 2240, left: 1 },
  { name: 'Príncipe Real Townhouse', stars: 4, area: 'Príncipe Real', distance: '1.1 km from centre', room: 'Garden Double Room', perk: 'Free cancellation', score: 8.8, reviews: 515, price: 1512 },
  { name: 'Belém Garden Guesthouse', stars: 0, area: 'Belém', distance: '6.1 km from centre', room: 'Double Room with Shared Terrace', score: 8.1, reviews: 287, price: 742, was: 826, left: 3 },
];

/** Booking.com's word for a review score. */
const scoreWord = (score: number) => (score >= 9 ? 'Wonderful' : score >= 8.6 ? 'Excellent' : score >= 8 ? 'Very good' : 'Good');

const FILTERS: { title: string; options: [string, number][] }[] = [
  { title: 'Popular filters', options: [['Breakfast included', 412], ['Free cancellation', 897], ['Hotels', 506], ['Very good: 8+', 731]] },
  { title: 'Property type', options: [['Hotels', 506], ['Apartments', 488], ['Guesthouses', 131], ['Hostels', 74]] },
  { title: 'Review score', options: [['Wonderful: 9+', 284], ['Very good: 8+', 731], ['Good: 7+', 1012]] },
  { title: 'Neighbourhood', options: [['Baixa', 211], ['Alfama', 148], ['Chiado', 117], ['Príncipe Real', 64]] },
];

/** A checkbox list in the filter sidebar, ticking locally. */
function FilterGroup({ title, options }: { title: string; options: [string, number][] }) {
  const [ticked, setTicked] = useState<string[]>([]);
  return (
    <section className="site-stays-bk-filter">
      <h3>{title}</h3>
      {options.map(([label, count]) => (
        <label key={label}>
          <input
            type="checkbox"
            checked={ticked.includes(label)}
            onChange={() => setTicked(ticked.includes(label) ? ticked.filter((item) => item !== label) : [...ticked, label])}
          />
          <span>{label}</span>
          <em>{count}</em>
        </label>
      ))}
    </section>
  );
}

/** Booking.com's search results for a city: blue header, yellow search bar, filters and property cards. */
function Booking({ page }: SiteProps) {
  const isLisbon = page.url.pathname.includes('lisbon');
  const city = isLisbon ? 'Lisbon' : titleCase(page.title.replace(/^Hotels in /, '').replace(/ - Booking\.com$/i, '').trim() || pathTitle(page.url));
  const country = isLisbon ? 'Portugal' : (page.url.pathname.split('/')[2] ?? '').toUpperCase();
  const properties = isLisbon ? LISBON_PROPERTIES : LISBON_PROPERTIES.map((property, index) => ({ ...property, name: `${city} ${['Central Hotel', 'Old Town Rooms', 'Harbour Suites', 'Garden Inn', 'City Apartments', 'Guesthouse'][index]}`, area: city }));
  const count = isLisbon ? 1284 : 312;
  return (
    <div className="site-stays-bk">
      <header className="site-stays-bk-header">
        <div className="site-stays-bk-top">
          <span className="site-stays-bk-wordmark">Booking.com</span>
          <div className="site-stays-bk-account">
            <span className="site-stays-bk-currency">GBP</span>
            <span className="site-stays-bk-flag" aria-label="English (UK)" />
            <button type="button" className="site-stays-bk-plain">List your property</button>
            <button type="button" className="site-stays-bk-white">Register</button>
            <button type="button" className="site-stays-bk-white">Sign in</button>
          </div>
        </div>
        <nav className="site-stays-bk-nav" aria-label="Products">
          <span className="is-active"><BedDouble size={18} /> Stays</span>
          <span><Plane size={18} /> Flights</span>
          <span><Car size={18} /> Car rental</span>
          <span><Sparkles size={18} /> Attractions</span>
          <span><Car size={18} /> Airport taxis</span>
        </nav>
      </header>
      <div className="site-stays-bk-search">
        <label className="site-stays-bk-search-field">
          <BedDouble size={20} />
          <input name="ss" defaultValue={city} aria-label="Destination" />
        </label>
        <span className="site-stays-bk-search-field"><CalendarDays size={20} />Sat 10 Jul - Sat 17 Jul</span>
        <span className="site-stays-bk-search-field">2 adults · 0 children · 1 room <ChevronDown size={18} /></span>
        <button type="button">Search</button>
      </div>
      <div className="site-stays-bk-body">
        <nav className="site-stays-bk-crumbs" aria-label="Breadcrumb">
          <span>Home</span> › <span>{country}</span> › <span>{city}</span> › <strong>Search results</strong>
        </nav>
        <div className="site-stays-bk-layout">
          <aside className="site-stays-bk-sidebar">
            <div className="site-stays-bk-map">
              <MapPin size={28} />
              <button type="button">Show on map</button>
            </div>
            {isLisbon && (
              <section className="site-stays-bk-trip">
                <h3>Planning your trip?</h3>
                <a href={LISBON_GUIDE}><Globe size={16} /> Lisbon travel guide</a>
                <a href={LISBON_FLIGHTS}><Plane size={16} /> Flights from London</a>
              </section>
            )}
            <div className="site-stays-bk-filters">
              <h2>Filter by:</h2>
              {FILTERS.map((group) => <FilterGroup key={group.title} {...group} />)}
            </div>
          </aside>
          <main className="site-stays-bk-results">
            <div className="site-stays-bk-results-head">
              <h1>{city}: {count.toLocaleString('en-GB')} properties found</h1>
              <div className="site-stays-bk-view">
                <button type="button" className="is-active" aria-label="List view"><List size={18} /></button>
                <button type="button" aria-label="Grid view"><LayoutGrid size={18} /></button>
              </div>
            </div>
            <button type="button" className="site-stays-bk-sort">Sort by: Our top picks <ChevronDown size={16} /></button>
            {properties.map((property) => (
              <article key={property.name} className="site-stays-bk-card">
                <Art className="site-stays-bk-photo" seed={`bk-${property.name}`} radius={8}>
                  <button type="button" className="site-stays-bk-save" aria-label={`Save ${property.name}`}><Heart size={18} /></button>
                </Art>
                <div className="site-stays-bk-info">
                  <h2>
                    <span className="site-stays-bk-name">{property.name}</span>
                    {property.stars > 0 && <span className="site-stays-bk-stars" aria-label={`${property.stars} stars`}>{'★'.repeat(property.stars)}</span>}
                  </h2>
                  <p className="site-stays-bk-area">
                    <span>{property.area}, {city}</span>
                    <span>Show on map</span>
                    <em>{property.distance}</em>
                  </p>
                  {property.perk && <span className="site-stays-bk-perk">{property.perk}</span>}
                  <div className="site-stays-bk-room">
                    <strong>{property.room}</strong>
                    <span>1 large double bed</span>
                    {property.left && <em>Only {property.left} {property.left === 1 ? 'room' : 'rooms'} left at this price on our site</em>}
                  </div>
                </div>
                <div className="site-stays-bk-side">
                  <div className="site-stays-bk-review">
                    <span>
                      <strong>{scoreWord(property.score)}</strong>
                      <em>{property.reviews.toLocaleString('en-GB')} reviews</em>
                    </span>
                    <span className="site-stays-bk-score">{property.score.toFixed(1)}</span>
                  </div>
                  <div className="site-stays-bk-price">
                    <span>7 nights, 2 adults</span>
                    <strong>{property.was && <s>£{property.was.toLocaleString('en-GB')}</s>}£{property.price.toLocaleString('en-GB')}</strong>
                    <span>Includes taxes and charges</span>
                    <button type="button">See availability ›</button>
                  </div>
                </div>
              </article>
            ))}
          </main>
        </div>
      </div>
    </div>
  );
}

interface Listing {
  place: string;
  note: string;
  distance: string;
  rating: number;
  price: number;
  favourite?: boolean;
}

const AMALFI_LISTINGS: Listing[] = [
  { place: 'Home in Positano', note: 'Terrace above the bay', distance: '16 km from Amalfi', rating: 4.96, price: 284, favourite: true },
  { place: 'Apartment in Amalfi', note: 'Steps from the cathedral', distance: 'In the town centre', rating: 4.88, price: 168 },
  { place: 'Villa in Ravello', note: 'Garden, pool and sea views', distance: '6 km from Amalfi', rating: 4.97, price: 512, favourite: true },
  { place: 'Cottage in Praiano', note: 'Sunsets from the hammock', distance: '9 km from Amalfi', rating: 4.91, price: 196 },
  { place: 'Room in Atrani', note: 'Quiet village on the water', distance: '1 km from Amalfi', rating: 4.85, price: 112 },
  { place: 'Home in Furore', note: 'Lemon grove and vineyard', distance: '7 km from Amalfi', rating: 4.93, price: 238, favourite: true },
  { place: 'Loft in Minori', note: 'Two minutes to the beach', distance: '4 km from Amalfi', rating: 4.79, price: 134 },
  { place: 'Apartment in Maiori', note: 'Balcony with harbour view', distance: '5 km from Amalfi', rating: 4.82, price: 149 },
];

const CATEGORIES: [string, LucideIcon][] = [
  ['Amazing views', Mountain],
  ['Beachfront', Waves],
  ['Trending', Flame],
  ['Boats', Sailboat],
  ['Countryside', Trees],
  ['Luxe', Gem],
  ['Tiny homes', House],
  ['OMG!', Sparkles],
];

/** One Airbnb listing: rounded photo with a heart that saves it locally, then place, note, dates, price and rating. */
function ListingCard({ listing, index }: { listing: Listing; index: number }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="site-stays-ab-card">
      <Art className="site-stays-ab-photo" seed={`ab-${listing.place}-${index}`} radius={12}>
        {listing.favourite && <span className="site-stays-ab-badge">Guest favourite</span>}
        <button
          type="button"
          className={`site-stays-ab-heart${saved ? ' is-saved' : ''}`}
          aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          aria-pressed={saved}
          onClick={() => setSaved(!saved)}
        >
          <Heart size={24} strokeWidth={2} />
        </button>
        <span className="site-stays-ab-dots" aria-hidden="true"><i className="is-on" /><i /><i /><i /><i /></span>
      </Art>
      <div className="site-stays-ab-text">
        <strong>{listing.place}</strong>
        <span className="site-stays-ab-rating"><Star size={12} fill="currentColor" /> {listing.rating.toFixed(2)}</span>
      </div>
      <span className="site-stays-ab-muted">{listing.note}</span>
      <span className="site-stays-ab-muted">{listing.distance}</span>
      <span className="site-stays-ab-muted">17-24 Jul</span>
      <span className="site-stays-ab-price"><strong>£{listing.price}</strong> night</span>
    </div>
  );
}

/** Airbnb's stays search: white header with a pill search bar, category icons and a grid of listings. */
function Airbnb({ page }: SiteProps) {
  const isAmalfi = page.url.pathname.includes('amalfi');
  const region = isAmalfi ? 'Amalfi Coast' : titleCase(page.title.replace(/ stays - Airbnb$/i, '').trim() || pathTitle(page.url));
  const listings = isAmalfi ? AMALFI_LISTINGS : AMALFI_LISTINGS.map((listing) => ({ ...listing, place: listing.place.replace(/ in .*/, ` in ${region}`) }));
  const [category, setCategory] = useState(CATEGORIES[0]![0]);
  return (
    <div className="site-stays-ab">
      <header className="site-stays-ab-header">
        <span className="site-stays-ab-wordmark">airbnb</span>
        <div className="site-stays-ab-search" role="search">
          <span><strong>{region}</strong></span>
          <span>17-24 Jul</span>
          <span className="site-stays-ab-muted">2 guests</span>
          <button type="button" aria-label="Search"><Search size={14} strokeWidth={3} /></button>
        </div>
        <div className="site-stays-ab-account">
          <span className="site-stays-ab-host">Airbnb your home</span>
          <button type="button" className="site-stays-ab-globe" aria-label="Language"><Globe size={16} /></button>
          <button type="button" className="site-stays-ab-menu" aria-label="Menu">
            <Menu size={16} />
            <Avatar name="Sam Reid" size={30} />
          </button>
        </div>
      </header>
      <div className="site-stays-ab-categories">
        <div className="site-stays-ab-category-list" role="tablist" aria-label="Categories">
          {CATEGORIES.map(([label, Icon]) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={category === label}
              className={category === label ? 'is-active' : undefined}
              onClick={() => setCategory(label)}
            >
              <Icon size={24} strokeWidth={1.5} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button type="button" className="site-stays-ab-filters"><SlidersHorizontal size={16} /> Filters</button>
      </div>
      <main className="site-stays-ab-main">
        <p className="site-stays-ab-count">Over 1,000 places within {region}</p>
        <div className="site-stays-ab-grid">
          {listings.map((listing, index) => <ListingCard key={`${category}-${listing.place}`} listing={listing} index={index + CATEGORIES.findIndex(([label]) => label === category)} />)}
        </div>
        {isAmalfi && (
          <section className="site-stays-ab-plan">
            <h2>Plan the rest of your trip</h2>
            <div>
              <a href={AMALFI_GUIDE}>
                <Art className="site-stays-ab-plan-art" seed="ab-guide-amalfi" radius={12} />
                <span><strong>Amalfi Coast travel guide</strong>Villages, hikes and boat trips</span>
              </a>
              <a href={NAPLES_FLIGHTS}>
                <Art className="site-stays-ab-plan-art" seed="ab-flights-naples" radius={12} />
                <span><strong>Flights to Naples</strong>The nearest airport, from London</span>
              </a>
            </div>
          </section>
        )}
      </main>
      <div className="site-stays-ab-map-toggle">
        <button type="button">Show map <MapIcon size={16} /></button>
      </div>
      <footer className="site-stays-ab-footer">
        <span>Privacy · Terms · Sitemap · Company details</span>
        <span><Globe size={14} /> English (GB) · £ GBP</span>
      </footer>
    </div>
  );
}

/** Places to stay: Booking.com's hotel results or Airbnb's stays grid, by host. */
export default function Stays(props: SiteProps) {
  return props.page.url.hostname.includes('airbnb.') ? <Airbnb {...props} /> : <Booking {...props} />;
}
