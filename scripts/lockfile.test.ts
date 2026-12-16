import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const lockfile = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8');

// pnpm normally records package integrity instead of registry URLs. Reject any
// explicit URL that could bind a package to a private registry or mirror.
test('every locked package URL uses the public npm registry', () => {
  const urls = lockfile.match(/https?:\/\/[^\s)}]+/g) ?? [];
  const elsewhere = urls.filter((url) => !url.startsWith('https://registry.npmjs.org/'));

  expect(elsewhere).toEqual([]);
});
