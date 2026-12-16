import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

interface SidebarRootValue {
  element: HTMLElement | null;
  width: number;
}

const SidebarRootContext = createContext<SidebarRootValue | undefined>(undefined);

/**
 * The element the whole sidebar renders in. It is the `hyper-sidebar` query
 * container the stylesheets size against, so the sidebar lays out by its own
 * width rather than the viewport's and can be embedded in a wider page.
 */
export function SidebarRoot({ children }: { children: ReactNode }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  // The sidebar fills its page when it owns one, so the viewport is the best guess before the first measure.
  const [width, setWidth] = useState(() => window.innerWidth);
  useLayoutEffect(() => {
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [element]);
  const value = useMemo(() => ({ element, width }), [element, width]);
  return (
    <div className="sidebar-root" ref={setElement}>
      <SidebarRootContext.Provider value={value}>{children}</SidebarRootContext.Provider>
    </div>
  );
}

/** The sidebar's width, the one its container queries see; the viewport's outside a `SidebarRoot`. */
export function useSidebarWidth(): number {
  return useContext(SidebarRootContext)?.width ?? window.innerWidth;
}

/** Where the sidebar's floating layers mount, so they size against it; undefined outside a `SidebarRoot`. */
export function useSidebarPortalRoot(): HTMLElement | undefined {
  return useContext(SidebarRootContext)?.element ?? undefined;
}
