/**
 * Plays the visitor's part in the demo for the tour: clicking, right-clicking,
 * selecting and typing through the sidebar's own controls, so the tour shows
 * Hyper doing what it really does.
 */

/** Resolves after `ms`, or at once when `signal` aborts. */
export const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(timer);
      resolve();
    }, { once: true });
  });

/** What `find` returns once it finds something, checked each frame for up to `timeout`. */
export function waitFor<Found>(find: () => Found | null | undefined | false, timeout = 3000): Promise<Found | undefined> {
  return new Promise((resolve) => {
    const deadline = performance.now() + timeout;
    const check = () => {
      const found = find();
      if (found) resolve(found);
      else if (performance.now() > deadline) resolve(undefined);
      else requestAnimationFrame(check);
    };
    check();
  });
}

/** Resolves once nothing matches `selector`, or after `timeout`. */
export const waitForGone = async (selector: string, timeout = 3000) => {
  await waitFor(() => document.querySelector(selector) ? undefined : document.documentElement, timeout);
};

/** Where a pointer over `element`'s middle would be. */
function middleOf(element: Element) {
  const box = element.getBoundingClientRect();
  return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
}

/**
 * Presses a pointer on `element` and lets go, as a ⌘- or Ctrl-click does, with
 * no click after it: Hyper adds a row to the selection as the pointer goes down.
 */
export function toggleSelected(element: Element): void {
  const init: PointerEventInit = {
    ...middleOf(element),
    bubbles: true,
    button: 0,
    cancelable: true,
    composed: true,
    ctrlKey: true,
    isPrimary: true,
    metaKey: true,
    pointerId: 1,
    pointerType: 'mouse',
  };
  element.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
  element.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
}

/** Right-clicks `element`, then picks the item `itemId` from the menu it opens. */
export async function chooseFromMenu(element: Element, itemId: string): Promise<boolean> {
  element.dispatchEvent(new MouseEvent('contextmenu', { ...middleOf(element), bubbles: true, button: 2, cancelable: true, composed: true }));
  const item = await waitFor(() => document.querySelector<HTMLElement>(`.context-menu [data-menu-item-id="${itemId}"]`));
  if (!item) {
    document.querySelector('.context-menu')?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    return false;
  }
  item.click();
  await waitForGone('.context-menu');
  return true;
}

/** Types `text` into `input` a character at a time, as React hears typing. */
export async function typeInto(input: HTMLInputElement, text: string, signal?: AbortSignal): Promise<void> {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  for (let length = 1; length <= text.length && !signal?.aborted; length += 1) {
    setValue.call(input, text.slice(0, length));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await pause(70, signal);
  }
}
