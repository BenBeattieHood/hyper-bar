import { FaviconServiceContext, FaviconSourceContext } from '@hyper/ui';
import App from '../entrypoints/newtab/App';
import { AppErrorBoundary } from '../entrypoints/sidepanel/components/AppErrorBoundary';
import { demoFaviconSource } from './favicon';

/**
 * Hyper's real new tab page. Render it only once `connectDemoNewTab` has installed a browser.
 * The fake browser has no favicon service, so icons use each mocked site's root favicon.
 */
export function HyperNewTab() {
  return (
    <FaviconSourceContext value={demoFaviconSource}>
      <FaviconServiceContext value={false}>
        <AppErrorBoundary label="The Hyper new tab">
          <App />
        </AppErrorBoundary>
      </FaviconServiceContext>
    </FaviconSourceContext>
  );
}
