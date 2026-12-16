import { Art } from '../shared';
import type { SiteProps } from '../types';
import './Generic.css';

/** A plain site for any address the demo web does not draw: a header, a hero and some prose. */
export default function Generic({ page }: SiteProps) {
  const host = page.url.hostname.replace(/^www\./, '');
  return (
    <div className="site-generic">
      <header className="site-generic-header">
        <strong>{host}</strong>
        <nav aria-label="Site">
          <span>About</span>
          <span>Blog</span>
          <span>Contact</span>
        </nav>
      </header>
      <main className="site-generic-main">
        <Art className="site-generic-hero" seed={host} radius={12} />
        <h1>{page.title}</h1>
        <p>
          This page is not part of the demo&apos;s web, so it stands in for whatever {host} would show.
          Its tab, its title and its place in Hyper&apos;s sidebar all behave as they would for the real site.
        </p>
        <p>
          Try bookmarking it, moving it to another space, or opening one of your bookmarks from the sidebar.
        </p>
      </main>
    </div>
  );
}
