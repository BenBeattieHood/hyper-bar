import { expect, test, type Worker } from '@playwright/test';
import { withProfile } from './helpers/extension';
import { browserTab, queryTabs } from './helpers/tabs';

const musicUrl = 'https://music.amazon.test/watch?v=a&list=LM';
const otherUrl = 'https://reading.test/article';

const tabIdAtUrl = async (worker: Worker, url: string) => {
  const tab = (await queryTabs(worker)).find((candidate) => candidate.url === url);
  if (tab?.id === undefined) throw new Error(`No tab is open at ${url}`);
  return tab.id;
};

/**
 * A player that plays one short song and then the next, as YouTube Music does:
 * the song ends, the next one takes a moment to load, and the address changes
 * in place.
 */
const musicPage = `<!doctype html><title>Song a | Music</title>
  <button id="start">Start</button>
  <audio></audio>
  <script>
    const song = () => {
      const rate = 8000;
      const samples = rate * 2;
      const buffer = new ArrayBuffer(44 + samples * 2);
      const view = new DataView(buffer);
      const write = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
      write(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); write(8, 'WAVEfmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, 'data');
      view.setUint32(40, samples * 2, true);
      for (let i = 0; i < samples; i += 1) view.setInt16(44 + i * 2, Math.sin(i * 0.3) * 12000, true);
      return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
    };
    const audio = document.querySelector('audio');
    globalThis.songsEnded = 0;
    audio.addEventListener('ended', () => {
      globalThis.songsEnded += 1;
      if (globalThis.songsEnded > 1) return;
      setTimeout(async () => {
        history.pushState({}, '', '/watch?v=b&list=LM');
        document.title = 'Song b | Music';
        audio.src = song();
        await audio.play();
      }, 4000);
    });
    document.querySelector('#start').addEventListener('click', async () => {
      audio.src = song();
      await audio.play();
    });
  </script>`;

test('a music tab stays off the recent tiles while its player moves to the next song', () => withProfile('now-playing-recent-tiles', async (profile) => {
  test.setTimeout(60_000);
  const { context, page, worker } = await profile.launchHyper({ closeInitialPage: true, enableAudio: true });
  await context.route('https://music.amazon.test/**', (route) => route.fulfill({ contentType: 'text/html', body: musicPage }));
  await context.route('https://reading.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Article</title>' }));
  const music = await context.newPage();
  await music.goto(musicUrl);
  const musicTabId = await tabIdAtUrl(worker, musicUrl);
  await music.locator('#start').click();
  await expect.poll(async () => (await browserTab(worker, musicTabId)).audible).toBe(true);
  await (await context.newPage()).goto(otherUrl);

  const nowPlaying = page.getByRole('region', { name: 'Now playing' });
  const musicTile = page.locator('.favourite-tile.is-recent[data-url^="https://music.amazon.test/"]');
  await expect(nowPlaying).toBeVisible();
  await expect(page.locator('.favourite-tile.is-recent[data-url^="https://reading.test/"]')).toBeVisible();
  await expect(musicTile).toHaveCount(0);

  // Record anything that changes for even a frame while the song changes.
  await page.evaluate(() => {
    const seen = { musicTile: false, nowPlayingGone: false };
    (globalThis as unknown as { seen: typeof seen }).seen = seen;
    new MutationObserver(() => {
      if (document.querySelector('.favourite-tile.is-recent[data-url^="https://music.amazon.test/"]')) seen.musicTile = true;
      if (!document.querySelector('[aria-label="Now playing"]')) seen.nowPlayingGone = true;
    }).observe(document.body, { attributes: true, childList: true, subtree: true });
  });
  await expect.poll(() => music.evaluate(() => (globalThis as unknown as { songsEnded: number }).songsEnded), { timeout: 10_000 })
    .toBe(1);
  // Chrome reports the tab silent about two seconds into the gap, and Now Playing dims until the next song.
  await expect.poll(async () => (await browserTab(worker, musicTabId)).audible).toBe(false);
  await expect(nowPlaying).toHaveClass(/is-unavailable/);
  await expect.poll(() => music.evaluate(() => location.search)).toContain('v=b');
  await expect.poll(async () => (await browserTab(worker, musicTabId)).audible).toBe(true);
  await expect(nowPlaying).not.toHaveClass(/is-unavailable/);
  await expect(musicTile).toHaveCount(0);
  expect(await page.evaluate(() => (globalThis as unknown as { seen: unknown }).seen))
    .toEqual({ musicTile: false, nowPlayingGone: false });
}));
