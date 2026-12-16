import type { Plugin } from 'vite';
import { defineConfig } from 'wxt';

const UNUSED_PLAYWRIGHT_MODULE = '\0auto:unused-playwright-module';

const UNUSED_PLAYWRIGHT_IMPORTS = new Set(['../playwright', './bidiOverCdp', 'playwright-core']);

/**
 * playwright-crx keeps lazy requires for Playwright's desktop recorder window,
 * WebDriver BiDi, and the test runner's `playwright` fixture (which requires the
 * desktop `playwright-core`). An extension never reaches them, so they resolve to a stub.
 */
function stubUnusedPlaywrightModules(): Plugin {
  return {
    name: 'auto:stub-unused-playwright-modules',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer?.includes('/playwright-crx/') && UNUSED_PLAYWRIGHT_IMPORTS.has(source)) {
        return UNUSED_PLAYWRIGHT_MODULE;
      }
      return undefined;
    },
    load(id) {
      if (id !== UNUSED_PLAYWRIGHT_MODULE) return undefined;
      return 'const unavailable = () => { throw new Error("This Playwright feature is unavailable in a browser extension."); };\n' +
        'export const createPlaywright = unavailable;\nexport const connectBidiOverCdp = unavailable;\n';
    },
  };
}

export default defineConfig({
  outDir: 'output',
  // End-to-end runs build beside the folder a developer's browser loads, never into it (decision 10).
  ...(process.env.AUTO_E2E_BUILD ? { outDirTemplate: '{{browser}}-mv{{manifestVersion}}-e2e' } : {}),
  modules: ['@wxt-dev/module-react'],
  // Playwright CRX drives tabs through chrome.debugger, which only Chromium browsers provide.
  targetBrowsers: ['chrome', 'edge'],
  vite: () => ({
    plugins: [stubUnusedPlaywrightModules()],
    define: {
      // @babel/types reads this flag as it loads, and the service worker has no `process`.
      'process.env.BABEL_TYPES_8_BREAKING': 'false',
    },
    build: {
      // Monaco and Playwright are large by nature; the extension loads them from disk.
      chunkSizeWarningLimit: 8000,
      rolldownOptions: {
        onwarn(warning, warn) {
          // "use no memo" only tells React Compiler to skip this file; dropping it from a bundle is harmless.
          if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('react-compiler-runtime')) return;
          warn(warning);
        },
      },
    },
    worker: {
      format: 'es',
    },
  }),
  manifest: ({ command }) => ({
    name: command === 'serve' ? 'Auto (Dev)' : 'Auto',
    description: 'Record and replay automations on the current tab.',
    version: '0.1.0',
    minimum_chrome_version: '116',
    permissions: ['debugger', 'downloads', 'sidePanel', 'storage', 'tabs'],
    action: {
      default_title: 'Open Auto',
    },
  }),
});
