import { expect, test, type Page } from '@playwright/test';
import { gameLayout, openStory, problemsOn, shutOut, toGame, toPart, within } from './helpers.ts';
import { AGAIN, bestWay, burrows, clipIs, digUntil, fatherOf, IDS, listen, listenTwice, look, nameOf, pairs, press, read, roundIs, says, shutTrap, startDig, walkTo, WINS, winDig, type Id, type Way } from './play.ts';

const NAMED: Record<Way, string> = { finger: 'a finger', mouse: 'the mouse', keys: 'the keyboard' };
/** Writes down every size that a game's picture has from now on. */
const watchSize = (page: Page, id: Id) => page.locator(`#${id}-pad`).evaluate((pad) => {
  const seen = new Set<string>();
  new ResizeObserver(() => { seen.add(`${pad.clientWidth} by ${pad.clientHeight}`); (pad as HTMLElement).dataset.sizes = [...seen].join(', '); }).observe(pad);
});

/* ---- Every game, from the first touch to the last words ---- */

for (const id of IDS) for (const way of ['finger', 'mouse', 'keys'] as const) {
  test(`${id} can be won with ${NAMED[way]}, and played again`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    test.slow();
    const problems = problemsOn(page);
    await openStory(page);
    await toGame(page, id);
    const top = await page.evaluate(() => scrollY);
    await watchSize(page, id);
    await WINS[id](page, way);
    // Neither the finger nor the arrow keys moved the page, and no message made the picture smaller or larger.
    expect(await page.evaluate(() => scrollY)).toBe(top);
    expect((await read(page, id)).sizes).not.toContain(',');
    const again = page.getByRole('button', { name: AGAIN[id], exact: true });
    await expect(again).toBeInViewport({ ratio: 0.99 });
    if (way === 'keys' && id !== 'dig') await expect(again).toBeFocused();
    // Nothing starts again by itself, not even when the finger or the mouse is let go.
    const won = await says(page, id).textContent();
    await page.waitForTimeout(400);
    await expect(says(page, id)).toHaveText(won!);
    await press(page, way, `#${id}-go`);
    await expect(says(page, id)).not.toHaveText(won!);
    expect(problems).toEqual([]);
  });
}

for (const id of IDS) {
  test(`with less motion nothing moves by itself in ${id}, and it can be won`, async ({ page, isMobile }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStory(page);
    await toGame(page, id);
    const picture = () => page.locator(`#${id}-pad`).evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await page.waitForTimeout(300);
    const still = await picture();
    await page.waitForTimeout(500);
    expect(await picture()).toBe(still);
    await WINS[id](page, isMobile ? 'finger' : 'mouse');
    await page.waitForTimeout(1200);
    const done = await picture();
    await page.waitForTimeout(500);
    expect(await picture()).toBe(done);
  });
}

test('until a game is played the page scrolls by finger over its picture, and beside it always', async ({ page }) => {
  await openStory(page);
  const touch = (id: Id) => page.locator(`#${id}-pad`).evaluate((pad) => getComputedStyle(pad).touchAction);
  for (const id of IDS) { await toGame(page, id); expect(await touch(id), id).toBe('pan-y'); }
  await startDig(page, 'mouse');
  expect(await touch('dig')).toBe('none');
  await toGame(page, 'trap');
  await page.locator('#trap-go').click();
  expect(await touch('trap')).toBe('none');
  // Somewhere there is room for a finger to scroll by.
  for (const id of ['dig', 'trap']) {
    const [pad, hold] = await Promise.all([`#${id}-pad`, `[data-part="${id}"] .hold`].map(async (s) => (await page.locator(s).boundingBox())!));
    expect(Math.max(hold!.width - pad!.width, hold!.height - pad!.height), id).toBeGreaterThanOrEqual(64);
  }
  // The others only need taps.
  await toGame(page, 'visit');
  expect(await page.locator(burrows).first().evaluate((b) => getComputedStyle(b).touchAction)).toBe('manipulation');
});

/* ---- Dig a burrow ---- */

test('a dig left half way is as it was', async ({ page, isMobile }) => {
  test.slow();
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  await startDig(page, way);
  await digUntil(page, 0.8, way);
  await page.waitForTimeout(300);
  const { sizes: _, ...was } = await read(page, 'dig');
  await toPart(page, 'few', 0.2);
  await page.waitForTimeout(800);
  await toGame(page, 'dig');
  expect(Number((await read(page, 'dig')).depth)).toBeCloseTo(Number(was.depth), 0);
  expect((await read(page, 'dig')).stones).toBe(was.stones);
  await digUntil(page, 9, way);
  await expect(says(page, 'dig')).toHaveText(/^3 metres down/);
});

test('with too much loose sand it cannot dig on until the sand is pushed out', async ({ page }) => {
  await openStory(page);
  await startDig(page, 'mouse');
  await page.locator('#dig-go').click();
  await expect(says(page, 'dig')).toHaveText('There is no loose sand yet. Dig first.');
  const box = (await page.locator('#dig-pad').boundingBox())!;
  // Straight down from the mouth nothing is in the way at first.
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.93);
  await page.mouse.down();
  await expect(says(page, 'dig')).toHaveText('The loose sand is in the way. Push it out!');
  const { depth } = await read(page, 'dig');
  await page.waitForTimeout(500);
  expect((await read(page, 'dig')).depth).toBe(depth);
  await page.mouse.up();
  await page.locator('#dig-go').click();
  await expect(says(page, 'dig')).toHaveText('Now you can dig on.', within(6_000));
  expect(await read(page, 'dig')).toMatchObject({ pushed: '1', sand: '0.00', depth });
});

/* ---- Which trap shut? ---- */

test('an open trap is empty, and one that is far away cannot be opened', async ({ page, isMobile }) => {
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  await toGame(page, 'trap');
  const { traps, shut } = await read(page, 'trap');
  expect(pairs(traps!)).toHaveLength(50);
  const other = pairs(traps!).findIndex(([, y], i) => i !== Number(shut) && y! > 0.5);
  await walkTo(page, way, pairs(traps!)[other] as [number, number]);
  await look(page, way);
  await expect(says(page, 'trap')).toHaveText('This one is still open, and empty.');
  await walkTo(page, way, [0.5, 1 - 9 / (await page.locator('#trap-pad').evaluate((p) => p.clientHeight))]).catch(() => undefined);
  if ((await read(page, 'trap')).near === '-1') { await look(page, way); await expect(says(page, 'trap')).toHaveText('Walk up to a trap first.'); }
});

test('two beams from almost the same place do not count', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'trap');
  for (let i = 0; i < 2; i++) await listen(page, 'mouse');
  await expect(says(page, 'trap')).toHaveText('These beams are almost side by side. Walk further round, and listen again.');
});

/* ---- Nine before sunrise ---- */

test('when he walks too far the sun comes up, and the same night can be tried again', async ({ page }) => {
  test.slow();
  await openStory(page);
  await toGame(page, 'visit');
  const { places } = await read(page, 'visit');
  // Always the one that is furthest away.
  const [start, ...holes] = pairs(places!) as [number, number][];
  let from = start!;
  const left = new Set(holes.keys());
  while (left.size) {
    const i = [...left].sort((a, b) => Math.hypot(holes[b]![0] - from[0], holes[b]![1] - from[1]) - Math.hypot(holes[a]![0] - from[0], holes[a]![1] - from[1]))[0]!;
    left.delete(i); from = holes[i]!;
    await press(page, 'keys', burrows, i);
  }
  await expect(says(page, 'visit')).toHaveText(/^The sun is up, and he has been to [1-8] of the nine\. Which way is shorter\?$/, within(15_000));
  await page.getByRole('button', { name: 'Try another way' }).click();
  await expect(says(page, 'visit')).toHaveText('Where will he go first?');
  expect((await read(page, 'visit')).places).toBe(places);
  for (const i of await bestWay(page)) await press(page, 'mouse', burrows, i);
  await expect(says(page, 'visit')).toHaveText('All nine, and it is still night!', within(20_000));
  await page.getByRole('button', { name: 'Play another night' }).click();
  await expect.poll(async () => (await read(page, 'visit')).places).not.toBe(places);
});

test('each burrow says how far away it is, and a second tap on one changes nothing', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'visit');
  await expect(page.locator(burrows)).toHaveCount(9);
  for (const b of await page.locator(burrows).all()) await expect(b).toHaveAttribute('aria-label', /^Burrow \d, \d+ steps ?(up|down)?( and )?(left|right)?$/);
  for (let i = 0; i < 3; i++) await page.locator(burrows).first().click({ force: true });
  await expect(says(page, 'visit')).toHaveText('1 of nine. Where next?', within(8_000));
  await expect(page.locator(burrows).first()).toHaveAttribute('aria-label', 'Burrow 1, visited');
  await expect(page.locator(burrows).first()).toHaveAttribute('aria-disabled', 'true');
  await page.waitForTimeout(500);
  expect((await read(page, 'visit')).done).toBe('1');
});

/* ---- Who is on camera? ---- */

test('a wrong name gets a hint, and what is read out does not say the name', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'watch');
  await page.locator('#watch-go').click();
  await clipIs(page, 0);
  const right = await nameOf(page);
  const names = ['Wombat', 'Kangaroo', 'Rabbit', 'Wild dog'];
  await expect(page.locator('#watch-picks button')).toHaveText(names);
  await expect(page.locator('#watch-pad')).toHaveAttribute('aria-label', /^Video 1 of 6\. An? /);
  expect((await page.locator('#watch-pad').getAttribute('aria-label'))!).not.toContain(names[right]!.toLowerCase());
  await page.locator('#watch-picks button').nth((right + 1) % 4).click();
  await expect(says(page, 'watch')).toHaveText(/^Not a (wombat|kangaroo|rabbit|wild dog)\. Look at /);
  await page.waitForTimeout(500);
  await clipIs(page, 0);
  await page.locator('#watch-picks button').nth(right).click();
  await expect(says(page, 'watch')).toHaveText(new RegExp(`^Yes, a ${names[right]!.toLowerCase()}\\. That is 1 of 6\\.$`));
});

/* ---- Who is the father? ---- */

test('a wrong male shows how many stripes he has, and “None of them” is only right when none fits', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'father');
  await roundIs(page, 0);
  const father = await fatherOf(page);
  await expect(page.locator('#father-pad')).toHaveAttribute('aria-label', /From its father the young one has stripes \d+, \d+, \d+, \d+\. Male 1 has /);
  const picks = page.locator('#father-picks button');
  await expect(picks).toHaveText(['Male 1', 'Male 2', 'Male 3', 'None of them']);
  await picks.nth(3).click();
  await expect(says(page, 'father')).toHaveText('One of them does fit. Look at each stripe again.');
  await picks.nth((father + 1) % 3).click();
  await expect(says(page, 'father')).toHaveText(new RegExp(`^Male ${((father + 1) % 3) + 1} has only [123] of the 4 bright stripes\\.$`));
  await picks.nth(father).click();
  await expect(says(page, 'father')).toHaveText(`Yes, male ${father + 1} has all four. He is the father.`);
});

/* ---- Coming and going ---- */

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`a phone that is turned shows the same game, in its right shape, before anybody touches it${reducedMotion === 'reduce' ? ', with less motion too' : ''}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'computers do not turn');
    test.slow();
    await page.emulateMedia({ reducedMotion });
    await openStory(page);
    for (const id of IDS) {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(400);
      await toGame(page, id);
      for (const [width, height] of [[812, 375], [375, 812]] as const) {
        await page.setViewportSize({ width, height });
        const pad = page.locator(`#${id}-pad`);
        await expect(pad, `${id} at ${width}`).toBeInViewport({ ratio: 0.3 });
        await expect.poll(() => pad.evaluate((c: HTMLCanvasElement) => Math.abs(c.width / c.height - c.clientWidth / c.clientHeight)), `${id} at ${width}`).toBeLessThan(0.02);
      }
    }
  });
}

test('a game left half way waits, and a phone that is turned keeps it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'computers do not turn');
  test.slow();
  await openStory(page);
  // One thing done in each game.
  await startDig(page, 'finger');
  await digUntil(page, 0.6, 'finger');
  await toGame(page, 'trap');
  await listenTwice(page, 'finger');
  await toGame(page, 'visit');
  await press(page, 'finger', burrows, 4);
  await expect(says(page, 'visit')).toHaveText('1 of nine. Where next?', within(8_000));
  await toGame(page, 'watch');
  await press(page, 'finger', '#watch-go');
  await clipIs(page, 0);
  await press(page, 'finger', '#watch-picks button', await nameOf(page));
  await clipIs(page, 1);
  await toGame(page, 'father');
  await press(page, 'finger', '#father-picks button', await fatherOf(page));
  await roundIs(page, 1);
  await page.waitForTimeout(300);
  const state = async () => {
    const [dig, trap, visit, watch, father] = await Promise.all(IDS.map((id) => read(page, id)));
    return { pushed: dig!.pushed, state: dig!.state, stones: pairs(dig!.stones!).length, shut: trap!.shut, found: trap!.found, done: visit!.done, places: visit!.places, clip: watch!.clip, who: watch!.who, round: father!.round, father: father!.father };
  };
  const was = await state();
  expect(was).toMatchObject({ state: 'digging', found: 'false', done: '1', clip: '1', round: '1' });
  for (const [width, height] of [[812, 375], [375, 812]] as const) {
    await page.setViewportSize({ width, height });
    // The page goes back to where it was read.
    await page.waitForTimeout(400);
    for (const id of IDS) {
      await toGame(page, id);
      const pad = page.locator(`#${id}-pad`);
      await expect.poll(() => pad.evaluate((c: HTMLCanvasElement) => Math.abs(c.width / c.height - c.clientWidth / c.clientHeight)), id).toBeLessThan(0.02);
      const box = (await pad.boundingBox())!;
      expect(box.x >= 0 && box.x + box.width <= width && box.height <= height - 52, `${id} at ${width}`).toBe(true);
    }
    expect(await state(), `at ${width}`).toEqual(was);
  }
  // The beams still lead to the trap.
  await toGame(page, 'trap');
  await walkTo(page, 'finger', await shutTrap(page));
  await look(page, 'finger');
  await expect(says(page, 'trap')).toHaveText('There he is! You listened 2 times.');
});

test('letting go of the mouse as he falls asleep does not start a new burrow', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await openStory(page);
  await winDig(page, 'mouse');
  await page.waitForTimeout(600);
  expect((await read(page, 'dig')).state).toBe('asleep');
});

/* ---- Every game ---- */

test('in every “How do we know?” the words keep away from the edge', async ({ page }) => {
  await openStory(page);
  const tight = await page.locator('.why > div').evaluateAll((all) => all.filter((d) => {
    const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(d);
    return [paddingTop, paddingRight, paddingBottom, paddingLeft].some((side) => parseFloat(side) < 14);
  }).map((d) => d.closest<HTMLElement>('[data-part]')!.dataset.part));
  expect(tight).toEqual([]);
});

test('on the smallest phone a game’s “How do we know?” opens below its button, not over the game', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone');
  await page.setViewportSize({ width: 320, height: 568 });
  await openStory(page);
  for (const id of IDS) {
    const [button, panel] = [page.locator(`[data-part="${id}"] .why summary`), page.locator(`[data-part="${id}"] .why > div`)];
    await button.click();
    const [above, below] = [(await button.boundingBox())!, (await panel.boundingBox())!];
    expect.soft(below.y, id).toBeGreaterThanOrEqual(above.y + above.height - 1);
    expect.soft(await panel.evaluate((d) => parseFloat(getComputedStyle(d).paddingLeft)), id).toBeGreaterThanOrEqual(14);
    await button.click();
  }
});

test('if the games do not load, the words stay and the page says so', async ({ page }) => {
  await page.route(/assets\/games-[^/]*\.js/, (route) => route.abort());
  await openStory(page);
  await toPart(page, 'dig', 0.1);
  await expect(page.locator('#dig-title')).toBeVisible();
  await expect(page.locator('[data-part="dig"] .lost')).toHaveText('The games did not load. Reload the page to play.');
  await expect(page.locator('#dig-pad, #dig-go').first()).toBeHidden();
  await toPart(page, 'second', 0.7);
  await expect(page.locator('[data-part="second"] .beat.on h3')).toHaveText('2009: wombats in the air.');
});

test('the games can be used by everyone', async ({ page }) => {
  test.slow();
  await openStory(page);
  for (const id of IDS) {
    await toGame(page, id);
    expect(await shutOut(page), id).toEqual([]);
    if (id === 'visit' || id === 'father') continue;
    await press(page, 'keys', `#${id}-go`);
    expect(await shutOut(page), `${id}, begun`).toEqual([]);
  }
});

for (const [width, height] of [[375, 553], [360, 560], [320, 568]] as const) {
  test(`at ${width} by ${height} a game’s picture and its buttons are on the screen together, and a button brings the picture back`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone');
    await page.setViewportSize({ width, height });
    await openStory(page);
    for (const id of IDS) {
      await toGame(page, id);
      const room = await page.evaluate((id) => {
        const [pad, controls] = [document.getElementById(`${id}-pad`)!, document.querySelector(`[data-part="${id}"] .do`)!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect];
        return innerHeight - document.getElementById('bar')!.getBoundingClientRect().height - (controls.bottom - pad.top);
      }, id);
      expect(room, `${id}: room for both`).toBeGreaterThanOrEqual(0);
      const go = page.locator(`#${id}-go`);
      // Some of the buttons come only at the end of their game. The button is below the picture, and half of the picture has gone by then.
      await go.evaluate((b: HTMLButtonElement) => { if (b.hidden) { b.hidden = false; document.querySelector<HTMLElement>(`#${b.id.replace('go', 'picks')}.answers`)?.toggleAttribute('hidden', true); } scrollBy({ top: b.getBoundingClientRect().top - innerHeight * 0.45, behavior: 'instant' }); });
      const hidden = () => page.locator(`#${id}-pad`).evaluate((pad) => { const { top, bottom } = pad.getBoundingClientRect(); return Math.round(Math.max(0, document.getElementById('bar')!.getBoundingClientRect().bottom - top) + Math.max(0, bottom - innerHeight)); });
      expect(await hidden(), id).toBeGreaterThan(80);
      await go.tap({ timeout: 6_000 });
      await expect.poll(hidden, id).toBe(0);
      await expect(says(page, id), id).toBeInViewport({ ratio: 0.99 });
      // The burrows are buttons in the picture itself.
      if (id !== 'visit') await expect(page.locator(`[data-part="${id}"] .do button`).filter({ visible: true }).last(), id).toBeInViewport({ ratio: 0.99 });
    }
  });
}

for (const [width, height] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [375, 667], [320, 640], [320, 568], [812, 375]] as const) {
  test(`at ${width} by ${height} every game fits on the screen, before it is played and during it`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    for (const id of IDS) {
      await toGame(page, id);
      expect(await gameLayout(page, id), id).toEqual([]);
      if (id === 'visit' || id === 'father') continue;
      await page.locator(`#${id}-go`).click();
      await page.waitForTimeout(400);
      expect(await gameLayout(page, id), `${id}, begun`).toEqual([]);
    }
    // Each of the nine burrows has room for a finger, and none is outside the picture.
    await toGame(page, 'visit');
    const found = await page.evaluate(() => {
      const pad = document.getElementById('visit-pad')!.getBoundingClientRect();
      const boxes = [...document.querySelectorAll('#visit-picks button')].map((b) => b.getBoundingClientRect());
      return boxes.flatMap((a, i) => {
        const middle = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2);
        return [
          ...(Math.min(a.width, a.height) < 44 ? [`${i} is too small for a finger`] : []),
          ...(a.left < pad.left - 1 || a.right > pad.right + 1 || a.top < pad.top - 1 || a.bottom > pad.bottom + 1 ? [`${i} is outside the picture`] : []),
          ...(middle !== document.querySelectorAll('#visit-picks button')[i] ? [`${i} is under something`] : []),
        ];
      });
    });
    expect(found).toEqual([]);
  });
}
