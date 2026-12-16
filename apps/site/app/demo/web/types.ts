import type { DemoPageMedia, DemoPagePlayer, FakeBrowserSnapshot, RemoteFakeBrowser } from 'hyper-sidebar/demo';
import type { DemoWebPage } from './catalogue';

export type BrowserTab = NonNullable<FakeBrowserSnapshot['windows'][number]['tabs']>[number];

/** What every demo site draws from. */
export interface SiteProps {
  /**
   * Offers the page's player to Hyper, as its content script would find the
   * page's audio or video, so Now Playing can show, play and pause it.
   */
  media(player: DemoPagePlayer): Promise<DemoPageMedia>;
  page: DemoWebPage;
  /** The tab showing the page, for its sound. */
  tab: BrowserTab;
  /** The visitor's actions on the fake browser, such as `setAudible` for a play button. */
  user: RemoteFakeBrowser['user'];
}
