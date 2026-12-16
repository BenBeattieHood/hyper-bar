import { describe, expect, it, vi } from 'vitest';
import type { Automation, Draft } from '../../entrypoints/lib/model';
import { ModelStore } from '../../entrypoints/lib/modelStore';

vi.mock('wxt/browser', () => ({ browser: {} }));

describe('ModelStore', () => {
  it('names the read function of input files saved before the user could name it', async () => {
    const legacy = { name: 'Orders', fileName: 'orders.csv', columns: [{ header: 'Name', key: 'name' }] };
    const named = { functionName: 'loadItems', fileName: 'items.csv', columns: [{ header: 'Item', key: 'item' }] };
    const automation = { id: 'a1', title: 'Orders', code: '', inputFiles: [legacy, named], createdAt: 0, updatedAt: 0 };
    const draft = { title: '', mode: 'code', code: '', diagnostics: [], inputFiles: [legacy], windowId: 1 };
    const store = new ModelStore({
      loadLibrary: async () => ({ automations: [automation as unknown as Automation], folders: [] }),
      saveLibrary: async () => undefined,
      loadDraft: async () => draft as unknown as Draft,
      saveDraft: async () => undefined,
    });
    await store.ready;
    const migrated = { functionName: 'readOrdersInputFile', fileName: 'orders.csv', columns: legacy.columns };
    expect(store.state.automations[0]?.inputFiles).toEqual([migrated, named]);
    expect(store.state.draft?.inputFiles).toEqual([migrated]);
  });
});
