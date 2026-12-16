import type { Endpoint } from '@hyper/fake-browser';
import { startDemoBrowser } from 'hyper-sidebar/demo/background';
import { demoWebPageInfo } from './web/catalogue';

// Hyper's background runs here, as it would in the extension's service worker.
void startDemoBrowser(self as unknown as Endpoint, {
  extensionBaseUrl: new URL('/hyper/', self.location.href).href,
  page: demoWebPageInfo,
});
