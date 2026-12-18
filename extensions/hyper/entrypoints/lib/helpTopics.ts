/**
 * Hyper's help pages, as data: what each topic says, the keys it lists, the
 * timed messages it explains and which pieces of the live sidebar it embeds.
 * Search indexes the same text the help page shows, so they cannot disagree.
 *
 * Copy follows Mailchimp's voice and tone (plain, warm, direct and brief) in
 * British English. Inline markup:
 * - `**Label**` names something on screen;
 * - `[[topic]]` or `[[topic|text]]` links to another topic;
 * - `{key:shortcutId}` shows that shortcut's key for the reader's platform;
 * - `{mod}`, `{alt}` and `{shift}` name a modifier for the reader's platform.
 * A line starting `- ` is a bullet.
 */
import packageJson from '../../package.json';
import {
  bindingLabel,
  currentPlatform,
  shortcutBinding,
  SHORTCUTS,
  type KeyBinding,
  type ShortcutId,
  type ShortcutPlatform,
} from './shortcuts';

// The website draws keys for the visitor's platform with the extension's own detection.
export { currentPlatform, type ShortcutPlatform } from './shortcuts';

export const HELP_TOPIC_IDS = [
  'start',
  'tips',
  'tabs-and-bookmarks',
  'select-and-drag',
  'spaces',
  'archive',
  'search',
  'commands',
  'duplicates',
  'automations',
  'sessions',
  'privacy',
] as const;

export type HelpTopicId = typeof HELP_TOPIC_IDS[number];

/** The parts of the sidebar an embed can show. */
export type HelpPiece = 'topbar' | 'favourites' | 'lists' | 'spaces';

export const HELP_PIECES: readonly HelpPiece[] = ['topbar', 'favourites', 'lists', 'spaces'];

/** A key a topic lists: a registered shortcut, or a gesture written as a binding such as `{key: 'Click', mod: true}`. */
export type HelpKey =
  | { shortcut: ShortcutId | readonly ShortcutId[]; does?: string }
  | { keys: readonly KeyBinding[]; does: string };

/** How a timed message's button helps, as its icon shows. */
export type HelpMessageKind = 'undo' | 'opt-in' | 'opt-out' | 'feedback';

export interface HelpMessage {
  kind: HelpMessageKind;
  text: string;
  when: string;
}

export interface HelpSection {
  title: string;
  text: readonly string[];
  /** Questions the section answers, in the words people search with, so `help:` finds the answer to a question. */
  asks?: readonly string[];
}

export interface HelpEmbed {
  caption: string;
  /** The embed's height in CSS pixels. */
  height: number;
  pieces: readonly HelpPiece[];
}

export interface HelpTopic {
  id: HelpTopicId;
  title: string;
  /** One line for Search and the topic list. */
  summary: string;
  /** Words people may search with that the text does not use. */
  keywords: readonly string[];
  intro: string;
  embed?: HelpEmbed;
  sections: readonly HelpSection[];
  keys: readonly HelpKey[];
  messages: readonly HelpMessage[];
  /** Things that look undoable but are not. */
  noUndo?: readonly string[];
}

/** A mouse click, with any modifiers, as a row of a page's keys table. */
const click = (binding: Omit<KeyBinding, 'key'> = {}): KeyBinding => ({ key: 'Click', ...binding });
/** A pointer gesture such as Drag or Right-click, as a row of a page's keys table. */
const gesture = (key: string, binding: Omit<KeyBinding, 'key'> = {}): KeyBinding => ({ key, ...binding });

const SPACE_SHORTCUTS: readonly ShortcutId[] = [
  'space1', 'space2', 'space3', 'space4', 'space5', 'space6', 'space7', 'space8', 'space9',
];

const MESSAGES = {
  alreadyOpen: {
    kind: 'opt-in',
    text: 'Link open in Work. Switch?',
    when: 'You open a page another space already has open. Tick to close this copy and go to that tab.',
  },
  switchedSpace: {
    kind: 'undo',
    text: 'Switched to Work',
    when: 'With **Deduplication** on Max, you open a page another space already has, so Hyper takes you there. Undo to go back and open it here too.',
  },
  closedFolder: {
    kind: 'undo',
    text: 'Closed folder',
    when: 'A tab folder’s close button, middle-click or **Close** closes the tabs inside it.',
  },
  closedItems: {
    kind: 'undo',
    text: 'Closed 3 items',
    when: 'You close tabs saved by another of your devices.',
  },
  closedTab: {
    kind: 'undo',
    text: 'Closed tab',
    when: 'You close one tab from Hyper: its close button, middle-click, the bin or **Close**.',
  },
  closedTabs: {
    kind: 'undo',
    text: 'Closed 4 tabs',
    when: 'You close several tabs at once: a selection, the broom, a space’s menu or **Close other unpinned tabs**.',
  },
  copied: {
    kind: 'feedback',
    text: 'Copied 2 tabs',
    when: 'Hyper copies something, or has something to tell you. The button copies the message.',
  },
  deduplicate: {
    kind: 'opt-in',
    text: 'Deduplicate?',
    when: 'You open a second copy of a page on purpose. Tick to close the copy and go back to the original.',
  },
  deduplicated: {
    kind: 'opt-out',
    text: 'Deduplicated tab',
    when: 'A link took you to a page already open in this space, so Hyper showed that tab instead. Cross to keep both.',
  },
  deduplicatedFromApp: {
    kind: 'undo',
    text: 'Deduplicated tab',
    when: 'A link from another app opens a page already open in this space, so Hyper shows that tab instead. Undo to open the copy anyway.',
  },
  duplicatePrevented: {
    kind: 'undo',
    text: 'Duplicate prevented',
    when: 'With **Deduplication** on Max, you open a page this space already has, so Hyper shows that tab. Undo to open the copy anyway.',
  },
  deletedBookmark: {
    kind: 'undo',
    text: 'Deleted bookmark',
    when: 'You delete a bookmark.',
  },
  deletedFolder: {
    kind: 'undo',
    text: 'Deleted folder',
    when: 'You delete a bookmark folder, with everything in it.',
  },
  deletedItems: {
    kind: 'undo',
    text: 'Deleted 3 items',
    when: 'You delete several bookmarks at once.',
  },
  fixPlayPause: {
    kind: 'opt-in',
    text: 'Fix play/pause?',
    when: 'Now Playing can only mute a site. Tick to let Hyper reach that site so play and pause work.',
  },
  linked: {
    kind: 'opt-out',
    text: 'Linked to bookmark',
    when: 'A tab found its way to a bookmarked page, so Hyper linked them. Cross to unlink.',
  },
  movedBookmark: {
    kind: 'undo',
    text: 'Moved bookmark',
    when: 'You drag, cut and paste, or send a bookmark to another space.',
  },
  movedFolder: {
    kind: 'undo',
    text: 'Moved folder',
    when: 'You move a bookmark folder or a tab folder.',
  },
  movedItems: {
    kind: 'undo',
    text: 'Moved 5 items',
    when: 'You move several tabs or bookmarks at once.',
  },
  movedTab: {
    kind: 'undo',
    text: 'Moved tab',
    when: 'You reorder a tab, paste it, or hold it over another space to drop it there.',
  },
  removedFolder: {
    kind: 'undo',
    text: 'Removed folder',
    when: 'You drop a tab folder on the bin, closing its tabs.',
  },
  unpinned: {
    kind: 'undo',
    text: 'Item unpinned',
    when: 'You unpin a favourite.',
  },
} satisfies Record<string, HelpMessage>;

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: 'start',
    title: 'Getting started',
    summary: 'A quick tour of the sidebar: spaces, tabs, bookmarks and favourites.',
    keywords: ['help', 'tour', 'welcome', 'introduction', 'basics', 'sidebar', 'overview', 'how to'],
    intro: 'Hyper keeps your tabs and bookmarks in a sidebar, sorted into spaces. The sidebar below is your real one, so go ahead and try it.',
    embed: {
      caption: 'Your sidebar, live. Anything you do here really happens.',
      height: 560,
      pieces: ['topbar', 'favourites', 'lists', 'spaces'],
    },
    sections: [
      {
        title: 'Four parts, top to bottom',
        asks: ['What’s in the sidebar?', 'What are the parts of Hyper?'],
        text: [
          '- **The top bar** names your space, and holds **Settings** and **Search**.',
          '- **Favourites** are the tiles you want everywhere.',
          '- **Tabs** and **Bookmarks** list this space’s open pages and saved ones.',
          '- **The spaces bar** at the foot switches spaces, and shows what’s playing.',
        ],
      },
      {
        title: 'Open Hyper',
        asks: ['How do I open Hyper?', 'Where did the sidebar go?', 'Can Hyper sit inside the page?'],
        text: [
          'Press {key:openHyper} on any page, or click Hyper in the browser’s toolbar.',
          'Prefer Hyper inside the page instead of the browser’s side panel? Turn on **Show in pages** in Settings.',
        ],
      },
      {
        title: 'Find your way around',
        asks: ['What can Hyper do?', 'Where do I start?'],
        text: [
          '- [[tips]]: our favourite small moves.',
          '- [[tabs-and-bookmarks]]: vertical tabs, bookmarks, global bookmarks and favourites.',
          '- [[select-and-drag]]: work with lots of tabs and bookmarks at once.',
          '- [[spaces]] and [[archive]]: keep work, home and side projects apart.',
          '- [[search]] and [[commands]]: find anything, do anything.',
          '- [[duplicates]]: one tab per page, and less memory used.',
          '- [[automations]]: what Hyper does for you, and how to change your mind.',
          '- [[sessions]]: never lose a tab, even across devices.',
          '- [[privacy]]: what Hyper does with your data. (Nothing.)',
        ],
      },
      {
        title: 'Find help later',
        asks: ['How do I find help?', 'How do I search help?'],
        text: [
          'Ask Search a question, like **how do I archive a space?**, and the answer comes first. Type **help:** to see only these pages.',
        ],
      },
    ],
    keys: [
      { shortcut: 'openHyper' },
      { shortcut: 'search' },
      { shortcut: 'settings' },
      { shortcut: 'showTabs' },
      { shortcut: 'showBookmarks' },
    ],
    messages: [],
  },
  {
    id: 'tips',
    title: 'Tips and tricks',
    summary: 'Our favourite small moves. Each takes a second to learn.',
    keywords: ['tips', 'tricks', 'hints', 'hidden features', 'power user', 'faster', 'productivity', 'best practice', 'shortcuts', 'getting the most'],
    intro: 'A handful of small moves that pay off every day. Try them in your sidebar below.',
    embed: {
      caption: 'Your sidebar, live. Try a tip or two right here.',
      height: 560,
      pieces: ['topbar', 'favourites', 'lists', 'spaces'],
    },
    sections: [
      {
        title: 'Get around faster',
        asks: ['How do I get around faster?', 'How do I save time?'],
        text: [
          '- {key:search} opens Search, in the sidebar or right on the page you’re reading.',
          '- {key:space1} to {key:space9} jump straight to a space. Or swipe sideways on the lists.',
          '- {key:recentTabs} brings back the tab you closed a minute ago.',
        ],
      },
      {
        title: 'Handle lots at once',
        asks: ['How do I organise my tabs quickly?'],
        text: [
          '- Drag from an empty spot to draw a box over rows, then drop them on a space’s dot.',
          '- Copy tabs and paste them into Bookmarks to save them all in one go.',
          '- Paste copied tabs into an email or chat and they arrive as links.',
        ],
      },
      {
        title: 'Let Hyper tidy up',
        asks: ['How do I keep my tabs tidy?', 'How do I declutter?'],
        text: [
          '- Tick a space under **Autofolders** in Settings and its tabs gather by site.',
          '- Click a broom to close a folder’s duplicate tabs.',
          '- Archive a space you’ve finished with, rather than deleting it.',
        ],
      },
      {
        title: 'Little things',
        asks: ['What are some hidden features?'],
        text: [
          '- {alt}-click a tab or bookmark to open a second copy.',
          '- Type “mute”, “zoom” or “turn on” in Search to run a command.',
          '- Turn on **Include searching within page text** to find a page by what it says.',
          '- Clear a tab’s name to get the page’s own title back.',
        ],
      },
      {
        title: 'Keyboard shortcuts',
        asks: ['What are the keyboard shortcuts?', 'Is there a list of shortcuts?'],
        text: [
          'Hover any button to see its key. Each help page lists the keys for its topic, and the ones we use most are below.',
        ],
      },
    ],
    keys: [
      { shortcut: 'openHyper' },
      { shortcut: 'search' },
      { shortcut: 'pageSearch' },
      { shortcut: SPACE_SHORTCUTS, does: 'Switch to space 1 to 9' },
      { shortcut: 'newSpace' },
      { shortcut: 'recentTabs' },
      { shortcut: 'addBookmark' },
      { shortcut: 'addFavourite' },
      { shortcut: 'showTabs' },
      { shortcut: 'showBookmarks' },
      { keys: [click({ alt: true })], does: 'Open another copy of a tab or bookmark' },
    ],
    messages: [],
  },
  {
    id: 'tabs-and-bookmarks',
    title: 'Tabs, bookmarks and favourites',
    summary: 'Vertical tabs, bookmarks for each space, global bookmarks and favourites.',
    keywords: ['vertical tabs', 'tab list', 'bookmark', 'favourite', 'favorite', 'pin', 'global', 'folder', 'rename', 'autofolders', 'update bookmark', 'revert'],
    intro: 'Your tabs run down the side, where titles have room to breathe. Bookmarks sit right beside them, so the pages you’re using and the pages you keep are never far apart.',
    embed: {
      caption: 'Your favourites, tabs and bookmarks. Click the Tabs and Bookmarks headers to switch.',
      height: 470,
      pieces: ['favourites', 'lists'],
    },
    sections: [
      {
        title: 'Tabs',
        asks: ['Where are my tabs?', 'How do I put tabs in a folder?', 'How do I rename a tab?', 'How do I turn off Autofolders?', 'Why are my tabs grouped by site?', 'Why are tabs grouped in one space but not another?'],
        text: [
          'The **Tabs** list shows this space’s tabs in this window. Click a tab to show it, drag it to reorder, and middle-click or use its close button to close it.',
          'Press {key:createTabFolder} for a tab folder, then drag tabs into it. Or let Hyper do it: tick a space under **Autofolders** in Settings, and Hyper gathers that space’s tabs from the same site into folders for you. Tick **[New space]** to start every new space that way.',
          'Double-click a title, slowly, or press {key:renameItem} to rename a tab. Clear the name to get the page’s own title back.',
        ],
      },
      {
        title: 'Bookmarks',
        asks: ['Where are my bookmarks?', 'How do I see tabs and bookmarks together?', 'How do I switch between tabs and bookmarks?', 'How do I make a bookmark folder?'],
        text: [
          'The **Bookmarks** list holds this space’s bookmarks. Every space has its own, so work links stay at work.',
          'Click the **Tabs** and **Bookmarks** headers, or press {key:showTabs} and {key:showBookmarks}, to switch lists. Turn on **Combine tabs and bookmarks** in Settings to see both at once. On a wide sidebar they sit side by side anyway.',
          'Press {key:createBookmarkFolder} for a bookmark folder.',
        ],
      },
      {
        title: 'Bookmark a tab, and keep it up to date',
        asks: ['How do I bookmark a tab?', 'How do I update a bookmark?', 'My bookmark got overwritten', 'Why did my bookmark change?', 'How do I get my old bookmark back?', 'What does the button on a tab do?'],
        text: [
          'Hover a tab and click **Create bookmark**, or press {key:addBookmark}. To put it somewhere exact, drag the tab into the Bookmarks list.',
          'When a bookmarked tab wanders to another page, its button offers **Update bookmark to this page**. Hold {mod} and it becomes **Revert tab to bookmarked page** instead.',
          '**Remove bookmark** forgets the bookmark and leaves the tab open.',
          'Updated a bookmark by mistake? Go back to the old page in its tab, with Back or from your history, and update it again. Renaming a linked tab renames its bookmark too, so clear the name to bring back the page’s own title.',
        ],
      },
      {
        title: 'Favourites',
        asks: ['What are the squares at the top for?', 'What are the icons at the top?', 'How do I add a favourite?', 'How do I remove a favourite?', 'Why is there a tab in my favourites?', 'I replaced a favourite by mistake'],
        text: [
          'The tiles at the top are your favourites, the same in every space. Drag a tab or bookmark onto a tile, or press {key:addFavourite} for the page you’re on.',
          'An empty tile shows one of your recent tabs until you give it a favourite. A favourite you replace moves into this space’s bookmarks, so nothing’s lost.',
          'Middle-click a favourite to unpin it, or {mod}+middle-click to close its tabs. **Group tiles by domain** in Settings puts a site’s favourites and tabs under one tile.',
        ],
      },
      {
        title: 'Global bookmarks',
        asks: ['How do I show a bookmark in every space?', 'Where are my global bookmarks?'],
        text: [
          'Some links belong everywhere, like email or your calendar. Global bookmarks show in every space. Open them with the button at the end of the favourites, or press {key:globalBookmarks}.',
        ],
      },
      {
        title: 'Recent tabs',
        asks: ['How do I reopen a closed tab?', 'I closed a tab by accident', 'Where are my recent tabs?'],
        text: [
          'Press {key:recentTabs} for a menu of this window’s recent tabs and the tabs you closed lately, ready to reopen.',
        ],
      },
    ],
    keys: [
      { shortcut: 'showTabs' },
      { shortcut: 'showBookmarks' },
      { shortcut: 'addBookmark' },
      { shortcut: 'addFavourite' },
      { shortcut: 'createTabFolder' },
      { shortcut: 'createBookmarkFolder' },
      { shortcut: 'globalBookmarks' },
      { shortcut: 'recentTabs' },
      { shortcut: 'renameItem' },
      { shortcut: 'deleteItem', does: 'Close the tab or delete the bookmark' },
      { shortcut: 'moveItemUp' },
      { shortcut: 'moveItemDown' },
      { keys: [gesture('Middle-click')], does: 'Close a tab, or unpin a favourite' },
      { keys: [gesture('Middle-click', { mod: true })], does: 'Close a favourite’s tabs' },
      { keys: [gesture('Double-click')], does: 'Rename a tab or bookmark' },
      { keys: [click({ alt: true })], does: 'Open another copy of a tab or bookmark' },
    ],
    messages: [
      MESSAGES.closedTab,
      MESSAGES.closedFolder,
      MESSAGES.removedFolder,
      MESSAGES.deletedBookmark,
      MESSAGES.deletedFolder,
      MESSAGES.unpinned,
      MESSAGES.linked,
    ],
    noUndo: ['Updating a bookmark to a tab’s page. Go back to the old page and update it again.'],
  },
  {
    id: 'select-and-drag',
    title: 'Select, drag, copy and paste',
    summary: 'Work with lots of tabs and bookmarks at once, and move them between lists and spaces.',
    keywords: ['multiselect', 'multi-select', 'select many', 'drag and drop', 'dragdrop', 'move', 'copy', 'cut', 'paste', 'reload', 'close', 'bulk', 'marquee', 'clipboard'],
    intro: 'Tabs and bookmarks behave like files here. Pick a few, then drag, copy, paste, reload or close them together.',
    embed: {
      caption: 'Try selecting a few rows, then drag them onto a space at the bottom.',
      height: 520,
      pieces: ['lists', 'spaces'],
    },
    sections: [
      {
        title: 'Select more than one',
        asks: ['How can I select more than one tab?', 'How do I select multiple bookmarks?'],
        text: [
          '- {mod}-click a row to add it to the selection, or take it out.',
          '- Shift-click to select everything between.',
          '- Press on an empty spot in a list and drag a box over the rows you want.',
        ],
      },
      {
        title: 'Drag to move',
        asks: ['How do I move a tab?', 'How do I reorder tabs?', 'How do I turn tabs into bookmarks?', 'How do I open several bookmarks at once?', 'How do I show two tabs side by side?'],
        text: [
          'Drag rows to reorder them, or drop them on a folder. Everything selected moves together.',
          '- Drop tabs on the **Bookmarks** list to bookmark them.',
          '- Drop bookmarks on the **Tabs** list to open them. The bookmarks stay put.',
          '- Drop a tab on the right half of another tab to show the two side by side, where your browser can.',
          '- Drop anything on the bin, where **Add space** usually is, to close or delete it.',
          'Hold {alt} or {mod} as you drop a bookmark to copy it rather than move it.',
        ],
      },
      {
        title: 'Move to another space',
        asks: ['How do I move a tab to another space?', 'How do I move bookmarks to another space?', 'How do I move tabs to another window?'],
        text: [
          'Drop tabs or bookmarks on a space’s dot at the bottom to move them there. Hold them over the dot for half a second and that space opens, so you can drop them exactly where you like.',
          'Drag tabs into another window’s sidebar to move them to that window.',
        ],
      },
      {
        title: 'Copy, cut and paste',
        asks: ['How do I copy bookmarks?', 'How do I copy a link to a tab?', 'How do I paste tabs into an email?', 'Can I copy tabs between spaces?'],
        text: [
          'Select rows and press {key:copyItem}, {key:cutItem} or {key:pasteItem}, just like files. Paste tabs into Bookmarks to bookmark them, or bookmarks into Tabs to open them. Copied pages paste into other apps as links, too.',
        ],
      },
      {
        title: 'Reload, close and more',
        asks: ['How do I close lots of tabs at once?', 'How do I reload several tabs?', 'Where is the right-click menu?'],
        text: [
          'Right-click a selection, or press Shift+F10, for its menu: **Reload**, **Close**, **Copy**, **Paste**, **Duplicate** and more. {key:deleteItem} closes the selected tabs or deletes the selected bookmarks.',
        ],
      },
      {
        title: 'Keyboard only?',
        asks: ['Can I move tabs with the keyboard?', 'How do I drag without a mouse?'],
        text: [
          'Focus a row and press Space to pick it up, the arrow keys to move it, and Space or Enter to drop it. Escape puts it back.',
        ],
      },
    ],
    keys: [
      { keys: [click({ mod: true })], does: 'Add a row to the selection, or take it out' },
      { keys: [click({ shift: true })], does: 'Select every row between' },
      { keys: [gesture('Drag')], does: 'From an empty spot: draw a box to select rows' },
      { keys: [gesture('Drag', { alt: true }), gesture('Drag', { mod: true })], does: 'Copy a bookmark instead of moving it' },
      { shortcut: 'copyItem' },
      { shortcut: 'cutItem' },
      { shortcut: 'pasteItem' },
      { shortcut: 'deleteItem', does: 'Close the selected tabs or delete the selected bookmarks' },
      { shortcut: 'moveItemUp' },
      { shortcut: 'moveItemDown' },
      { keys: [{ key: 'F10', shift: true }], does: 'Open the menu for the focused row' },
      { keys: [{ key: 'Space' }], does: 'Pick up or drop the focused row' },
      { keys: [{ key: 'Escape' }], does: 'Cancel a drag' },
    ],
    messages: [
      MESSAGES.movedTab,
      MESSAGES.movedBookmark,
      MESSAGES.movedFolder,
      MESSAGES.movedItems,
      MESSAGES.closedTabs,
      MESSAGES.deletedItems,
      MESSAGES.copied,
    ],
    noUndo: ['Dragging tabs in from another window.'],
  },
  {
    id: 'spaces',
    title: 'Spaces',
    summary: 'Keep work, home and side projects apart, each with its own tabs and bookmarks.',
    keywords: ['space', 'workspace', 'profile', 'switch', 'new space', 'rename space', 'duplicate space', 'delete space', 'reorder', 'colour', 'color', 'swipe', 'customise', 'customize', 'manage'],
    intro: 'Spaces keep the different parts of your life apart. Each has its own tabs and bookmarks, so getting from work to weekend plans takes one click.',
    embed: {
      caption: 'These are your spaces, at the bottom. Click one to switch, or right-click for its menu.',
      height: 360,
      pieces: ['lists', 'spaces'],
    },
    sections: [
      {
        title: 'Switch spaces',
        asks: ['What are the dots at the bottom?', 'How do I switch spaces?', 'What are the names at the bottom?'],
        text: [
          'Click a dot in the spaces bar, swipe sideways across the lists, or press {key:previousSpace} and {key:nextSpace}. {key:space1} to {key:space9} jump straight to a space.',
        ],
      },
      {
        title: 'Add a space',
        asks: ['How do I make a new space?', 'How do I add a space?'],
        text: [
          'Click **Add space**, the plus beside the dots, or press {key:newSpace}. Give it a name and you’re set.',
        ],
      },
      {
        title: 'Make it yours',
        asks: ['How do I rename a space?', 'How do I change a space’s colour?', 'How do I reorder spaces?', 'How do I copy a space?'],
        text: [
          'Right-click a dot for its menu:',
          '- **Rename** it.',
          '- **Duplicate** it with its bookmarks, or **Duplicate with tabs** to copy its tabs too.',
          '- Reload or close all its tabs in this window.',
          '- **Archive** it, or **Delete space**.',
          'Drag the dots to put your spaces in order. Each space takes its colour from its tab group in the browser.',
        ],
      },
      {
        title: 'Spaces and windows',
        asks: ['Can I open a space in two windows?', 'Why did my window switch space?', 'Which space does a new window open in?'],
        text: [
          'Each window shows one space at a time, and a space can be open in several windows. A new window opens on the space its tabs belong to.',
          'When you switch, Hyper folds the other spaces’ tab groups away. Your browser can then put those tabs to sleep and save memory, and Hyper never closes them.',
        ],
      },
      {
        title: 'Delete a space',
        asks: ['How do I delete a space?', 'Can I restore a deleted space?', 'Can I undo deleting a space?', 'What happens to my bookmarks when I delete a space?'],
        text: [
          'Drag its dot to the bin, or choose **Delete space**. If it holds bookmarks, Hyper asks whether to move them to another space first. Not sure? [[archive|Archive it]] instead.',
        ],
      },
    ],
    keys: [
      { shortcut: 'newSpace' },
      { shortcut: 'previousSpace' },
      { shortcut: 'nextSpace' },
      { shortcut: SPACE_SHORTCUTS, does: 'Switch to space 1 to 9' },
      { keys: [gesture('Swipe')], does: 'Swipe sideways on the lists to switch spaces' },
      { keys: [gesture('Right-click'), { key: 'F10', shift: true }], does: 'Open a space’s menu' },
    ],
    messages: [
      { ...MESSAGES.closedTabs, when: 'A space’s menu closes its tabs in this window.' },
    ],
    noUndo: ['Deleting a space. Hyper checks first, and archiving is always the gentler choice.'],
  },
  {
    id: 'archive',
    title: 'Archiving spaces',
    summary: 'Put a space away without losing a thing, and bring it back when you need it.',
    keywords: ['archive', 'unarchive', 'archived spaces', 'hide space', 'park', 'restore space', 'old project'],
    intro: 'Done with a project, but not ready to let it go? Archive its space. It steps out of the spaces bar, and everything in it waits for you.',
    embed: {
      caption: 'Drag a space’s dot onto the archive button to try it. Unarchive brings it straight back.',
      height: 440,
      pieces: ['lists', 'spaces'],
    },
    sections: [
      {
        title: 'Archive a space',
        asks: ['How do I archive a space?', 'How do I hide a space?', 'What happens to tabs when I archive a space?'],
        text: [
          'Right-click its dot and choose **Archive**, or drag the dot onto the archive button left of the dots. Its tabs close, but Hyper keeps every one of them, along with its bookmarks.',
          'You always keep at least one space that isn’t archived.',
        ],
      },
      {
        title: 'See your archived spaces',
        asks: ['I can’t find a space', 'Where did my space go?', 'My space disappeared', 'Where are my archived spaces?'],
        text: [
          'Once a space is archived, the archive button sits left of the dots. Click it for the list of **Archived spaces**.',
        ],
      },
      {
        title: 'Bring one back',
        asks: ['How do I unarchive a space?', 'How do I get an archived space back?'],
        text: [
          'Right-click it in the list and choose **Unarchive**, or drag it back into the spaces bar where you’d like it. Its tabs reopen when you next open it.',
        ],
      },
      {
        title: 'Still searchable',
        asks: ['Can I search archived spaces?'],
        text: [
          'Bookmarks in archived spaces still turn up in [[search]], just below everything else.',
        ],
      },
    ],
    keys: [
      { keys: [gesture('Right-click'), { key: 'F10', shift: true }], does: 'Open a space’s menu' },
      { keys: [gesture('Drag')], does: 'Drag a space onto the archive button, or back into the spaces bar' },
    ],
    messages: [],
  },
  {
    id: 'search',
    title: 'Search',
    summary: 'Find tabs in any space or window, bookmarks, history and words inside your pages.',
    keywords: ['find', 'look up', 'history', 'other windows', 'page text', 'full text', 'ranking', 'results', 'command palette', 'address', 'web search', 'help:'],
    intro: 'One box finds it all: open tabs in any space or window, bookmarks, favourites, history, commands, settings and even the words inside your open pages.',
    embed: {
      caption: 'Click the magnifying glass and try a word. These are your own tabs and bookmarks.',
      height: 460,
      pieces: ['topbar', 'lists'],
    },
    sections: [
      {
        title: 'Open Search',
        asks: ['How do I search?', 'How do I open Search?', 'Where is the search box?'],
        text: [
          'Press {key:search} in the sidebar, or click the magnifying glass. On a web page or the new tab page, {key:pageSearch} opens Search right there.',
        ],
      },
      {
        title: 'What it looks through',
        asks: ['Can I search inside pages?', 'Can I search my history?', 'Can I search other windows?', 'How do I find a tab?'],
        text: [
          '- Tabs in every space. Coloured dots show which spaces have a page open; click one to go there, or middle-click to close it there.',
          '- Tabs in your other windows.',
          '- Bookmarks in every space, global bookmarks and favourites.',
          '- Your browser history.',
          '- Commands and settings. See [[commands]].',
          '- Words on your open pages, once you turn on **Include searching within page text** in Settings. Hyper reads them on your device, keeps them in memory and never sends them anywhere.',
        ],
      },
      {
        title: 'Ranked the way you think',
        asks: ['How are results ordered?', 'Why is this result first?'],
        text: [
          'Hyper puts what you most likely mean first. What you picked last time for a similar search comes top, then commands, then titles: favourites, then tabs in this space, other tabs and bookmarks. History, addresses and folder names follow. A recent visit nudges a result up.',
          'Type a few words and every result holds them all.',
          'Each page shows up once. If it’s open, you get its tab; otherwise its favourite or bookmark, and history only when that’s all there is.',
        ],
      },
      {
        title: 'Get there fast',
        asks: ['How do I open a result in a new tab?', 'How do I search the web?', 'How do I go to an address?'],
        text: [
          'Enter opens the selected result. {mod}+Enter opens it in a new tab. Type an address to go straight there, or press {alt}+Enter to search the web.',
        ],
      },
      {
        title: 'When a page covers Hyper',
        asks: ['Why did my click do nothing?', 'Why does Hyper say something is covering it?'],
        text: [
          'On a web page, Search and Hyper inside the page only take your clicks once you can clearly see them, so a page can’t trick you into clicking Hyper by hiding it. That takes about half a second after they open.',
          'If something on the page sits on top of Hyper, like a pop-up, Hyper ignores the click and says so. Close or move the pop-up, then try again. Escape always closes Search.',
        ],
      },
      {
        title: 'Search these help pages',
        asks: ['How do I search help?', 'How do I get help from Settings?'],
        text: [
          'Ask a question, like **how do I select more than one tab?**, and the help answer comes first. Type **help:** at the start of Search to turn on help-only results, then ask away. Leave the question empty to see every page; press Backspace to remove the **?>** lozenge. Settings has a **Search help** button too.',
        ],
      },
      {
        title: 'Tidy up',
        asks: ['How do I forget a search?', 'How do I delete history?', 'How do I remove a recent pick?'],
        text: [
          'With nothing typed, Search shows what you picked recently. Click a pick’s cross, or press Shift+Delete, to forget it. Hover a history result for its bin to delete it from history.',
        ],
      },
    ],
    keys: [
      { shortcut: 'search' },
      { shortcut: 'pageSearch' },
      { keys: [{ key: 'ArrowUp' }, { key: 'ArrowDown' }], does: 'Choose a result' },
      { keys: [{ key: 'Enter' }], does: 'Open the result' },
      { keys: [{ key: 'Enter', mod: true }, gesture('Middle-click')], does: 'Open the result in a new tab' },
      { keys: [{ key: 'Enter', alt: true }], does: 'Search the web for what you typed' },
      { keys: [{ key: 'Delete', shift: true }], does: 'Forget a recent pick' },
      { keys: [{ key: 'Escape' }], does: 'Close Search' },
    ],
    messages: [],
    noUndo: ['Closing a page in another space with a middle-click on its dot.'],
  },
  {
    id: 'commands',
    title: 'Commands',
    summary: 'Run browser and Hyper commands, music controls and settings from Search.',
    keywords: ['command bar', 'command palette', 'actions', 'run', 'mute', 'pin', 'zoom', 'reopen', 'settings', 'turn on', 'turn off', 'music', 'play', 'pause', 'markdown'],
    intro: 'Search runs commands too. Type what you want to do, like “mute” or “add space”, and press Enter.',
    embed: {
      caption: 'Click the magnifying glass and type “zoom” or “new tab”.',
      height: 420,
      pieces: ['topbar', 'lists'],
    },
    sections: [
      {
        title: 'Find a command',
        asks: ['How do I run a command?', 'What is the command bar?', 'Is there a command palette?'],
        text: [
          'Commands match their name and the words they’re known by, so “refresh” finds **Reload current tab**. With nothing typed, the sidebar’s Search lists your recent picks and then every command.',
        ],
      },
      {
        title: 'What’s in there',
        asks: ['What can I do from Search?', 'How do I mute a tab?', 'How do I copy a page’s link?', 'How do I change a setting quickly?'],
        text: [
          '- **Tabs:** open, reopen, duplicate, pin, mute or close tabs, or move one to a new window.',
          '- **Page:** copy the address or a Markdown link, reload, go back or forward, zoom and full screen.',
          '- **Spaces:** switch to any space, or add one.',
          '- **Hyper:** bookmark the current tab, add a favourite, make folders, open global bookmarks or Settings.',
          '- **Music:** play, pause, mute or switch to whatever’s playing.',
          '- **Settings:** flip any switch, like **Turn on page text search**, or jump to one with **Change deduplication**, **Change autofolders** or **Change message timing**.',
        ],
      },
      {
        title: 'Works everywhere',
        asks: ['Can I use commands on a web page?', 'Can I use Search on the new tab page?'],
        text: [
          'Commands work in the sidebar, on the new tab page and in Search on any page ({key:pageSearch}).',
        ],
      },
    ],
    keys: [
      { shortcut: 'search' },
      { shortcut: 'pageSearch' },
      { shortcut: 'settings' },
      { shortcut: 'newTab' },
      { shortcut: 'newWindow' },
      { shortcut: 'newPrivateWindow' },
      { shortcut: 'restoreTab' },
      { shortcut: 'closeTab' },
      { shortcut: 'copyUrl' },
      { shortcut: 'reload' },
      { shortcut: 'zoomIn' },
      { shortcut: 'zoomOut' },
      { shortcut: 'zoomReset' },
    ],
    messages: [MESSAGES.copied],
  },
  {
    id: 'duplicates',
    title: 'Duplicate tabs',
    summary: 'One tab per page: faster than reloading, lighter on memory, and easy to tidy.',
    keywords: ['deduplicate', 'dedupe', 'deduplication', 'duplicate', 'copies', 'same page twice', 'balanced', 'max', 'prevent', 'broom', 'close duplicates', 'memory', 'sleep', 'hibernate', 'tab groups', 'bulk close', 'close many'],
    intro: 'Opening a page you already have? Hyper takes you to the tab that’s already there. That’s quicker, because the page has already loaded, and it saves your computer’s memory.',
    embed: {
      caption: 'Your tabs. A folder holding the same page twice shows a broom.',
      height: 420,
      pieces: ['lists'],
    },
    sections: [
      {
        title: 'Hyper reuses tabs',
        asks: ['Why did Hyper switch tabs instead of opening a new one?', 'What does Deduplicated tab mean?', 'Why does a link go to another tab?', 'Why did the tab I kept move after deduplicating?'],
        text: [
          '- Click a bookmark, favourite or search result and Hyper shows the tab that already has it, if this space has one.',
          '- Follow a link to a page that’s open in this space and Hyper shows that tab, and puts the page you came from back as it was. You’ll see “Deduplicated tab”; click the cross to keep both.',
          '- Open a link from another app, like your email or chat, to a page that’s open in this space, and Hyper shows that tab too. Click undo on “Deduplicated tab” if you wanted the copy.',
          '- Open a new tab while you have an empty one and Hyper shows the empty one.',
          '- Open a page another space has and Hyper asks “Link open in Work. Switch?” Tick to close your copy and hop over.',
          'Once the message has gone, the tab you kept moves into the closed copy’s spot, as long as they sat in the same folder. That way the page is right where you just looked for it.',
        ],
      },
      {
        title: 'Choose how hard Hyper tries',
        asks: ['How do I stop Hyper deduplicating?', 'How do I turn off deduplication?', 'How do I stop all duplicate tabs?', 'What does Max deduplication do?', 'What is Duplicate prevented?'],
        text: [
          'Slide **Deduplication** in Settings to pick how fussy Hyper is about copies:',
          '- **None:** Hyper leaves copies alone. Bookmarks and favourites still show the tab you already have, and the broom still sweeps up.',
          '- **Balanced:** the usual. Hyper closes copies it’s sure you didn’t mean, and offers to close the rest.',
          '- **Max:** no copies at all. Hyper shows the tab you have and says “Duplicate prevented”; click undo if you wanted the copy after all. A page in another space takes you straight there, with “Switched to Work” and an undo. **Duplicate** and {alt}-click still make a copy.',
        ],
      },
      {
        title: 'When you want a copy',
        asks: ['How do I open the same page twice?', 'How do I keep two copies of a page?'],
        text: [
          'Sometimes two is the point. With **Deduplication** on Balanced, these open a second copy:',
          '- **Duplicate** in a tab’s menu, or {alt}-click a tab or bookmark.',
          '- {mod}-click or middle-click a link.',
          'Hyper then asks “Deduplicate?” in case you didn’t mean it. Ignore it to keep both.',
          'The same address with a different query isn’t a copy, so two frames of one design file can stay open.',
        ],
      },
      {
        title: 'Sweep up',
        asks: ['What does the broom do?', 'How do I close duplicate tabs?'],
        text: [
          'A folder holding the same page more than once shows a broom, **Close duplicate tabs**. Click it to close the extras, keeping the one you’re on, or else the first. A folder’s menu has **Close duplicates** too.',
        ],
      },
      {
        title: 'Close lots at once',
        asks: ['How do I close lots of tabs?', 'I have too many tabs', 'How do I close every tab but this one?'],
        text: [
          'Select tabs and press {key:deleteItem}, or drop them on the bin. A space’s menu closes all its tabs in this window, and **Close other unpinned tabs** in Search clears all but the tab you’re on.',
        ],
      },
      {
        title: 'Sleeping tabs',
        asks: ['Hyper uses too much memory', 'Why is my browser slow?', 'Does Hyper put tabs to sleep?', 'How does Hyper use tab groups?'],
        text: [
          'Each space is a tab group in your browser. When you switch spaces, Hyper collapses the others, which lets your browser put their tabs to sleep and free up memory. Hyper never closes or unloads them itself.',
        ],
      },
    ],
    keys: [
      { keys: [click({ alt: true })], does: 'Open another copy of a tab or bookmark' },
      { keys: [click({ mod: true }), gesture('Middle-click')], does: 'On a link: open a copy in a new tab' },
      { shortcut: 'deleteItem', does: 'Close the selected tabs' },
      { shortcut: 'closeTab' },
      { shortcut: 'restoreTab' },
    ],
    messages: [
      MESSAGES.deduplicate,
      MESSAGES.deduplicated,
      MESSAGES.deduplicatedFromApp,
      MESSAGES.duplicatePrevented,
      MESSAGES.alreadyOpen,
      MESSAGES.switchedSpace,
      MESSAGES.closedTab,
      MESSAGES.closedTabs,
      MESSAGES.closedFolder,
    ],
    noUndo: ['Closing a tab from the browser’s tab strip. Use **Reopen closed tab** ({key:restoreTab}) instead.'],
  },
  {
    id: 'automations',
    title: 'What Hyper does for you',
    summary: 'Every automation and timed message, and how to change your mind.',
    keywords: ['automatic', 'automation', 'timed message', 'notification', 'notice', 'toast', 'undo', 'message timing', 'autofolders', 'deduplication', 'tab bar order', 'linked', 'now playing', 'music', 'play/pause'],
    intro: 'Hyper takes care of the fiddly stuff. When it acts on a hunch, a short message slides into the top bar with one button, so you can change your mind before the ring runs out.',
    embed: {
      caption: 'Timed messages show here, in your sidebar’s top bar.',
      height: 64,
      pieces: ['topbar'],
    },
    sections: [
      {
        title: 'Timed messages',
        asks: ['What is the ring in the top bar?', 'How do I undo something?', 'What do the messages mean?', 'How do I make messages stay longer?'],
        text: [
          'Each message has one button in a shrinking ring. Its icon tells you what it does:',
          '- **Undo** puts things back as they were.',
          '- **Tick** says yes to something Hyper offers.',
          '- **Cross** cancels something Hyper did for you.',
          '- **Copy** puts the message on your clipboard.',
          'Let the ring run out and nothing more happens. Middle-click a message to dismiss it. Messages stay 7 seconds; set anywhere from 3 to 15 with **Message timing** in Settings.',
        ],
      },
      {
        title: 'Things Hyper does by itself',
        asks: ['What does Hyper do automatically?', 'Why did Hyper move my tab?', 'Why did my tab get a new name?', 'How do I stop the tab bar reordering?'],
        text: [
          '- **Saves every tab** as a bookmark, so tabs come back after a restart or a closed window. See [[sessions]].',
          '- **Keeps one tab per page**, as fussily as **Deduplication** in Settings says. See [[duplicates]].',
          '- **Puts new windows in a space**, and tabs dragged into a window join its space.',
          '- **Lets spaces sleep** by collapsing their tab groups when you switch.',
          '- **Gathers tabs by site** into folders, in the spaces ticked under **Autofolders**.',
          '- **Keeps the tab bar in order** with your Tabs list, with **Re-arrange browser tab bar** on.',
          '- **Links tabs to bookmarks**: a tab that reaches a bookmarked page links to it, and they share a name.',
          '- **Shows what’s playing** at the foot of the sidebar, with play and pause.',
          '- **Fills empty favourites** with your recent tabs.',
        ],
      },
    ],
    keys: [
      { keys: [gesture('Middle-click')], does: 'Dismiss a timed message' },
      { shortcut: 'settings', does: 'Settings, for Deduplication, Autofolders, Message timing and every switch' },
    ],
    messages: [
      MESSAGES.deduplicate,
      MESSAGES.deduplicated,
      MESSAGES.deduplicatedFromApp,
      MESSAGES.duplicatePrevented,
      MESSAGES.alreadyOpen,
      MESSAGES.switchedSpace,
      MESSAGES.linked,
      MESSAGES.fixPlayPause,
      MESSAGES.closedTab,
      MESSAGES.closedTabs,
      MESSAGES.closedFolder,
      MESSAGES.closedItems,
      MESSAGES.removedFolder,
      MESSAGES.unpinned,
      MESSAGES.deletedBookmark,
      MESSAGES.deletedFolder,
      MESSAGES.deletedItems,
      MESSAGES.movedTab,
      MESSAGES.movedBookmark,
      MESSAGES.movedFolder,
      MESSAGES.movedItems,
      MESSAGES.copied,
    ],
    noUndo: [
      'Closing a tab from the browser’s tab strip. Use **Reopen closed tab** ({key:restoreTab}) instead.',
      'Closing a page in another space from Search.',
      'Dragging tabs in from another window.',
    ],
  },
  {
    id: 'sessions',
    title: 'Never lose a tab',
    summary: 'Every tab is saved as a bookmark, restored after restarts and synced to your other devices.',
    keywords: ['session', 'save tabs', 'restore', 'recover', 'crash', 'restart', 'sync', 'other devices', 'other sessions', 'backup', 'lost tabs', 'reopen'],
    intro: 'Hyper saves every tab as a bookmark the moment you open it. Close the browser, restart your computer or pick up another device: your tabs wait for you.',
    embed: {
      caption: 'Open Recent tabs and turn on Show tabs from other sessions to see your other devices’ tabs here.',
      height: 420,
      pieces: ['lists'],
    },
    sections: [
      {
        title: 'Saved as you go',
        asks: ['Where are my tabs saved?', 'What is the hyper bookmarks folder?', 'Do I need to save my tabs?'],
        text: [
          'Each space keeps its tabs as bookmarks, in the **hyper** folder on your bookmarks bar. They update as you browse, so there’s no save button to forget.',
        ],
      },
      {
        title: 'After a restart',
        asks: ['My tabs disappeared after a restart', 'Where did my tabs go?', 'I closed a window by accident', 'How do I get my tabs back?'],
        text: [
          'Hyper reopens your tabs in every space, where you left them. Close a window and its tabs move to another window showing that space, or wait until you next open it.',
        ],
      },
      {
        title: 'On your other devices',
        asks: ['How do I sync tabs to my phone?', 'Can I use Hyper on another computer?', 'Do my spaces sync?'],
        text: [
          'Turn on bookmark sync in your browser and your spaces, bookmarks and saved tabs go wherever you sign in. Hyper has no account and no server; your browser’s own sync does the carrying.',
        ],
      },
      {
        title: 'See other sessions',
        asks: ['How do I see tabs from my other devices?', 'How do I open a tab from another computer?'],
        text: [
          'Press {key:recentTabs}, or click **Recent tabs**, and turn on **Show tabs from other sessions**. The tabs your other devices saved appear below your own. Click one to open it here, or drag, copy and paste it just like your own tabs.',
        ],
      },
    ],
    keys: [
      { shortcut: 'recentTabs' },
      { shortcut: 'restoreTab' },
    ],
    messages: [
      MESSAGES.closedTab,
      MESSAGES.closedItems,
    ],
  },
  {
    id: 'privacy',
    title: 'Open source and safe',
    summary: 'Hyper is open source, needs no account and keeps your data on your device.',
    keywords: ['privacy', 'security', 'safe', 'open source', 'source code', 'tracking', 'data', 'permissions', 'licence', 'license', 'account', 'offline'],
    intro: 'Hyper is open source and keeps everything on your device. No account, no tracking and no servers.',
    sections: [
      {
        title: 'Your data stays yours',
        asks: ['Is Hyper safe?', 'Does Hyper track me?', 'What data does Hyper collect?', 'Does Hyper read my pages?'],
        text: [
          '- Your spaces, saved tabs and settings live in your browser’s bookmarks and storage.',
          '- Hyper never uploads your tabs, bookmarks, history, searches or page text.',
          '- If you turn on bookmark sync, it’s your browser’s sync, not ours.',
          '- Page text search starts off. Turn it on and Hyper reads text on your device and keeps it in memory only.',
          '- Private windows are left well alone.',
        ],
      },
      {
        title: 'Open source',
        asks: ['Is Hyper open source?', 'Where is the source code?'],
        text: [
          'Every line of Hyper is public, so anyone can check what it does. {source}',
        ],
      },
      {
        title: 'Why it asks for permissions',
        asks: ['Why does Hyper need these permissions?', 'Why does Hyper ask for site access?'],
        text: [
          'Hyper needs your tabs, tab groups, bookmarks and history to show and search them, and your clipboard to copy and paste. It asks for access to a site only if you want play and pause to work there.',
        ],
      },
      {
        title: 'Works offline',
        asks: ['Does Hyper work offline?', 'Do I need an internet connection?'],
        text: [
          'These help pages, Search and everything else in Hyper work without an internet connection.',
        ],
      },
    ],
    keys: [],
    messages: [],
  },
];

const topicsById = new Map(HELP_TOPICS.map((topic) => [topic.id, topic]));

/** Whether a value, such as a URL hash or a search item key, names a help topic. */
export function isHelpTopicId(value: unknown): value is HelpTopicId {
  return typeof value === 'string' && topicsById.has(value as HelpTopicId);
}

/** The catalogue entry for a topic. */
export function helpTopic(id: HelpTopicId): HelpTopic {
  return topicsById.get(id) as HelpTopic;
}

/** The help page's title for a tab or window. */
export function helpDocumentTitle(id: HelpTopicId): string {
  return `${helpTopic(id).title} - Hyper help`;
}

/** A section's anchor on its page, from its title: `What’s in there` is `whats-in-there`. */
export function helpSectionId(section: Pick<HelpSection, 'title'>): string {
  return section.title.toLocaleLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Whether a topic has a section with this anchor. */
export function isHelpSectionId(topic: HelpTopicId, section: unknown): section is string {
  return typeof section === 'string' && helpTopic(topic).sections.some((entry) => helpSectionId(entry) === section);
}

/** The extension help page's hash for a topic, and a section of it when it has one by that anchor. */
export function helpPageHash(topic: HelpTopicId, section?: string): string {
  return isHelpSectionId(topic, section) ? `${topic}/${section}` : topic;
}

/** The topic and section an extension help page's hash names; an unknown topic is the start page. */
export function parseHelpPageHash(hash: string): { section?: string; topic: HelpTopicId } {
  const [topic, section] = decodeURIComponent(hash.replace(/^#/, '')).split('/');
  if (!isHelpTopicId(topic)) return { topic: 'start' };
  return isHelpSectionId(topic, section) ? { section, topic } : { topic };
}

/** Where Hyper's source is published, and its licence, as package.json says at build time. */
export function helpSourceInfo(): { license?: string; url: string } {
  const { license, repository } = packageJson as { license?: unknown; repository?: unknown };
  const url = typeof repository === 'string'
    ? repository
    : typeof (repository as { url?: unknown } | undefined)?.url === 'string'
      ? (repository as { url: string }).url
      : undefined;
  return {
    ...(typeof license === 'string' && license ? { license } : {}),
    url: url?.replace(/^git\+/, '').replace(/\.git$/, '') || 'http://hyper/',
  };
}

/** The ids a key entry covers, in order. */
export function helpKeyShortcutIds(key: HelpKey): readonly ShortcutId[] {
  if (!('shortcut' in key)) return [];
  return typeof key.shortcut === 'string' ? [key.shortcut] : key.shortcut;
}

/** A key entry's keys for the reader's platform, as alternatives (`or`) or a range (`to`). */
export function helpKeyChoices(
  key: HelpKey,
  platform: ShortcutPlatform = currentPlatform,
): { joiner: 'or' | 'to'; labels: string[] } {
  if ('keys' in key) return { joiner: 'or', labels: key.keys.map((binding) => bindingLabel(binding, platform)) };
  const ids = helpKeyShortcutIds(key);
  const [first] = ids;
  const last = ids.at(-1);
  if (ids.length > 2 && first && last) {
    return { joiner: 'to', labels: [first, last].map((id) => bindingLabel(shortcutBinding(id), platform)) };
  }
  return {
    joiner: 'or',
    labels: ids.flatMap((id) => [shortcutBinding(id), ...(SHORTCUTS[id].alternates ?? [])])
      .map((binding) => bindingLabel(binding, platform)),
  };
}

/** How a key entry reads on screen: `⌥1 to ⌥9`, `⌘P or ⌘K or /`, `⇧Click`. */
export function helpKeyLabel(key: HelpKey, platform: ShortcutPlatform = currentPlatform): string {
  const { joiner, labels } = helpKeyChoices(key, platform);
  return labels.join(` ${joiner} `);
}

/** What a key entry does, in words. */
export function helpKeyAction(key: HelpKey): string {
  if (key.does) return key.does;
  const [id] = helpKeyShortcutIds(key);
  return id ? SHORTCUTS[id].label : '';
}

const modifierNames: Readonly<Record<ShortcutPlatform, Readonly<Record<'alt' | 'mod' | 'shift', string>>>> = {
  mac: { alt: '⌥', mod: '⌘', shift: '⇧' },
  other: { alt: 'Alt', mod: 'Ctrl', shift: 'Shift' },
};

/** A piece of inline text, ready to render. */
export type HelpInline =
  | { kind: 'text'; text: string }
  | { kind: 'label'; text: string }
  | { kind: 'key'; text: string }
  | { kind: 'link'; text: string; topic: HelpTopicId }
  | { kind: 'source'; text: string; url: string };

const INLINE_PATTERN = /\*\*(.+?)\*\*|\[\[([a-z-]+)(?:\|(.+?))?\]\]|\{key:(\w+)\}|\{(mod|alt|shift)\}|\{source\}/g;

/** Splits a line of help text into its plain text, labels, keys and links. */
export function parseHelpInline(line: string, platform: ShortcutPlatform = currentPlatform): HelpInline[] {
  const names = modifierNames[platform];
  const parts: HelpInline[] = [];
  let last = 0;
  const text = (value: string) => {
    if (!value) return;
    const previous = parts[parts.length - 1];
    if (previous?.kind === 'text') previous.text += value;
    else parts.push({ kind: 'text', text: value });
  };
  for (const match of line.matchAll(INLINE_PATTERN)) {
    text(line.slice(last, match.index));
    last = match.index + match[0].length;
    const [, label, topic, linkText, shortcut, modifier] = match;
    if (label !== undefined) parts.push({ kind: 'label', text: label });
    else if (topic !== undefined) {
      if (!isHelpTopicId(topic)) throw new Error(`Unknown help topic: ${topic}`);
      parts.push({ kind: 'link', text: linkText ?? helpTopic(topic).title, topic });
    } else if (shortcut !== undefined) {
      if (!(shortcut in SHORTCUTS)) throw new Error(`Unknown shortcut: ${shortcut}`);
      parts.push({ kind: 'key', text: bindingLabel(shortcutBinding(shortcut as ShortcutId), platform) });
    } else if (modifier !== undefined) {
      text(names[modifier as 'alt' | 'mod' | 'shift']);
    } else {
      const source = helpSourceInfo();
      parts.push({
        kind: 'source',
        text: source.license ? `Read the source (${source.license} licence)` : 'Read the source',
        url: source.url,
      });
    }
  }
  text(line.slice(last));
  return parts;
}

/** A line as plain text, for Search and accessible names. */
export function helpPlainText(line: string, platform: ShortcutPlatform = currentPlatform): string {
  return parseHelpInline(line, platform).map((part) => part.text).join('').replace(/^- /, '');
}
