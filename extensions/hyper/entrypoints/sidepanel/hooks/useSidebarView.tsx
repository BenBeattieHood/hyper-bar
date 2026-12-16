import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAtomValue } from 'jotai';
import { createSidebarView, type SidebarActions, type SidebarView } from '../lib/sidebarView';
import { sidebarFieldAtom, type SidebarState } from '../lib/sidebarViewStore';

const SidebarViewContext = createContext<SidebarView | undefined>(undefined);

/**
 * Makes this sidebar's view once and connects it to the model while mounted.
 * Rendering without effects, as a static render does, never connects it.
 */
export function SidebarViewProvider({ children }: { children: ReactNode }) {
  const [view] = useState(createSidebarView);
  useEffect(() => view.connect(), [view]);
  return <SidebarViewContext.Provider value={view}>{children}</SidebarViewContext.Provider>;
}

function useSidebarView(): SidebarView {
  const view = useContext(SidebarViewContext);
  if (!view) throw new Error('A sidebar component rendered outside its SidebarViewProvider.');
  return view;
}

/** The sidebar's actions. They never change identity, so they are safe in any dependency list. */
export function useSidebarActions(): SidebarActions {
  return useSidebarView().actions;
}

/** One field of the sidebar's state; the caller renders again only when that field changes. */
export function useSidebarState<Field extends keyof SidebarState>(field: Field): SidebarState[Field] {
  return useAtomValue(sidebarFieldAtom(field), { store: useSidebarView().store });
}
