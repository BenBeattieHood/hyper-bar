import { FaviconServiceContext } from '@hyper/ui';
import App from '../entrypoints/sidepanel/App';
import { AppErrorBoundary } from '../entrypoints/sidepanel/components/AppErrorBoundary';

/**
 * Hyper's real sidebar. Render it only once `connectDemoBrowser` has installed a browser.
 * The fake browser has no favicon service, so icons draw their initials.
 */
export function HyperSidebar() {
  return (
    <FaviconServiceContext value={false}>
      <AppErrorBoundary label="The Hyper sidebar">
        <App />
      </AppErrorBoundary>
    </FaviconServiceContext>
  );
}
