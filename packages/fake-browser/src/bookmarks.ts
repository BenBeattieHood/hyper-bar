import { clone, type Core, type Domain } from './core';
import type { BookmarkSeed, BookmarkTreeNode } from './types';

interface StoredNode {
  children?: string[];
  dateAdded: number;
  dateGroupModified?: number;
  folderType?: BookmarkTreeNode['folderType'];
  id: string;
  parentId?: string;
  title: string;
  url?: string;
}

const ROOT_ID = '0';
const BAR_ID = '1';
const OTHER_ID = '2';
const MOBILE_ID = '3';

/** Checks a bookmark URL the way Chrome does, rejecting what does not parse. */
function validUrl(url: string): string {
  try {
    return new URL(url).href;
  } catch {
    throw new Error('Invalid URL.');
  }
}

/**
 * `bookmarks`, as Chromium answers it: a root `0` holding the bookmarks bar `1`,
 * other bookmarks `2` and mobile bookmarks `3`, which cannot be changed; an
 * index past the end is refused; a move within one folder counts its index from
 * before the node is taken out; and only an empty folder can be removed without
 * `removeTree`.
 */
export function createBookmarks(core: Core) {
  const nodes = new Map<string, StoredNode>();
  let lastId = Number(MOBILE_ID);
  const titles = core.options.bookmarkFolderTitles ??
    { bar: 'Bookmarks bar', mobile: 'Mobile bookmarks', other: 'Other bookmarks' };
  const created = core.now();

  nodes.set(ROOT_ID, { children: [BAR_ID, OTHER_ID, MOBILE_ID], dateAdded: created, id: ROOT_ID, title: '' });
  for (const [id, title, folderType] of [
    [BAR_ID, titles.bar, 'bookmarks-bar'],
    [OTHER_ID, titles.other, 'other'],
    [MOBILE_ID, titles.mobile, 'mobile'],
  ] as const) {
    nodes.set(id, { children: [], dateAdded: created, folderType, id, parentId: ROOT_ID, title });
  }

  const stored = (id: unknown): StoredNode => {
    const node = typeof id === 'string' ? nodes.get(id) : undefined;
    if (!node) throw new Error("Can't find bookmark for id.");
    return node;
  };
  const folder = (id: string) => {
    const node = stored(id);
    if (!node.children) throw new Error("Can't find parent bookmark for id.");
    return node as StoredNode & { children: string[] };
  };
  const modifiable = (node: StoredNode) => {
    if (node.id === ROOT_ID || node.parentId === ROOT_ID) throw new Error("Can't modify the root bookmark folders.");
    return node;
  };
  const siblings = (node: StoredNode) => node.parentId ? folder(node.parentId).children : [];
  const view = (node: StoredNode): BookmarkTreeNode => ({
    dateAdded: node.dateAdded,
    ...(node.children ? { dateGroupModified: node.dateGroupModified ?? node.dateAdded } : {}),
    ...(node.folderType ? { folderType: node.folderType } : {}),
    id: node.id,
    ...(node.parentId ? { index: siblings(node).indexOf(node.id), parentId: node.parentId } : {}),
    syncing: false,
    title: node.title,
    ...(node.url === undefined ? {} : { url: node.url }),
  });
  const subTree = (node: StoredNode): BookmarkTreeNode => ({
    ...view(node),
    ...(node.children ? { children: node.children.map((id) => subTree(stored(id))) } : {}),
  });
  const checkedIndex = (children: readonly string[], index: unknown) => {
    if (index === undefined || index === null) return children.length;
    if (typeof index !== 'number' || index < 0 || index > children.length) throw new Error('Index out of bounds.');
    return index;
  };
  const touch = (parent: StoredNode) => {
    parent.dateGroupModified = core.now();
  };
  const insert = (parentId: string, index: unknown, details: { dateAdded?: number; title?: string; url?: string }) => {
    const parent = folder(parentId);
    if (parent.id === ROOT_ID) throw new Error("Can't modify the root bookmark folders.");
    const at = checkedIndex(parent.children, index);
    const id = String(lastId += 1);
    const node: StoredNode = {
      dateAdded: details.dateAdded ?? core.now(),
      id,
      parentId: parent.id,
      title: details.title ?? '',
      ...(details.url === undefined ? { children: [] } : { url: validUrl(details.url) }),
    };
    nodes.set(id, node);
    parent.children.splice(at, 0, id);
    touch(parent);
    return node;
  };
  const seed = (parentId: string, seeds: readonly BookmarkSeed[] = []) => {
    for (const spec of seeds) {
      const node = insert(parentId, undefined, spec);
      if (!spec.url) seed(node.id, spec.children);
    }
  };
  seed(BAR_ID, core.options.bookmarks?.bar);
  seed(OTHER_ID, core.options.bookmarks?.other);
  seed(MOBILE_ID, core.options.bookmarks?.mobile);

  const forget = (node: StoredNode) => {
    for (const child of node.children ?? []) forget(stored(child));
    nodes.delete(node.id);
  };
  const remove = (id: string, recursive: boolean) => {
    const node = modifiable(stored(id));
    if (!recursive && node.children?.length) throw new Error("Can't remove non-empty folder (use recursive to force).");
    const removed = subTree(node);
    const parent = folder(node.parentId!);
    const index = parent.children.indexOf(id);
    parent.children.splice(index, 1);
    touch(parent);
    forget(node);
    core.emit('bookmarks.onRemoved', id, { index, node: removed, parentId: parent.id });
  };
  const matchesWords = (node: StoredNode, words: string[]) => words.every((word) =>
    node.title.toLocaleLowerCase().includes(word) || (node.url ?? '').toLocaleLowerCase().includes(word));

  const domain: Domain = {
    events: [
      'bookmarks.onChanged',
      'bookmarks.onChildrenReordered',
      'bookmarks.onCreated',
      'bookmarks.onImportBegan',
      'bookmarks.onImportEnded',
      'bookmarks.onMoved',
      'bookmarks.onRemoved',
    ],
    methods: {
      'bookmarks.create': (_caller, details: { index?: number; parentId?: string; title?: string; url?: string } = {}) => {
        const node = insert(details.parentId ?? OTHER_ID, details.index, details);
        const created = view(node);
        core.emit('bookmarks.onCreated', node.id, created);
        return created;
      },
      'bookmarks.get': (_caller, ids: string | string[]) =>
        (Array.isArray(ids) ? ids : [ids]).map((id) => view(stored(id))),
      'bookmarks.getChildren': (_caller, id: string) => folder(id).children.map((child) => view(stored(child))),
      'bookmarks.getRecent': (_caller, count: number) => [...nodes.values()]
        .filter((node) => node.url !== undefined)
        .sort((a, b) => b.dateAdded - a.dateAdded || Number(b.id) - Number(a.id))
        .slice(0, count)
        .map(view),
      'bookmarks.getSubTree': (_caller, id: string) => [subTree(stored(id))],
      'bookmarks.getTree': () => [subTree(stored(ROOT_ID))],
      'bookmarks.move': (_caller, id: string, destination: { index?: number; parentId?: string } = {}) => {
        const node = modifiable(stored(id));
        const oldParent = folder(node.parentId!);
        const target = folder(destination.parentId ?? oldParent.id);
        if (target.id === ROOT_ID) throw new Error("Can't modify the root bookmark folders.");
        for (let ancestor: StoredNode | undefined = target; ancestor;) {
          if (ancestor.id === id) throw new Error("Can't move a folder into itself or its descendant.");
          ancestor = ancestor.parentId ? stored(ancestor.parentId) : undefined;
        }
        const requested = checkedIndex(target.children, destination.index);
        const oldIndex = oldParent.children.indexOf(id);
        const sameParent = oldParent.id === target.id;
        oldParent.children.splice(oldIndex, 1);
        const index = sameParent && requested > oldIndex ? requested - 1 : requested;
        target.children.splice(index, 0, id);
        node.parentId = target.id;
        touch(oldParent);
        touch(target);
        if (!sameParent || index !== oldIndex) {
          core.emit('bookmarks.onMoved', id, { index, oldIndex, oldParentId: oldParent.id, parentId: target.id });
        }
        return view(node);
      },
      'bookmarks.remove': (_caller, id: string) => remove(id, false),
      'bookmarks.removeTree': (_caller, id: string) => remove(id, true),
      'bookmarks.search': (_caller, query: string | { query?: string; title?: string; url?: string }) => {
        const words = (typeof query === 'string' ? query : query.query ?? '')
          .toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const exact = typeof query === 'string' ? {} : query;
        const exactUrl = exact.url === undefined ? undefined : validUrl(exact.url);
        return [...nodes.values()]
          .filter((node) => node.parentId !== undefined && node.parentId !== ROOT_ID)
          .filter((node) => matchesWords(node, words))
          .filter((node) => exactUrl === undefined || node.url === exactUrl)
          .filter((node) => exact.title === undefined || node.title === exact.title)
          .map(view);
      },
      'bookmarks.update': (_caller, id: string, changes: { title?: string; url?: string } = {}) => {
        const node = modifiable(stored(id));
        if (changes.url !== undefined && node.url === undefined) throw new Error("Can't set URL of a bookmark folder.");
        const info: { title: string; url?: string } = { title: node.title };
        let changed = false;
        if (changes.title !== undefined && changes.title !== node.title) {
          node.title = changes.title;
          info.title = node.title;
          changed = true;
        }
        if (changes.url !== undefined) {
          const url = validUrl(changes.url);
          if (url !== node.url) {
            node.url = url;
            changed = true;
          }
        }
        if (node.url !== undefined) info.url = node.url;
        if (changed) core.emit('bookmarks.onChanged', id, info);
        return view(node);
      },
    },
  };

  return {
    domain,
    /** The whole tree, for watchers. */
    tree: () => clone(subTree(stored(ROOT_ID))),
  };
}
