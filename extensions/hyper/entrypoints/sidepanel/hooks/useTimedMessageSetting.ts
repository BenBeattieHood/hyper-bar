import {
  clampTimedMessageSeconds,
  TIMED_MESSAGE_MAX_SECONDS,
  TIMED_MESSAGE_MIN_SECONDS,
} from '../../lib/preferences';
import { useSliderPreference } from './useSliderPreference';

/** How long timed messages stay up, set with a slider of whole seconds. */
export function useTimedMessageSetting({
  onNotice,
  saved,
  save,
}: {
  onNotice: (message: string) => void;
  saved: number;
  save: (seconds: number) => Promise<boolean>;
}) {
  const { inputProps, value } = useSliderPreference({
    failureNotice: 'The message timing setting could not be changed',
    max: TIMED_MESSAGE_MAX_SECONDS,
    min: TIMED_MESSAGE_MIN_SECONDS,
    onNotice,
    position: (seconds) => seconds,
    save,
    saved,
    valueAt: clampTimedMessageSeconds,
    valueText: (seconds) => `${seconds} seconds`,
  });
  return { inputProps, seconds: value };
}
