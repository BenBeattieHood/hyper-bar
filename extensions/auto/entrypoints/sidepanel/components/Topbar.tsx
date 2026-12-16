import { FolderPlus, Plus, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, type MouseEvent } from 'react';
import type { UndoOffer } from '../../lib/model';
import { UndoNotice, type UndoChoice } from './UndoNotice';

interface TopbarProps {
  searchOpen: boolean;
  query: string;
  undo?: UndoOffer;
  onQueryChange(query: string): void;
  onSearchOpenChange(open: boolean): void;
  onCreate(event: MouseEvent<HTMLButtonElement>): void;
  onCreateFolder(): void;
  onUndoChoice(choice: UndoChoice): void;
}

export function Topbar({ searchOpen, query, undo, onQueryChange, onSearchOpenChange, onCreate, onCreateFolder, onUndoChoice }: TopbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  const close = () => {
    onQueryChange('');
    onSearchOpenChange(false);
  };

  return (
    <header className={`topbar${undo ? ' has-notice' : ''}`}>
      <UndoNotice offer={undo} onChoice={onUndoChoice} />
      <h1 className={`topbar-title${searchOpen ? ' is-hidden' : ''}`}>Automations</h1>
      <div className={`topbar-actions${searchOpen ? ' is-hidden' : ''}`} inert={searchOpen || undo !== undefined}>
        <button
          className="icon-button"
          type="button"
          title="New automation"
          aria-label="New automation"
          tabIndex={searchOpen ? -1 : 0}
          onClick={onCreate}
        >
          <Plus size={17} strokeWidth={2} />
        </button>
        <button
          className="icon-button"
          type="button"
          title="New folder"
          aria-label="New folder"
          tabIndex={searchOpen ? -1 : 0}
          onClick={onCreateFolder}
        >
          <FolderPlus size={16} strokeWidth={1.9} />
        </button>
      </div>
      <div className={`search-shell${searchOpen ? ' is-open' : ''}`} inert={undo !== undefined}>
        <input
          ref={inputRef}
          className="search-input"
          type="search"
          placeholder="Search automations"
          aria-label="Search automations"
          value={query}
          tabIndex={searchOpen ? 0 : -1}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
        />
        <button
          className="icon-button search-toggle"
          type="button"
          title={searchOpen ? 'Close search' : 'Search'}
          aria-label={searchOpen ? 'Close search' : 'Search'}
          aria-expanded={searchOpen}
          onClick={() => (searchOpen ? close() : onSearchOpenChange(true))}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={searchOpen ? 'close' : 'search'}
              style={{ display: 'grid' }}
              initial={{ opacity: 0, rotate: -45, scale: 0.7 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 45, scale: 0.7 }}
              transition={{ duration: 0.16, ease: [0.4, 0, 0.2, 1] }}
            >
              {searchOpen ? <X size={17} strokeWidth={2} /> : <Search size={16} strokeWidth={2} />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
    </header>
  );
}
