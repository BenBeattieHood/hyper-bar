import { expect, type Worker } from '@playwright/test';
import type { ExtensionGlobal } from './extensionGlobal';

/**
 * Calls one extension API method in the service worker, such as
 * `callChrome(worker, 'tabs.update', tabId, { active: true })`, and returns its result.
 */
export function callChrome<Result = unknown>(
  worker: Worker,
  method: string,
  ...args: unknown[]
): Promise<Result> {
  return worker.evaluate(async ({ args: callArgs, method: path }) => {
    type Api = { [member: string]: Api } & ((...values: unknown[]) => Promise<unknown>);
    const names = path.split('.');
    const name = names.pop()!;
    const api = names.reduce<Api | undefined>(
      (scope, member) => scope?.[member],
      (globalThis as unknown as { chrome: Api }).chrome,
    );
    if (typeof api?.[name] !== 'function') throw new Error(`chrome.${path} is not available`);
    return api[name](...callArgs);
  }, { args, method }) as Promise<Result>;
}

export interface BookmarkNode {
  children?: BookmarkNode[];
  id: string;
  index?: number;
  parentId?: string;
  title: string;
  url?: string;
}

/** A bookmark title without Hyper's trailing metadata. */
export const visibleTitle = (title: string) => title.replace(/\s+\{.*$/, '');

export const bookmarkParentId = async (worker: Worker, id: string) =>
  (await callChrome<BookmarkNode[]>(worker, 'bookmarks.get', id))[0]?.parentId;

export const bookmarkTitle = async (worker: Worker, id: string) =>
  (await callChrome<BookmarkNode[]>(worker, 'bookmarks.get', id))[0]?.title;

/** The first space under the bar's `hyper/spaces`, once the extension has created it. */
export async function firstSpaceId(worker: Worker): Promise<string> {
  let spaceId: string | undefined;
  await expect.poll(async () => {
    const [root] = await callChrome<BookmarkNode[]>(worker, 'bookmarks.getTree');
    const hyper = root?.children?.[0]?.children?.find((node) => node.title === 'hyper');
    spaceId = hyper?.children?.find((node) => node.title === 'spaces')?.children?.[0]?.id;
    return spaceId;
  }).toBeDefined();
  return spaceId as string;
}

/** The nodes and all their descendants, depth-first in tree order. */
export const bookmarkDescendants = (nodes: BookmarkNode[]): BookmarkNode[] =>
  nodes.flatMap((node) => [node, ...bookmarkDescendants(node.children ?? [])]);

/** Every bookmark node, depth-first in tree order, from one `getTree` call. */
export const allBookmarks = async (worker: Worker) =>
  bookmarkDescendants(await callChrome<BookmarkNode[]>(worker, 'bookmarks.getTree'));

export const bookmarkChildren = (worker: Worker, parentId: string) =>
  callChrome<BookmarkNode[]>(worker, 'bookmarks.getChildren', parentId);

export interface BookmarkSeed {
  children?: BookmarkSeed[];
  /** Names the created node's ID in the returned record. */
  key?: string;
  title?: string;
  url?: string;
}

/**
 * Creates the seeds depth first under `parentId`, else Chrome's bookmark bar, in
 * one evaluation, and returns the IDs of the keyed nodes.
 */
export async function seedBookmarks<Key extends string = never>(
  worker: Worker,
  seeds: BookmarkSeed[],
  parentId?: string,
): Promise<Record<Key, string>> {
  return worker.evaluate(async ({ parentId: rootId, roots }) => {
    type Seed = typeof roots[number];
    const { bookmarks } = (globalThis as unknown as ExtensionGlobal).chrome;
    const parent = rootId ?? (await bookmarks.getTree())[0]?.children?.[0]?.id;
    if (!parent) throw new Error('Chrome bookmark bar was not created');
    const ids: Record<string, string> = {};
    const create = async (seed: Seed, parentId: string) => {
      const node = await bookmarks.create({
        parentId,
        title: seed.title ?? '',
        ...(seed.url === undefined ? {} : { url: seed.url }),
      });
      if (seed.key) ids[seed.key] = node.id;
      for (const child of seed.children ?? []) await create(child, node.id);
    };
    for (const seed of roots) await create(seed, parent);
    return ids;
  }, { parentId, roots: seeds }) as Record<Key, string>;
}

/** The folders Hyper repairs on startup, with its first space and that space's two roots. */
export interface HyperStructureIds {
  favourites: string;
  globalBookmarks: string;
  hyper: string;
  space: string;
  spaceBookmarks: string;
  spaces: string;
  spaceTabs: string;
}

/**
 * Waits for the bookmark structure Hyper repairs on startup. A fixture builds on
 * it, since one seeded alongside that repair merges with it into two spaces.
 */
export async function repairedHyperStructure(worker: Worker): Promise<HyperStructureIds> {
  const folder = (parent: BookmarkNode | undefined, title: string) =>
    parent?.children?.find((node) => !node.url && visibleTitle(node.title) === title);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const bar = (await callChrome<BookmarkNode[]>(worker, 'bookmarks.getTree'))[0]?.children?.[0];
    const hyper = folder(bar, 'hyper');
    const spaces = folder(hyper, 'spaces');
    const space = spaces?.children?.find((node) => !node.url);
    const ids = {
      favourites: folder(hyper, 'favourites')?.id,
      globalBookmarks: folder(hyper, 'bookmarks')?.id,
      hyper: hyper?.id,
      space: space?.id,
      spaceBookmarks: folder(space, 'bookmarks')?.id,
      spaces: spaces?.id,
      spaceTabs: folder(space, 'tabs')?.id,
    };
    if (Object.values(ids).every((id) => id !== undefined)) return ids as HyperStructureIds;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Hyper did not repair its bookmark structure');
}

/**
 * Names Hyper's first space `space` and seeds each folder of its structure,
 * returning the structure's IDs and those of any keyed seeds.
 */
export async function seedHyperSpace<Key extends string = never>(
  worker: Worker,
  {
    bookmarks = [],
    favourites = [],
    globalBookmarks = [],
    space = 'Space',
    tabs = [],
  }: {
    bookmarks?: BookmarkSeed[];
    favourites?: BookmarkSeed[];
    globalBookmarks?: BookmarkSeed[];
    space?: string;
    tabs?: BookmarkSeed[];
  } = {},
): Promise<Record<Key | keyof HyperStructureIds, string>> {
  const structure = await repairedHyperStructure(worker);
  const [current] = await callChrome<BookmarkNode[]>(worker, 'bookmarks.get', structure.space);
  await callChrome(worker, 'bookmarks.update', structure.space, {
    title: `${space}${current?.title.slice(visibleTitle(current.title).length) ?? ''}`,
  });
  let ids: Record<string, string> = { ...structure };
  for (const [seeds, parentId] of [
    [favourites, structure.favourites],
    [globalBookmarks, structure.globalBookmarks],
    [tabs, structure.spaceTabs],
    [bookmarks, structure.spaceBookmarks],
  ] as const) {
    if (seeds.length > 0) ids = { ...ids, ...await seedBookmarks<string>(worker, seeds, parentId) };
  }
  return ids as Record<Key | keyof HyperStructureIds, string>;
}
