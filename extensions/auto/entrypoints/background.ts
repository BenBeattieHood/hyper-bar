import { browser } from 'wxt/browser';
import { AutomationController, browserControllerEnvironment } from './lib/automationController';
import { gateConnectListeners } from './lib/connectGate';
import { ModelServer } from './lib/modelServer';
import { ModelStore, browserModelStorage } from './lib/modelStore';
import { PlaywrightDriver, isRecorderWindowMessage } from './lib/playwrightDriver';
import { MODEL_PORT_NAME, RECORDER_PORT_NAME } from './lib/protocol';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
    console.error('Auto could not open its side panel from the toolbar button', error);
  });

  const isRecorderPort = (port: { name: string }) => port.name === RECORDER_PORT_NAME;
  // Must run before Playwright adds its listeners.
  const addConnectListener = gateConnectListeners(browser.runtime.onConnect, isRecorderPort);

  const store = new ModelStore(browserModelStorage);
  const driver = new PlaywrightDriver();
  let server: ModelServer | undefined;
  const controller = new AutomationController(
    store,
    driver,
    browserControllerEnvironment((windowId) => server?.hasSidebar(windowId) ?? false),
  );
  server = new ModelServer(store, controller, browser.runtime.getURL('/sidepanel.html'));

  addConnectListener((port) => {
    if (port.name === MODEL_PORT_NAME) {
      server.accept(port);
    } else if (isRecorderPort(port)) {
      // The recorder posts its state to the sidebar it thinks it runs in. That
      // state belongs to the model, so it goes to the driver instead.
      port.postMessage = (message: unknown) => {
        if (isRecorderWindowMessage(message)) driver.receiveRecorderMessage(message);
      };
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
