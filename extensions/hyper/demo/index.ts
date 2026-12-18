export { connectDemoBrowser, connectDemoHelpEmbed, connectDemoNewTab, openDemoBrowserPort } from './page';
export { connectDemoPageMedia } from './pageMedia';
export { demoFaviconSource } from './favicon';
// What Hyper tells its views once a new tab the visitor opened shows, which closes the sidebar's search.
export { userNewTabShownMessageType } from '../entrypoints/lib/pageShortcut';
export { HELP_SEARCH_REQUEST_EVENT, requestHelpSearch } from '../entrypoints/sidepanel/lib/helpSearchRequest';
export type { DemoPageMedia, DemoPagePlayer } from './pageMedia';
export { DEMO_WINDOW_ID, demoPages, demoProfile, demoProfilePages, isDemoFolder } from './profile';
export type { DemoBookmark, DemoFolder, DemoPage, DemoProfile, DemoSpace } from './profile';
export type { FakeBrowserSnapshot, RemoteFakeBrowser } from '@hyper/fake-browser';
