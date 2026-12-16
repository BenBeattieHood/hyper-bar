import { matchesPattern, type Caller, type Core, type Domain } from './core';
import type { TabStrip } from './tabStrip';
import type { Tab } from './types';

interface Permissions {
  origins?: string[];
  permissions?: string[];
}

/** `permissions`, holding what the manifest asks for. Requests for more are declined, as a person might. */
function createPermissions(core: Core): Domain {
  const manifest = core.options.manifest ?? {};
  const held = new Set((manifest.permissions as string[] | undefined) ?? []);
  const origins = (manifest.host_permissions as string[] | undefined) ?? [];
  const holds = (request: Permissions) =>
    (request.permissions ?? []).every((permission) => held.has(permission))
    && (request.origins ?? []).every((origin) => origins.some((pattern) =>
      pattern === origin || matchesPattern(pattern, origin.replace(/\*/g, 'x'))));
  return {
    events: ['permissions.onAdded', 'permissions.onRemoved'],
    methods: {
      'permissions.contains': (_caller, request: Permissions) => holds(request),
      'permissions.getAll': () => ({ origins: [...origins], permissions: [...held] }),
      'permissions.request': (_caller, request: Permissions) => holds(request),
      'permissions.remove': () => false,
    },
  };
}

/** `commands`, listing the manifest's keyboard shortcuts. */
function createCommands(core: Core): Domain {
  const commands = (core.options.manifest?.commands ?? {}) as Record<string, {
    description?: string;
    suggested_key?: { default?: string; mac?: string };
  }>;
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  return {
    events: ['commands.onCommand'],
    methods: {
      'commands.getAll': () => Object.entries(commands).map(([name, command]) => ({
        description: command.description ?? '',
        name,
        shortcut: (mac ? command.suggested_key?.mac : undefined) ?? command.suggested_key?.default ?? '',
      })),
    },
  };
}

/** `sidePanel`, remembering which windows have the panel open so the host can show it. */
function createSidePanel(core: Core, tabStrip: TabStrip) {
  let behavior = { openPanelOnActionClick: false };
  let options: Record<string, unknown> = { enabled: true, path: core.options.manifest?.side_panel
    ? (core.options.manifest.side_panel as { default_path?: string }).default_path
    : undefined };
  const open = new Set<number>();
  const domain: Domain = {
    events: ['sidePanel.onClosed', 'sidePanel.onOpened'],
    methods: {
      'sidePanel.getLayout': () => ({ side: core.options.sidePanelSide ?? 'right' }),
      'sidePanel.getOptions': () => ({ ...options }),
      'sidePanel.getPanelBehavior': () => ({ ...behavior }),
      'sidePanel.open': (caller, target: { tabId?: number; windowId?: number }) => {
        const windowId = target.windowId ?? (target.tabId === undefined
          ? tabStrip.currentWindowId(caller)
          : tabStrip.tab(target.tabId).windowId);
        if (open.has(windowId)) return;
        open.add(windowId);
        core.emit('sidePanel.onOpened', { path: options.path, windowId });
        core.changed();
      },
      'sidePanel.setOptions': (_caller, next: Record<string, unknown>) => {
        options = { ...options, ...next };
      },
      'sidePanel.setPanelBehavior': (_caller, next: { openPanelOnActionClick?: boolean }) => {
        behavior = { ...behavior, ...next };
      },
    },
  };
  return {
    domain,
    isOpen: (windowId: number) => open.has(windowId),
    close: (windowId: number) => {
      if (!open.delete(windowId)) return;
      core.emit('sidePanel.onClosed', { path: options.path, windowId });
      core.changed();
    },
  };
}

/** `search`, loading the default engine's results in a tab or window. */
function createSearch(core: Core, tabStrip: TabStrip): Domain {
  const searchUrl = core.options.searchUrl
    ?? ((text: string) => `https://www.google.com/search?q=${encodeURIComponent(text)}`);
  const query = tabStrip.domain.methods['tabs.query']!;
  const create = tabStrip.domain.methods['tabs.create']!;
  return {
    events: [],
    methods: {
      'search.query': (caller: Caller, details: { disposition?: string; tabId?: number; text: string }) => {
        const url = searchUrl(details.text);
        if (details.disposition === 'NEW_TAB' || details.disposition === 'NEW_WINDOW') {
          if (details.disposition === 'NEW_WINDOW') tabStrip.domain.methods['windows.create']!(caller, { url });
          else create(caller, { url });
          return;
        }
        const tabId = details.tabId ?? (query(caller, { active: true, currentWindow: true }) as Tab[])[0]?.id;
        if (tabId === undefined) create(caller, { url });
        else tabStrip.navigateTab(tabId, url);
      },
    },
  };
}

/** `action`, whose clicks the host fires and whose badge and title are not shown. */
function createAction(): Domain {
  const noop = () => undefined;
  return {
    events: ['action.onClicked'],
    methods: Object.fromEntries([
      'action.disable', 'action.enable', 'action.setBadgeBackgroundColor', 'action.setBadgeText',
      'action.setIcon', 'action.setPopup', 'action.setTitle',
    ].map((name) => [name, noop])),
  };
}

/** The namespaces Hyper touches lightly: what it needs of them, and no more. */
export function createMisc(core: Core, tabStrip: TabStrip) {
  const sidePanel = createSidePanel(core, tabStrip);
  return {
    domains: [createPermissions(core), createCommands(core), sidePanel.domain, createSearch(core, tabStrip), createAction()],
    sidePanel,
  };
}
