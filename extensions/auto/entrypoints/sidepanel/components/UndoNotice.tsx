import { Undo2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState, type CSSProperties } from 'react';
import type { IntentOf } from '../../lib/intents';
import type { UndoOffer } from '../../lib/model';

const ease = [0.2, 0, 0, 1] as const;
const MIDDLE_BUTTON = 1;

/** What the user did with the offer: took it, or hid the message and let the deletion stand. */
export type UndoChoice = IntentOf<'undo.act' | 'undo.dismiss'>;

interface NoticeProps {
  onChoice(choice: UndoChoice): void;
}

/** What the notice says was deleted. */
function undoText(offer: UndoOffer): string {
  const { deleted } = offer;
  return deleted.kind === 'automation' ? `Deleted ${deleted.automation.title}` : `Deleted folder ${deleted.folder.title}`;
}

/**
 * The window's undo message, as hyper shows its timed messages: the text, and an
 * Undo button whose ring empties while the deletion can still be undone.
 * Its x, or a middle-click on it, hides it early, letting the deletion stand.
 * It drops in from the top as it shows and rises back out as it goes.
 */
export function UndoNotice({ offer, onChoice }: NoticeProps & { offer?: UndoOffer }) {
  const reduceMotion = useReducedMotion();
  const y = reduceMotion ? 0 : -12;
  return (
    <AnimatePresence mode="wait">
      {offer && (
        <motion.div
          key={offer.id}
          className="undo-notice"
          initial={{ opacity: 0, y }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease } }}
          exit={{ opacity: 0, y, pointerEvents: 'none', transition: { duration: 0.16, ease } }}
        >
          <Notice offer={offer} onChoice={onChoice} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Notice({ offer, onChoice }: NoticeProps & { offer: UndoOffer }) {
  // Read once, so later renders do not move the ring the animation is already drawing.
  const [elapsedMs] = useState(() => Math.max(0, offer.durationMs - (offer.expiresAt - Date.now())));
  const text = undoText(offer);
  const dismiss = () => onChoice({ kind: 'undo.dismiss', undoId: offer.id });
  return (
    <>
      <div
        className="undo-notice-message"
        // Stops the browser starting autoscroll, so the middle-click lands as a click.
        onMouseDown={(event) => {
          if (event.button === MIDDLE_BUTTON) event.preventDefault();
        }}
        onAuxClick={(event) => {
          if (event.button === MIDDLE_BUTTON) dismiss();
        }}
      >
        <span className="undo-notice-text" role="status" title={text}>{text}</span>
        <button
          type="button"
          className="undo-notice-dismiss"
          aria-label="Hide message"
          title="Hide"
          onClick={dismiss}
        >
          <X size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        className="icon-button countdown-button"
        aria-label="Undo"
        title="Undo"
        onClick={() => onChoice({ kind: 'undo.act', undoId: offer.id })}
        style={{
          '--countdown-duration': `${offer.durationMs}ms`,
          '--countdown-elapsed': `-${elapsedMs}ms`,
        } as CSSProperties}
      >
        <svg className="countdown-button-progress" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="countdown-button-track" cx="12" cy="12" r="10" />
          <circle className="countdown-button-ring" cx="12" cy="12" r="10" pathLength="100" />
        </svg>
        <Undo2 className="countdown-button-icon" size={12} strokeWidth={2.75} aria-hidden="true" />
      </button>
    </>
  );
}
