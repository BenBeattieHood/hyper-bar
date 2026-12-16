import { expect, test } from '@playwright/test';
import { readHyperPreferences, saveHyperPreference } from './fixtures/preferences';
import { bookmarkChildren, callChrome, seedHyperSpace, visibleTitle, type BookmarkNode } from './helpers/chrome';
import { withHyper } from './helpers/extension';

/** Whether each named space, and the choice for new spaces, would gather tabs into autofolders. */
async function autofolderChoices(worker: Parameters<typeof readHyperPreferences>[0], spacesId: string) {
  const preferences = await readHyperPreferences(worker);
  const spaces = (await bookmarkChildren(worker, spacesId)).filter((node) => !node.url);
  return {
    newSpaces: preferences.autofolders,
    spaces: Object.fromEntries(spaces.map((node) => {
      const flag = /"autofolders":(true|false)/.exec(node.title)?.[1];
      return [visibleTitle(node.title), flag === undefined ? preferences.autofolders : flag === 'true'];
    })),
  };
}

test('Settings sets the deduplication level and which spaces use autofolders', async () => {
  await withHyper('settings-tab-controls', async ({ page, worker }) => {
    await page.setViewportSize({ width: 360, height: 900 });
    const structure = await seedHyperSpace(worker, { space: 'Work' });
    await callChrome<BookmarkNode>(worker, 'bookmarks.create', { parentId: structure.spaces, title: 'Home' });
    await saveHyperPreference(worker, 'autofolders', false);
    await expect(page.locator('.space-pagination-dot')).toHaveCount(2);

    await page.getByRole('button', { name: 'Open settings' }).click();
    const dedupe = page.locator('[data-setting="deduplication"]');
    const slider = page.getByRole('slider', { name: 'Deduplication' });
    await expect(slider).toHaveAttribute('aria-valuetext', 'Balanced');
    await expect(dedupe.locator('.settings-slider-scale')).toHaveText('NoneBalancedMax');
    await expect(dedupe.locator('.is-current')).toHaveText('Balanced');
    await expect(dedupe.locator('small')).toHaveText('Close copies, with undo, and offer the rest');

    await slider.focus();
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Max');
    await expect(dedupe.locator('.is-current')).toHaveText('Max');
    await expect(dedupe.locator('small')).toHaveText('Stop every duplicate, with undo to allow it');
    await expect.poll(async () => (await readHyperPreferences(worker)).deduplication).toBe('max');
    await page.keyboard.press('Home');
    await expect.poll(async () => (await readHyperPreferences(worker)).deduplication).toBe('none');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await readHyperPreferences(worker)).deduplication).toBe('balanced');

    const trigger = page.locator('[data-setting="autofolders"]');
    await expect(trigger).toContainText('Off in every space');
    await page.locator('.settings-page').screenshot({ path: test.info().outputPath('settings-tab-controls.png') });
    await trigger.click();
    const menu = page.getByRole('menu', { name: /^Autofolders:/ });
    const item = (name: string) => menu.getByRole('menuitemcheckbox', { name: new RegExp(`^${name}`) });
    await expect(menu.getByRole('menuitemcheckbox')).toHaveCount(3);
    await expect(item('Work')).toHaveAttribute('aria-checked', 'false');
    await expect(item('\\[New space\\]')).toHaveAttribute('aria-checked', 'false');

    await item('Home').click();
    await expect(item('Home')).toHaveAttribute('aria-checked', 'true');
    await expect(menu).toBeVisible();
    await expect.poll(() => autofolderChoices(worker, structure.spaces))
      .toEqual({ newSpaces: false, spaces: { Home: true, Work: false } });

    await item('\\[New space\\]').click();
    await expect(item('\\[New space\\]')).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => autofolderChoices(worker, structure.spaces))
      .toEqual({ newSpaces: true, spaces: { Home: true, Work: false } });
    await page.screenshot({ path: test.info().outputPath('settings-autofolders-menu.png') });

    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(trigger).toContainText('On in 1 of 2 spaces');
  }, { closeInitialPage: true });
});
