import { chromium, type BrowserContext } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

const disableFeatures = '--disable-features=';
const disabledFeatures = ['DialMediaRouteProvider', 'GlobalMediaControls', 'MediaRouter', 'OptimizationHints', 'Translate'];

/** The switches Playwright passes by default that bear on how Hyper's tests behave. */
const playwrightLikeSwitches = [
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-component-extensions-with-background-pages',
  '--disable-component-update',
  '--disable-dev-shm-usage',
  '--disable-renderer-backgrounding',
  '--disable-search-engine-choice-screen',
  '--disable-sync',
  '--mute-audio',
  '--no-default-browser-check',
  '--no-first-run',
  '--no-sandbox',
  '--password-store=basic',
  '--use-mock-keychain',
];

/**
 * Starts the bundled Chromium and drives it over a debugging port. Chromium
 * crashes when it discards a tab while Playwright drives it over the pipe that
 * `launchPersistentContext` uses, but not over a port. Features `args`
 * disables join Playwright's, since Chromium honours only the last such switch.
 * Closing the returned context ends the browser.
 */
export async function launchOverDebuggingPort(
  userDataDir: string,
  args: string[],
  headless: boolean,
): Promise<BrowserContext> {
  const isFeatureSwitch = (arg: string) => arg.startsWith(disableFeatures);
  const features = [...disabledFeatures, ...args.filter(isFeatureSwitch).flatMap((arg) => arg.slice(disableFeatures.length).split(','))];
  const browserProcess = spawn(chromium.executablePath(), [
    ...playwrightLikeSwitches,
    `${disableFeatures}${features.join(',')}`,
    ...(headless ? ['--headless=new'] : []),
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    ...args.filter((arg) => !isFeatureSwitch(arg)),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = once(browserProcess, 'exit');
  const endBrowser = async () => {
    if (browserProcess.exitCode === null && browserProcess.signalCode === null) browserProcess.kill();
    await exited;
  };
  try {
    const endpoint = await new Promise<string>((resolve, reject) => {
      createInterface({ input: browserProcess.stderr }).on('line', (line) => {
        const endpoint = /^DevTools listening on (ws:\/\/\S+)/.exec(line)?.[1];
        if (endpoint) resolve(endpoint);
      });
      browserProcess.once('error', reject);
      void exited.then(([code, signal]) => reject(new Error(`Chromium exited (${signal ?? code}) before it listened.`)));
    });
    const browser = await chromium.connectOverCDP(endpoint);
    const [context] = browser.contexts();
    if (!context) throw new Error('Chromium opened without a browser context.');
    context.close = async () => {
      await endBrowser();
      await browser.close().catch(() => undefined);
    };
    return context;
  } catch (error) {
    await endBrowser();
    throw error;
  }
}
