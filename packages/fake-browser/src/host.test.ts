import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeBrowserHost, type FakeBrowserHost } from './host';
import { connectFakeBrowser, openFakeBrowserPort, serveFakeBrowser } from './remote';
import type { FakeBrowserOptions, Tab } from './types';

const fast: FakeBrowserOptions['navigationDelays'] = { commitMs: 1, loadMs: 1 };

function setup(options: FakeBrowserOptions = {}) {
  const host = createFakeBrowserHost({ navigationDelays: fast, ...options });
  const background = host.context({ kind: 'background' }).api;
  return { background, host };
}

const urls = (tabs: Tab[]) => tabs.map((tab) => tab.url);

describe('the fake browser', () => {
  it('delivers the events a call causes before the call resolves', async () => {
    const { background } = setup();
    const order: string[] = [];
    background.tabs.onCreated.addListener(() => order.push('onCreated'));
    background.tabs.onActivated.addListener(() => order.push('onActivated'));
    await background.tabs.create({ url: 'https://a.test/' });
    order.push('resolved');
    expect(order).toEqual(['onCreated', 'onActivated', 'resolved']);
  });

  it('loads a page in steps and records the visit', async () => {
    const { background, host } = setup({
      page: (url) => url.startsWith('https://a.test') ? { favIconUrl: 'https://a.test/icon.png', title: 'A' } : undefined,
    });
    const statuses: unknown[] = [];
    background.tabs.onUpdated.addListener((_id: number, change: { status?: string }) => {
      if (change.status) statuses.push(change.status);
    });
    const created = await background.tabs.create({ url: 'https://a.test/' });
    expect(created).toMatchObject({ pendingUrl: 'https://a.test/', status: 'loading', url: '' });
    await host.settled();
    expect(await background.tabs.get(created.id)).toMatchObject({
      favIconUrl: 'https://a.test/icon.png', status: 'complete', title: 'A', url: 'https://a.test/',
    });
    expect(statuses).toEqual(['loading', 'loading', 'complete']);
    expect(await background.history.search({ startTime: 0, text: 'a.test' })).toMatchObject([{ title: 'A', visitCount: 1 }]);
  });

  it('keeps pinned tabs first and groups contiguous', async () => {
    const { background } = setup({
      windows: [{
        groups: [{ key: 'work', title: 'Work' }],
        tabs: [
          { url: 'https://a.test/' },
          { group: 'work', url: 'https://b.test/' },
          { group: 'work', url: 'https://c.test/' },
          { active: true, url: 'https://d.test/' },
          { url: 'https://e.test/' },
        ],
      }],
    });
    const [a, b, , d] = await background.tabs.query({}) as Tab[];
    await background.tabs.update(d!.id, { pinned: true });
    expect(urls(await background.tabs.query({}))).toEqual(
      ['https://d.test/', 'https://a.test/', 'https://b.test/', 'https://c.test/', 'https://e.test/'],
    );
    await expect(background.tabs.move(a!.id, { index: 0 })).resolves.toMatchObject({ index: 1 });

    await background.tabs.move(a!.id, { index: 2 });
    expect((await background.tabs.get(a!.id)).groupId).toBe(b!.groupId);
    // A tab that stays beside its group stays in it, so only a move past another tab leaves.
    await background.tabs.move(a!.id, { index: 3 });
    expect((await background.tabs.get(a!.id)).groupId).toBe(b!.groupId);
    await background.tabs.move(a!.id, { index: -1 });
    expect((await background.tabs.get(a!.id)).groupId).toBe(-1);
  });

  it('collapses and expands a group when the user clicks its chip', async () => {
    const { background, host } = setup({
      windows: [{ groups: [{ key: 'work', title: 'Work' }], tabs: [{ group: 'work', url: 'https://a.test/' }] }],
    });
    const [group] = await background.tabGroups.query({}) as { id: number }[];
    const collapsed: unknown[] = [];
    background.tabGroups.onUpdated.addListener((change: { collapsed: boolean }) => collapsed.push(change.collapsed));
    host.user.toggleGroup(group!.id);
    await host.settled();
    host.user.toggleGroup(group!.id);
    await host.settled();
    expect(collapsed).toEqual([true, false]);
  });

  it('reports whether a tab can go back or forward', async () => {
    const { background, host } = setup();
    const tab = await background.tabs.create({ url: 'https://a.test/' });
    await host.settled();
    expect(host.snapshot().navigation[tab.id]).toEqual({ canGoBack: false, canGoForward: false });
    host.user.navigate(tab.id, 'https://b.test/');
    await host.settled();
    expect(host.snapshot().navigation[tab.id]).toEqual({ canGoBack: true, canGoForward: false });
    host.user.goBack(tab.id);
    await host.settled();
    expect(host.snapshot().navigation[tab.id]).toEqual({ canGoBack: false, canGoForward: true });
  });

  it('follows a link in its tab, or in new tabs beside it in its group', async () => {
    const { background, host } = setup({
      windows: [{
        groups: [{ key: 'work', title: 'Work' }],
        tabs: [{ active: true, group: 'work', url: 'https://a.test/' }, { url: 'https://z.test/' }],
      }],
    });
    const [a] = await background.tabs.query({}) as Tab[];
    const targets: unknown[] = [];
    background.webNavigation.onCreatedNavigationTarget.addListener((details: unknown) => targets.push(details));
    host.user.followLink(a!.id, 'https://b.test/', 'background');
    host.user.followLink(a!.id, 'https://c.test/', 'background');
    await host.settled();
    expect(urls(await background.tabs.query({}))).toEqual(
      ['https://a.test/', 'https://b.test/', 'https://c.test/', 'https://z.test/'],
    );
    const [, b, c] = await background.tabs.query({}) as Tab[];
    expect([b, c]).toMatchObject([
      { active: false, groupId: a!.groupId, openerTabId: a!.id },
      { active: false, groupId: a!.groupId, openerTabId: a!.id },
    ]);
    expect(targets).toMatchObject([{ sourceTabId: a!.id, tabId: b!.id, url: 'https://b.test/' }, { tabId: c!.id }]);

    host.user.followLink(a!.id, 'https://d.test/');
    await host.settled();
    expect(await background.tabs.get(a!.id)).toMatchObject({ active: true, url: 'https://d.test/' });
    expect(host.snapshot().navigation[a!.id]).toEqual({ canGoBack: true, canGoForward: false });
  });

  it('activates the tab to the right of a closed active tab, and closes a window with its last tab', async () => {
    const { background } = setup({
      windows: [{ tabs: [{ url: 'https://a.test/' }, { active: true, url: 'https://b.test/' }, { url: 'https://c.test/' }] }],
    });
    const [a, b, c] = await background.tabs.query({}) as Tab[];
    await background.tabs.remove(b!.id);
    expect((await background.tabs.get(c!.id)).active).toBe(true);

    const removed = vi.fn();
    const windowRemoved = vi.fn();
    background.tabs.onRemoved.addListener(removed);
    background.windows.onRemoved.addListener(windowRemoved);
    await background.tabs.remove([a!.id, c!.id]);
    expect(removed).toHaveBeenLastCalledWith(expect.any(Number), { isWindowClosing: true, windowId: a!.windowId });
    expect(windowRemoved).toHaveBeenCalledWith(a!.windowId);
    expect(await background.windows.getAll()).toEqual([]);
  });

  it('moves a bookmark within its folder the way Chrome counts the index', async () => {
    const { background } = setup({
      bookmarks: { bar: [{ title: 'A', url: 'https://a.test/' }, { title: 'B', url: 'https://b.test/' }, { title: 'C', url: 'https://c.test/' }] },
    });
    const [a] = await background.bookmarks.getChildren('1');
    await background.bookmarks.move(a.id, { index: 2 });
    expect((await background.bookmarks.getChildren('1')).map((node: { title: string }) => node.title)).toEqual(['B', 'A', 'C']);
  });

  it('reports only storage values that changed', async () => {
    const { background } = setup({ storage: { local: { kept: 1 } } });
    const changes = vi.fn();
    background.storage.onChanged.addListener(changes);
    await background.storage.local.set({ kept: 1, fresh: { on: true } });
    expect(changes).toHaveBeenCalledTimes(1);
    expect(changes).toHaveBeenCalledWith({ fresh: { newValue: { on: true } } }, 'local');
  });

  it('answers windows.getCurrent for the window a view belongs to', async () => {
    const { host } = setup({ windows: [{ tabs: [{ url: 'https://a.test/' }] }, { tabs: [{ url: 'https://b.test/' }] }] });
    const first = host.context({ kind: 'page', url: '/sidepanel.html', windowId: 1 }).api;
    const second = host.context({ kind: 'page', url: '/sidepanel.html', windowId: 2 }).api;
    expect((await first.windows.getCurrent()).id).toBe(1);
    expect((await second.windows.getCurrent()).id).toBe(2);
  });

  describe('runtime messaging', () => {
    it('reaches other contexts only, and fails as Chrome does when nobody answers', async () => {
      const { background, host } = setup();
      const page = host.context({ kind: 'page', url: '/sidepanel.html' }).api;
      background.runtime.onMessage.addListener(() => undefined);
      page.runtime.onMessage.addListener(() => Promise.resolve('from the page itself'));
      await expect(page.runtime.sendMessage({ ask: true })).rejects.toThrow('The message port closed before a response was received.');
      await expect(background.runtime.sendMessage({})).resolves.toBe('from the page itself');

      const { background: lonely } = setup();
      await expect(lonely.runtime.sendMessage({})).rejects.toThrow('Receiving end does not exist.');
    });

    it('connects a view to the background with the sender Chrome would report', async () => {
      const { background, host } = setup({ windows: [{ tabs: [{ url: 'https://a.test/' }] }] });
      const received: unknown[] = [];
      const disconnected = vi.fn();
      background.runtime.onConnect.addListener((port: any) => {
        received.push(port.sender.url);
        port.onMessage.addListener((message: { n: number }) => port.postMessage({ n: message.n + 1 }));
        port.onDisconnect.addListener(disconnected);
      });
      const view = host.context({ kind: 'page', url: '/sidepanel.html', windowId: 1 });
      const port = view.api.runtime.connect({ name: 'model' });
      const reply = new Promise((resolve) => port.onMessage.addListener(resolve));
      port.postMessage({ n: 1 });
      expect(await reply).toEqual({ n: 2 });
      expect(received).toEqual([background.runtime.getURL('/sidepanel.html')]);

      view.dispose();
      await host.settled();
      expect(disconnected).toHaveBeenCalledTimes(1);
      expect(() => port.postMessage({})).toThrow('Attempting to use a disconnected port object');
    });

    it('lets the extension message a tab\'s content script, which answers as its page', async () => {
      const { background, host } = setup({ windows: [{ tabs: [{ url: 'https://a.test/x' }, { url: 'https://b.test/' }] }] });
      await host.settled();
      const [first, second] = (await background.tabs.query({})).map((tab: Tab) => tab.id!);
      const content = host.context({ kind: 'content', tabId: first, url: 'https://a.test/x' }).api;
      const page = host.context({ kind: 'page', url: '/sidepanel.html' }).api;
      const heard = vi.fn();
      page.runtime.onMessage.addListener(heard);
      content.runtime.onMessage.addListener((message: string) => Promise.resolve(`${message} back`));

      await expect(background.tabs.sendMessage(first, 'hi')).resolves.toBe('hi back');
      await expect(background.tabs.sendMessage(first, 'hi', { frameId: 1 })).rejects.toThrow('Receiving end does not exist.');
      await expect(background.tabs.sendMessage(second, 'hi')).rejects.toThrow('Receiving end does not exist.');
      expect(heard).not.toHaveBeenCalled();
      // Only the silent side panel hears this; the content script would have answered.
      await expect(background.runtime.sendMessage('from the extension')).rejects.toThrow('The message port closed');

      let sender: any;
      background.runtime.onMessage.addListener((_message: unknown, from: unknown) => {
        sender = from;
        return Promise.resolve('ok');
      });
      await expect(content.runtime.sendMessage('from the page')).resolves.toBe('ok');
      expect(sender).toMatchObject({ frameId: 0, origin: 'https://a.test', tab: { id: first }, url: 'https://a.test/x' });
      await expect(content.tabs.query({})).rejects.toThrow('tabs.query is not available to content scripts.');
    });
  });

  describe('served to another realm', () => {
    let host: FakeBrowserHost;
    let channel: MessageChannel;
    afterEach(() => {
      channel.port1.close();
      channel.port2.close();
    });

    it('offers the same API, events, messages, ports and browser controls', async () => {
      host = createFakeBrowserHost({ navigationDelays: fast, windows: [{ tabs: [{ url: 'https://a.test/' }] }] });
      const background = host.context({ kind: 'background' }).api;
      channel = new MessageChannel();
      serveFakeBrowser(host, channel.port1);
      const remote = await connectFakeBrowser(openFakeBrowserPort(channel.port2), {
        kind: 'page', url: '/sidepanel.html', windowId: 1,
      });

      expect(remote.api.runtime.getURL('/sidepanel.html')).toBe(background.runtime.getURL('/sidepanel.html'));
      expect(remote.api.windows.WINDOW_ID_NONE).toBe(-1);
      expect((await remote.api.windows.getCurrent()).id).toBe(1);

      const created = new Promise<Tab>((resolve) => remote.api.tabs.onCreated.addListener(resolve));
      await remote.api.tabs.query({});
      await background.tabs.create({ url: 'https://b.test/' });
      expect(await created).toMatchObject({ pendingUrl: 'https://b.test/' });

      background.runtime.onMessage.addListener((message: string) => Promise.resolve(`${message} back`));
      expect(await remote.api.runtime.sendMessage('there')).toBe('there back');
      remote.api.runtime.onMessage.addListener((_message: unknown, _sender: unknown, respond: (value: unknown) => void) => {
        respond('from the view');
      });
      await remote.api.tabs.query({});
      expect(await background.runtime.sendMessage('hello')).toBe('from the view');

      background.runtime.onConnect.addListener((port: any) => {
        port.onMessage.addListener((message: string) => port.postMessage(`${message}!`));
      });
      const port = remote.api.runtime.connect({ name: 'model' });
      const reply = new Promise((resolve) => port.onMessage.addListener(resolve));
      port.postMessage('ping');
      expect(await reply).toBe('ping!');

      const snapshots: number[] = [];
      remote.subscribe((snapshot) => snapshots.push(snapshot.windows[0]!.tabs!.length));
      await remote.user.openTab(1, 'https://c.test/');
      await vi.waitFor(() => expect(snapshots.at(-1)).toBe(3));

      const [first] = await background.tabs.query({ url: 'https://a.test/' });
      const activations: unknown[] = [];
      background.tabs.onActivated.addListener((info: unknown) => activations.push(info));
      await remote.stage.setLastAccessed([{ lastAccessed: 42, tabId: first!.id! }]);
      expect((await background.tabs.get(first!.id!)).lastAccessed).toBe(42);
      expect(activations).toEqual([]);
      remote.dispose();
    });
  });
});
