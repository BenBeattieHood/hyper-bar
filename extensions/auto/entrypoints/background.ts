import { browser } from 'wxt/browser';
import { AutomationController, browserControllerEnvironment } from './lib/automationController';
import { ModelServer } from './lib/modelServer';
import { ModelStore, browserModelStorage } from './lib/modelStore';
import { PlaywrightDriver } from './lib/playwrightDriver';
import { MODEL_PORT_NAME } from './lib/protocol';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
    console.error('Auto could not open its side panel from the toolbar button', error);
  });

  const store = new ModelStore(browserModelStorage);
  const driver = new PlaywrightDriver();
  let server: ModelServer | undefined;
  const controller = new AutomationController(
    store,
    driver,
    browserControllerEnvironment((windowId) => server?.hasSidebar(windowId) ?? false),
  );
  server = new ModelServer(store, controller, browser.runtime.getURL('/sidepanel.html'));

  browser.runtime.onConnect.addListener((port) => {
    if (port.name === MODEL_PORT_NAME) {
      server.accept(port);
    } else {
      port.disconnect();
    }
  });

  browser.tabs.onActivated.addListener(({ windowId }) => controller.tabChanged(windowId));
  browser.tabs.onUpdated.addListener((_tabId, change, tab) => {
    if (tab.active && (change.url !== undefined || change.title !== undefined || change.status === 'complete')) {
      controller.tabChanged(tab.windowId);
    }
  });
});
