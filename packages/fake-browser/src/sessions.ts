import { clone, type Core, type Domain } from './core';
import type { Tab } from './types';

const MAX_SESSION_RESULTS = 25;

interface ClosedTab {
  lastModified: number;
  tab: Tab;
}

/**
 * `sessions`, holding recently closed tabs. Chromium has no tab or window
 * values, so they are left out here too.
 */
export function createSessions(core: Core, restoreTab: (tab: Tab) => Tab) {
  const closed: ClosedTab[] = [];
  let lastSessionId = 0;

  const domain: Domain = {
    constants: { sessions: { MAX_SESSION_RESULTS } },
    events: ['sessions.onChanged'],
    methods: {
      'sessions.getRecentlyClosed': (_caller, filter: { maxResults?: number } = {}) =>
        closed.slice(0, filter.maxResults ?? MAX_SESSION_RESULTS),
      'sessions.getDevices': () => [],
      'sessions.restore': (_caller, sessionId?: string) => {
        const index = sessionId === undefined ? 0 : closed.findIndex((entry) => entry.tab.sessionId === sessionId);
        const entry = closed[index];
        if (!entry) throw new Error(sessionId === undefined ? 'There are no recently closed sessions.' : `Invalid session id: "${sessionId}".`);
        closed.splice(index, 1);
        const tab = restoreTab(entry.tab);
        core.emit('sessions.onChanged');
        return { lastModified: Math.floor(core.now() / 1000), tab };
      },
    },
  };

  return {
    domain,
    /** Remembers a tab the moment it closes. */
    closed: (tab: Tab) => {
      if (!tab.url) return;
      closed.unshift({
        lastModified: Math.floor(core.now() / 1000),
        tab: { ...clone(tab), active: false, sessionId: String(lastSessionId += 1) },
      });
      closed.splice(MAX_SESSION_RESULTS);
      core.emit('sessions.onChanged');
    },
  };
}
