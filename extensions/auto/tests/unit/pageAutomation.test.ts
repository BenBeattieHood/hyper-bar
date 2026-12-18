import { expect as testExpect, it, vi } from 'vitest';
import { expect as automationExpect, DetachedError, Locator, Page, type CdpCommand } from '../../entrypoints/lib/pageAutomation';

/** A tab whose locator operations answer with `outcome`, given how many times the page has been asked so far. */
function fakeTab(outcome: (operation: string, asked: number) => unknown): CdpCommand & { asked: number } {
  return {
    asked: 0,
    closed: false,
    send: async <T>() => undefined as T,
    async evaluate<T>(expression: string) {
      const operation = /^\(.*\)\(.*?, "(\w+)", /s.exec(expression)?.[1] ?? expression;
      return outcome(operation, this.asked++) as T;
    },
  };
}

it('matches contained text instead of requiring an exact string', async () => {
  const locator = new Locator(fakeTab(() => ({ found: true, value: '  Order   total ' })), { steps: [] });
  await testExpect(automationExpect(locator).toContainText('total')).resolves.toBeUndefined();
});

it('supports inverted expectations without changing equality semantics', async () => {
  await testExpect(automationExpect('ready').not.toBe('waiting')).resolves.toBeUndefined();
  await testExpect(automationExpect('ready').toBe('ready')).resolves.toBeUndefined();
  await testExpect(automationExpect('ready').not.toBe('ready')).rejects.toThrow('Expected value not to be "ready", but received "ready".');
});

it('looks again until the page catches up, and says what it last saw when it never does', async () => {
  vi.useFakeTimers();
  try {
    const later = new Locator(fakeTab((_operation, asked) => (asked < 3 ? { found: false } : { found: true, value: 'Ready' })), { steps: [] });
    const passing = automationExpect(later).toHaveText('Ready');
    await vi.advanceTimersByTimeAsync(1000);
    await testExpect(passing).resolves.toBeUndefined();

    const stuck = new Locator(fakeTab(() => ({ found: true, value: 'Loading' })), { steps: [] });
    const failing = testExpect(automationExpect(stuck).toHaveText('Ready')).rejects.toThrow('Expected locator to have text "Ready", but received "Loading".');
    await vi.advanceTimersByTimeAsync(6000);
    await failing;
  } finally {
    vi.useRealTimers();
  }
});

it('fails at once on an element that cannot take the operation, or a tab Auto let go of', async () => {
  const text = new Locator(fakeTab(() => ({ found: true, error: 'The locator is not a checkbox or radio button.' })), { steps: [] });
  await testExpect(automationExpect(text).toBeChecked()).rejects.toThrow('not a checkbox or radio button');
  await testExpect(text.check()).rejects.toThrow('not a checkbox or radio button');

  const tab = fakeTab(() => { throw new DetachedError(); });
  await testExpect(new Page(tab, async () => undefined).waitForLoadState()).rejects.toBeInstanceOf(DetachedError);
  await testExpect(new Page({ ...tab, closed: true }, async () => undefined).waitForTimeout(60_000)).rejects.toBeInstanceOf(DetachedError);
});
