import type { CommandAction } from './commandBar';
import { isRecord } from './collections';
import type { HyperPreferences } from './preferences';
import type { SearchCommand } from './searchIndex';

/*
 * The settings Hyper shows, named once so the Settings page and Search say the
 * same thing. A switch can be flipped from Search; a row with more than two
 * choices, such as Message timing, opens Settings at that row instead.
 */

export type SettingSwitchKey = Extract<keyof HyperPreferences,
  | 'combineTabsAndBookmarks'
  | 'groupFavouritesByDomain'
  | 'inPageSidebar'
  | 'pageTextSearch'
  | 'syncTabStripOrder'
>;

/** The rows Search opens Settings at rather than changing them itself. */
export type ShownSettingKey = 'autofolders' | 'deduplication' | 'timedMessageSeconds';

export type HyperSettingKey = SettingSwitchKey | ShownSettingKey;

export interface HyperSetting {
  /** What the row says under its title. */
  detail: string;
  /** The Settings section that holds the row. */
  section: string;
  title: string;
}

interface SettingSwitch extends HyperSetting {
  /** What "Turn on" and "Turn off" act on in Search. */
  subject: string;
}

export const SETTING_SWITCHES: Readonly<Record<SettingSwitchKey, SettingSwitch>> = {
  pageTextSearch: {
    detail: 'Find open tabs by the words on their pages',
    section: 'Search',
    subject: 'page text search',
    title: 'Include searching within page text',
  },
  groupFavouritesByDomain: {
    detail: 'One tile per site, listing its pages on hover',
    section: 'Favourites/Recent',
    subject: 'grouping favourites by domain',
    title: 'Group tiles by domain',
  },
  combineTabsAndBookmarks: {
    detail: 'Show open tabs below the bookmark tree',
    section: 'Tabs/Bookmarks',
    subject: 'combined tabs and bookmarks',
    title: 'Combine tabs and bookmarks',
  },
  syncTabStripOrder: {
    detail: 'Reordering here or in the tab bar moves the other',
    section: 'Tabs/Bookmarks',
    subject: 're-arranging the browser tab bar',
    title: 'Re-arrange browser tab bar',
  },
  inPageSidebar: {
    detail: 'Open Hyper from the corner of any webpage',
    section: 'System',
    subject: 'Hyper in pages',
    title: 'Show in pages',
  },
};

export const MESSAGE_TIMING_SETTING: HyperSetting = {
  detail: 'How long messages and undo stay up',
  section: 'System',
  title: 'Message timing',
};

export const DEDUPLICATION_SETTING: HyperSetting = {
  detail: 'How hard Hyper works to keep one tab per page',
  section: 'Tabs/Bookmarks',
  title: 'Deduplication',
};

export const AUTOFOLDERS_SETTING: HyperSetting = {
  detail: 'Group top-level tabs by domain, space by space',
  section: 'Tabs/Bookmarks',
  title: 'Autofolders',
};

interface ShownSetting {
  keywords: readonly string[];
  label: string;
  setting: HyperSetting;
}

const SHOWN_SETTINGS: Readonly<Record<ShownSettingKey, ShownSetting>> = {
  autofolders: {
    keywords: ['group', 'domain', 'site', 'space', 'Use Autofolders'],
    label: 'Change autofolders',
    setting: AUTOFOLDERS_SETTING,
  },
  deduplication: {
    keywords: ['duplicate', 'dedupe', 'none', 'balanced', 'max'],
    label: 'Change deduplication',
    setting: DEDUPLICATION_SETTING,
  },
  timedMessageSeconds: {
    keywords: ['undo', 'notifications'],
    label: 'Change message timing',
    setting: MESSAGE_TIMING_SETTING,
  },
};

/** Every setting Settings shows, switches and the rest, for anything that lists them all. */
export const HYPER_SETTINGS: readonly HyperSetting[] = [
  ...Object.values(SETTING_SWITCHES),
  ...Object.values(SHOWN_SETTINGS).map(({ setting }) => setting),
];

const switchKeys = Object.keys(SETTING_SWITCHES) as SettingSwitchKey[];

/** Whether a value names a switch Search may flip. */
export function isSettingSwitchKey(value: unknown): value is SettingSwitchKey {
  return switchKeys.includes(value as SettingSwitchKey);
}

/** Whether a value names a setting Search can show in Settings. */
export function isHyperSettingKey(value: unknown): value is HyperSettingKey {
  return Object.hasOwn(SHOWN_SETTINGS, value as string) || isSettingSwitchKey(value);
}

/** Reads a `showSettings` intent's payload, refusing a setting Settings does not show. */
export function parseShowSettingPayload(payload: unknown): { setting: HyperSettingKey } {
  const setting = isRecord(payload) ? payload.setting : undefined;
  if (!isHyperSettingKey(setting)) throw new Error('The setting is unknown.');
  return { setting };
}

const SETTING_COMMAND_PREFIX = 'setting:';
const SETTING_KEYWORDS = ['setting', 'preferences', 'hyper'];

/**
 * Search's commands for Hyper's settings: one per switch, turning it the other
 * way, and one opening Settings at each other row. Ids name the setting rather
 * than the way it turns, so a pick stays ranked whichever way it is now.
 */
export function settingCommands(
  preferences: Pick<HyperPreferences, SettingSwitchKey>,
): SearchCommand[] {
  const keywordsFor = ({ detail, section, title }: HyperSetting) =>
    [title, detail, section, ...SETTING_KEYWORDS];
  return [
    ...switchKeys.map((key): SearchCommand => {
      const setting = SETTING_SWITCHES[key];
      const value = !preferences[key];
      return {
        detail: 'Hyper setting',
        icon: 'settings',
        id: `${SETTING_COMMAND_PREFIX}${key}`,
        keywords: keywordsFor(setting),
        label: `Turn ${value ? 'on' : 'off'} ${setting.subject}`,
        preference: { key, value },
      };
    }),
    ...(Object.entries(SHOWN_SETTINGS) as [ShownSettingKey, ShownSetting][]).map(([key, shown]): SearchCommand => ({
      detail: 'Hyper setting',
      icon: 'settings',
      id: `${SETTING_COMMAND_PREFIX}${key}`,
      keywords: [...keywordsFor(shown.setting), ...shown.keywords],
      label: shown.label,
    })),
  ];
}

export interface SettingCommandHandlers {
  onDone(message: string): void;
  onError(message: string): void;
  /** Saves a switch; a refusal answers false or throws. */
  setPreference(key: SettingSwitchKey, value: boolean): Promise<boolean | void>;
  /** Opens Settings at a row; absent where this Search cannot reach Settings. */
  showSetting?(key: HyperSettingKey): unknown;
}

/** Makes a setting command runnable here, or undefined when it is not one or cannot run here. */
export function settingCommandAction(
  command: SearchCommand,
  handlers: SettingCommandHandlers,
): CommandAction | undefined {
  if (!command.id.startsWith(SETTING_COMMAND_PREFIX)) return undefined;
  const key = command.id.slice(SETTING_COMMAND_PREFIX.length);
  const preference = command.preference;
  if (preference && preference.key === key && isSettingSwitchKey(key)) {
    const { subject } = SETTING_SWITCHES[key];
    return {
      ...command,
      run: async () => {
        try {
          if (await handlers.setPreference(key, preference.value) === false) throw new Error();
          handlers.onDone(`Turned ${preference.value ? 'on' : 'off'} ${subject}`);
        } catch (error) {
          handlers.onError(error instanceof Error && error.message
            ? error.message
            : `${subject[0]?.toUpperCase()}${subject.slice(1)} could not be turned ${preference.value ? 'on' : 'off'}`);
        }
      },
    };
  }
  const { showSetting } = handlers;
  if (preference || !isHyperSettingKey(key) || !showSetting) return undefined;
  return {
    ...command,
    run: async () => {
      try {
        await showSetting(key);
      } catch (error) {
        handlers.onError(error instanceof Error && error.message ? error.message : 'Settings could not be opened');
      }
    },
  };
}

/** The setting commands this Search can run, for a surface that holds the preferences. */
export function settingCommandActions(
  preferences: Pick<HyperPreferences, SettingSwitchKey>,
  handlers: SettingCommandHandlers,
): CommandAction[] {
  return settingCommands(preferences).flatMap((command) => settingCommandAction(command, handlers) ?? []);
}
