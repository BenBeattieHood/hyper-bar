import { NARROW_IN_PAGE_WIDTH, type FavouriteGroupPlacement } from '../lib/favouriteGroupPlacement';
import { isInPageSidebar } from '../lib/sidebarPlacement';
import { useSidebarWidth } from './useSidebarRoot';

/** Where grouped tile lists open, and whether only a click opens them, as the in-page sidebar's width allows. */
export function useFavouriteGroupPlacement(): { clickOnly: boolean; placement: FavouriteGroupPlacement } {
  const inPage = isInPageSidebar();
  const narrow = useSidebarWidth() < NARROW_IN_PAGE_WIDTH;
  return { clickOnly: inPage && narrow, placement: inPage ? 'tile' : 'bar' };
}
