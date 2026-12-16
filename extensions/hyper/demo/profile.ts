import type { HistorySeed, PageInfo } from '@hyper/fake-browser';

/** The one window the demo browser opens. */
export const DEMO_WINDOW_ID = 1;

export interface DemoPage {
  title: string;
  url: string;
}

/** A bookmark folder, or tab folder, of pages. */
export interface DemoFolder {
  children: DemoPage[];
  title: string;
}

export type DemoBookmark = DemoFolder | DemoPage;

export interface DemoSpace {
  /** Pages first, then folders, as the seed adds them. */
  bookmarks: DemoBookmark[];
  /** Open tabs and tab folders, in the order the space lists them, which is also their order in the window. */
  tabs: DemoBookmark[];
  title: string;
}

/** A browser profile for the demo: what someone a few weeks into using Hyper might have. */
export interface DemoProfile {
  favourites: DemoPage[];
  globalBookmarks: DemoPage[];
  history: HistorySeed[];
  /** The first space is the one the window shows. */
  spaces: DemoSpace[];
}

/** Whether `bookmark` is a folder rather than a page. */
export const isDemoFolder = (bookmark: DemoBookmark): bookmark is DemoFolder => 'children' in bookmark;

/** Every page in `bookmarks`, folders' pages in their place. */
export const demoFolderPages = (bookmarks: readonly DemoBookmark[]): DemoPage[] =>
  bookmarks.flatMap((bookmark) => isDemoFolder(bookmark) ? bookmark.children : [bookmark]);

/** A page the profile opens or bookmarks, as its title and address. */
const page = (title: string, url: string): DemoPage => ({ title, url });

/** A folder of `children`. */
const folder = (title: string, children: DemoPage[]): DemoFolder => ({ children, title });

const news = {
  bloombergMarkets: page('Markets - Bloomberg', 'https://www.bloomberg.com/markets'),
  bloombergWrap: page('Stocks edge higher as chipmakers rally', 'https://www.bloomberg.com/news/articles/stocks-edge-higher-as-chipmakers-rally'),
  cnbc: page('Stock market news - CNBC', 'https://www.cnbc.com/markets/'),
  ft: page('Markets - Financial Times', 'https://www.ft.com/markets'),
  marketWatch: page('MarketWatch', 'https://www.marketwatch.com/'),
  music: page('YouTube Music', 'https://music.youtube.com/'),
  nvda: page('NVIDIA Corporation (NVDA) stock price', 'https://finance.yahoo.com/quote/NVDA/'),
  aapl: page('Apple Inc. (AAPL) stock price', 'https://finance.yahoo.com/quote/AAPL/'),
  reuters: page('Markets news - Reuters', 'https://www.reuters.com/markets/'),
  tradingView: page('NVDA chart - TradingView', 'https://www.tradingview.com/chart/'),
};

const holiday = {
  airbnbAmalfi: page('Amalfi Coast stays - Airbnb', 'https://www.airbnb.co.uk/amalfi-coast-italy/stays'),
  airbnbLisbon: page('Lisbon apartments - Airbnb', 'https://www.airbnb.co.uk/lisbon-portugal/stays'),
  amalfi: page('Amalfi Coast travel guide - Lonely Planet', 'https://www.lonelyplanet.com/italy/amalfi-coast'),
  hotelsLisbon: page('Hotels in Lisbon - Booking.com', 'https://www.booking.com/city/pt/lisbon.html'),
  lisbon: page('Lisbon travel guide - Lonely Planet', 'https://www.lonelyplanet.com/portugal/lisbon'),
  lisbonFlights: page('London to Lisbon flights - Skyscanner', 'https://www.skyscanner.net/transport/flights/lond/lis/'),
  mallorca: page('Mallorca travel guide - Lonely Planet', 'https://www.lonelyplanet.com/spain/mallorca'),
  naplesFlights: page('London to Naples flights - Skyscanner', 'https://www.skyscanner.net/transport/flights/lond/nap/'),
  packing: page('Summer packing list - Google Docs', 'https://docs.google.com/document/d/summer-packing-list/edit'),
  santorini: page('Santorini - Visit Greece', 'https://www.visitgreece.gr/islands/cyclades/santorini/'),
};

const booking = {
  actions: page('Actions · reservo/reservo', 'https://github.com/reservo/reservo/actions'),
  apiSpec: page('Booking API spec - Google Docs', 'https://docs.google.com/document/d/booking-api-spec/edit'),
  availabilityRules: page('Availability rules - Google Docs', 'https://docs.google.com/document/d/availability-rules/edit'),
  board: page('RES board - Jira', 'https://reservo.atlassian.net/jira/software/projects/RES/boards/1'),
  doubleBooking: page('Double booking when two holds expire at once #398', 'https://github.com/reservo/reservo/issues/398'),
  issues: page('Issues · reservo/reservo', 'https://github.com/reservo/reservo/issues'),
  npm: page('reservo - npm', 'https://www.npmjs.com/package/reservo'),
  pulls: page('Pull requests · reservo/reservo', 'https://github.com/reservo/reservo/pulls'),
  repo: page('reservo/reservo', 'https://github.com/reservo/reservo'),
  res128: page('[RES-128] Promote the waitlist when a booking is cancelled - Jira', 'https://reservo.atlassian.net/browse/RES-128'),
  timezones: page('Add timezone-aware slot generation #412', 'https://github.com/reservo/reservo/pull/412'),
  waitlist: page('Promote the waitlist when a booking is cancelled #415', 'https://github.com/reservo/reservo/pull/415'),
};

const kids = {
  bitesize: page('Maths games - BBC Bitesize', 'https://www.bbc.co.uk/bitesize/subjects/z826n39'),
  fractions: page('Fractions - Maths is Fun', 'https://www.mathsisfun.com/fractions.html'),
  gameBased: page('Game-based learning - Wikipedia', 'https://en.wikipedia.org/wiki/Game-based_learning'),
  issues: page('Issues · mathsquest/web', 'https://github.com/mathsquest/web/issues'),
  khan: page('Fractions - Khan Academy', 'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic'),
  nrich: page('Fun maths problems - NRICH', 'https://nrich.maths.org/primary'),
  numberSense: page('Number sense - Wikipedia', 'https://en.wikipedia.org/wiki/Number_sense'),
  pizzaGame: page('Fraction pizza game with a Rive animation #57', 'https://github.com/mathsquest/web/pull/57'),
  play: page('Learning through play - Wikipedia', 'https://en.wikipedia.org/wiki/Learning_through_play'),
  puzzles: page('Maths puzzles - Maths is Fun', 'https://www.mathsisfun.com/puzzles/index.html'),
  repo: page('mathsquest/web', 'https://github.com/mathsquest/web'),
  riveStateMachines: page('State machines - Rive', 'https://rive.app/docs/editor/state-machine/state-machine'),
  riveWeb: page('Web (JS) runtime - Rive', 'https://rive.app/docs/runtimes/web/web-js'),
  youcubed: page('Week of Inspirational Math - youcubed', 'https://www.youcubed.org/week-inspirational-math/'),
};

const kitchen = {
  bananaPancakes: page('Banana pancakes recipe - BBC Good Food', 'https://www.bbcgoodfood.com/recipes/banana-pancakes'),
  fruitSkewers: page('Rainbow fruit skewers recipe - BBC Good Food', 'https://www.bbcgoodfood.com/recipes/rainbow-fruit-skewers'),
  kidsRecipes: page('Kids recipes - BBC Good Food', 'https://www.bbcgoodfood.com/recipes/collection/kids-recipes'),
  lunches: page('5 lunches kids can make themselves - YouTube', 'https://www.youtube.com/watch?v=kidsLunch05'),
  miniPizzas: page('Mini pizzas recipe - BBC Good Food', 'https://www.bbcgoodfood.com/recipes/mini-pizzas'),
  pizzaVideo: page('Easy homemade pizza with kids - YouTube', 'https://www.youtube.com/watch?v=pizzaKids01'),
  rainbowPancakes: page('Rainbow pancakes kids will love - YouTube', 'https://www.youtube.com/watch?v=rainbowPan7'),
  snacks: page('Healthy snacks kids can make - YouTube', 'https://www.youtube.com/watch?v=snackKids07'),
};

export const demoProfile: DemoProfile = {
  // Empty, like the archive: pinning a recent tab is left for the visitor to discover.
  favourites: [],
  globalBookmarks: [],
  history: [
    { title: 'Inbox - Gmail', url: 'https://mail.google.com/mail/u/0/' },
    { title: 'Google Calendar', url: 'https://calendar.google.com/calendar/u/0/r' },
    { title: 'GitHub', url: 'https://github.com/' },
    { title: '#booking-app - Slack', url: 'https://app.slack.com/client/T0RESERVO/C0BOOKING' },
    { title: 'hotels in lisbon - Google Search', url: 'https://www.google.com/search?q=hotels+in+lisbon' },
    { title: 'fun fraction games for kids - Google Search', url: 'https://www.google.com/search?q=fun+fraction+games+for+kids' },
    { title: 'Hold expiry uses the server clock #401', url: 'https://github.com/reservo/reservo/pull/401' },
    { title: 'rive animation examples - Google Search', url: 'https://www.google.com/search?q=rive+animation+examples' },
    { title: 'Things to do in Lisbon - Lonely Planet', url: 'https://www.lonelyplanet.com/portugal/lisbon/things-to-do' },
  ],
  spaces: [
    {
      bookmarks: [news.bloombergMarkets, news.nvda, news.ft, news.marketWatch, news.cnbc, news.tradingView],
      tabs: [
        folder('Markets', [news.bloombergMarkets, news.bloombergWrap, news.reuters]),
        folder('Watchlist', [news.nvda, news.aapl]),
        news.music,
      ],
      title: 'News',
    },
    {
      bookmarks: [holiday.lisbon, holiday.hotelsLisbon, holiday.airbnbAmalfi, holiday.mallorca, holiday.packing],
      tabs: [
        folder('Destinations', [holiday.lisbon, holiday.amalfi, holiday.santorini]),
        folder('Flights', [holiday.lisbonFlights, holiday.naplesFlights]),
        folder('Accommodation', [holiday.hotelsLisbon, holiday.airbnbLisbon]),
      ],
      title: 'Holiday',
    },
    {
      bookmarks: [
        booking.repo, booking.pulls, booking.issues, booking.actions, booking.board, booking.npm,
        { children: [booking.apiSpec, booking.availabilityRules], title: 'Specs' },
      ],
      tabs: [
        folder('Code review', [booking.pulls, booking.timezones, booking.waitlist]),
        folder('Sprint', [booking.board, booking.res128, booking.doubleBooking]),
        booking.apiSpec,
        booking.npm,
      ],
      title: 'Booking App',
    },
    {
      bookmarks: [
        kids.repo, kids.issues, kids.riveStateMachines, kids.puzzles, kids.khan, kids.bitesize,
        { children: [kids.numberSense, kids.gameBased, kids.play, kids.youcubed], title: 'Research' },
      ],
      tabs: [
        folder('Prototype', [kids.repo, kids.pizzaGame]),
        folder('Rive', [kids.riveStateMachines, kids.riveWeb]),
        folder('Activities', [kids.fractions, kids.puzzles, kids.nrich]),
      ],
      title: 'Kids',
    },
    {
      bookmarks: [kitchen.kidsRecipes, kitchen.fruitSkewers, kitchen.pizzaVideo, kitchen.snacks],
      tabs: [
        folder('Recipes', [kitchen.kidsRecipes, kitchen.miniPizzas, kitchen.bananaPancakes]),
        folder('Videos', [kitchen.pizzaVideo, kitchen.rainbowPancakes, kitchen.lunches]),
      ],
      title: 'Kitchen',
    },
  ],
};

/** Every page `profile` names, wherever it keeps it: favourites, bookmarks, tabs and history. */
export function demoProfilePages(profile: DemoProfile): DemoPage[] {
  const pages = new Map<string, DemoPage>();
  const add = (bookmark: DemoBookmark | HistorySeed) => {
    if ('children' in bookmark) bookmark.children.forEach(add);
    else if (bookmark.title && !pages.has(bookmark.url)) pages.set(bookmark.url, { title: bookmark.title, url: bookmark.url });
  };
  profile.favourites.forEach(add);
  profile.globalBookmarks.forEach(add);
  for (const space of profile.spaces) {
    space.tabs.forEach(add);
    space.bookmarks.forEach(add);
  }
  profile.history.forEach(add);
  return [...pages.values()];
}

/** Every page the profile names, by URL, so a tab that loads one shows its title. */
export function demoPages(profile: DemoProfile): (url: string) => PageInfo | undefined {
  const pages = new Map(demoProfilePages(profile).map(({ title, url }) => [url, { title }]));
  return (url) => pages.get(url);
}
