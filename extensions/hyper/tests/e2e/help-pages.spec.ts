import { expect, test, type Frame, type Page, type Worker } from '@playwright/test';
import { callChrome } from './helpers/chrome';
import { extensionBaseUrl, withExtension, withHyper } from './helpers/extension';
import { createSecondSpace } from './helpers/spaces';

const searchName = { name: 'Search tabs, bookmarks, history, or commands' };

interface ChromeTab {
  active?: boolean;
  id?: number;
  pendingUrl?: string;
  url?: string;
}

const helpTabs = async (worker: Worker) => (await callChrome<ChromeTab[]>(worker, 'tabs.query', {}))
  .filter((tab) => (tab.pendingUrl ?? tab.url ?? '').startsWith(`${extensionBaseUrl(worker)}/help.html`));

test('help: becomes a removable Search lozenge, and Settings opens that mode directly', async () => {
  await withHyper('help-search-lozenge', async ({ page: sidepanel }) => {
    await sidepanel.getByRole('button', { name: 'Search tabs and history' }).click();
    const input = sidepanel.getByRole('combobox', searchName);
    await input.pressSequentially('help:');

    const mode = sidepanel.locator('.command-help-mode');
    await expect(mode).toHaveText('>');
    await expect(mode.locator('svg.lucide-circle-help')).toBeVisible();
    await expect(input).toHaveValue('');
    await expect(input).toHaveAttribute('placeholder', 'Ask anything, like ‘how do I restore a closed Space?’');
    await input.pressSequentially(' unarchive');
    await expect(sidepanel.getByRole('option').first()).toHaveAccessibleName(/^Archiving spaces/);

    await input.fill('');
    await input.press('Backspace');
    await expect(mode).toHaveCount(0);
    await expect(input).toHaveAttribute('placeholder', 'Search your tabs and history, or type a command');

    await sidepanel.getByRole('button', { name: 'Open settings' }).click();
    await sidepanel.getByRole('button', { name: 'Search help' }).click();
    const helpInput = sidepanel.getByRole('combobox', searchName);
    const helpMode = sidepanel.locator('.command-help-mode');
    await expect(helpMode).toHaveText('>');
    await expect(helpMode.locator('svg.lucide-circle-help')).toBeVisible();
    await expect(helpInput).toHaveAttribute('placeholder', 'Ask anything, like ‘how do I restore a closed Space?’');
  });
});

/** The live sidebar a help page frames, once it has drawn. */
async function helpEmbed(page: Page): Promise<Frame> {
  const frame = page.frameLocator('.help-embed iframe');
  await expect(frame.locator('.app-shell')).toBeVisible();
  const embed = page.frames().find((candidate) => candidate.url().includes('/helpembed.html'));
  if (!embed) throw new Error('The help page has no live sidebar');
  return embed;
}

test('opens help from sidebar Search in one help tab, offline, over the user\'s own spaces', async () => {
  await withHyper('help-pages-sidebar', async ({ context, page: sidepanel, worker }) => {
    await createSecondSpace(worker);
    await context.setOffline(true);

    await sidepanel.getByRole('button', { name: 'Search tabs and history' }).click();
    const input = sidepanel.getByRole('combobox', searchName);
    await input.fill('help: ');
    const options = sidepanel.getByRole('option');
    await expect(options.first()).toBeVisible();
    await expect(options).toHaveCount(12);
    await input.fill('help: unarchive');
    const pageOpened = context.waitForEvent('page');
    await sidepanel.getByRole('option', { name: /^Archiving spaces/ }).click();
    const help = await pageOpened;

    await expect(help.getByRole('heading', { level: 1, name: 'Archiving spaces' })).toBeVisible();
    await expect(help).toHaveTitle('Archiving spaces - Hyper help');
    await expect(help).toHaveURL(/\/help\.html#archive\/bring-one-back$/);
    await expect(help.locator('#bring-one-back')).toHaveClass(/is-answer/);
    await expect(help.locator('#bring-one-back')).toBeInViewport();
    const embed = await helpEmbed(help);
    await expect(embed.locator('.space-pagination-dot[aria-label="Open Second space"]')).toBeVisible();
    await expect(embed.locator('.topbar')).toBeHidden();
    await expect(embed.locator('.favourites-section')).toBeHidden();

    // A question in the reader's own words turns the same tab to the section that answers it.
    await sidepanel.getByRole('button', { name: 'Search tabs and history' }).click();
    await sidepanel.getByRole('combobox', searchName).fill('help: what are the dots at the bottom for?');
    await sidepanel.getByRole('option').first().click();
    await expect(help.getByRole('heading', { level: 1, name: 'Spaces' })).toBeVisible();
    await expect(help.locator('#switch-spaces')).toHaveClass(/is-answer/);
    await expect(help.locator('#switch-spaces')).toBeInViewport();
    expect(await helpTabs(worker)).toHaveLength(1);
    await expect(help).toHaveTitle('Spaces - Hyper help');

    // Ordinary Search answers a question with help first, no help: needed.
    await sidepanel.getByRole('button', { name: 'Search tabs and history' }).click();
    await sidepanel.getByRole('combobox', searchName).pressSequentially('how: manage spaces');
    await expect(sidepanel.getByRole('option').first()).toHaveAccessibleName(/^Spaces\b/);
  });
});

test('opens a help result from the new tab page in place of that page', async () => {
  await withExtension('help-pages-newtab', async ({ context, worker }) => {
    const newTab = await context.newPage();
    await newTab.goto(`${extensionBaseUrl(worker)}/newtab.html`);
    await newTab.getByRole('combobox', searchName).fill('help:command bar');
    await newTab.getByRole('option', { name: /^Commands/ }).click();

    await expect(newTab).toHaveURL(/\/help\.html#commands\/find-a-command$/);
    await expect(newTab.getByRole('heading', { level: 1, name: 'Commands' })).toBeVisible();
    const [tab] = await helpTabs(worker);
    expect(tab?.active).toBe(true);
  });
});
