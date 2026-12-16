import { FaviconServiceContext } from '@hyper/ui';
import App from '../entrypoints/newtab/App';
import { AppErrorBoundary } from '../entrypoints/sidepanel/components/AppErrorBoundary';

/**
 * Hyper's real new tab page. Render it only once `connectDemoNewTab` has installed a browser.
 * The fake browser has no favicon service, so icons draw their initials.
 */
export function HyperNewTab() {
  return (
    <FaviconServiceContext value={false}>
      <AppErrorBoundary label="The Hyper new tab">
        <App />
      </AppErrorBoundary>
    </FaviconServiceContext>
  );
}
