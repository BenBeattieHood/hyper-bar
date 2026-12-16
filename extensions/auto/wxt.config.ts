import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'output',
  // End-to-end runs build beside the folder a developer's browser loads, never into it (decision 10).
  ...(process.env.AUTO_E2E_BUILD ? { outDirTemplate: '{{browser}}-mv{{manifestVersion}}-e2e' } : {}),
  modules: ['@wxt-dev/module-react'],
  // Auto drives tabs through chrome.debugger, which only Chromium browsers provide.
  targetBrowsers: ['chrome', 'edge'],
  vite: () => ({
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
