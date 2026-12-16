import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

type LockedPackage = { resolved?: string; link?: boolean };

const lockfile = JSON.parse(
  readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
) as { packages: Record<string, LockedPackage> };

// npm swaps registry.npmjs.org for each machine's configured registry, so a lockfile
// that names a private mirror cannot install in CI, and one it cannot parse drops packages.
test('every locked package resolves from the public npm registry', () => {
  const elsewhere = Object.entries(lockfile.packages)
    .filter(([, pkg]) => !pkg.link && pkg.resolved !== undefined)
    .filter(([, pkg]) => !pkg.resolved!.startsWith('https://registry.npmjs.org/'))
    .map(([path, pkg]) => `${path}: ${pkg.resolved}`);

  expect(elsewhere).toEqual([]);
});
