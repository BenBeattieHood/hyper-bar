import { FaviconServiceContext, FaviconSourceContext } from '@hyper/ui';
import App from '../entrypoints/sidepanel/App';
import { AppErrorBoundary } from '../entrypoints/sidepanel/components/AppErrorBoundary';
import { demoFaviconSource } from './favicon';

/**
 * Hyper's real sidebar. Render it only once `connectDemoBrowser` has installed a browser.
 * The fake browser has no favicon service, so icons use each mocked site's root favicon.
 */
export function HyperSidebar() {
  return (
    <FaviconSourceContext value={demoFaviconSource}>
      <FaviconServiceContext value={false}>
        <AppErrorBoundary label="The Hyper sidebar">
          <App />
        </AppErrorBoundary>
      </FaviconServiceContext>
    </FaviconSourceContext>
  );
}
