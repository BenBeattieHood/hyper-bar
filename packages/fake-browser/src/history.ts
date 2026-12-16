import { clone, type Core, type Domain } from './core';
import type { HistoryItem } from './types';

interface Visit {
  id: string;
  time: number;
  transition: string;
}

interface Entry extends HistoryItem {
  visits: Visit[];
}

/** Chrome keeps history for the web and files, not for its own or extensions' pages. */
function recordable(url: string): boolean {
  return /^(https?|file|ftp):/.test(url);
}

/** `history`, filled by the tab strip as pages load. */
export function createHistory(core: Core) {
  const entries = new Map<string, Entry>();
  let lastId = 0;
  let lastVisitId = 0;

  const view = (entry: Entry): HistoryItem => ({
    id: entry.id,
    lastVisitTime: entry.lastVisitTime,
    title: entry.title,
    typedCount: entry.typedCount,
    url: entry.url,
    visitCount: entry.visitCount,
  });
  const entryFor = (url: string) => {
    let entry = entries.get(url);
    if (!entry) {
      entry = { id: String(lastId += 1), lastVisitTime: 0, title: '', typedCount: 0, url, visitCount: 0, visits: [] };
      entries.set(url, entry);
    }
    return entry;
  };
  const addVisit = (url: string, title: string | undefined, transition: string, time = core.now()) => {
    if (!recordable(url)) return;
    const entry = entryFor(url);
    entry.visits.push({ id: String(lastVisitId += 1), time, transition });
    entry.visitCount += 1;
    if (transition === 'typed') entry.typedCount += 1;
    entry.lastVisitTime = Math.max(entry.lastVisitTime, time);
    core.emit('history.onVisited', view(entry));
    if (title !== undefined && title !== entry.title) {
      entry.title = title;
      core.emit('history.onTitleChanged', { title, url });
    }
  };
  const forget = (matching: Entry[]) => {
    for (const entry of matching) entries.delete(entry.url);
    return matching.map((entry) => entry.url);
  };

  for (const seed of core.options.history ?? []) {
    if (!recordable(seed.url)) continue;
    const entry = entryFor(seed.url);
    const time = seed.lastVisitTime ?? core.now();
    const count = Math.max(1, seed.visitCount ?? 1);
    entry.title = seed.title ?? '';
    entry.typedCount = seed.typedCount ?? 0;
    entry.visitCount = count;
    entry.lastVisitTime = time;
    entry.visits = Array.from({ length: count }, (_, index) => ({
      id: String(lastVisitId += 1),
      time: time - (count - 1 - index) * 3_600_000,
      transition: index < entry.typedCount ? 'typed' : 'link',
    }));
  }

  const domain: Domain = {
    events: ['history.onTitleChanged', 'history.onVisitRemoved', 'history.onVisited'],
    methods: {
      'history.search': (_caller, query: { endTime?: number; maxResults?: number; startTime?: number; text: string }) => {
        const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
        const startTime = query.startTime ?? core.now() - 24 * 3_600_000;
        const endTime = query.endTime ?? Infinity;
        const maxResults = query.maxResults ?? 100;
        const results = [...entries.values()]
          .filter((entry) => entry.visits.some((visit) => visit.time >= startTime && visit.time <= endTime))
          .filter((entry) => {
            const haystack = `${entry.title} ${entry.url}`.toLowerCase();
            return words.every((word) => haystack.includes(word));
          })
          .sort((a, b) => b.lastVisitTime - a.lastVisitTime);
        return (maxResults === 0 ? results : results.slice(0, maxResults)).map(view);
      },
      'history.getVisits': (_caller, details: { url: string }) => {
        const entry = entries.get(details.url);
        return (entry?.visits ?? []).map((visit) => ({
          id: entry!.id,
          isLocal: true,
          referringVisitId: '0',
          transition: visit.transition,
          visitId: visit.id,
          visitTime: visit.time,
        }));
      },
      'history.addUrl': (_caller, details: { title?: string; transition?: string; url: string; visitTime?: number }) => {
        if (!recordable(details.url)) throw new Error(`Invalid URL: ${details.url}`);
        addVisit(details.url, details.title, details.transition ?? 'link', details.visitTime);
      },
      'history.deleteUrl': (_caller, details: { url: string }) => {
        const urls = forget([...entries.values()].filter((entry) => entry.url === details.url));
        if (urls.length) core.emit('history.onVisitRemoved', { allHistory: false, urls });
      },
      'history.deleteRange': (_caller, range: { endTime: number; startTime: number }) => {
        const urls: string[] = [];
        for (const entry of [...entries.values()]) {
          entry.visits = entry.visits.filter((visit) => visit.time < range.startTime || visit.time > range.endTime);
          if (entry.visits.length) {
            entry.visitCount = entry.visits.length;
            entry.lastVisitTime = Math.max(...entry.visits.map((visit) => visit.time));
          } else {
            urls.push(...forget([entry]));
          }
        }
        if (urls.length) core.emit('history.onVisitRemoved', { allHistory: false, urls });
      },
      'history.deleteAll': () => {
        entries.clear();
        core.emit('history.onVisitRemoved', { allHistory: true, urls: [] });
      },
    },
  };

  return {
    domain,
    /** Records a page load, as the tab strip reports it. */
    visit: (url: string, title: string, transition: string) => addVisit(url, title, transition),
    items: () => clone([...entries.values()].map(view)),
  };
}
