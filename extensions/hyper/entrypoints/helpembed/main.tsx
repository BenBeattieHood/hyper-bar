import App from '../sidepanel/App';
import { mountApp } from '../sidepanel/components/AppErrorBoundary';
import { HELP_PIECES, type HelpPiece } from '../lib/helpTopics';
import '../sidepanel/style.css';
import './pieces.css';

const asked = new URL(location.href).searchParams.get('pieces')?.split(',') ?? [];
document.documentElement.dataset.helpPieces = HELP_PIECES
  .filter((piece: HelpPiece) => asked.includes(piece))
  .join(' ');

mountApp(App, 'The Hyper sidebar', { placement: 'sidebar', reloadedMessage: 'Reload this page to use Hyper here.' });
