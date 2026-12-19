'use client';

import { ArrowUpRight, BookOpen, CircleHelp, Hash, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { helpSearchItemTarget, searchHelp } from 'hyper-sidebar/help/search';
import { helpTargetHref } from './help/helpLinks';

/** An on-page help search popup that uses Hyper's help index without opening the demo. */
export default function HelpSearchDialog({ onClose }: { onClose(): void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchHelp(query, 6), [query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    inputRef.current?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      id="help-search"
      className="help-search-dialog"
      aria-labelledby="help-search-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="help-search-popup">
        <header className="help-search-popup-heading">
          <div>
            <p className="eyebrow">Hyper help</p>
            <h2 id="help-search-title">What can we help you find?</h2>
          </div>
          <button type="button" className="help-search-close" aria-label="Close help search" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <label className="help-search-field">
          <span className="help-search-mode" aria-hidden="true"><CircleHelp size={13} strokeWidth={2.5} />&gt;</span>
          <input
            ref={inputRef}
            type="search"
            aria-label="Search help"
            placeholder="Ask anything, like ‘how do I restore a closed Space?’"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <kbd aria-hidden="true">ESC</kbd>
        </label>
        <ul className="help-search-results" aria-label={query.trim() ? 'Help answers' : 'Help topics'}>
          {results.map((item) => {
            const target = helpSearchItemTarget(item);
            if (!target) return null;
            const ResultIcon = target.section ? Hash : BookOpen;
            return (
              <li key={item.id}>
                <a className="help-search-result" href={helpTargetHref(target)} onClick={onClose}>
                  <i aria-hidden="true"><ResultIcon size={15} strokeWidth={2} /></i>
                  <span><b>{item.title}</b><small>{item.detail}</small></span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
        {results.length === 0 && <p className="help-search-empty">No answers found. Try a different question.</p>}
        <p className="help-search-hint">Search Hyper’s help topics and answers. Press Esc to close.</p>
      </section>
    </dialog>
  );
}
