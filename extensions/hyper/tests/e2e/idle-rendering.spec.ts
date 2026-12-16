import { expect, test, type Page } from '@playwright/test';
import { extensionBaseUrl, withHyper } from './helpers/extension';

const IDLE_MS = 2_000;
// An idle page still recalculates style about twice a second; an animation on the main thread does it every frame, over 100 times.
const MOST_IDLE_RECALCS = 20;

/** How many times `page` recalculated style while left alone, which a main-thread animation does every frame. */
async function styleRecalcsWhileIdle(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const recalcs = async () => (await cdp.send('Performance.getMetrics')).metrics
    .find(({ name }) => name === 'RecalcStyleCount')?.value ?? 0;
  const before = await recalcs();
  await page.waitForTimeout(IDLE_MS);
  const after = await recalcs();
  await cdp.detach();
  return after - before;
}

/** The names of the animations running in `page`, so a test can tell its gradients still turn. */
const runningAnimations = (page: Page) => page.evaluate(() => document.getAnimations()
  .filter((animation) => animation.playState === 'running')
  .map((animation) => (animation as CSSAnimation).animationName));

test('turns the new tab\'s gradients without working every frame', async () => {
  await withHyper('idle-rendering-newtab', async ({ context, worker }) => {
    const newtab = await context.newPage();
    await newtab.goto(`${extensionBaseUrl(worker)}/newtab.html`);
    await expect(newtab.locator('.newtab-brand')).toBeVisible();
    await newtab.bringToFront();
    await expect.poll(() => runningAnimations(newtab))
      .toEqual(expect.arrayContaining(['hyper-mark-gradient-spin', 'command-border-spin']));
    expect(await styleRecalcsWhileIdle(newtab)).toBeLessThanOrEqual(MOST_IDLE_RECALCS);
  });
});

test('turns the sidebar Search border without working every frame', async () => {
  await withHyper('idle-rendering-sidebar', async ({ page: sidebar }) => {
    await sidebar.getByRole('button', { name: 'Search tabs and history' }).click();
    await expect(sidebar.locator('.search-command-shell.is-open')).toBeVisible();
    await expect.poll(() => runningAnimations(sidebar)).toContain('command-border-spin');
    // Search's opening transitions settle before the count starts.
    await sidebar.waitForTimeout(500);
    expect(await styleRecalcsWhileIdle(sidebar)).toBeLessThanOrEqual(MOST_IDLE_RECALCS);
  });
});
