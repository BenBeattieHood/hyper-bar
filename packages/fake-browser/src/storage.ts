import type { Core, Domain, Method } from './core';

const AREAS = ['local', 'managed', 'session', 'sync'] as const;
type AreaName = typeof AREAS[number];

const QUOTAS: Record<AreaName, Record<string, number>> = {
  local: { QUOTA_BYTES: 10_485_760 },
  managed: {},
  session: { QUOTA_BYTES: 10_485_760 },
  sync: { MAX_ITEMS: 512, QUOTA_BYTES: 102_400, QUOTA_BYTES_PER_ITEM: 8_192 },
};

/** Storage keeps what JSON keeps, as Chromium's does: `undefined` members vanish and a Map becomes `{}`. */
function serialised(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/** `storage`'s areas, each firing its own `onChanged` and the namespace's, only for values that changed. */
export function createStorage(core: Core) {
  const areas = new Map<AreaName, Map<string, unknown>>(AREAS.map((name) => [name, new Map()]));
  for (const name of ['local', 'session', 'sync'] as const) {
    for (const [key, value] of Object.entries(core.options.storage?.[name] ?? {})) {
      areas.get(name)!.set(key, serialised(value));
    }
  }

  const area = (name: AreaName) => areas.get(name)!;
  const writable = (name: AreaName) => {
    if (name === 'managed') throw new Error('This is a read-only store.');
    return area(name);
  };
  const report = (name: AreaName, changes: Record<string, { newValue?: unknown; oldValue?: unknown }>) => {
    if (!Object.keys(changes).length) return;
    core.emit(`storage.${name}.onChanged`, changes);
    core.emit('storage.onChanged', changes, name);
  };
  const keysOf = (keys: unknown): string[] | undefined => {
    if (keys === null || keys === undefined) return undefined;
    if (typeof keys === 'string') return [keys];
    if (Array.isArray(keys)) return keys as string[];
    return Object.keys(keys as object);
  };

  const methods: Record<string, Method> = {};
  for (const name of AREAS) {
    methods[`storage.${name}.get`] = (_caller, keys?: string | string[] | Record<string, unknown> | null) => {
      const values = area(name);
      const wanted = keysOf(keys) ?? [...values.keys()];
      const defaults = keys && typeof keys === 'object' && !Array.isArray(keys) ? keys as Record<string, unknown> : {};
      return Object.fromEntries(wanted.flatMap((key) => {
        if (values.has(key)) return [[key, serialised(values.get(key))]];
        return key in defaults ? [[key, defaults[key]]] : [];
      }));
    };
    methods[`storage.${name}.getKeys`] = () => [...area(name).keys()];
    methods[`storage.${name}.getBytesInUse`] = (_caller, keys?: string | string[] | null) => {
      const values = area(name);
      return (keysOf(keys) ?? [...values.keys()])
        .filter((key) => values.has(key))
        .reduce((total, key) => total + key.length + JSON.stringify(values.get(key)).length, 0);
    };
    methods[`storage.${name}.set`] = (_caller, items: Record<string, unknown>) => {
      const values = writable(name);
      const changes: Record<string, { newValue?: unknown; oldValue?: unknown }> = {};
      for (const [key, raw] of Object.entries(items)) {
        const value = serialised(raw);
        if (value === undefined) continue;
        const had = values.has(key);
        const old = values.get(key);
        values.set(key, value);
        if (!had || JSON.stringify(old) !== JSON.stringify(value)) {
          changes[key] = { newValue: serialised(value), ...(had ? { oldValue: serialised(old) } : {}) };
        }
      }
      report(name, changes);
    };
    methods[`storage.${name}.remove`] = (_caller, keys: string | string[]) => {
      const values = writable(name);
      const changes: Record<string, { oldValue?: unknown }> = {};
      for (const key of keysOf(keys) ?? []) {
        if (!values.has(key)) continue;
        changes[key] = { oldValue: serialised(values.get(key)) };
        values.delete(key);
      }
      report(name, changes);
    };
    methods[`storage.${name}.clear`] = () => {
      const values = writable(name);
      const changes = Object.fromEntries([...values].map(([key, value]) => [key, { oldValue: serialised(value) }]));
      values.clear();
      report(name, changes);
    };
    methods[`storage.${name}.setAccessLevel`] = () => undefined;
  }

  const domain: Domain = {
    constants: Object.fromEntries(AREAS.map((name) => [`storage.${name}`, QUOTAS[name]])),
    events: ['storage.onChanged', ...AREAS.map((name) => `storage.${name}.onChanged`)],
    methods,
  };
  return { domain };
}
