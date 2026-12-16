import { describe, expect, it } from 'vitest';
import {
  COVERED_BEFORE_KEYS_STOP_MS,
  createVisibilityGate,
  VISIBLE_BEFORE_INPUT_MS,
} from './visibleInputGate';

const seen = (time: number) => ({ isIntersecting: true, isVisible: true, time });
const covered = (time: number) => ({ isIntersecting: true, isVisible: false, time });
const offScreen = (time: number) => ({ isIntersecting: false, isVisible: false, time });

describe('visible input gate', () => {
  it('counts a press only once the frame has stayed in plain view long enough', () => {
    const frame = createVisibilityGate();
    expect(frame.pressCounts(10_000)).toBe(false);
    frame.observe(seen(1_000));
    frame.observe(seen(1_200));
    expect(frame.pressCounts(1_000 + VISIBLE_BEFORE_INPUT_MS - 1)).toBe(false);
    expect(frame.pressCounts(1_000 + VISIBLE_BEFORE_INPUT_MS)).toBe(true);

    // Covering it, then revealing it just before a press, starts the wait again.
    frame.observe(covered(2_000));
    expect(frame.pressCounts(2_050)).toBe(false);
    frame.observe(seen(3_000));
    expect(frame.pressCounts(3_100)).toBe(false);
    expect(frame.pressCounts(3_000 + VISIBLE_BEFORE_INPUT_MS)).toBe(true);
  });

  it('stops keys only once the frame has stayed covered on screen', () => {
    const frame = createVisibilityGate();
    frame.observe(covered(0));
    expect(frame.coveredAt(COVERED_BEFORE_KEYS_STOP_MS - 1)).toBe(false);
    expect(frame.coveredAt(COVERED_BEFORE_KEYS_STOP_MS)).toBe(true);
    frame.observe(covered(300));
    expect(frame.coveredAt(COVERED_BEFORE_KEYS_STOP_MS)).toBe(true);

    // Off screen, as the in-page sidebar waits before it slides in, is not covered.
    frame.observe(offScreen(1_000));
    expect(frame.coveredAt(5_000)).toBe(false);
    frame.observe(covered(5_000));
    expect(frame.coveredAt(5_100)).toBe(false);
    frame.observe(seen(5_200));
    expect(frame.coveredAt(9_000)).toBe(false);
  });
});
