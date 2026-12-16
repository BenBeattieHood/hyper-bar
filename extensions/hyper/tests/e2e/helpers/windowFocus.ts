import type { Worker } from '@playwright/test';

/**
 * Records each window the background asks Chrome to focus, while still passing
 * the request on. Headless Chromium reports every window as focused and ignores
 * `windows.update({ focused: true })`, so `windows.getLastFocused` cannot show
 * a switch between windows there; Hyper's request is the nearest observable layer.
 */
export async function recordWindowFocusRequests(worker: Worker) {
  await worker.evaluate(() => {
    type UpdateInfo = { focused?: boolean };
    const extension = globalThis as unknown as {
      chrome: { windows: { update: (windowId: number, info: UpdateInfo) => Promise<unknown> } };
    };
    const windows = extension.chrome.windows;
    const update = windows.update.bind(windows);
    const windowIds: number[] = [];
    Object.defineProperty(globalThis, 'hyperWindowFocusRequestsForTest', {
      configurable: true,
      value: windowIds,
    });
    Object.defineProperty(windows, 'update', {
      configurable: true,
      value: (windowId: number, info: UpdateInfo) => {
        if (info?.focused) windowIds.push(windowId);
        return update(windowId, info);
      },
    });
  });
}

/** The windows the background has asked to focus since recording began, oldest first. */
export const windowFocusRequests = (worker: Worker) => worker.evaluate(() =>
  [...(globalThis as unknown as { hyperWindowFocusRequestsForTest?: number[] })
    .hyperWindowFocusRequestsForTest ?? []]);

/** The window the background last asked to focus, if any. */
export const lastWindowFocusRequest = async (worker: Worker) =>
  (await windowFocusRequests(worker)).at(-1);
