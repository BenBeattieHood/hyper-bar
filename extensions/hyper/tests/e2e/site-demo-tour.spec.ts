import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { needsBuiltSite, openDemo } from './helpers/site';

needsBuiltSite();

/** The tour's stops, in order, by title, with those a phone skips marked. */
const stops = [
  { title: 'Focused new-tab page', onPhone: false },
  { title: 'Recent and pinned items' },
  { title: 'Vertical tabs' },
  { title: 'Autofolders' },
  { title: 'Bookmarks that sync with tabs' },
  { title: 'Play, pause and pop back' },
  { title: 'Spaces' },
  { title: 'Archive Spaces' },
  { title: 'Search from here too' },
  { title: 'Settings' },
  { title: 'Open source, and forever local' },
];

/** What the demo shows that the tour changes on its way and must put back. */
async function demoState(demo: FrameLocator) {
  return demo.locator('body').evaluate(() => ({
    activeSpace: document.querySelector<HTMLElement>('.space-pagination-dot.is-active')?.dataset.spaceId,
    spaces: [...document.querySelectorAll<HTMLElement>('.space-pagination-dot[data-space-id]')].map((dot) => dot.dataset.spaceId),
    picked: document.querySelectorAll('[data-item-drag][aria-selected="true"]').length,
    archive: Boolean(document.querySelector('.space-archive-button, #space-archive-panel')),
    search: Boolean(document.querySelector('.search-command-content input')),
    settings: Boolean(document.querySelector('.settings-layer')),
    tabsView: Boolean(document.querySelector('.tabs-section')),
    strip: [...document.querySelectorAll('.browser-tab-group-chip, .browser-tab-button')].map((item) => item.textContent),
    // The recent tabs on the bar, in the order they were used.
    bar: [...document.querySelectorAll('.favourite-tile:not(.is-pinned)')].map((tile) => tile.getAttribute('aria-label')),
  }));
}

/**
 * Moves the pointer down the demo, as a visitor's drifts once the tour is
 * done. Near the favourites bar, its recent tabs hold still, so it shows how
 * they were only once the pointer moves away.
 */
async function pointerAway(page: Page) {
  const frame = (await page.locator('iframe.hyper-production-demo').boundingBox())!;
  await page.mouse.move(frame.x + frame.width - 40, frame.y + frame.height - 40, { steps: 4 });
}

/** The tour's popover and the box it highlights, inside the demo, once both have stopped moving. */
async function tourView(demo: FrameLocator) {
  const popover = demo.locator('.driver-popover.hyper-tour');
  await expect(popover).toBeVisible();
  const look = () => popover.evaluate((element) => JSON.stringify([
    element.getBoundingClientRect(),
    getComputedStyle(element).opacity,
    document.querySelector('.driver-overlay path')?.getAttribute('d'),
    document.querySelector('.tour-spotlight')?.getBoundingClientRect(),
  ]));
  let last = '';
  await expect.poll(async () => {
    const now = await look();
    const still = now === last && JSON.parse(now)[1] === '1';
    last = now;
    return still;
  }, { intervals: [150] }).toBe(true);
  const spot = await demo.locator('.tour-spotlight').boundingBox();
  const box = await popover.boundingBox();
  return { popover, spot, box };
}

/** Where the site has scrolled to, once it has stopped scrolling. */
async function settledScroll(page: Page): Promise<number> {
  let last = Number.NaN;
  for (;;) {
    const now = await page.evaluate(() => window.scrollY);
    if (now === last) return now;
    last = now;
    await page.waitForTimeout(250);
  }
}

/**
 * Walks the tour from its first stop to Done, checking each stop shows and
 * does what it says, and that the demo shows the tabs it showed `before`
 * again once a stop that switches spaces is left.
 */
async function walkTour(page: Page, demo: FrameLocator, before: Awaited<ReturnType<typeof demoState>>, { phone = false } = {}) {
  await tourView(demo);
  const scroll = await settledScroll(page);
  const expected = stops.filter((stop) => !phone || stop.onPhone !== false);
  for (const [index, stop] of expected.entries()) {
    // A stop shows once the last one has put the demo back, so wait for it before measuring.
    const current = demo.locator('.driver-popover.hyper-tour');
    await expect(current.locator('.driver-popover-title')).toHaveText(stop.title);
    await expect(current.locator('.driver-popover-title svg.tour-title-icon')).toBeVisible();
    await expect(current.locator('.driver-popover-progress-text')).toHaveText(`${index + 1} of ${expected.length}`);
    await expect(current).not.toHaveAttribute('aria-busy', 'true');
    const { popover, spot, box } = await tourView(demo);
    expect(spot?.width).toBeGreaterThan(20);
    expect(spot?.height).toBeGreaterThan(20);
    // The popover stays inside the demo, beside what it describes.
    const frame = (await page.locator('iframe.hyper-production-demo').boundingBox())!;
    expect(box!.x).toBeGreaterThanOrEqual(frame.x);
    expect(box!.y).toBeGreaterThanOrEqual(frame.y);
    expect(box!.x + box!.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5);

    if (stop.title === 'Vertical tabs') await expect.poll(async () => (await demoState(demo)).picked).toBe(3);
    if (stop.title === 'Bookmarks that sync with tabs') await expect.poll(async () => (await demoState(demo)).picked).toBe(2);
    if (stop.title === 'Archive Spaces') await expect(demo.locator('#space-archive-panel .archived-space-row')).toHaveCount(1);
    // Staying a moment, the visitor sees the tour switch spaces.
    if (stop.title === 'Spaces') await expect.poll(async () => (await demoState(demo)).activeSpace).not.toBe(before.activeSpace);
    if (stop.title === 'Search from here too') {
      await expect(demo.locator('.search-command-content input')).toHaveValue('lisbon');
      expect((await demoState(demo)).strip).toEqual(before.strip);
    }
    if (stop.title === 'Settings') await expect(demo.locator('.settings-layer')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`stop-${String(index + 1).padStart(2, '0')}.png`) });

    await popover.getByRole('button', { name: index === expected.length - 1 ? 'Done' : 'Next' }).click();
  }
  await expect(demo.locator('.driver-popover')).toHaveCount(0);
  // The tour never scrolls the site, which the demo's frame sits in.
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
}

test('header and footer Help links open the on-page help search popup', async ({ page }) => {
  const demo = await openDemo(page);
  const search = page.getByRole('searchbox', { name: 'Search help' });
  const dialog = page.getByRole('dialog', { name: 'What can we help you find?' });

  await page.getByRole('navigation', { name: 'Site links' }).getByRole('link', { name: 'Help' }).click();
  await expect(dialog).toBeVisible();
  await expect(search).toHaveAttribute('placeholder', 'Ask anything, like ‘how do I restore a closed Space?’');
  await expect(page.locator('.help-search-result').first()).toBeVisible();
  await expect(demo.locator('.command-help-mode')).toHaveCount(0);

  await search.fill('how do I restore a closed Space');
  await expect(page.locator('.help-search-result').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('.footer-links').getByRole('link', { name: 'Help' }).click();
  await expect(dialog).toBeVisible();
  await expect(search).toHaveValue('');
  await expect(demo.locator('.command-help-mode')).toHaveCount(0);
});

test('loading the live demo does not scroll the site to it', async ({ page }) => {
  await openDemo(page);
  await page.waitForTimeout(750);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('the tour starts on its own once the demo is in view, walks every stop, and leaves the demo as it found it', async ({ page }) => {
  const demo = await openDemo(page, { width: 1400, height: 900 }, { tour: true });
  const before = await demoState(demo);
  await page.waitForTimeout(500);
  await expect(demo.locator('.driver-popover')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Site links' }).getByRole('link', { name: 'Demo' }).click();
  await walkTour(page, demo, before);
  await pointerAway(page);
  await expect.poll(() => demoState(demo)).toEqual(before);

  // It starts on its own only once.
  await page.reload();
  await expect(demo.locator('.app-shell')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('navigation', { name: 'Site links' }).getByRole('link', { name: 'Demo' }).click();
  await page.waitForTimeout(1_500);
  await expect(demo.locator('.driver-popover')).toHaveCount(0);
});

test('Take the tour starts it again, and closing it part way puts the demo back', async ({ page }) => {
  const demo = await openDemo(page, { width: 1400, height: 760 });
  const before = await demoState(demo);
  await page.getByRole('button', { name: 'Take the tour' }).click();
  const { popover } = await tourView(demo);
  await expect(popover).toHaveCSS('background-color', 'rgb(23, 103, 69)');
  await expect(popover.locator('.driver-popover-title')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(popover.getByRole('button', { name: 'Next' })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(popover.getByRole('button', { name: 'Next' })).toHaveCSS('color', 'rgb(23, 103, 69)');
  for (const title of stops.slice(0, 7).map((stop) => stop.title)) {
    await expect(popover.locator('.driver-popover-title')).toHaveText(title);
    await popover.getByRole('button', { name: 'Next' }).click();
  }
  await expect(popover.locator('.driver-popover-title')).toHaveText('Archive Spaces');
  await expect(demo.locator('#space-archive-panel .archived-space-row')).toHaveCount(1);
  await popover.getByRole('button', { name: 'Close the tour' }).click();
  await expect(demo.locator('.driver-popover')).toHaveCount(0);
  await pointerAway(page);
  await expect.poll(() => demoState(demo)).toEqual(before);
});

test('on a phone in dark mode, the tour skips the hidden new tab, still fits each stop and wears the dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const demo = await openDemo(page, { width: 390, height: 844 });
  const before = await demoState(demo);
  await page.getByRole('button', { name: 'Take the tour' }).click();
  const popover = demo.locator('.driver-popover.hyper-tour');
  await expect(popover).toHaveCSS('background-color', 'rgb(79, 185, 133)');
  await expect(popover.locator('.driver-popover-title')).toHaveCSS('color', 'rgb(10, 14, 20)');
  await expect(popover.getByRole('button', { name: 'Next' })).toHaveCSS('background-color', 'rgb(10, 14, 20)');
  await expect(popover.getByRole('button', { name: 'Next' })).toHaveCSS('color', 'rgb(79, 185, 133)');
  await walkTour(page, demo, before, { phone: true });
  await pointerAway(page);
  await expect.poll(() => demoState(demo)).toEqual(before);
});
