import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'wxt';
import { hyperManifest } from './entrypoints/lib/manifest';

// One id for everything a build emits, so a page can tell when the browser is still running an older background worker.
const buildId = new Date().toISOString();

/** The folder under output/ an end-to-end build writes, refusing names that could leave it. */
function e2eOutDir(name: string | undefined): string {
  if (name === undefined) return '{{browser}}-mv{{manifestVersion}}-e2e';
  if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name)) throw new Error(`HYPER_E2E_OUT_DIR must be a plain folder name, not ${name}`);
  return name;
}

export default defineConfig({
  outDir: 'output',
  // End-to-end runs build beside the folder a browser has loaded unpacked, never over it,
  // and a sandboxed run names its own folder so concurrent runs cannot rebuild each other's.
  ...(process.env.HYPER_E2E_BUILD ? { outDirTemplate: e2eOutDir(process.env.HYPER_E2E_OUT_DIR) } : {}),
  modules: ['@wxt-dev/module-react'],
  // Explicit imports keep the source portable, so the website can bundle the extension's code too.
  imports: false,
  vite: () => ({
    build: {
      modulePreload: {
        resolveDependencies: (_filename, dependencies, { hostId, hostType }) =>
          hostType === 'html' && /(?:^|\/)newtab(?:\/index)?\.html$/.test(hostId)
            ? []
            : dependencies,
      },
    },
    define: {
      'import.meta.env.HYPER_BUILD_ID': JSON.stringify(buildId),
    },
    optimizeDeps: {
      entries: ['entrypoints/**/*.html'],
    },
    resolve: {
      alias: {
        // Workspaces may hoist flexsearch, so find it the way Node would.
        flexsearch: join(
          dirname(fileURLToPath(import.meta.resolve('flexsearch'))),
          'flexsearch.light.module.min.js',
        ),
      },
    },
  }),
  manifest: ({ browser, command }) => hyperManifest({
    browser,
    command,
    version: process.env.HYPER_EXTENSION_VERSION ?? '0.1.0',
  }),
});
