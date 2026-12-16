import { expect, test, type BrowserContext, type Frame, type Page, type Worker } from '@playwright/test';
import { readHyperPreferences } from './fixtures/preferences';
import { seedHyperSpace } from './helpers/chrome';
import {
  extensionBaseUrl,
  openPageSearch,
  openSidepanel,
  routeHtml,
  titledPage,
  withExtension,
} from './helpers/extension';

const searchName = { name: 'Search tabs, bookmarks, history, or commands' };

const withSettingsBrowser = (
  name: string,
  run: (session: { context: BrowserContext; worker: Worker }) => Promise<void>,
) => withExtension(name, async ({ context, worker }) => {
  await routeHtml(context, 'https://example.com/**', `${titledPage('Example Domain')}<h1>Example Domain</h1>`);
  await seedHyperSpace(worker, { space: 'Current space', bookmarks: [] });
  await run({ context, worker });
}, { channel: process.env.HYPER_BROWSER_CHANNEL ?? 'chromium' });

/** Stands in for the browser opening its side panel, which a test cannot see; the sidebar tab answers instead. */
const stubSidePanelOpen = (surface: Page | Frame) => surface.evaluate(() => {
  const extension = globalThis as unknown as { chrome: { sidePanel: { open: () => Promise<void> } } };
  extension.chrome.sidePanel.open = async () => undefined;
});

async function expectMessageTimingShown(sidepanel: Page) {
  await expect(sidepanel.getByRole('slider', { name: 'Message timing' })).toBeFocused();
  await expect(sidepanel.locator('[data-setting="timedMessageSeconds"]')).toHaveClass(/is-revealed/);
}

test('flips a setting and opens Settings at Message timing from sidebar Search', async () => {
  await withSettingsBrowser('search-settings-sidebar', async ({ context, worker }) => {
    const sidepanel = await openSidepanel(context, worker);
    const search = sidepanel.getByRole('combobox', searchName);
    const openSearch = () => sidepanel.getByRole('button', { name: 'Search tabs and history' }).click();

    await openSearch();
    await search.fill('page text');
    await sidepanel.getByRole('option', { name: /^Turn on page text search/ }).click();
    await expect.poll(async () => (await readHyperPreferences(worker)).pageTextSearch).toBe(true);
    await expect(sidepanel.getByText('Turned on page text search')).toBeVisible();

    // Autofolders are chosen per space, so Search opens Settings at their menu.
    await openSearch();
    await search.fill('autofolders');
    await sidepanel.getByRole('option', { name: /^Change autofolders/ }).click();
    await expect(sidepanel.locator('[data-setting="autofolders"]')).toBeFocused();
    await expect(sidepanel.locator('[data-setting="autofolders"]')).toHaveClass(/is-revealed/);
    await sidepanel.getByRole('button', { name: 'Back' }).click();

    await openSearch();
    await search.fill('page text');
    await expect(sidepanel.getByRole('option', { name: /^Turn off page text search/ })).toBeVisible();
    await search.fill('message timing');
    await sidepanel.getByRole('option', { name: /^Change message timing/ }).click();
    await expect(search).toHaveCount(0);
    await expectMessageTimingShown(sidepanel);
  });
});

test('flips a setting and opens Settings at Message timing from new tab Search', async () => {
  await withSettingsBrowser('search-settings-newtab', async ({ context, worker }) => {
    const sidepanel = await openSidepanel(context, worker);
    const newTab = await context.newPage();
    await newTab.goto(`${extensionBaseUrl(worker)}/newtab.html`);
    const search = newTab.getByRole('combobox', searchName);

    await search.fill('page text');
    await newTab.getByRole('option', { name: /^Turn on page text search/ }).click();
    await expect.poll(async () => (await readHyperPreferences(worker)).pageTextSearch).toBe(true);
    await expect(newTab.locator('.newtab-notice')).toHaveText('Turned on page text search');
    await search.fill('page text');
    await expect(newTab.getByRole('option', { name: /^Turn off page text search/ })).toBeVisible();

    await stubSidePanelOpen(newTab);
    await search.fill('message timing');
    await newTab.getByRole('option', { name: /^Change message timing/ }).click();
    await expectMessageTimingShown(sidepanel);
  });
});

test('flips a setting and opens Settings at Message timing from in-page Search', async () => {
  await withSettingsBrowser('search-settings-inpage', async ({ context, worker }) => {
    const sidepanel = await openSidepanel(context, worker);
    const webpage = await context.newPage();
    await webpage.goto('https://example.com/');
    const openSearch = async () => {
      await webpage.bringToFront();
      await webpage.locator('h1').click();
      return openPageSearch(webpage);
    };

    let frame = await openSearch();
    await frame.getByRole('combobox', searchName).fill('page text');
    await frame.getByRole('option', { name: /^Turn on page text search/ }).click();
    await expect.poll(async () => (await readHyperPreferences(worker)).pageTextSearch).toBe(true);

    frame = await openSearch();
    await frame.getByRole('combobox', searchName).fill('page text');
    await expect(frame.getByRole('option', { name: /^Turn off page text search/ })).toBeVisible();
    // Page Search may flip a switch, but a slider is set only on the Settings page.
    await stubSidePanelOpen(frame);
    await frame.getByRole('combobox', searchName).fill('message timing');
    await frame.getByRole('option', { name: /^Change message timing/ }).click();
    await expect(webpage.locator('#hyper-search-overlay-host')).not.toHaveAttribute('data-open', 'true');
    await expectMessageTimingShown(sidepanel);
  });
});
