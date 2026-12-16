import { describe, expect, it } from 'vitest';
import { browserCallError, unwrapTestBody, wrapTestBody } from '../../entrypoints/lib/testSource';

describe('test bodies', () => {
  it('round-trips a body through the test file the player runs', () => {
    const body = `await page.getByRole('button').click();\n\nawait expect(page.locator('#count')).toHaveText('1');`;
    const file = wrapTestBody(body);
    expect(file).toContain(`test('test', async ({ page, context }) => {\n  await page.getByRole('button').click();\n\n  await expect`);
    expect(unwrapTestBody(file)).toEqual({ body, firstLine: 4 });
  });

  it('round-trips an empty body', () => {
    expect(unwrapTestBody(wrapTestBody(''))).toEqual({ body: '', firstLine: 4 });
  });

  it('takes the body out of a file the recorder generated', () => {
    const recorded = `import { test, expect } from '@playwright/test';\n\ntest('test', async ({ page }) => {\n  await page.goto('https://example.com/');\n  await page.getByText('More').click();\n});`;
    expect(unwrapTestBody(recorded)?.body).toBe(`await page.goto('https://example.com/');\nawait page.getByText('More').click();`);
  });

  it('leaves code that is not a test file alone', () => {
    expect(unwrapTestBody(`await page.getByText('More').click();`)).toBeUndefined();
  });

  it('reports browser calls, which a run cannot make', () => {
    expect(browserCallError(`await page.getByText('browser.close').click();\n// browser.close()\nconst page1 = await browser.newPage();`))
      .toBe('Runs cannot use browser.newPage(); use context.newPage() to open another page (3:20)');
    expect(browserCallError(`const page1 = await context.newPage();\nawait page.browser.close();`)).toBeUndefined();
  });
});
