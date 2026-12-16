import type { Automation, Folder } from './model';

export interface LibrarySection {
  folder?: Folder;
  automations: Automation[];
  /** Whether the section's automations are shown. Searching always expands. */
  expanded: boolean;
}

/** The lowercase words of a query. */
function terms(query: string): string[] {
  return query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether the text contains every term, ignoring case. */
function matches(haystack: string, needles: string[]): boolean {
  const text = haystack.toLocaleLowerCase();
  return needles.every((needle) => text.includes(needle));
}

/**
 * Groups automations into root and folder sections. A non-empty query keeps
 * automations whose title, or folder title, contains every query term, and
 * drops folders with nothing to show.
 */
export function librarySections(automations: Automation[], folders: Folder[], query: string): LibrarySection[] {
  const needles = terms(query);
  const searching = needles.length > 0;
  const folderIds = new Set(folders.map((folder) => folder.id));
  const inFolder = (folderId: string | undefined) => automations.filter((automation) =>
    folderId === undefined ? automation.folderId === undefined || !folderIds.has(automation.folderId) : automation.folderId === folderId);

  const sections: LibrarySection[] = folders.map((folder) => {
    const own = inFolder(folder.id);
    const shown = searching
      ? own.filter((automation) => matches(`${automation.title} ${folder.title}`, needles))
      : own;
    return { folder, automations: shown, expanded: searching || !folder.collapsed };
  });
  const root = inFolder(undefined);
  sections.push({
    automations: searching ? root.filter((automation) => matches(automation.title, needles)) : root,
    expanded: true,
  });
  return searching ? sections.filter((section) => section.automations.length > 0) : sections;
}
