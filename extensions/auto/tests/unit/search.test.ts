import { describe, expect, it } from 'vitest';
import type { Automation, Folder } from '../../entrypoints/lib/model';
import { librarySections } from '../../entrypoints/lib/search';

const automation = (id: string, title: string, folderId?: string): Automation =>
  ({ id, title, code: '', createdAt: 0, updatedAt: 0, ...(folderId ? { folderId } : {}) });
const folders: Folder[] = [{ id: 'f1', title: 'Billing', collapsed: true, createdAt: 0 }];
const automations = [
  automation('a1', 'Pay invoice', 'f1'),
  automation('a2', 'Download statement', 'f1'),
  automation('a3', 'Log in'),
  automation('a4', 'Orphan', 'gone'),
];

describe('librarySections', () => {
  it('groups by folder, keeps collapse state, and puts orphans at the root', () => {
    const sections = librarySections(automations, folders, '');
    expect(sections.map((section) => [section.folder?.id, section.expanded, section.automations.map((a) => a.id)])).toEqual([
      ['f1', false, ['a1', 'a2']],
      [undefined, true, ['a3', 'a4']],
    ]);
  });

  it('matches every term case-insensitively, including the folder title, and expands matches', () => {
    expect(librarySections(automations, folders, 'BILLING pay').map((s) => [s.folder?.id, s.expanded, s.automations.map((a) => a.id)]))
      .toEqual([['f1', true, ['a1']]]);
    expect(librarySections(automations, folders, 'log').map((s) => s.automations.map((a) => a.id))).toEqual([['a3']]);
    expect(librarySections(automations, folders, 'nothing')).toEqual([]);
  });
});
