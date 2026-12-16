import { DEDUPLICATION_LEVELS, type DeduplicationLevel } from '../../lib/preferences';
import { useSliderPreference } from './useSliderPreference';

/** What each deduplication level is called on its slider stop. */
export const DEDUPLICATION_LABELS: Readonly<Record<DeduplicationLevel, string>> = {
  none: 'None',
  balanced: 'Balanced',
  max: 'Max',
};

/** What Settings says under Deduplication at each level. */
export const DEDUPLICATION_DETAILS: Readonly<Record<DeduplicationLevel, string>> = {
  none: 'Leave every duplicate tab open',
  balanced: 'Close copies, with undo, and offer the rest',
  max: 'Stop every duplicate, with undo to allow it',
};

/** How hard Hyper keeps one tab per page, set with a three-stop slider. */
export function useDeduplicationSetting({
  onNotice,
  saved,
  save,
}: {
  onNotice: (message: string) => void;
  saved: DeduplicationLevel;
  save: (level: DeduplicationLevel) => Promise<boolean>;
}) {
  const last = DEDUPLICATION_LEVELS.length - 1;
  const { inputProps, value } = useSliderPreference({
    failureNotice: 'The deduplication setting could not be changed',
    max: last,
    min: 0,
    onNotice,
    position: (level) => DEDUPLICATION_LEVELS.indexOf(level),
    save,
    saved,
    valueAt: (position) => DEDUPLICATION_LEVELS[Math.min(last, Math.max(0, Math.round(position)))] ?? 'balanced',
    valueText: (level) => DEDUPLICATION_LABELS[level],
  });
  return { inputProps, level: value };
}
