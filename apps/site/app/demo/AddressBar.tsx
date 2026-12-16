'use client';

import { BadgeCheck, BadgeX, LockKeyhole, Search, X, type LucideProps } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

const NEW_TAB_URL = 'chrome://newtab/';

/** What the address bar shows for `url`: nothing for a new tab, as browsers do. */
const addressFor = (url: string | undefined) => !url || url === NEW_TAB_URL ? '' : url;

type Security = 'secure' | 'insecure' | 'internal';

interface Address {
  host: string;
  /** Everything before the host, such as `https://`. */
  lead: string;
  rest: string;
  security: Security;
}

/** Splits `url` the way the browser formats it, with the host emphasised. */
export function parseAddress(url: string): Address | undefined {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return undefined; }
  const security: Security = parsed.protocol === 'https:' ? 'secure' : parsed.protocol === 'http:' ? 'insecure' : 'internal';
  const at = parsed.host ? url.indexOf(parsed.host) : -1;
  if (at < 0) return { host: '', lead: url, rest: '', security };
  return { host: parsed.host, lead: url.slice(0, at), rest: url.slice(at + parsed.host.length), security };
}

/** A cracked padlock, for a page sent without encryption. */
function BrokenLock({ size = 16, strokeWidth = 1.5 }: Pick<LucideProps, 'size' | 'strokeWidth'>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={Number(strokeWidth) * 24 / Number(size)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M12.5 11l-2 4.5 3 2-1.5 4.5" />
    </svg>
  );
}

function SiteInfo({ address, onClose }: { address: Address; onClose: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const site = address.host.replace(/^www\./, '');
  const secure = address.security === 'secure';

  useEffect(() => {
    dialogRef.current?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !dialogRef.current?.parentElement?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [onClose]);

  return (
    <div ref={dialogRef} className="browser-site-info" role="dialog" aria-labelledby={titleId} tabIndex={-1}>
      <header>
        <h2 id={titleId}>{site}</h2>
        <button type="button" className="browser-site-info-close" onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={1.5} absoluteStrokeWidth />
        </button>
      </header>
      {secure ? (
        <section>
          <LockKeyhole size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          <strong>Connection is secure</strong>
          <p>Your information (for example, passwords or credit card numbers) is private when it is sent to this site.</p>
        </section>
      ) : (
        <section>
          <BrokenLock />
          <strong>Connection is not secure</strong>
          <p>You should not enter any sensitive information on this site (for example, passwords or credit cards), because it could be stolen by attackers.</p>
        </section>
      )}
      {secure ? (
        <section>
          <BadgeCheck size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          <strong>Certificate is valid</strong>
          <p>Issued to {address.host}, encrypted with TLS 1.3.</p>
        </section>
      ) : (
        <section>
          <BadgeX size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          <strong>No certificate</strong>
          <p>This site doesn't use HTTPS, so pages travel unencrypted.</p>
        </section>
      )}
    </div>
  );
}

interface AddressBarProps {
  /** The active tab's address. */
  url: string | undefined;
  onNavigate: (text: string) => void;
}

/** The browser's address bar: the page's security, its formatted address, and a field to type a new one. */
export default function AddressBar({ url, onNavigate }: AddressBarProps) {
  const [text, setText] = useState(addressFor(url));
  const [siteInfoOpen, setSiteInfoOpen] = useState(false);
  const address = url && url !== NEW_TAB_URL ? parseAddress(url) : undefined;
  const formatted = address !== undefined && text === addressFor(url);
  const closeSiteInfo = useCallback(() => setSiteInfoOpen(false), []);

  useEffect(() => {
    setText(addressFor(url));
    setSiteInfoOpen(false);
  }, [url]);

  const inputRef = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    // Like the browser, hand focus back to the page once it starts loading.
    inputRef.current?.blur();
    onNavigate(text);
  };
  const web = address && address.security !== 'internal' ? address : undefined;

  return (
    <form className="browser-address" onSubmit={submit}>
      {web ? (
        <button
          type="button"
          className="browser-address-icon"
          aria-label="View site information"
          aria-haspopup="dialog"
          aria-expanded={siteInfoOpen}
          onClick={() => setSiteInfoOpen((open) => !open)}
        >
          {web.security === 'secure'
            ? <LockKeyhole size={16} strokeWidth={1.5} absoluteStrokeWidth />
            : <BrokenLock />}
        </button>
      ) : (
        <span className="browser-address-icon" aria-hidden="true"><Search size={16} strokeWidth={1.5} absoluteStrokeWidth /></span>
      )}
      <div className={`browser-address-field${formatted ? ' is-formatted' : ''}`}>
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
          placeholder="Search or type a URL"
          aria-label="Browser address"
          spellCheck={false}
        />
        {formatted && (
          <span className="browser-address-display" aria-hidden="true">
            {address.lead}<b>{address.host}</b>{address.rest}
          </span>
        )}
      </div>
      {web && siteInfoOpen && <SiteInfo address={web} onClose={closeSiteInfo} />}
    </form>
  );
}
