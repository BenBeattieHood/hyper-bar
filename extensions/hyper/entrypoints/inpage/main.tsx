import App from '../sidepanel/App';
import { mountApp } from '../sidepanel/components/AppErrorBoundary';
import { gateInputOnVisibility } from '../lib/visibleInputGate';
import '../sidepanel/style.css';

gateInputOnVisibility();
mountApp(App, 'The Hyper sidebar', { placement: 'sidebar', reloadedMessage: 'Reload this page to use Hyper here.' });
