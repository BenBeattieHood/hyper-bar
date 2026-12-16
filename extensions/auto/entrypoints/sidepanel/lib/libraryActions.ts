import type { MouseEvent } from 'react';
import type { LibraryActions } from '../components/Library';
import type { ModelApi } from '../hooks/useModel';

/**
 * The library's actions as intents from the sidebar in `windowId`. `onOpen` runs as an automation opens, with the
 * click that opened it, and `report` shows why an intent failed.
 */
export function libraryActions(
  submit: ModelApi['submit'],
  windowId: number,
  onOpen: (event: MouseEvent<HTMLElement>) => void,
  report: (reason: unknown) => void,
): LibraryActions {
  return {
    open(automation, event) {
      onOpen(event);
      submit({ kind: 'draft.open', windowId, automationId: automation.id }).catch(report);
    },
    run: (automation) => submit({ kind: 'automation.run', windowId, automationId: automation.id }).catch(report),
    dismissRun: (automation) => submit({ kind: 'run.dismiss', automationId: automation.id }).catch(report),
    provideInput: (automation, requestId, text) => submit({ kind: 'run.provideInput', automationId: automation.id, requestId, text }).catch(report),
    stop: (automation) => submit({ kind: 'run.stop', automationId: automation.id }).catch(report),
    continueRun: (automation) => submit({ kind: 'run.continue', automationId: automation.id }).catch(report),
    remove: (automation) => submit({ kind: 'automation.delete', automationId: automation.id }).catch(report),
    move: (automationId, folderId) => submit({ kind: 'automation.move', automationId, folderId }).catch(report),
    toggleFolder: (folder) => submit({ kind: 'folder.toggle', folderId: folder.id }).catch(report),
    renameFolder: (folder, title) => submit({ kind: 'folder.rename', folderId: folder.id, title }).catch(report),
    removeFolder: (folder) => submit({ kind: 'folder.delete', folderId: folder.id }).catch(report),
  };
}
