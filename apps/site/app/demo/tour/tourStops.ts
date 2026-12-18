import {
  AppWindow,
  Archive,
  Binoculars,
  Bookmark,
  Cog,
  Dot,
  FastForward,
  FileSearch,
  FoldVertical,
  History,
  ListTree,
  Music2,
  Shield,
  Sparkles,
  SquareChevronRight,
  createElement,
  type IconNode,
} from 'lucide';
import { DEMO_WINDOW_ID, userNewTabShownMessageType, type RemoteFakeBrowser } from 'hyper-sidebar/demo';
import { chooseFromMenu, pause, toggleSelected, typeInto, waitFor, waitForGone } from './drive';
import { boxAround, regionBox, shownBox } from './spotlight';

const NEW_TAB_URL = 'chrome://newtab/';
const SOURCE_URL = 'https://github.com/BenBeattieHood/hyper-bar';
const NEW_ISSUE_URL = `${SOURCE_URL}/issues/new`;

export interface TourContext {
  /** Puts back what showing the demo changed, as `rememberDemo` does, switching back with `returnTrip` first. */
  putBack: (returnTrip?: () => Promise<void>) => Promise<void>;
  remote: RemoteFakeBrowser;
  /** Aborts when the tour moves on, so a stop's play stops part way. */
  signal: AbortSignal;
}

/** One stop on the tour: what it highlights and says, and what it shows off in the demo. */
export interface TourStop {
  id: string;
  /** Lucide's drawing of what the stop is about, shown before its title. */
  icon: IconNode;
  title: string;
  /** HTML, written by us. */
  description: string;
  /** What the tour highlights. */
  spot: () => DOMRect | undefined;
  /** Where the popover sits beside it: on its left, unless it runs along the sidebar's foot. */
  side?: 'left' | 'top';
  /** Whether the demo, at its size, has this stop to show. */
  shows?: () => boolean;
  /** Sets the demo up before the stop is highlighted. */
  enter?: (context: TourContext) => Promise<void>;
  /** Shows the feature off once the stop is highlighted, stopping when `signal` aborts. */
  play?: (context: TourContext) => Promise<void>;
  /** Puts back what `enter` and `play` changed. */
  leave?: (context: TourContext) => Promise<void>;
}

/** The markup for Lucide's `icon`, which screen readers skip. */
export function iconMarkup(icon: IconNode, className: string): string {
  return createElement(icon, { 'aria-hidden': 'true', class: className }).outerHTML;
}

/** Each of `lines` as its own paragraph. */
const paragraphs = (...lines: string[]) => lines.map((line) => `<p>${line}</p>`).join('');

/** A list of `items`, each led by its icon. */
const iconList = (items: [IconNode, string][]) =>
  `<ul class="tour-icon-list">${items.map(([icon, text]) => `<li>${iconMarkup(icon, 'tour-list-icon')}<span>${text}</span></li>`).join('')}</ul>`;

/** The demo's first element matching `selector`. */
const $ = <Found extends Element = HTMLElement>(selector: string) => document.querySelector<Found>(selector);
/** Every element in the demo matching `selector`. */
const $$ = <Found extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<Found>(selector)];
/** Whether `element` takes up room on screen. */
const isShown = (element: Element | null) => element instanceof HTMLElement && element.offsetWidth > 0 && element.offsetHeight > 0;

/** The key a visitor holds to pick more than one row, on the platform the demo's window shows. */
const pickKey = () => $('.hyper-browser-window')?.dataset.platform === 'mac' ? '⌘' : 'Ctrl';

/** Whether `row` is a folder's, which opens and closes. */
const isFolderRow = (row: HTMLElement) => Boolean(row.closest('.tab-folder-row') || row.closest('[aria-expanded]') || row.querySelector('[aria-expanded]'));

/** The tab and bookmark rows in `section` the visitor would drag, which take the selection. */
const selectableRows = (section: string) => $$(`${section} [data-item-drag]`).filter((row) => isShown(row) && !isFolderRow(row));

/** Unpicks every picked row in `section`. */
function unpickAll(section: string): void {
  for (const row of $$(`${section} [data-item-drag][aria-selected="true"]`)) toggleSelected(row);
}

/** Picks `count` rows in `section`, one after another. */
async function pickSome(section: string, count: number, signal: AbortSignal): Promise<void> {
  const rows = selectableRows(section).filter((row) => row.getAttribute('aria-selected') !== 'true');
  for (const row of rows.slice(0, count)) {
    await pause(450, signal);
    if (signal.aborted) return;
    toggleSelected(row);
  }
}

/** The new tab page's search, inside its frame, as the demo page sees it. */
function newTabSearchBox(): DOMRect | undefined {
  const frame = $$<HTMLIFrameElement>('.browser-page-area .web-viewport:not([hidden]) iframe.web-newtab')[0];
  const page = shownBox($('.browser-page-area'));
  if (!frame || !page) return page;
  const command = frame.contentDocument?.querySelector('.newtab-command');
  if (!command) return page;
  const outer = frame.getBoundingClientRect();
  const inner = command.getBoundingClientRect();
  return boxAround([new DOMRect(outer.left + inner.left, outer.top + inner.top, inner.width, inner.height)]);
}

/** A tab folder's row and the rows of everything in it. */
function folderAndContents(): DOMRect | undefined {
  const rows = $$('.tabs-section .tab-folder-row, .tabs-section .tab-row');
  const start = rows.findIndex((row) => row.classList.contains('tab-folder-row'));
  if (start < 0) return undefined;
  const depthOf = (row: HTMLElement) => Number(row.style.getPropertyValue('--tree-depth') || 0);
  const depth = depthOf(rows[start]!);
  let end = start + 1;
  while (end < rows.length && depthOf(rows[end]!) > depth) end += 1;
  return boxAround(rows.slice(start, end).map(shownBox));
}

/** The space the sidebar shows. */
const activeSpaceId = () => $('.space-pagination-dot.is-active')?.dataset.spaceId;
/** The dot that opens space `spaceId`. */
const spaceDot = (spaceId: string | undefined) => spaceId ? $(`.space-pagination-dot[data-space-id="${spaceId}"]`) : null;

/** The demo window's tabs, as the browser has them. */
const windowTabs = (remote: RemoteFakeBrowser) =>
  remote.snapshot()?.windows.find((window) => window.id === DEMO_WINDOW_ID)?.tabs ?? [];

/**
 * Opens the space behind `dot`, and waits for the space it leaves to give up
 * its blank new tabs, as it does for a visitor who stays a moment. Leaving
 * again sooner would keep them, out of their place.
 */
async function visitSpace(remote: RemoteFakeBrowser, dot: HTMLElement | null): Promise<void> {
  await openSpace(dot);
  await waitFor(() => !windowTabs(remote).some((tab) => tab.url === NEW_TAB_URL), 2000);
}

/**
 * Remembers the demo's tabs, and returns what puts back two things the tour's
 * space switches change: the tab it shows, since Hyper closes a blank new tab
 * in a space you leave, and when each tab was last used, which orders the
 * recent tabs on the bar. Recency comes back first: the browser reports no
 * change to it, so Hyper reads it again only when a tab is next activated, by
 * `returnTrip` back to the shown space or by showing the remembered tab.
 */
export function rememberDemo(remote: RemoteFakeBrowser): (returnTrip?: () => Promise<void>) => Promise<void> {
  const before = windowTabs(remote);
  const shown = before.find((tab) => tab.active);

  /** Puts back when each tab was last used, finding one Hyper closed and opened again by its address. */
  const restoreRecency = async () => {
    const tabs = windowTabs(remote);
    const ids = new Set(tabs.map((tab) => tab.id));
    const reopened = before.filter((tab) => !ids.has(tab.id));
    const times = tabs.flatMap((tab) => {
      let was = before.find((candidate) => candidate.id === tab.id);
      if (!was) {
        const at = reopened.findIndex((candidate) => candidate.url === tab.url);
        if (at >= 0) [was] = reopened.splice(at, 1);
      }
      return was && was.lastAccessed !== tab.lastAccessed ? [{ lastAccessed: was.lastAccessed, tabId: tab.id }] : [];
    });
    if (times.length > 0) await remote.stage.setLastAccessed(times);
  };

  /**
   * Shows the remembered tab again, looking only among the shown space's
   * tabs, which share the active tab's group, since activating another
   * space's tab would switch to that space. It waits until the demo shows
   * it, and a new tab it opens has told Hyper it shows, which closes the
   * sidebar's search, so the next stop finds the demo still.
   */
  const restoreShownTab = async () => {
    const tabs = windowTabs(remote);
    const active = tabs.find((tab) => tab.active);
    if (!shown || !active || active.id === shown.id) return;
    const here = tabs.filter((tab) => tab.groupId === active.groupId);
    let tab = here.find((candidate) => candidate.id === shown.id) ?? here.find((candidate) => candidate.url === shown.url);
    let announced: Promise<void> | undefined;
    if (!tab && shown.url === NEW_TAB_URL) {
      announced = heard(remote, userNewTabShownMessageType);
      tab = await remote.user.openTab(DEMO_WINDOW_ID, NEW_TAB_URL);
    }
    if (!tab) return;
    await remote.user.activateTab(tab.id);
    await Promise.all([announced, waitFor(() => windowTabs(remote).find((candidate) => candidate.active)?.id === tab.id)]);
  };

  return async (returnTrip) => {
    if (returnTrip) {
      await restoreRecency();
      await returnTrip();
    }
    await restoreRecency();
    await restoreShownTab();
  };
}

/** Resolves once Hyper tells its views `type`, as the sidebar hears it, or after a few seconds if it never does. */
function heard(remote: RemoteFakeBrowser, type: string): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      remote.api.runtime.onMessage.removeListener(listener);
      resolve();
    };
    const listener = (message: unknown) => {
      if ((message as { type?: unknown } | null)?.type === type) done();
    };
    const timer = setTimeout(done, 3000);
    remote.api.runtime.onMessage.addListener(listener);
  });
}

/** Opens the space behind `dot`, and waits for the sidebar to show it. */
async function openSpace(dot: HTMLElement | null): Promise<void> {
  if (!dot || dot.classList.contains('is-active')) return;
  const spaceId = dot.dataset.spaceId;
  dot.click();
  await waitFor(() => $(`.space-pagination-dot.is-active[data-space-id="${spaceId}"]`));
}

/** Clicks `button` if the sidebar shows it, waiting for `then` to be gone, or to show, after. */
async function press(button: HTMLElement | null, then?: { gone?: string; shown?: string }): Promise<void> {
  if (!button) return;
  button.click();
  if (then?.gone) await waitForGone(then.gone);
  if (then?.shown) await waitFor(() => $(then.shown!));
}

/** The tour's stops, in order, each remembering what it changed so it can put it back. */
export function tourStops(): TourStop[] {
  let spaceBeforeSwitch: string | undefined;
  let archivedSpaceId: string | undefined;
  let switchedToBookmarks = false;

  return [
    {
      id: 'new-tab',
      icon: FoldVertical,
      title: 'Focused new-tab page',
      description: paragraphs('Clear out the clutter and stay in control. Your new-tab page provides search across:') + iconList([
        [AppWindow, 'tabs'],
        [Bookmark, 'bookmarks'],
        [History, 'history'],
        [Dot, 'spaces'],
        [SquareChevronRight, 'commands'],
        [FileSearch, 'and can even search page text'],
      ]),
      shows: () => isShown($('.browser-page-area')),
      spot: newTabSearchBox,
      enter: async ({ remote }) => {
        const tabs = windowTabs(remote);
        if (tabs.find((tab) => tab.active)?.url === NEW_TAB_URL) return;
        const newTab = tabs.find((tab) => tab.url === NEW_TAB_URL);
        await (newTab?.id === undefined ? remote.user.openTab(DEMO_WINDOW_ID) : remote.user.activateTab(newTab.id));
        await waitFor(() => $$<HTMLIFrameElement>('.web-viewport:not([hidden]) iframe.web-newtab')[0]?.contentDocument?.querySelector('.newtab-command'));
      },
    },
    {
      id: 'favourites',
      icon: FastForward,
      title: 'Recent and pinned items',
      description: paragraphs(
        'Your recent tabs automatically track up here, and you can pin them here too.',
        'The global bookmarks tab is accessible from everywhere.',
      ),
      spot: () => shownBox($('.favourites-section')),
    },
    {
      id: 'tabs',
      icon: ListTree,
      title: 'Vertical tabs',
      description: paragraphs(
        'Your tabs run down the side, so you can read every title however many you have open, and they’re still here next time you start your browser.',
        `${pickKey()}-click or Shift-click to pick a few, like these, then drag, move or close them all at once.`,
      ),
      spot: () => regionBox($('.tabs-section')),
      play: ({ signal }) => pickSome('.tabs-section', 3, signal),
      leave: async () => unpickAll('.tabs-section'),
    },
    {
      id: 'folders',
      icon: Sparkles,
      title: 'Autofolders',
      description: paragraphs('Hyper can sort your tabs into folders for you. And you can create your own folders too, if you like.'),
      spot: folderAndContents,
    },
    {
      id: 'bookmarks',
      icon: Bookmark,
      title: 'Bookmarks that sync with tabs',
      description: paragraphs(
        'Each space can have its own bookmarks. When you open a tab that matches a bookmark, it attaches to that bookmark and you can update the bookmark as the tab is navigated.',
        'Like tabs, bookmarks can be multiselected and dragged between spaces.',
      ),
      spot: () => regionBox($('.space-panel .bookmarks-section')),
      enter: async () => {
        if ($('.space-panel .bookmarks-section')) return;
        const tab = $$('.workspace-view-tabs [role="tab"]').find((candidate) => candidate.textContent?.includes('Bookmarks'));
        switchedToBookmarks = Boolean(tab);
        await press(tab ?? null, { shown: '.space-panel .bookmarks-section' });
      },
      play: ({ signal }) => pickSome('.space-panel .bookmarks-section', 2, signal),
      leave: async () => {
        unpickAll('.space-panel .bookmarks-section');
        if (!switchedToBookmarks) return;
        switchedToBookmarks = false;
        const tab = $$('.workspace-view-tabs [role="tab"]').find((candidate) => candidate.textContent?.includes('Tabs'));
        await press(tab ?? null, { shown: '.tabs-section' });
      },
    },
    {
      id: 'media',
      icon: Music2,
      title: 'Play, pause and pop back',
      description: paragraphs('Music or a video playing in another tab? Play and pause it from here. Click it to jump to the tab that’s playing, then click again to hop straight back to what you were doing.'),
      shows: () => Boolean($('.now-playing-slot [aria-label="Now playing"]')),
      spot: () => shownBox($('.now-playing-slot [aria-label="Now playing"]')),
    },
    {
      id: 'spaces',
      icon: Dot,
      title: 'Spaces',
      description: paragraphs('Focus your work into spaces. These allow you to store similar work together, and hide anything that’s not related to your current task.'),
      spot: () => boxAround($$('.space-pagination-dot').map(shownBox)),
      side: 'top',
      play: async ({ remote, signal }) => {
        await pause(900, signal);
        if (signal.aborted) return;
        spaceBeforeSwitch = activeSpaceId();
        await visitSpace(remote, $$('.space-pagination-dot').find((dot) => !dot.classList.contains('is-active')) ?? null);
      },
      leave: async ({ putBack }) => {
        const back = spaceDot(spaceBeforeSwitch);
        spaceBeforeSwitch = undefined;
        if (back) await putBack(() => openSpace(back));
      },
    },
    {
      id: 'archive',
      icon: Archive,
      title: 'Archive Spaces',
      description: paragraphs('Once you’re done with a space, you can archive it. It then hides in the Archive, but its content remains part of Hyper’s search for whenever you need it.'),
      spot: () => boxAround([shownBox($('.space-archive-button')), regionBox($('#space-archive-panel'))]),
      enter: async () => {
        const dots = $$('.space-pagination-dot').filter((dot) => !dot.classList.contains('is-active'));
        const dot = dots.at(-1);
        if (!dot || !await chooseFromMenu(dot, 'archive')) return;
        archivedSpaceId = dot.dataset.spaceId;
        const archive = await waitFor(() => $<HTMLElement>('.space-archive-button:not(.is-active)'));
        await press(archive ?? null, { shown: '#space-archive-panel' });
      },
      leave: async ({ putBack, remote }) => {
        const row = $$('.archived-space-row')[0];
        if (archivedSpaceId && row) {
          await chooseFromMenu(row, 'unarchive');
          await waitFor(() => spaceDot(archivedSpaceId));
        }
        await press($('.space-archive-button.is-active'), { gone: '#space-archive-panel' });
        // Unarchiving leaves the space's tabs parked until a window next shows it, so a quick visit reopens them.
        const shown = spaceDot(activeSpaceId());
        await visitSpace(remote, spaceDot(archivedSpaceId));
        archivedSpaceId = undefined;
        await putBack(() => openSpace(shown));
      },
    },
    {
      id: 'search',
      icon: Binoculars,
      title: 'Search from here too',
      description: paragraphs('Search easily at the top of the sidebar. Search allows for partial matches, and carefully ranks and weights tabs, bookmarks, and history items against each other so you find what you need first time.'),
      spot: () => regionBox($('.browser-extension .app-shell')),
      enter: async () => {
        if (!$('.search-command-content input')) await press($('.search-command-action'), { shown: '.search-command-content input' });
      },
      play: async ({ signal }) => {
        const input = $<HTMLInputElement>('.search-command-content input');
        await pause(500, signal);
        if (input && !signal.aborted) await typeInto(input, 'lisbon', signal);
      },
      leave: async () => {
        if ($('.search-command-content input')) await press($('.search-command-action'), { gone: '.search-command-content' });
      },
    },
    {
      id: 'settings',
      icon: Cog,
      title: 'Settings',
      description: paragraphs('Enough settings to align it to how you work without overdoing it. Choose to combine tabs and bookmarks, toggle autofolders, group recent items, and search within page text. The duration for timed helper messages can be configured here too.'),
      spot: () => regionBox($('.settings-layer')),
      enter: () => press($('.settings-button'), { shown: '.settings-layer' }),
      leave: () => press($('.settings-layer button[aria-label="Back"]'), { gone: '.settings-layer' }),
    },
    {
      id: 'yours',
      icon: Shield,
      title: 'Open source, and forever local',
      description: paragraphs(
        'Hyper is open source, so anyone can check how it works. Security and privacy are topmost: it keeps your spaces, tabs, and bookmarks in your browser’s own bookmark store, with no account and no server.',
        `<a href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer">Read the source</a> or <a href="${NEW_ISSUE_URL}" target="_blank" rel="noopener noreferrer">log an issue</a>.`,
      ),
      spot: () => regionBox($('.browser-extension')),
    },
  ];
}
