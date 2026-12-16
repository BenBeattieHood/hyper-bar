import { describe, expect, it, vi } from 'vitest';
import { settingCommandAction, settingCommandActions, settingCommands } from './hyperSettings';
import { defaultHyperPreferences } from './preferences';

const handlers = () => ({
  onDone: vi.fn(),
  onError: vi.fn(),
  setPreference: vi.fn(async () => true),
  showSetting: vi.fn(async () => true),
});

const command = (id: string, preferences = defaultHyperPreferences) => {
  const found = settingCommands(preferences).find((entry) => entry.id === id);
  if (!found) throw new Error(`No ${id} command`);
  return found;
};

describe('Search setting commands', () => {
  it('offers to turn each switch the other way under one id', () => {
    const off = command('setting:pageTextSearch', { ...defaultHyperPreferences, pageTextSearch: false });
    const on = command('setting:pageTextSearch', { ...defaultHyperPreferences, pageTextSearch: true });

    expect(off.label).toBe('Turn on page text search');
    expect(off.preference).toEqual({ key: 'pageTextSearch', value: true });
    expect(on.label).toBe('Turn off page text search');
    expect(on.keywords).toContain('Include searching within page text');
  });

  it('turns the switch and says so', async () => {
    const run = handlers();
    const action = settingCommandAction(
      command('setting:pageTextSearch', { ...defaultHyperPreferences, pageTextSearch: true }),
      run,
    );

    await action?.run();

    expect(run.setPreference).toHaveBeenCalledWith('pageTextSearch', false);
    expect(run.onDone).toHaveBeenCalledWith('Turned off page text search');
    expect(run.onError).not.toHaveBeenCalled();
  });

  it('reports a refused switch', async () => {
    const run = { ...handlers(), setPreference: vi.fn(async () => false) };

    await settingCommandAction(command('setting:inPageSidebar'), run)?.run();

    expect(run.onDone).not.toHaveBeenCalled();
    expect(run.onError).toHaveBeenCalledWith(expect.stringMatching(/^Hyper in pages could not be turned (on|off)$/));
  });

  it('opens Settings at Message timing only where Settings can be reached', async () => {
    const run = handlers();
    const timing = command('setting:timedMessageSeconds');

    await settingCommandAction(timing, run)?.run();

    expect(run.showSetting).toHaveBeenCalledWith('timedMessageSeconds');
    const { showSetting: _, ...withoutSettings } = run;
    expect(settingCommandAction(timing, withoutSettings)).toBeUndefined();
    expect(settingCommandActions(defaultHyperPreferences, withoutSettings).map((entry) => entry.id))
      .not.toContain('setting:timedMessageSeconds');
  });

  it('opens Settings at Deduplication and Autofolders rather than changing them', async () => {
    const run = handlers();

    for (const [id, setting] of [['setting:deduplication', 'deduplication'], ['setting:autofolders', 'autofolders']] as const) {
      const found = command(id);
      expect(found.preference).toBeUndefined();
      await settingCommandAction(found, run)?.run();
      expect(run.showSetting).toHaveBeenCalledWith(setting);
    }
    expect(command('setting:deduplication').label).toBe('Change deduplication');
    expect(command('setting:autofolders').label).toBe('Change autofolders');
    expect(run.setPreference).not.toHaveBeenCalled();
  });

  it('ignores a setting command whose turn names another setting', () => {
    const forged = { ...command('setting:syncTabStripOrder'), preference: { key: 'inPageSidebar' as const, value: true } };

    expect(settingCommandAction(forged, handlers())).toBeUndefined();
  });
});
