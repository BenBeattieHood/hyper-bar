import { manifestKey, shortcutBinding } from './shortcuts';

export interface HyperManifestOptions {
  browser: string;
  command: 'build' | 'serve';
  /** The store version, which must rise with every release. */
  version: string;
}

const VERSION_PATTERN = /^\d+(?:\.\d+){0,3}$/;

/**
 * Hyper's manifest. The build writes it, and the website's fake browser reads
 * the same permissions and commands, so the demo runs with what users grant.
 */
export function hyperManifest({ browser, command, version }: HyperManifestOptions) {
  if (!VERSION_PATTERN.test(version)) throw new Error(`Invalid extension version: ${version}`);
  const isFirefox = browser === 'firefox';
  return {
    name: command === 'serve' ? 'Hyper (Dev)' : 'Hyper',
    description: 'A spatial sidebar for bookmarks and tabs.',
    version,
    ...(!isFirefox && { minimum_chrome_version: '116' }),
    permissions: isFirefox
      ? [
          'bookmarks',
          'clipboardRead',
          'clipboardWrite',
          'history',
          'search',
          'sessions',
          'storage',
          'tabs',
          'webNavigation',
        ]
      : [
          'bookmarks',
          'clipboardRead',
          'clipboardWrite',
          'favicon',
          'history',
          'search',
          'sessions',
          'sidePanel',
          'storage',
          'tabGroups',
          'tabs',
          'webNavigation',
        ],
    ...(!isFirefox && {
      optional_permissions: ['scripting'],
      optional_host_permissions: ['http://*/*', 'https://*/*'],
    }),
    ...(isFirefox && {
      browser_specific_settings: {
        gecko: {
          id: 'hyper',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
    action: {
      default_title: 'Open Hyper',
    },
    commands: {
      [isFirefox ? 'open-command-bar' : '_execute_action']: {
        suggested_key: {
          default: manifestKey(shortcutBinding('openHyper', isFirefox), 'default'),
          mac: manifestKey(shortcutBinding('openHyper', isFirefox), 'mac'),
        },
        ...(isFirefox && { description: 'Open the Hyper command bar' }),
      },
    },
    chrome_url_overrides: {
      newtab: 'newtab.html',
    },
    web_accessible_resources: isFirefox
      ? ['newtab.html', 'inpage.html', 'assets/*', 'chunks/*']
      : [{
          resources: ['newtab.html', 'inpage.html', 'assets/*', 'chunks/*'],
          matches: ['http://*/*', 'https://*/*'],
        }],
  };
}
