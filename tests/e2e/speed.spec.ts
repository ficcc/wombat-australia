import { expect, test, type Page } from '@playwright/test';
import { openStory, slowPhone, toGame, toPart } from './helpers.ts';
import { bestWay, burrows, digUntil, listenTwice, press, shutTrap, startDig, walkTo } from './play.ts';

/* Timed one at a time, after every other test, so nothing else is using the computer. */
test('the front page can be read and used within three seconds, and the wombat is in 3D within eight', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/index.html', { waitUntil: 'commit' });
  await expect(page.locator('#chips button').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => page.locator('#plain-still img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { intervals: [50] }).toBe(true);
  const usable = seconds();
  await expect(page.locator('#meet')).toHaveAttribute('data-wombat', 'ready', { timeout: 15_000 });
  const whole = seconds();
  console.log(`front page usable in ${usable.toFixed(2)} s, wombat in 3D in ${whole.toFixed(2)} s`);
  expect(usable).toBeLessThan(3);
  expect(whole).toBeLessThan(8);
  expect(asked.filter((path) => /story|sources/.test(path)), 'nothing of another page is fetched').toEqual([]);
});

test('the sources page is ready within three seconds', async ({ page }) => {
  const { seconds } = await slowPhone(page);
  await page.goto('/sources.html', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  const ready = seconds();
  console.log(`sources page ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
});

test('the story is ready within three seconds, and fetches nothing it does not need', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/story.html', { waitUntil: 'commit' });
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true', { timeout: 10_000 });
  await expect(page.locator('.beat.on').first()).toBeInViewport();
  const ready = seconds();
  console.log(`story ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
  expect(asked.filter((path) => /scene|front|sources/.test(path)), 'nothing of another page is fetched').toEqual([]);
});

/** How many pictures a second a slow phone draws in the next three seconds. It can scroll from one place to another meanwhile. */
async function pictures(page: Page, path?: [from: number, to: number]): Promise<number> {
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return page.evaluate((path) => new Promise<number>((done) => {
    const start = performance.now();
    let frames = 0;
    const next = (now: number): void => {
      const t = (now - start) / 3000;
      if (t >= 1) { done(frames / 3); return; }
      frames++;
      if (path) scrollTo({ top: path[0] + (path[1] - path[0]) * Math.max(0, t), behavior: 'instant' });
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }), path);
}
const keepsUp = (name: string, speed: number): void => {
  console.log(`${name}: ${speed.toFixed(0)} pictures a second`);
  expect(speed, name).toBeGreaterThanOrEqual(30);
};

type Moment = [part: string, p: number];
const scrolling = (rows: [name: string, from: Moment, to: Moment][]): void => {
  for (const [name, from, to] of rows) {
    test(`${name} moves smoothly on a slow phone`, async ({ page }) => {
      await openStory(page);
      const at = async (moment: Moment) => { await toPart(page, ...moment); return page.evaluate(() => scrollY); };
      const end = await at(to);
      keepsUp(name, await pictures(page, [await at(from), end]));
    });
  }
};
scrolling([
  ['the plain', ['few', 0], ['few', 1]], ['the mouth that opens the second home', ['few', 1], ['second', 0.2]], ['the second home', ['second', 0], ['second', 1]], ['the hillside to dig in', ['dig', 0.2], ['dig', 0.6]],
  ['the traps at night', ['quiet', 0], ['quiet', 1]], ['the plain with 50 traps', ['trap', 0.2], ['trap', 0.6]], ['the busy night', ['nine', 0], ['nine', 1]], ['the nine burrows', ['visit', 0.2], ['visit', 0.6]],
  ['the camera', ['pouch', 0], ['pouch', 1]], ['the videos', ['watch', 0.2], ['watch', 0.6]], ['the empty burrow', ['where', 0], ['where', 1]], ['the 400', ['more', 0], ['more', 1]], ['the stripes', ['father', 0.2], ['father', 0.6]], ['the way out', ['end', 0], ['end', 1]],
]);

test('digging stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await startDig(page, 'finger');
  const [speed] = await Promise.all([pictures(page), digUntil(page, 0.9, 'finger')]);
  keepsUp('digging', speed);
});

test('walking with two beams stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'trap');
  await listenTwice(page, 'finger');
  const [speed] = await Promise.all([pictures(page), walkTo(page, 'finger', await shutTrap(page))]);
  keepsUp('walking with two beams', speed);
});

test('a night of nine burrows stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'visit');
  for (const i of await bestWay(page)) await press(page, 'finger', burrows, i);
  keepsUp('the way past nine burrows', await pictures(page));
});

test('a video stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'watch');
  await press(page, 'finger', '#watch-go');
  keepsUp('a video', await pictures(page));
});
