import type { HyperSettingKey } from '../../lib/hyperSettings';
import { scrollIntoOwnView } from './sidebarPlacement';

const REVEALED_CLASS = 'is-revealed';

/**
 * Brings a Settings row into view once the Settings layer has drawn it, gives
 * its control focus and briefly marks it, so a setting picked in Search is the
 * one the eye lands on. Answers whether the row was found.
 */
export async function revealSetting(setting: HyperSettingKey): Promise<boolean> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const row = document.querySelector<HTMLElement>(`.settings-page [data-setting="${setting}"]`);
    if (!row) continue;
    const control = row.matches('button, input') ? row : row.querySelector<HTMLElement>('input, button') ?? row;
    scrollIntoOwnView(row, { block: 'nearest' });
    control.focus({ preventScroll: true });
    row.classList.remove(REVEALED_CLASS);
    // Reading layout restarts the mark's animation when the same row is revealed again.
    void row.offsetWidth;
    row.classList.add(REVEALED_CLASS);
    row.addEventListener('animationend', () => row.classList.remove(REVEALED_CLASS), { once: true });
    return true;
  }
  return false;
}
