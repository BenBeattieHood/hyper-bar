import { expect, test, type Page } from '@playwright/test';
import { createTabs } from './helpers/tabs';
import { routeHtml, withHyper } from './helpers/extension';

interface Delivery {
  bytes: number;
  type: string;
}

/** Records the size and kind of every model delivery a page receives, as an init script. */
const recordDeliveries = () => {
  const deliveries: { bytes: number; type: string }[] = [];
  (globalThis as unknown as { __deliveries: typeof deliveries }).__deliveries = deliveries;
  const runtime = (globalThis as unknown as {
    chrome: { runtime: { connect: (...args: unknown[]) => unknown } };
  }).chrome.runtime;
  const connect = runtime.connect.bind(runtime);
  runtime.connect = (...args: unknown[]) => {
    const port = connect(...args) as { onMessage: { addListener(listener: (message: unknown) => void): void } };
    port.onMessage.addListener((message) => {
      const { type } = message as { type: string };
      if (type === 'snapshot' || type === 'patch') deliveries.push({ bytes: JSON.stringify(message).length, type });
    });
    return port;
  };
};

const deliveries = (page: Page) => page.evaluate(() =>
  (globalThis as unknown as { __deliveries: { bytes: number; type: string }[] }).__deliveries) as Promise<Delivery[]>;

test('sends the sidebar only what changed when a tab is retitled', async () => {
  await withHyper('model-delivery', async ({ context, page: sidebar, worker }) => {
    await routeHtml(context, 'https://delivery.test/**', '<!doctype html><title>Untitled</title><p>Page</p>');
    await context.addInitScript(recordDeliveries);
    await createTabs(worker, Array.from({ length: 40 }, (_, index) => `https://delivery.test/${index}`), { active: false });
    const rows = sidebar.locator('.tab-main[data-url^="https://delivery.test/"]');
    await expect(rows).toHaveCount(40);
    // Reloaded once every tab is in the model, so its snapshot holds them all.
    await sidebar.reload();
    await expect(rows).toHaveCount(40);
    const page = context.pages().find((candidate) => candidate.url() === 'https://delivery.test/5');
    if (!page) throw new Error('The tab to retitle did not open.');

    for (const title of ['First title', 'Second title', 'Final title']) {
      await page.evaluate((next) => { document.title = next; }, title);
      await expect(sidebar.getByText(title)).toBeVisible();
    }

    const [snapshot, ...rest] = await deliveries(sidebar);
    expect(snapshot?.type).toBe('snapshot');
    expect(rest.length).toBeGreaterThanOrEqual(3);
    expect(rest.every((delivery) => delivery.type === 'patch')).toBe(true);
    // Resending the projection costs its whole size per change, 40 tabs and more.
    expect(Math.max(...rest.map((delivery) => delivery.bytes))).toBeLessThan(snapshot!.bytes / 10);
  });
});
