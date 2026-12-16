import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import { listen } from '../lib/listen';

/**
 * A preference set with a stepped slider. Dragging shows each value at once,
 * and the native change event, which fires when a drag ends or a key steps the
 * value, saves it, so one drag writes the root folder once.
 */
export function useSliderPreference<Value>({
  failureNotice,
  max,
  min,
  onNotice,
  position,
  save,
  saved,
  valueAt,
  valueText,
}: {
  failureNotice: string;
  max: number;
  min: number;
  onNotice: (message: string) => void;
  /** Where a value sits on the slider. */
  position: (value: Value) => number;
  save: (value: Value) => Promise<boolean>;
  saved: Value;
  /** The value at a slider position, clamped to the slider's range. */
  valueAt: (position: number) => Value;
  valueText: (value: Value) => string;
}) {
  const [adjusting, setAdjusting] = useState<{ value: Value }>();
  const value = adjusting ? adjusting.value : saved;
  const latest = useRef({ failureNotice, onNotice, save, saved, valueAt });
  latest.current = { failureNotice, onNotice, save, saved, valueAt };

  const ref = useCallback((input: HTMLInputElement | null) => {
    if (!input) return undefined;
    const commit = () => {
      const current = latest.current;
      const next = current.valueAt(Number(input.value));
      setAdjusting(undefined);
      if (next === current.saved) return;
      void current.save(next)
        .then((saved) => { if (!saved) throw new Error(); })
        .catch(() => latest.current.onNotice(latest.current.failureNotice));
    };
    return listen([input, 'change', commit]);
  }, []);

  return {
    value,
    inputProps: {
      'aria-valuetext': valueText(value),
      max,
      min,
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setAdjusting({ value: valueAt(Number(event.currentTarget.value)) }),
      ref,
      step: 1,
      type: 'range' as const,
      value: position(value),
    },
  };
}
