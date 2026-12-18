import { useEffect, useRef } from 'react';

type IdentitySite = { name: string; domain: string; initial: string };

const sites = {
  google: { name: 'Google', domain: 'google.com', initial: 'G' },
  gmail: { name: 'Gmail', domain: 'mail.google.com', initial: 'M' },
  drive: { name: 'Google Drive', domain: 'drive.google.com', initial: 'D' },
  docs: { name: 'Google Docs', domain: 'docs.google.com', initial: 'D' },
  sheets: { name: 'Google Sheets', domain: 'sheets.google.com', initial: 'S' },
  calendar: { name: 'Google Calendar', domain: 'calendar.google.com', initial: '31' },
  meet: { name: 'Google Meet', domain: 'meet.google.com', initial: 'M' },
  jira: { name: 'Jira', domain: 'jira.atlassian.com', initial: 'J' },
  confluence: { name: 'Confluence', domain: 'confluence.atlassian.com', initial: 'C' },
  github: { name: 'GitHub', domain: 'github.com', initial: 'GH' },
  figma: { name: 'Figma', domain: 'figma.com', initial: 'F' },
  slack: { name: 'Slack', domain: 'slack.com', initial: 'S' },
  notion: { name: 'Notion', domain: 'notion.so', initial: 'N' },
  linear: { name: 'Linear', domain: 'linear.app', initial: 'L' },
  asana: { name: 'Asana', domain: 'asana.com', initial: 'A' },
  trello: { name: 'Trello', domain: 'trello.com', initial: 'T' },
  zoom: { name: 'Zoom', domain: 'zoom.us', initial: 'Z' },
  miro: { name: 'Miro', domain: 'miro.com', initial: 'M' },
  gitlab: { name: 'GitLab', domain: 'gitlab.com', initial: 'GL' },
  stackoverflow: { name: 'Stack Overflow', domain: 'stackoverflow.com', initial: 'SO' },
  bitbucket: { name: 'Bitbucket', domain: 'bitbucket.org', initial: 'B' },
  dropbox: { name: 'Dropbox', domain: 'dropbox.com', initial: 'D' },
  airbnb: { name: 'Airbnb', domain: 'airbnb.com', initial: 'A' },
  booking: { name: 'Booking.com', domain: 'booking.com', initial: 'B' },
  tripadvisor: { name: 'Tripadvisor', domain: 'tripadvisor.com', initial: 'T' },
  expedia: { name: 'Expedia', domain: 'expedia.com', initial: 'E' },
  flights: { name: 'Google Flights', domain: 'google.com', initial: 'G' },
  maps: { name: 'Google Maps', domain: 'maps.google.com', initial: 'M' },
  hotels: { name: 'Hotels.com', domain: 'hotels.com', initial: 'H' },
  marriott: { name: 'Marriott', domain: 'marriott.com', initial: 'M' },
  delta: { name: 'Delta', domain: 'delta.com', initial: 'D' },
  united: { name: 'United Airlines', domain: 'united.com', initial: 'U' },
  kayak: { name: 'KAYAK', domain: 'kayak.com', initial: 'K' },
  skyscanner: { name: 'Skyscanner', domain: 'skyscanner.net', initial: 'S' },
  uber: { name: 'Uber', domain: 'uber.com', initial: 'U' },
  lyft: { name: 'Lyft', domain: 'lyft.com', initial: 'L' },
  yelp: { name: 'Yelp', domain: 'yelp.com', initial: 'Y' },
  weather: { name: 'The Weather Channel', domain: 'weather.com', initial: 'W' },
  rome2rio: { name: 'Rome2Rio', domain: 'rome2rio.com', initial: 'R' },
  viator: { name: 'Viator', domain: 'viator.com', initial: 'V' },
  justin: { name: 'JustinGuitar', domain: 'justinguitar.com', initial: 'J' },
  fender: { name: 'Fender Play', domain: 'fender.com', initial: 'F' },
  ultimate: { name: 'Ultimate Guitar', domain: 'ultimate-guitar.com', initial: 'U' },
  songsterr: { name: 'Songsterr', domain: 'songsterr.com', initial: 'S' },
  guitartricks: { name: 'Guitar Tricks', domain: 'guitartricks.com', initial: 'G' },
  guitartuna: { name: 'GuitarTuna', domain: 'guitartuna.com', initial: 'T' },
  guitarworld: { name: 'Guitar World', domain: 'guitarworld.com', initial: 'G' },
  spotify: { name: 'Spotify', domain: 'spotify.com', initial: 'S' },
  youtube: { name: 'YouTube', domain: 'youtube.com', initial: 'Y' },
  instagram: { name: 'Instagram', domain: 'instagram.com', initial: 'I' },
  tiktok: { name: 'TikTok', domain: 'tiktok.com', initial: 'T' },
  reddit: { name: 'Reddit', domain: 'reddit.com', initial: 'R' },
  facebook: { name: 'Facebook', domain: 'facebook.com', initial: 'f' },
  x: { name: 'X', domain: 'x.com', initial: 'X' },
  threads: { name: 'Threads', domain: 'threads.net', initial: '@' },
  linkedin: { name: 'LinkedIn', domain: 'linkedin.com', initial: 'in' },
  pinterest: { name: 'Pinterest', domain: 'pinterest.com', initial: 'P' },
  discord: { name: 'Discord', domain: 'discord.com', initial: 'D' },
  twitch: { name: 'Twitch', domain: 'twitch.tv', initial: 'T' },
  netflix: { name: 'Netflix', domain: 'netflix.com', initial: 'N' },
  amazon: { name: 'Amazon', domain: 'amazon.com', initial: 'a' },
} satisfies Record<string, IdentitySite>;

type SiteId = keyof typeof sites;

const browserRows: { label: string; address: string; top: string; left: string; width: string; tabs: SiteId[] }[] = [
  {
    label: 'Holiday planning', address: 'google.com/maps', top: '0%', left: '2%', width: '101%',
    tabs: ['airbnb', 'maps', 'booking', 'flights', 'expedia', 'delta', 'tripadvisor', 'weather', 'hotels', 'kayak', 'maps', 'marriott', 'google', 'booking', 'rome2rio', 'expedia', 'airbnb', 'united', 'viator', 'yelp', 'google', 'airbnb', 'tripadvisor', 'maps', 'booking', 'flights', 'delta', 'google', 'hotels', 'expedia'],
  },
  {
    label: 'Google Workspace and Jira', address: 'mail.google.com', top: '10.3%', left: '-2%', width: '104%',
    tabs: ['gmail', 'drive', 'docs', 'sheets', 'calendar', 'meet', 'docs', 'jira', 'jira', 'calendar', 'drive', 'gmail', 'sheets', 'docs', 'jira', 'gmail', 'calendar', 'docs', 'drive', 'jira', 'meet', 'gmail', 'sheets', 'calendar', 'docs', 'gmail', 'drive', 'jira', 'sheets'],
  },
  {
    label: 'Work projects', address: 'github.com/pull/requests', top: '20.6%', left: '4%', width: '101%',
    tabs: ['gmail', 'drive', 'docs', 'sheets', 'calendar', 'jira', 'confluence', 'github', 'figma', 'slack', 'notion', 'linear', 'asana', 'trello', 'zoom', 'miro', 'gitlab', 'stackoverflow', 'jira', 'docs', 'github', 'figma', 'slack', 'confluence', 'bitbucket', 'gmail', 'notion', 'jira', 'drive', 'sheets'],
  },
  {
    label: 'More holiday planning', address: 'airbnb.com/trips', top: '30.9%', left: '-1%', width: '105%',
    tabs: ['booking', 'airbnb', 'maps', 'flights', 'expedia', 'tripadvisor', 'hotels', 'uber', 'yelp', 'marriott', 'kayak', 'skyscanner', 'delta', 'united', 'rome2rio', 'viator', 'weather', 'maps', 'booking', 'airbnb', 'expedia', 'hotels', 'google', 'tripadvisor', 'kayak', 'flights', 'marriott', 'delta', 'uber', 'airbnb'],
  },
  {
    label: 'Learning guitar', address: 'youtube.com/playlist', top: '41.2%', left: '5%', width: '101%',
    tabs: ['youtube', 'justin', 'ultimate', 'fender', 'songsterr', 'guitartricks', 'guitartuna', 'spotify', 'guitarworld', 'youtube', 'justin', 'ultimate', 'songsterr', 'fender', 'youtube', 'guitartricks', 'guitartuna', 'spotify', 'youtube', 'guitarworld', 'ultimate', 'justin', 'songsterr', 'fender', 'youtube', 'spotify', 'guitartricks', 'ultimate', 'youtube'],
  },
  {
    label: 'Video and social', address: 'youtube.com', top: '51.5%', left: '1%', width: '103%',
    tabs: ['youtube', 'youtube', 'instagram', 'reddit', 'tiktok', 'facebook', 'x', 'threads', 'linkedin', 'pinterest', 'discord', 'twitch', 'spotify', 'youtube', 'instagram', 'reddit', 'youtube', 'facebook', 'x', 'tiktok', 'threads', 'linkedin', 'netflix', 'instagram', 'reddit', 'youtube', 'pinterest', 'discord', 'amazon'],
  },
  {
    label: 'Work projects', address: 'jira.atlassian.com/browse/TEAM', top: '61.8%', left: '3%', width: '102%',
    tabs: ['gmail', 'calendar', 'jira', 'confluence', 'github', 'slack', 'notion', 'figma', 'docs', 'sheets', 'linear', 'asana', 'trello', 'zoom', 'miro', 'jira', 'github', 'gmail', 'drive', 'confluence', 'slack', 'notion', 'figma', 'docs', 'gitlab', 'jira', 'calendar', 'linear', 'github'],
  },
  {
    label: 'More work projects', address: 'docs.google.com', top: '72.1%', left: '-2%', width: '105%',
    tabs: ['gmail', 'docs', 'jira', 'confluence', 'github', 'figma', 'slack', 'drive', 'sheets', 'calendar', 'bitbucket', 'gitlab', 'linear', 'notion', 'zoom', 'asana', 'trello', 'stackoverflow', 'github', 'jira', 'gmail', 'docs', 'dropbox', 'figma', 'confluence', 'slack', 'sheets', 'drive', 'notion', 'jira'],
  },
  {
    label: 'Client work', address: 'figma.com/files', top: '82.4%', left: '3%', width: '103%',
    tabs: ['figma', 'slack', 'github', 'notion', 'linear', 'docs', 'sheets', 'calendar', 'zoom', 'miro', 'jira', 'confluence', 'drive', 'asana', 'trello', 'github', 'figma', 'slack', 'docs', 'notion', 'linear', 'zoom', 'dropbox', 'github', 'jira', 'figma', 'slack', 'docs', 'sheets'],
  },
  {
    label: 'Weekend plans', address: 'google.com/maps', top: '92.7%', left: '-1%', width: '105%',
    tabs: ['maps', 'booking', 'airbnb', 'flights', 'hotels', 'tripadvisor', 'weather', 'uber', 'yelp', 'marriott', 'kayak', 'skyscanner', 'delta', 'united', 'rome2rio', 'viator', 'google', 'maps', 'airbnb', 'booking', 'expedia', 'hotels', 'google', 'tripadvisor', 'kayak', 'flights', 'marriott', 'delta', 'uber', 'airbnb'],
  },
];

function SiteTab({ id }: { id: SiteId }) {
  const site = sites[id];
  return (
    <span className="identity-site-tab" title={`${site.name} · ${site.domain}`}>
      <span className="identity-site-icon" data-site={id}>
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(site.domain)}&sz=32`}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      </span>
    </span>
  );
}

/** A decorative stack of familiar, overstuffed browser windows for the homepage's identity banner. */
export default function IdentityBanner() {
  const bannerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const banner = bannerRef.current;
    if (!banner) return;

    let frame = 0;
    const updateOpacity = () => {
      frame = 0;
      const bannerTop = banner.getBoundingClientRect().top + window.scrollY;
      const fadeDistance = Math.max(1, banner.offsetHeight * 0.7);
      const progress = Math.min(1, Math.max(0, (window.scrollY - bannerTop) / fadeDistance));
      banner.style.setProperty('--identity-banner-opacity', String((1 - progress) ** 1.5));
    };
    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateOpacity);
    };

    updateOpacity();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={bannerRef} className="identity-banner" aria-labelledby="identity-banner-title">
      <div className="identity-browser-stack" aria-hidden="true">
        {browserRows.map((row, rowIndex) => (
          <div
            className="identity-browser"
            key={row.label + rowIndex}
            style={{ top: row.top, left: row.left, width: row.width, zIndex: rowIndex + 1 }}
          >
            <div className="identity-browser-tabstrip">
              <div className="identity-browser-tabs">
                {row.tabs.map((id, index) => <SiteTab key={`${id}-${index}`} id={id} />)}
              </div>
              <span className="identity-tab-close">×</span>
              <span className="identity-tab-plus">+</span>
              <span className="identity-window-controls"><i /> <i /> <i /></span>
            </div>
            <div className="identity-browser-toolbar">
              <span className="identity-toolbar-arrow">‹</span>
              <span className="identity-toolbar-arrow">›</span>
              <span className="identity-toolbar-reload">↻</span>
              <span className="identity-toolbar-bookmark">▮</span>
              <span className="identity-address-field"><i>G</i><b>{row.address}</b></span>
              <span className="identity-toolbar-extension">h</span>
              <span className="identity-toolbar-menu">☰</span>
            </div>
            {rowIndex === browserRows.length - 1 && (
              <div className="identity-browser-page">
                <div className="identity-wikipedia-header">
                  <span className="identity-wikipedia-menu">☰</span>
                  <span className="identity-wikipedia-wordmark"><b>WIKIPEDIA</b><small>The Free Encyclopedia</small></span>
                  <span className="identity-wikipedia-links"><i>⌕</i><i>♧</i><b>Donate</b><b>Create account</b><b>Log in</b></span>
                </div>
                <div className="identity-wikipedia-page" />
              </div>
            )}
          </div>
        ))}
      </div>
      <h2 id="identity-banner-title">Struggling with tab chaos?</h2>
    </section>
  );
}