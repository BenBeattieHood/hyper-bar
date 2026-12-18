import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';

// These tests serve the site's static export, so run `pnpm run build:site` first.
const siteOut = resolve(import.meta.dirname, '../../../../../apps/site/out');
// Localhost is a secure context, as the published https site is, which the demo needs.
const origin = 'http://localhost:4789';
const contentTypes: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** Fails the spec file at once if the site has not been built. */
export function needsBuiltSite(): void {
  test.beforeAll(() => {
    if (!existsSync(join(siteOut, 'index.html'))) throw new Error('Build the site with `pnpm run build:site` first');
  });
}

/**
 * Opens the site's home page from its static export, as a static host serves
 * it, and waits for the demo's sidebar and new tab, which a phone does not
 * show. Unless `tour` is set, the visitor has had the demo's tour, so it
 * does not start on its own.
 */
export async function openDemo(page: Page, viewport = { width: 1400, height: 900 }, { tour = false } = {}): Promise<FrameLocator> {
  await page.context().route(`${origin}/**`, async (route) => {
    let path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path.endsWith('/')) path += 'index.html';
    else if (!extname(path)) path += '/index.html';
    const body = await readFile(join(siteOut, path)).catch(() => undefined);
    await route.fulfill(body ? { body, contentType: contentTypes[extname(path)] } : { status: 404 });
  });
  if (!tour) await page.addInitScript(() => window.localStorage.setItem('hyper-demo-tour-seen', '1'));
  await page.setViewportSize(viewport);
  await page.goto(`${origin}/`);
  const demo = page.frameLocator('iframe.hyper-production-demo');
  await expect(demo.locator('.app-shell')).toBeVisible({ timeout: 20_000 });
  await expect(demo.frameLocator('iframe.web-newtab').locator('.newtab-shell')).toBeAttached();
  return demo;
}
