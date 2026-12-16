import { expect as testExpect, it } from 'vitest';
import { expect as automationExpect, Locator, type CdpCommand } from '../../entrypoints/lib/pageAutomation';

it('matches contained text instead of requiring an exact string', async () => {
  const cdp: CdpCommand = {
    send: async <T>() => undefined as T,
    evaluate: async <T>(expression: string) => (expression.endsWith(', "exists", undefined)') ? true : '  Order   total ') as T,
  };
  const locator = new Locator(cdp, { steps: [] });
  await testExpect(automationExpect(locator).toContainText('total')).resolves.toBeUndefined();
});

it('supports inverted expectations without changing equality semantics', async () => {
  await testExpect(automationExpect('ready').not.toBe('waiting')).resolves.toBeUndefined();
  await testExpect(automationExpect('ready').toBe('ready')).resolves.toBeUndefined();
});
