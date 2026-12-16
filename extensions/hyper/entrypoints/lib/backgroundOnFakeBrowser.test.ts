import { createFakeBrowserHost } from '@hyper/fake-browser';
import { expect, it, vi } from 'vitest';
import { createHyperModelClient } from './modelClient';
import type { HyperSidebarProjection } from './modelPort';

it('runs the real background over the fake browser and serves a sidebar', async () => {
  const host = createFakeBrowserHost({
    bookmarks: { bar: [{ title: 'Docs', url: 'https://docs.test/' }] },
    manifest: {
      manifest_version: 3,
      name: 'Hyper',
      permissions: ['bookmarks', 'history', 'search', 'sessions', 'sidePanel', 'storage', 'tabGroups', 'tabs', 'webNavigation'],
      version: '0.0.0',
    },
    navigationDelays: { commitMs: 1, loadMs: 1 },
    windows: [{ tabs: [{ active: true, url: 'https://a.test/' }, { url: 'https://b.test/' }] }],
  });
  // The background has no way to stop, so the fake stays installed until this file's isolated run ends.
  host.install(globalThis, { kind: 'background' });
  const { default: background } = await import('../background');
  background.main();
  host.fireInstalled();

  const sidebar = host.context({ kind: 'page', url: '/sidepanel.html', windowId: 1 });
  let projection: HyperSidebarProjection | undefined;
  const client = createHyperModelClient<HyperSidebarProjection>({
    connect: (name) => sidebar.api.runtime.connect({ name }),
    onProjection: (payload) => {
      projection = payload;
    },
    role: 'sidebar',
    windowId: 1,
  });
  const tab = (url: string) => projection?.tabs.find((candidate) => candidate.url === url);
  await vi.waitFor(() => expect(tab('https://b.test/')).toBeDefined(), { timeout: 5_000 });

  const outcome = await client.submitIntent('activateTab', { tabId: tab('https://b.test/')!.id });
  expect(outcome.status).toBe('accepted');
  await vi.waitFor(() => expect(tab('https://b.test/')?.active).toBe(true), { timeout: 5_000 });
  expect(host.snapshot().windows[0]!.tabs!.find((candidate) => candidate.active)?.url).toBe('https://b.test/');

  client.dispose();
  sidebar.dispose();
  await host.settled();
});
