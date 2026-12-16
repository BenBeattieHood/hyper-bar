import HomePage from './HomePage';
import { SITE_THEME_SCRIPT } from './siteTheme';

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SITE_THEME_SCRIPT }} />
      <HomePage />
    </>
  );
}
