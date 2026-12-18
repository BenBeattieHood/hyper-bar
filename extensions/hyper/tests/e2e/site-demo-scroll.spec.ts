import { expect, test, type Locator, type Page } from '@playwright/test';
import { needsBuiltSite, openDemo } from './helpers/site';

needsBuiltSite();

/**
 * Wheels down with the pointer over a part of the demo, as someone scrolling
 * down the site does, until the site itself scrolls. A part that can scroll
 * takes the first turns, until it reaches its end.
 */
async function wheelUntilSiteScrolls(page: Page, part: Locator): Promise<void> {
  const siteScroll = () => page.evaluate(() => window.scrollY);
  for (let turn = 0; turn < 6; turn += 1) {
    await page.locator('iframe.hyper-production-demo').scrollIntoViewIfNeeded();
    const box = await part.boundingBox();
    if (!box) throw new Error('The part of the demo is not on screen');
    const top = Math.max(box.y, 0);
    const bottom = Math.min(box.y + box.height, page.viewportSize()!.height);
    const before = await siteScroll();
    await page.mouse.move(box.x + box.width / 2, (top + bottom) / 2);
    await page.mouse.wheel(0, 800);
    const scrolled = await expect.poll(siteScroll, { timeout: 1_000 }).toBeGreaterThan(before).then(() => true, () => false);
    if (scrolled) return;
  }
  throw new Error('Scrolling over the demo never scrolled the site');
}

test('scrolling down the site carries on over the demo\'s sidebar and new tab', async ({ page }) => {
  const demo = await openDemo(page);
  await wheelUntilSiteScrolls(page, demo.locator('.workspace-scroll'));
  await wheelUntilSiteScrolls(page, demo.locator('iframe.web-newtab'));
});

test('scrolling down the site scrolls a demo page to its end, then carries on down the site', async ({ page }) => {
  const demo = await openDemo(page);
  await demo.getByRole('tab', { name: /^Markets - Bloomberg/ }).click();
  const webPage = demo.locator('.web-viewport:not([hidden]) .web-scroll');
  await expect(webPage).toBeVisible();
  await wheelUntilSiteScrolls(page, webPage);
  await expect.poll(() => webPage.evaluate((scroller) => scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop)).toBeLessThan(1);
});

/** The gap the site leaves above and below the demo when it fills the viewport. */
const demoGap = 30;

/** Where the demo's frame and the site's header are in the viewport. */
async function layout(page: Page) {
  const [frame, header] = await Promise.all([page.locator('.demo-frame').boundingBox(), page.locator('.site-nav').boundingBox()]);
  if (!frame || !header) throw new Error('The demo or the header is not laid out');
  return { frame, header };
}

/** Scrolls the site at once, as a wheel does, until the demo's frame is `top` pixels down the viewport. */
async function scrollDemoTo(page: Page, top: number): Promise<void> {
  const { frame } = await layout(page);
  await page.evaluate((by) => window.scrollBy({ top: by, behavior: 'instant' }), frame.y - top);
}

test('loading the site leaves it at the top, though the demo below the fold focuses its new tab', async ({ page }) => {
  const demo = await openDemo(page, { width: 1400, height: 640 });
  await expect(demo.frameLocator('iframe.web-newtab').getByRole('combobox')).toBeFocused();
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('on a desktop, the demo fills the viewport less a gap above and below', async ({ page }) => {
  await openDemo(page, { width: 1400, height: 900 });
  await expect.poll(async () => (await layout(page)).frame.height).toBeCloseTo(900 - 2 * demoGap, 0);

  await page.setViewportSize({ width: 1400, height: 640 });
  await expect.poll(async () => (await layout(page)).frame.height).toBeCloseTo(640 - 2 * demoGap, 0);
  const { frame } = await layout(page);
  expect(frame.width).toBeGreaterThan(1300);
});

test('below desktop widths, the demo is 16:9, unless that is taller than the viewport less a gap above and below', async ({ page }) => {
  await openDemo(page, { width: 900, height: 900 });
  const { frame } = await layout(page);
  expect(frame.height).toBeCloseTo((frame.width - 2) * 9 / 16 + 2, 0);
});

test('the demo\'s sidebar leaves most of the window to the page', async ({ page }) => {
  const demo = await openDemo(page, { width: 1400, height: 900 });
  const [sidebar, content] = await Promise.all([demo.locator('.browser-extension').boundingBox(), demo.locator('.hyper-browser-content').boundingBox()]);
  expect(sidebar!.width).toBeLessThanOrEqual(340);
  expect(sidebar!.width / content!.width).toBeLessThan(0.25);
});

test('the header scrolls away while the demo fills the viewport, and returns once the demo is 100px past the top', async ({ page }) => {
  await openDemo(page, { width: 1400, height: 760 });
  const { header: pinned } = await layout(page);

  // Still more than the gap below the header, so the header stays.
  await scrollDemoTo(page, pinned.height + demoGap + 10);
  await expect.poll(async () => (await layout(page)).header.y).toBe(0);

  // Within the gap, so the header scrolls up with the page.
  await scrollDemoTo(page, pinned.height + demoGap - 20);
  await expect.poll(async () => (await layout(page)).header.y).toBeCloseTo(-20, 0);

  // The demo fills the viewport, with the header scrolled away.
  await scrollDemoTo(page, demoGap);
  await expect.poll(async () => (await layout(page)).header.y + pinned.height).toBeLessThanOrEqual(0);
  const { frame } = await layout(page);
  expect(frame.y + frame.height).toBeCloseTo(760 - demoGap, 0);

  // Not yet 100px past the top, so the header stays away.
  await scrollDemoTo(page, -90);
  await expect.poll(async () => (await layout(page)).header.y + pinned.height).toBeLessThanOrEqual(0);

  // Once the demo is 100px past the top, the header slides back.
  await scrollDemoTo(page, -110);
  await expect.poll(async () => (await layout(page)).header.y).toBe(0);

  // Scrolling back up to the demo moves the header away again, and back above it, the header returns.
  await scrollDemoTo(page, -50);
  await expect.poll(async () => (await layout(page)).header.y + pinned.height).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(async () => (await layout(page)).header.y).toBe(0);
});

test('the Demo link shows the whole demo, with the header scrolled away', async ({ page }) => {
  await openDemo(page, { width: 1400, height: 760 });
  const { header } = await layout(page);
  await page.getByRole('navigation', { name: 'Site links' }).getByRole('link', { name: 'Demo' }).click();
  await expect.poll(async () => (await layout(page)).frame.y, { timeout: 5_000 }).toBeCloseTo(demoGap, 0);
  await expect.poll(async () => (await layout(page)).header.y + header.height).toBeLessThanOrEqual(0);
});

test('on a phone, the demo\'s tabs shrink to their icons and scroll, rather than piling on each other, and spread out again with room', async ({ page }) => {
  const demo = await openDemo(page, { width: 390, height: 844 });
  const strip = await demo.locator('.hyper-browser-tabs').evaluate((tabs) => {
    const list = tabs.querySelector('.browser-tab-list')!;
    const listBox = list.getBoundingClientRect();
    // What shows of each part, as the strip clips the tabs scrolled out past its ends.
    const box = (element: Element) => {
      let { left, right } = element.getBoundingClientRect();
      if (element !== list && list.contains(element)) [left, right] = [Math.max(left, listBox.left), Math.min(right, listBox.right)];
      return { left, right, shown: element.checkVisibility() && right > left };
    };
    const items = [...tabs.querySelectorAll('.browser-tab-group-chip, .browser-tab-button, .browser-tab-add')].map(box).filter((item) => item.shown);
    const insides = [...tabs.querySelectorAll('.browser-tab-button')].map((tab) => [...tab.children].map(box).filter((part) => part.shown));
    const { left, right } = tabs.querySelector('.browser-tab-button.is-active')!.getBoundingClientRect();
    return { list: listBox, overflows: list.scrollWidth > list.clientWidth, items, insides, active: { left, right } };
  });
  const overlaps = (parts: { left: number; right: number }[]) =>
    parts.slice(1).filter((part, index) => part.left < parts[index]!.right - 0.5).length;
  expect(strip.overflows).toBe(true);
  expect(overlaps(strip.items)).toBe(0);
  expect(strip.insides.map(overlaps)).toEqual(strip.insides.map(() => 0));
  expect(strip.active.left).toBeGreaterThanOrEqual(strip.list.left);
  expect(strip.active.right).toBeLessThanOrEqual(strip.list.right);

  // With room, the tabs spread out again, with their titles.
  await page.setViewportSize({ width: 1400, height: 900 });
  const tab = demo.getByRole('tab', { name: /^Markets - Bloomberg/ });
  await expect(tab.locator(':scope > span:not(.favicon)')).toBeVisible();
  expect((await tab.boundingBox())!.width).toBeGreaterThan(120);
});
