import { expect, type Page } from '@playwright/test';
import { toGame, within } from './helpers.ts';

/* How a child plays the games: with a finger, a mouse or a keyboard. */
export type Way = 'finger' | 'mouse' | 'keys';
export type Id = 'dig' | 'trap' | 'visit' | 'watch' | 'father';
export const IDS: Id[] = ['dig', 'trap', 'visit', 'watch', 'father'];
export const says = (page: Page, id: Id) => page.locator(`#${id}-say`);
/** What the picture of a game says about itself. */
export const read = (page: Page, id: Id) => page.locator(`#${id}-pad`).evaluate((c: HTMLElement) => ({ ...c.dataset }) as Record<string, string>);
export const pairs = (text: string) => text.split(' ').filter(Boolean).map((p) => p.split(',').map(Number));
/** Presses a button the way this child does. */
export async function press(page: Page, way: Way, selector: string, nth = 0): Promise<void> {
  const button = page.locator(selector).nth(nth);
  if (way === 'keys') { await button.focus(); await page.keyboard.press('Enter'); return; }
  if (way === 'finger') await button.tap(); else await button.click();
}
/** A place in a picture, in shares of it, as a place on the screen. */
const onScreen = async (page: Page, id: Id, [x, y]: readonly [number, number]) => { const b = (await page.locator(`#${id}-pad`).boundingBox())!; return { x: b.x + b.width * x, y: b.y + b.height * y }; };

/** A finger, a mouse or the arrow keys that lead somebody through a picture. */
export async function leader(page: Page, id: Id, way: Way) {
  const phone = way === 'finger' ? await page.context().newCDPSession(page) : null;
  const held = new Set<string>();
  let down = false;
  const hold = async (key: string, on: boolean) => { if (on === held.has(key)) return; if (on) { held.add(key); await page.keyboard.down(key); } else { held.delete(key); await page.keyboard.up(key); } };
  return {
    async to(at: readonly [number, number], from: readonly [number, number]) {
      if (way === 'keys') {
        const [dx, dy] = [at[0] - from[0], at[1] - from[1]];
        await hold('ArrowRight', dx > 0.012); await hold('ArrowLeft', dx < -0.012);
        await hold('ArrowDown', dy > 0.012); await hold('ArrowUp', dy < -0.012);
        return;
      }
      const spot = await onScreen(page, id, at);
      if (phone) await phone.send('Input.dispatchTouchEvent', { type: down ? 'touchMove' : 'touchStart', touchPoints: [spot] });
      else { await page.mouse.move(spot.x, spot.y); if (!down) await page.mouse.down(); }
      down = true;
    },
    async let() {
      for (const key of [...held]) await hold(key, false);
      if (down) { if (phone) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); }
      down = false;
    },
  };
}

/* ---- Dig a burrow ---- */

export async function startDig(page: Page, way: Way): Promise<void> {
  await toGame(page, 'dig');
  await press(page, way, '#dig-go');
  await expect(says(page, 'dig')).toHaveText('Dig down, and go round the stones.');
  if (way === 'keys') await expect(page.locator('#dig-pad')).toBeFocused();
}
/** The picture shows 1.1 metres of sky and 4.1 of earth. */
const [SKY, TALL, HALF] = [1.1, 5.2, 0.24];
/** Digs until it is so deep, round every stone, and pushes the sand out whenever it is in the way. */
export async function digUntil(page: Page, deep: number, way: Way): Promise<void> {
  const hand = await leader(page, 'dig', way);
  await expect.poll(async () => {
    const d = await read(page, 'dig');
    const [wide, y] = [Number(d.wide), Number(d.depth)];
    const x = Number(d.x) * wide;
    if (y >= deep || d.state === 'asleep') return true;
    if (d.state !== 'digging') return false;
    if ((await says(page, 'dig').textContent()) === 'The loose sand is in the way. Push it out!') {
      await hand.let();
      if (way === 'keys') await page.keyboard.press('Enter'); else await press(page, way, '#dig-go');
      return false;
    }
    const next = pairs(d.stones!.replaceAll(';', ' ')).filter(([sx, sy, r]) => sy! > y - 0.1 && sy! - y < 1.2 && Math.abs(sx! - x) < r! + HALF + 0.03).sort((a, b) => a[1]! - b[1]!)[0];
    let to = x;
    if (next) {
      const [sx, , r] = next as [number, number, number];
      const side = sx - r - 0.5 < HALF ? 1 : sx + r + 0.5 > wide - HALF ? -1 : x < sx ? -1 : 1;
      to = sx + side * (r + 0.45);
    }
    await hand.to([to / wide, Math.min(0.97, (y + 0.55 + SKY) / TALL)], [x / wide, (y + SKY) / TALL]);
    return false;
  }, { intervals: [50], ...within(25_000) }).toBe(true);
  await hand.let();
}
export async function winDig(page: Page, way: Way): Promise<void> {
  await startDig(page, way);
  await digUntil(page, 9, way);
  await expect(says(page, 'dig')).toHaveText('3 metres down. It stays warm here all night. Sleep well!');
}

/* ---- Which trap shut? ---- */

export const shutTrap = async (page: Page) => { const d = await read(page, 'trap'); return pairs(d.traps!)[Number(d.shut)] as [number, number]; };
/** Walks to a place in the picture. */
export async function walkTo(page: Page, way: Way, to: readonly [number, number]): Promise<void> {
  const hand = await leader(page, 'trap', way);
  await expect.poll(async () => {
    const d = await read(page, 'trap');
    const at = [Number(d.x), Number(d.y)] as const;
    if (Math.hypot(at[0] - to[0], at[1] - to[1]) < (way === 'keys' ? 0.03 : 0.012)) return true;
    await hand.to(to, at);
    return false;
  }, { intervals: [40], ...within(10_000) }).toBe(true);
  await hand.let();
}
export const listen = async (page: Page, way: Way) => { if (way === 'keys') { await page.locator('#trap-pad').focus(); await page.keyboard.press('Enter'); } else await press(page, way, '#trap-go'); };
export const look = async (page: Page, way: Way) => { if (way === 'keys') { await page.locator('#trap-pad').focus(); await page.keyboard.press('Space'); } else await press(page, way, '#trap-look'); };
/** Listens twice, from places that make the beams cross well. */
export async function listenTwice(page: Page, way: Way): Promise<void> {
  await listen(page, way);
  await expect(says(page, 'trap')).toHaveText('The signal comes from somewhere along this beam. Now listen from another side.');
  const [x, y] = await shutTrap(page);
  if (way === 'keys') await page.locator('#trap-pad').focus();
    // From the side, unless the trap lies beside the place where the walk began. Then from above or below it.
  const flat = Math.abs(y - 0.97) < Math.abs(x - 0.5) * 0.7;
  await walkTo(page, way, flat ? [x, 0.08] : [x < 0.5 ? 0.95 : 0.05, Math.min(0.9, Math.max(0.1, y))]);
  await listen(page, way);
  await expect(says(page, 'trap')).toHaveText('The beams cross. Walk there, and look in the traps.');
}
export async function winTrap(page: Page, way: Way): Promise<void> {
  await toGame(page, 'trap');
  await listenTwice(page, way);
  await walkTo(page, way, await shutTrap(page));
  await look(page, way);
  await expect(says(page, 'trap')).toHaveText('There he is! You listened 2 times.');
}

/* ---- Nine before sunrise ---- */

/** The shortest way past all nine burrows, worked out by trying them all. */
export async function bestWay(page: Page): Promise<number[]> {
  const [start, ...holes] = pairs((await read(page, 'visit')).places!) as [number, number][];
  const { width, height } = (await page.locator('#visit-pad').boundingBox())!;
  const far = (a: [number, number], b: [number, number]) => Math.hypot(((a[0] - b[0]) * width) / height, a[1] - b[1]);
  let best = { long: Infinity, way: [] as number[] };
  const go = (from: [number, number], left: number[], long: number, way: number[]): void => {
    if (long >= best.long) return;
    if (!left.length) { best = { long, way }; return; }
    for (const i of left) go(holes[i]!, left.filter((j) => j !== i), long + far(from, holes[i]!), [...way, i]);
  };
  go(start!, holes.map((_, i) => i), 0, []);
  return best.way;
}
export const burrows = '#visit-picks button';
export async function winVisit(page: Page, way: Way): Promise<void> {
  await toGame(page, 'visit');
  for (const i of await bestWay(page)) await press(page, way, burrows, i);
  await expect(says(page, 'visit')).toHaveText('All nine, and it is still night!', within(20_000));
}

/* ---- Who is on camera? ---- */

const WHO = ['wombat', 'kangaroo', 'rabbit', 'dog'];
export const clipIs = (page: Page, i: number) => expect(page.locator('#watch-pad')).toHaveAttribute('data-clip', String(i), within(6_000));
export const nameOf = async (page: Page) => WHO.indexOf((await read(page, 'watch')).who!);
export async function winWatch(page: Page, way: Way): Promise<void> {
  await toGame(page, 'watch');
  await press(page, way, '#watch-go');
  for (let i = 0; i < 6; i++) { await clipIs(page, i); await press(page, way, '#watch-picks button', await nameOf(page)); }
  await expect(says(page, 'watch')).toHaveText('Yes! You named all 6. Scientists watched thousands.');
}

/* ---- Who is the father? ---- */

/** Waits until the stripes of this round are there. */
export const roundIs = (page: Page, i: number) => expect.poll(async () => { const { round, won } = await read(page, 'father'); return `${round} ${won}`; }, within(8_000)).toBe(`${i} false`);
/** The button that is right: a male, or none of them. */
export const fatherOf = async (page: Page) => { const i = Number((await read(page, 'father')).father); return i < 0 ? 3 : i; };
export async function winFather(page: Page, way: Way): Promise<void> {
  await toGame(page, 'father');
  for (let i = 0; i < 3; i++) { await roundIs(page, i); await press(page, way, '#father-picks button', await fatherOf(page)); }
  await expect(says(page, 'father')).toHaveText('Right, none of them! Its father is a male that nobody has tested yet.');
}

/* ---- From the first touch to the last words ---- */

export const WINS: Record<Id, (page: Page, way: Way) => Promise<void>> = { dig: winDig, trap: winTrap, visit: winVisit, watch: winWatch, father: winFather };
export const AGAIN: Record<Id, string> = { dig: 'Dig another one', trap: 'Find another one', visit: 'Play another night', watch: 'Watch six more', father: 'Play again' };
