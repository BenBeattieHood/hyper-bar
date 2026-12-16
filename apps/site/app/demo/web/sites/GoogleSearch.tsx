import { Search, X } from 'lucide-react';
import { searchDemoWeb, SEARCH_URL } from '../catalogue';
import { snippets } from '../snippets';
import type { SiteProps } from '../types';
import './GoogleSearch.css';

const TABS = ['All', 'Images', 'Videos', 'News', 'Shopping', 'Web', 'More'];

/** How a result names its address: `https://www.bbc.co.uk › bitesize › subjects`. */
function breadcrumb(url: URL): string {
  const steps = url.pathname.split('/').filter(Boolean).map((step) => decodeURIComponent(step).replace(/\.html?$/, ''));
  return [url.origin, ...steps.slice(0, 3)].join(' › ');
}

/** A site's name as a result shows it above its address. */
const siteName = (url: URL) => {
  const name = url.hostname.replace(/^(www|en|app|docs|music|mail|calendar|finance)\./, '').split('.')[0]!;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Search results for the query in the address, drawn from the pages the demo profile knows. */
export default function GoogleSearch({ page }: SiteProps) {
  const query = page.url.searchParams.get('q')?.trim() ?? '';
  const results = searchDemoWeb(query);
  return (
    <div className="site-google">
      <header className="site-google-header">
        <form className="site-google-form" action={SEARCH_URL.slice(0, SEARCH_URL.indexOf('?'))} role="search">
          <input name="q" defaultValue={query} aria-label="Search" autoComplete="off" />
          {query && <span className="site-google-clear" aria-hidden="true"><X size={20} strokeWidth={1.75} /></span>}
          <button type="submit" aria-label="Search"><Search size={20} strokeWidth={2} /></button>
        </form>
      </header>
      <nav className="site-google-tabs" aria-label="Search types">
        {TABS.map((tab, index) => <span key={tab} className={index === 0 ? 'is-selected' : undefined}>{tab}</span>)}
      </nav>
      <main className="site-google-results">
        {results.length === 0 ? (
          <div className="site-google-empty">
            <p>Your search - <strong>{query}</strong> - did not match any documents.</p>
            <p>Suggestions:</p>
            <ul>
              <li>Make sure that all words are spelled correctly.</li>
              <li>Try different keywords, such as lisbon, fractions or reservo.</li>
              <li>Try more general keywords.</li>
            </ul>
          </div>
        ) : (
          <>
            <p className="site-google-count">About {(results.length * 1_370_000).toLocaleString('en-GB')} results (0.{results.length + 21} seconds)</p>
            {results.map((result) => (
              <article key={result.url.href} className="site-google-result">
                <a href={result.url.href}>
                  <span className="site-google-site">
                    <span className="site-google-icon" aria-hidden="true">{siteName(result.url)[0]}</span>
                    <span>
                      <span className="site-google-name">{siteName(result.url)}</span>
                      <cite>{breadcrumb(result.url)}</cite>
                    </span>
                  </span>
                  <h3>{result.title}</h3>
                </a>
                <p>{snippets[result.url.href] ?? ''}</p>
              </article>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
