import { browser } from '../../lib/browser';

/** The sidebar also runs framed inside webpages, from `inpage.html`. */
export const isInPageSidebar = () => location.pathname.endsWith('/inpage.html');

/** A help page frames pieces of the sidebar too; the site's copy has another path, so this reads the pieces it was given. */
export const isHelpEmbed = () => document.documentElement.dataset.helpPieces !== undefined;

/** A sidebar framed in a page rather than the browser's side panel, which the toolbar's messages are not for. */
export const isFramedSidebar = () => isInPageSidebar() || isHelpEmbed();

export type SidebarSide = 'left' | 'right';

export async function detectSidebarSide(): Promise<SidebarSide> {
  if (isFramedSidebar()) return 'left';
  if (typeof browser.sidePanel?.getLayout === 'function') {
    try {
      const { side } = await browser.sidePanel.getLayout();
      if (side === 'left' || side === 'right') return side;
    } catch {}
  }

  const sidebarViewportX = (window as Window & { mozInnerScreenX?: number })
    .mozInnerScreenX;
  if (typeof sidebarViewportX === 'number') {
    try {
      const owningWindow = await browser.windows.getCurrent();
      if (
        typeof owningWindow.left === 'number' &&
        typeof owningWindow.width === 'number'
      ) {
        const sidebarCenter = sidebarViewportX + window.innerWidth / 2;
        const browserCenter = owningWindow.left + owningWindow.width / 2;
        return sidebarCenter < browserCenter ? 'left' : 'right';
      }
    } catch {}
  }

  return 'right';
}

/**
 * Scrolls `element` into view within its own scroller only. Without
 * `container: 'nearest'`, a framed sidebar, such as a help page's or the
 * in-page one, would also scroll the page around its frame.
 */
export function scrollIntoOwnView(element: Element, options: ScrollIntoViewOptions = {}): void {
  element.scrollIntoView({ ...options, container: 'nearest' } as ScrollIntoViewOptions);
}
