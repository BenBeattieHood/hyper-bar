import { Globe } from 'lucide-react';
import { useState } from 'react';

interface GotoFieldProps {
  /** Opens the address and writes the step that goes there; rejects with why it cannot. */
  onGoto(url: string): Promise<void>;
  onError(reason: unknown): void;
}

/** Where the user types a web address to open it in the recorded tab, so an automation can start from any page. */
export function GotoField({ onGoto, onError }: GotoFieldProps) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const go = () => {
    if (busy) return;
    setBusy(true);
    onGoto(url)
      .then(() => setUrl(''))
      .catch(onError)
      .finally(() => setBusy(false));
  };

  return (
    <form
      className="goto-field"
      title="Opens the page in the current tab and adds a step that goes there"
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <Globe className="goto-icon" size={14} aria-hidden="true" />
      <input
        className="goto-input"
        aria-label="Go to web address"
        placeholder="Go to a web address"
        autoComplete="url"
        spellCheck={false}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
      />
      {url.trim() !== '' && (
        <button className="text-button goto-button" type="submit" disabled={busy}>
          Go
        </button>
      )}
    </form>
  );
}
