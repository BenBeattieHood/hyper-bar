import {
  createFakeBrowserHost,
  FAKE_BROWSER_CONNECT,
  serveFakeBrowserPort,
  type Endpoint,
  type FakeBrowserHost,
  type PageInfo,
} from '@hyper/fake-browser';
import { hyperManifest } from '../entrypoints/lib/manifest';
import { DEMO_WINDOW_ID, demoFolderPages, demoPages, demoProfile, type DemoProfile } from './profile';
import { seedDemoProfile } from './seed';

export interface DemoBrowserOptions {
  /** Where the demo's extension resources resolve, ending in a slash. */
  extensionBaseUrl?: string;
  /** How long pages take to commit and load, so loading states show. */
  navigationDelays?: { commitMs: number; loadMs: number };
  /** What a page the profile does not name shows its tab. */
  page?: (url: string) => PageInfo | undefined;
  profile?: DemoProfile;
}

type DemoPort = Parameters<typeof serveFakeBrowserPort>[1];
const NEW_TAB_URL = 'chrome://newtab/';

/** A fake browser with `profile`'s pages open in one window, before Hyper arranges them into spaces. */
export function createDemoBrowserHost(options: DemoBrowserOptions = {}): FakeBrowserHost {
  const profile = options.profile ?? demoProfile;
  const tabs = profile.spaces.flatMap((space) => demoFolderPages(space.tabs).map(({ url }) => ({ url })));
  const profilePage = demoPages(profile);
  return createFakeBrowserHost({
    extensionBaseUrl: options.extensionBaseUrl,
    history: profile.history,
    manifest: { manifest_version: 3, ...hyperManifest({ browser: 'chrome', command: 'build', version: '0.1.0' }) },
    navigationDelays: options.navigationDelays ?? { commitMs: 60, loadMs: 420 },
    page: (url) => profilePage(url) ?? options.page?.(url),
    searchUrl: (text) => `https://www.google.com/search?q=${encodeURIComponent(text)}`,
    windows: [{ tabs: tabs.map((tab, index) => ({ ...tab, active: index === 0 })) }],
  });
}

/**
 * Runs Hyper's real background in this realm, a worker, over a demo browser seeded
 * with `profile`, and serves it at `scope`. Pages connect with `connectDemoBrowser`;
 * any that ask before it is seeded wait.
 */
export async function startDemoBrowser(
  scope: Endpoint,
  options: DemoBrowserOptions = {},
): Promise<FakeBrowserHost> {
  let host: FakeBrowserHost | undefined;
  const waiting: DemoPort[] = [];
  scope.addEventListener('message', (event) => {
    const data = event.data as { port?: DemoPort; type?: string } | null;
    if (data?.type !== FAKE_BROWSER_CONNECT || !data.port) return;
    if (host) serveFakeBrowserPort(host, data.port);
    else waiting.push(data.port);
  });
  scope.start?.();

  const seeding = createDemoBrowserHost(options);
  seeding.install(globalThis, { kind: 'background' });
  const { default: background } = await import('../entrypoints/background');
  background.main();
  seeding.fireInstalled();
  await seedDemoProfile(seeding, options.profile ?? demoProfile, DEMO_WINDOW_ID);
  // The visitor starts on a New Tab page, which Hyper files with the first space's tabs.
  const newTab = seeding.user.openTab(DEMO_WINDOW_ID, NEW_TAB_URL);
  seeding.user.activateTab(newTab.id);
  await seeding.settled();

  host = seeding;
  for (const port of waiting.splice(0)) serveFakeBrowserPort(host, port);
  return host;
}
