import HelpView from '../HelpView';
import { helpMetadata } from '../helpLinks';

export const metadata = helpMetadata('start');

export default function HelpHomePage() {
  return <HelpView topic="start" />;
}
