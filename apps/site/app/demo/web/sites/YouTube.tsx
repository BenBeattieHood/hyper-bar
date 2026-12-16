import { useEffect, useState } from 'react';
import {
  ArrowDownWideNarrow,
  Bell,
  Captions,
  Download,
  EllipsisVertical,
  Forward,
  Maximize,
  Menu,
  Mic,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Art, Avatar } from '../shared';
import type { SiteProps } from '../types';
import './YouTube.css';

interface Comment {
  handle: string;
  age: string;
  text: string;
  likes: string;
}

interface Video {
  id: string;
  title: string;
  channel: string;
  subscribers: string;
  /** Length in seconds. */
  duration: number;
  views: number;
  age: string;
  date: string;
  likes: string;
  /** Paragraphs of the description; the first two show before "...more". */
  description: string[];
  /** Recipes the description links to. */
  recipes: { label: string; url: string }[];
  tags: string[];
  comments: Comment[];
}

/** A video in the Up next list that has no page of its own. */
interface Suggestion {
  title: string;
  channel: string;
  duration: number;
  views: string;
  age: string;
}

const WATCH_URL = 'https://www.youtube.com/watch?v=';
const MINI_PIZZAS = 'https://www.bbcgoodfood.com/recipes/mini-pizzas';
const BANANA_PANCAKES = 'https://www.bbcgoodfood.com/recipes/banana-pancakes';
const FRUIT_SKEWERS = 'https://www.bbcgoodfood.com/recipes/rainbow-fruit-skewers';

const VIDEOS: Video[] = [
  {
    id: 'pizzaKids01',
    title: 'Easy homemade pizza with kids',
    channel: 'Little Chefs Kitchen',
    subscribers: '486K',
    duration: 522,
    views: 1_284_302,
    age: '9 months ago',
    date: '14 Mar 2025',
    likes: '21K',
    description: [
      'Pizza night is the easiest way we know to get little ones cooking. Maya (7) and her dad make a quick no-yeast dough, spread on a simple tomato sauce and let everyone build their own toppings.',
      'No rolling pin? Press the dough out with clean hands - it is half the fun.',
      'Chapters: 0:00 Hello! - 0:45 Mixing the dough - 3:10 Two-minute sauce - 5:02 Toppings bar - 7:30 The taste test',
    ],
    recipes: [{ label: 'Mini pizzas', url: MINI_PIZZAS }],
    tags: ['#kidscooking', '#pizza', '#familydinner'],
    comments: [
      { handle: '@hannah.okoro', age: '3 weeks ago', text: 'Made these with my 5 year old on Friday and she has asked for "pizza we made" every day since. Thank you!', likes: '412' },
      { handle: '@dadcooksdinner', age: '2 months ago', text: 'The no-yeast dough is a game changer for weeknights. Ours were ready in 25 minutes start to finish.', likes: '187' },
      { handle: '@liampatelcooks', age: '5 months ago', text: 'Love that Maya does all the measuring herself. More videos with her please!', likes: '96' },
      { handle: '@greta.lindqvist', age: '6 months ago', text: 'We used wholemeal flour and added grated courgette to the sauce - nobody noticed.', likes: '58' },
    ],
  },
  {
    id: 'rainbowPan7',
    title: 'Rainbow pancakes kids will love',
    channel: 'The Messy Spoon',
    subscribers: '1.2M',
    duration: 555,
    views: 2_047_118,
    age: '10 months ago',
    date: '2 Feb 2025',
    likes: '38K',
    description: [
      'A stack of pancakes in every colour, with no food colouring at all. We tint the batter with beetroot, spinach, blueberries, mango and a pinch of turmeric, then let the kids flip their own.',
      'Tip: keep the pan on a low heat so the colours stay bright instead of browning.',
      'Want a simpler version for school mornings? Our two-ingredient banana pancakes are below.',
    ],
    recipes: [{ label: 'Banana pancakes', url: BANANA_PANCAKES }],
    tags: ['#pancakes', '#rainbowfood', '#kidsinthekitchen'],
    comments: [
      { handle: '@sofiamendes', age: '1 month ago', text: 'The spinach one was the favourite in our house, which I did NOT expect.', likes: '1.2K' },
      { handle: '@thewongfamily', age: '4 months ago', text: 'Did this for a birthday breakfast and it was a huge hit. The purple layer looked amazing.', likes: '341' },
      { handle: '@chefaminah', age: '7 months ago', text: 'Great idea using fruit and veg for colour. Saving this for half term.', likes: '88' },
    ],
  },
  {
    id: 'kidsLunch05',
    title: '5 lunches kids can make themselves',
    channel: 'Lunchbox Lab',
    subscribers: '238K',
    duration: 723,
    views: 612_904,
    age: '1 year ago',
    date: '28 Aug 2024',
    likes: '9.4K',
    description: [
      'Five no-fuss lunches that children aged 6 and up can pack on their own: rainbow wraps, cheesy pitta pizzas, a pick-and-mix bento box, pesto pasta salad and fruit skewers for pudding.',
      'Every recipe uses a table knife or no knife at all, and most of the prep can be done the night before.',
      'Recipes we mention:',
    ],
    recipes: [
      { label: 'Mini pizzas', url: MINI_PIZZAS },
      { label: 'Rainbow fruit skewers', url: FRUIT_SKEWERS },
    ],
    tags: ['#lunchbox', '#backtoschool', '#kidscancook'],
    comments: [
      { handle: '@mrs.adeyemi', age: '2 weeks ago', text: 'My 9 year old now makes his own lunch three days a week. This video started it.', likes: '264' },
      { handle: '@tomasz.k', age: '3 months ago', text: 'The bento box idea is perfect for fussy eaters - they choose, they eat.', likes: '73' },
      { handle: '@rachelcooksforsix', age: '8 months ago', text: 'Can you do a version for kids who cannot have dairy? Would love that.', likes: '41' },
    ],
  },
  {
    id: 'snackKids07',
    title: 'Healthy snacks kids can make',
    channel: 'Tiny Cooks Club',
    subscribers: '354K',
    duration: 448,
    views: 903_551,
    age: '6 months ago',
    date: '9 Jun 2025',
    likes: '15K',
    description: [
      'After-school snacks that little hands can make in ten minutes: frozen yoghurt bark, apple "donuts", crunchy chickpeas and our favourite, rainbow fruit skewers.',
      'Grown-ups: you will need to help with the oven for the chickpeas. Everything else is kid-powered.',
      'Printable recipe for the skewers:',
    ],
    recipes: [{ label: 'Rainbow fruit skewers', url: FRUIT_SKEWERS }],
    tags: ['#healthysnacks', '#kidsrecipes', '#afterschool'],
    comments: [
      { handle: '@noor.haddad', age: '1 week ago', text: 'The apple donuts with peanut butter and sprinkles are now a weekly thing for us.', likes: '205' },
      { handle: '@jamieandthetwins', age: '1 month ago', text: 'My twins made the skewers for their class picnic and came home with an empty box.', likes: '131' },
      { handle: '@priya.cooks', age: '4 months ago', text: 'Short, clear and the kids could follow along on their own. Subscribed!', likes: '67' },
    ],
  },
];

const SUGGESTIONS: Suggestion[] = [
  { title: 'Knife skills for kids: chopping safely', channel: 'Little Chefs Kitchen', duration: 384, views: '402K views', age: '1 year ago' },
  { title: 'No-bake oat cookies in 10 minutes', channel: 'The Messy Spoon', duration: 506, views: '1.6M views', age: '8 months ago' },
  { title: 'Our first family bake-off', channel: 'Cooking with Kofi', duration: 1124, views: '287K views', age: '2 years ago' },
  { title: 'Kids try 10 fruits they have never seen', channel: 'Snack Squad', duration: 680, views: '3.1M views', age: '1 year ago' },
  { title: 'Freezer breakfast muffins for busy mornings', channel: 'Lunchbox Lab', duration: 612, views: '198K views', age: '3 months ago' },
];

const FILTERS = ['All', 'From the channel', 'Cooking', 'Related', 'Recently uploaded'];

/** "8:42" for 522 seconds. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** "1.3M views" for 1,284,302. */
const shortViews = (views: number) => `${new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(views)} views`;

/** A watch page for an id the demo has no video for, titled as the tab is. */
function unknownVideo(id: string, title: string): Video {
  return {
    id,
    title: title.replace(/ - YouTube$/, '') || 'YouTube video',
    channel: 'Family Kitchen Club',
    subscribers: '127K',
    duration: 614,
    views: 48_310,
    age: '2 weeks ago',
    date: '27 Nov 2025',
    likes: '1.1K',
    description: ['Thanks for watching! New videos every Saturday morning.'],
    recipes: [],
    tags: ['#cooking'],
    comments: [
      { handle: '@alexmorgan', age: '1 week ago', text: 'Really clear and easy to follow, thanks for sharing.', likes: '12' },
    ],
  };
}

/** A thumbnail with its length in the corner. */
function Thumbnail({ duration, seed, className }: { duration: number; seed: string; className: string }) {
  return (
    <Art className={className} seed={`yt-${seed}`} radius={8}>
      <span className="site-yt-duration">{clock(duration)}</span>
    </Art>
  );
}

/** The player: a still with a big play button that hides once playing, and a control bar that plays and pauses the tab's sound. */
function Player({ video, playing, muted, onToggle }: { video: Video; playing: boolean; muted: boolean; onToggle: (restart: boolean) => void }) {
  const [seconds, setSeconds] = useState(0);
  const ended = seconds >= video.duration;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setSeconds((current) => Math.min(current + 1, video.duration)), 1000);
    return () => clearInterval(timer);
  }, [playing, video.duration]);

  useEffect(() => {
    if (ended && playing) onToggle(false);
  }, [ended, playing, onToggle]);

  const toggle = () => {
    if (ended && !playing) setSeconds(0);
    onToggle(!playing);
  };
  const progress = `${(seconds / video.duration) * 100}%`;

  return (
    <div className={`site-yt-player${playing ? ' is-playing' : ''}`} onClick={toggle}>
      <Art className="site-yt-still" seed={`yt-${video.id}`} />
      {!playing && (
        <button type="button" className="site-yt-bigplay" aria-label="Play" onClick={(event) => { event.stopPropagation(); toggle(); }}>
          <Play size={30} fill="currentColor" strokeWidth={0} />
        </button>
      )}
      <div className="site-yt-controls" onClick={(event) => event.stopPropagation()}>
        <div className="site-yt-scrub" aria-hidden="true">
          <span className="site-yt-scrub-fill" style={{ width: progress }} />
          <span className="site-yt-scrub-dot" style={{ left: progress }} />
        </div>
        <div className="site-yt-control-row">
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
            {playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
          </button>
          <span className="site-yt-control" aria-hidden="true"><SkipForward size={20} fill="currentColor" /></span>
          <span className="site-yt-control" aria-hidden="true">{muted ? <VolumeX size={22} /> : <Volume2 size={22} />}</span>
          <span className="site-yt-time">{clock(seconds)} / {clock(video.duration)}</span>
          <span className="site-yt-control site-yt-control-push" aria-hidden="true"><Captions size={22} /></span>
          <span className="site-yt-control" aria-hidden="true"><Settings size={20} /></span>
          <span className="site-yt-control" aria-hidden="true"><Maximize size={20} /></span>
        </div>
      </div>
    </div>
  );
}

/** The grey box under the video: views, date, tags and a description that expands. */
function Description({ video }: { video: Video }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`site-yt-description${open ? ' is-open' : ''}`} onClick={() => setOpen(true)}>
      <p className="site-yt-description-meta">
        <strong>{open ? `${video.views.toLocaleString('en-GB')} views` : shortViews(video.views)}</strong>
        <strong>{open ? video.date : video.age}</strong>
        <span>{video.tags.join(' ')}</span>
      </p>
      {(open ? video.description : video.description.slice(0, 1)).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {video.recipes.length > 0 && (
        <ul className="site-yt-recipes">
          {video.recipes.map((recipe) => (
            <li key={recipe.url}>{recipe.label}: <a href={recipe.url}>{recipe.url.replace('https://www.', '')}</a></li>
          ))}
        </ul>
      )}
      <button type="button" className="site-yt-description-toggle" onClick={(event) => { event.stopPropagation(); setOpen(!open); }}>
        {open ? 'Show less' : '...more'}
      </button>
    </div>
  );
}

/** The YouTube page bar: menu, wordmark, search and account buttons. */
function TopBar({ query }: { query: string }) {
  return (
    <header className="site-yt-top">
      <div className="site-yt-start">
        <span className="site-yt-round" aria-hidden="true"><Menu size={22} /></span>
        <span className="site-yt-wordmark">YouTube<sup>GB</sup></span>
      </div>
      <div className="site-yt-center">
        <form className="site-yt-search" action="https://www.youtube.com/results" role="search">
          <input name="search_query" defaultValue={query} placeholder="Search" aria-label="Search" autoComplete="off" />
          <button type="submit" aria-label="Search"><Search size={20} strokeWidth={1.75} /></button>
        </form>
        <span className="site-yt-round site-yt-mic" aria-hidden="true"><Mic size={20} /></span>
      </div>
      <div className="site-yt-end">
        <span className="site-yt-create"><Plus size={22} strokeWidth={1.75} />Create</span>
        <span className="site-yt-round" aria-hidden="true"><Bell size={22} strokeWidth={1.75} /></span>
        <Avatar name="Sam Reid" size={32} />
      </div>
    </header>
  );
}

/** Search results, or the home feed for any address that is not a watch page: the demo's videos as wide rows. */
function Results({ query }: { query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
  const matches = VIDEOS.filter((video) => words.length === 0 || words.some((word) => `${video.title} ${video.channel}`.toLowerCase().includes(word)));
  const shown = matches.length ? matches : VIDEOS;
  return (
    <main className="site-yt-results">
      {query && matches.length === 0 && <p className="site-yt-results-note">No exact results for &ldquo;{query}&rdquo;. Showing videos you might like.</p>}
      {shown.map((video) => (
        <a key={video.id} className="site-yt-result" href={`${WATCH_URL}${video.id}`}>
          <Thumbnail className="site-yt-result-thumb" seed={video.id} duration={video.duration} />
          <span className="site-yt-result-text">
            <strong>{video.title}</strong>
            <span>{shortViews(video.views)} &middot; {video.age}</span>
            <span className="site-yt-result-channel"><Avatar name={video.channel} size={24} />{video.channel}</span>
            <span>{video.description[0]}</span>
          </span>
        </a>
      ))}
    </main>
  );
}

/** YouTube's watch page, or its results list for other addresses, drawn from the demo's four kids' cooking videos. */
export default function YouTube({ page, tab, user }: SiteProps) {
  const [subscribed, setSubscribed] = useState(false);
  const [liked, setLiked] = useState(false);
  const [filter, setFilter] = useState(FILTERS[0]);
  const query = page.url.searchParams.get('search_query')?.trim() ?? '';

  if (page.url.pathname !== '/watch') {
    return (
      <div className="site-yt">
        <TopBar query={query} />
        <Results query={query} />
      </div>
    );
  }

  const id = page.url.searchParams.get('v') ?? '';
  const video = VIDEOS.find((candidate) => candidate.id === id) ?? unknownVideo(id, page.title);
  const others = VIDEOS.filter((candidate) => candidate !== video);
  const onToggle = (play: boolean) => void user.setAudible(tab.id, play);

  return (
    <div className="site-yt">
      <TopBar query={query} />
      <div className="site-yt-watch">
        <main className="site-yt-primary">
          <Player key={video.id} video={video} playing={Boolean(tab.audible)} muted={Boolean(tab.mutedInfo?.muted)} onToggle={onToggle} />
          <h1 className="site-yt-title">{video.title}</h1>
          <div className="site-yt-owner">
            <Avatar name={video.channel} size={40} />
            <span className="site-yt-channel">
              <strong>{video.channel}</strong>
              <span>{video.subscribers} subscribers</span>
            </span>
            <button type="button" className={`site-yt-subscribe${subscribed ? ' is-subscribed' : ''}`} onClick={() => setSubscribed(!subscribed)}>
              {subscribed && <Bell size={18} strokeWidth={1.75} />}
              {subscribed ? 'Subscribed' : 'Subscribe'}
            </button>
            <span className="site-yt-actions">
              <span className="site-yt-pill site-yt-like">
                <button type="button" className={liked ? 'is-liked' : undefined} onClick={() => setLiked(!liked)}>
                  <ThumbsUp size={20} strokeWidth={1.75} fill={liked ? 'currentColor' : 'none'} />{video.likes}
                </button>
                <button type="button" aria-label="Dislike"><ThumbsDown size={20} strokeWidth={1.75} /></button>
              </span>
              <button type="button" className="site-yt-pill"><Forward size={20} strokeWidth={1.75} />Share</button>
              <button type="button" className="site-yt-pill site-yt-download"><Download size={20} strokeWidth={1.75} />Download</button>
              <button type="button" className="site-yt-pill site-yt-pill-round" aria-label="More actions"><EllipsisVertical size={20} /></button>
            </span>
          </div>
          <Description key={video.id} video={video} />
          <section className="site-yt-comments">
            <header>
              <h2>{(video.comments.length * 103 + 7).toLocaleString('en-GB')} Comments</h2>
              <span><ArrowDownWideNarrow size={22} strokeWidth={1.75} />Sort by</span>
            </header>
            <div className="site-yt-add-comment">
              <Avatar name="Sam Reid" size={40} />
              <input placeholder="Add a comment..." aria-label="Add a comment" />
            </div>
            {video.comments.map((comment) => (
              <article key={comment.handle} className="site-yt-comment">
                <Avatar name={comment.handle.slice(1).replace(/[._]/g, ' ')} size={40} />
                <div>
                  <p className="site-yt-comment-head"><strong>{comment.handle}</strong> <span>{comment.age}</span></p>
                  <p>{comment.text}</p>
                  <p className="site-yt-comment-actions">
                    <ThumbsUp size={16} strokeWidth={1.75} /><span>{comment.likes}</span>
                    <ThumbsDown size={16} strokeWidth={1.75} />
                    <span className="site-yt-reply">Reply</span>
                  </p>
                </div>
              </article>
            ))}
          </section>
        </main>

        <aside className="site-yt-secondary" aria-label="Up next">
          <div className="site-yt-filters" role="group" aria-label="Filter suggestions">
            {FILTERS.map((name) => (
              <button key={name} type="button" className={filter === name ? 'is-selected' : undefined} onClick={() => setFilter(name)}>{name}</button>
            ))}
          </div>
          {others.map((other) => (
            <a key={other.id} className="site-yt-next" href={`${WATCH_URL}${other.id}`}>
              <Thumbnail className="site-yt-next-thumb" seed={other.id} duration={other.duration} />
              <span className="site-yt-next-text">
                <strong>{other.title}</strong>
                <span>{other.channel}</span>
                <span>{shortViews(other.views)} &middot; {other.age}</span>
              </span>
            </a>
          ))}
          {SUGGESTIONS.map((suggestion) => (
            <div key={suggestion.title} className="site-yt-next">
              <Thumbnail className="site-yt-next-thumb" seed={suggestion.title} duration={suggestion.duration} />
              <span className="site-yt-next-text">
                <strong>{suggestion.title}</strong>
                <span>{suggestion.channel}</span>
                <span>{suggestion.views} &middot; {suggestion.age}</span>
              </span>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
