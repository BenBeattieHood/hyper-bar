import { useState } from 'react';
import { useSidebarActions, useSidebarState } from './useSidebarView';

/**
 * Autofolders, chosen space by space, with a choice for spaces made from now
 * on. The tab list waits while any change is under way.
 */
export function useAutofoldersSetting({ onNotice }: { onNotice: (message: string) => void }) {
  const { setAutofolders } = useSidebarActions();
  const preferences = useSidebarState('preferences');
  const [pending, setPending] = useState(0);

  /** Turns autofolders on or off for a space, or without one, for new spaces. */
  const set = async (spaceId: string | undefined, enabled: boolean) => {
    setPending((count) => count + 1);
    try {
      if (!await setAutofolders(spaceId, enabled)) throw new Error();
    } catch {
      onNotice('The autofolders setting could not be changed');
    } finally {
      setPending((count) => count - 1);
    }
  };

  return { isPending: pending > 0, newSpaces: preferences.autofolders, set };
}

export type AutofoldersSetting = ReturnType<typeof useAutofoldersSetting>;
