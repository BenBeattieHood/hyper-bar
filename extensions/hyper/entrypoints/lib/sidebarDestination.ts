import { browser } from './browser';
import type { HyperSettingKey } from './hyperSettings';

export type SidebarDestination = 'tabs' | 'search' | 'settings';

const destinationMessageTypes: Record<SidebarDestination, string> = {
  search: 'hyper:show-search',
  settings: 'hyper:show-settings',
  tabs: 'hyper:show-tabs',
};

/**
 * Asks the browser sidebar of a window to show a destination, retrying while it
 * loads. Only that window's own sidebar answers. Settings may name the row to show.
 */
export async function showSidebarDestination(
  windowId: number,
  destination: SidebarDestination,
  setting?: HyperSettingKey,
): Promise<void> {
  const message = {
    type: destinationMessageTypes[destination],
    windowId,
    ...(setting ? { setting } : {}),
  };
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await browser.runtime.sendMessage(message)
      .catch(() => undefined) as {
        destination?: string;
        type?: string;
        windowId?: number;
      } | undefined;
    if (
      response?.type === 'hyper:destination-shown' &&
      response.destination === destination &&
      response.windowId === windowId
    ) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The Hyper sidebar did not become ready.');
}
