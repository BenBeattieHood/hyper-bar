import { expect, test } from './extension';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test('uses hyper colours in the list and the edit view', async ({ sidebar }) => {
      const canvas = colorScheme === 'light' ? 'rgb(232, 236, 238)' : 'rgb(24, 33, 37)';
      const surfaceStrong = colorScheme === 'light' ? 'rgb(248, 250, 249)' : 'rgb(36, 44, 47)';
      await expect(sidebar.locator('body')).toHaveCSS('background-image', /linear-gradient/);
      await expect(sidebar.getByText('No automations yet')).toBeVisible();
      await sidebar.screenshot({ path: test.info().outputPath(`list-${colorScheme}.png`) });

      await sidebar.getByRole('button', { name: 'New automation' }).click();
      await expect(sidebar.locator('.reveal')).toHaveCSS('background-color', surfaceStrong);
      await expect(sidebar.locator('.monaco-editor .monaco-editor-background').first()).toHaveCSS('background-color', canvas);
      await sidebar.waitForTimeout(600);
      await expect(sidebar.locator('.reveal')).toHaveCSS('clip-path', /circle\(/);
      await sidebar.screenshot({ path: test.info().outputPath(`edit-${colorScheme}.png`) });

      await sidebar.getByRole('button', { name: 'Cancel' }).click();
      await expect(sidebar.getByText('No automations yet')).toBeVisible();
      const shrinking = await sidebar.locator('.reveal').evaluate((element) =>
        element.getAnimations().filter((animation) =>
          (animation as CSSTransition).transitionProperty === 'clip-path'
          && Number(animation.effect?.getTiming().duration) > 0).length,
      );
      expect(shrinking).toBe(0);
      await expect(sidebar.locator('.reveal')).toHaveCSS('opacity', '0');
    });
  });
}
