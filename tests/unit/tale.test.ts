import { expect, test } from 'vitest';
import { CHAPTERS, GAME_IDS, isGame, PART_IDS, partFor, ringAt, scrollFor, storyAt, type PartId, type Span } from '../../site/src/tale.ts';

const spans = [{ id: 'few', top: 0, height: 4800 }, { id: 'second', top: 4800, height: 2600 }, { id: 'dig', top: 7400, height: 1300 }, { id: 'nine', top: 8700, height: 2000 }] as Span[];

test('a part runs from 0 to 1 while it holds still', () => {
  expect(storyAt(0, spans, 1000)).toMatchObject({ part: 'few', p: 0, live: 'few', chapter: 1 });
  expect(storyAt(3800, spans, 1000).p).toBe(1);
});

test('a game belongs to the chapter before it', () => expect(storyAt(7500, spans, 1000)).toMatchObject({ part: 'dig', live: 'dig', chapter: 2 }));

test('going to a moment and asking where we are gives the same moment', () => {
  for (const part of ['few', 'second', 'nine'] as const) expect(storyAt(scrollFor({ part, p: 0.5 }, spans, 1000), spans, 1000)).toMatchObject({ part, p: 0.5 });
});

test('a link to a part opens it, and a link to nothing opens nothing', () => {
  expect(partFor('#dig', spans)).toBe('dig');
  for (const none of ['#nope', '#', '']) expect(partFor(none, spans)).toBeNull();
});

test('a part shorter than the screen is still met when a visitor lands on its top', () => {
  const short: Span[] = [{ id: 'few', top: 0, height: 900 }, { id: 'second', top: 900, height: 300 }, { id: 'dig', top: 1200, height: 900 }];
  expect(storyAt(900, short, 1000).part).toBe('second');
  expect(storyAt(1200, short, 1000).part).toBe('dig');
});

/* The whole story, at the heights the design gives. */
const TALL: Record<PartId, number> = { shut: 4.4, trap: 1.3, few: 4, second: 4.8, dig: 1.3, nine: 5, visit: 1.3, pouch: 4.2, watch: 1.3, small: 4.2, more: 4.4, hair: 1.3, end: 2 };
const SCREEN = 800;
let top = 0;
const whole: Span[] = PART_IDS.map((id) => { const s = { id, top, height: Math.round(TALL[id] * SCREEN) }; top += s.height; return s; });
const every = (fn: (y: number) => void) => { for (let y = 0; y <= top - SCREEN; y += 7) fn(y); };

test('every part is met once, in order, and runs from 0 to 1', () => {
  const met: PartId[] = [];
  let last = 0;
  every((y) => {
    const { part, p } = storyAt(y, whole, SCREEN);
    if (part !== met.at(-1)) { met.push(part); last = 0; }
    expect(p).toBeGreaterThanOrEqual(last);
    expect(p).toBeLessThanOrEqual(1);
    last = p;
  });
  expect(met).toEqual([...PART_IDS]);
});

test('seven chapters, and every game is in the one before it', () => {
  expect(CHAPTERS.map((c) => c.id)).toEqual(['shut', 'few', 'second', 'nine', 'pouch', 'small', 'more']);
  expect(GAME_IDS.map((id) => storyAt(scrollFor({ part: id, p: 0.5 }, whole, SCREEN), whole, SCREEN).chapter)).toEqual([0, 2, 3, 4, 6]);
  expect(PART_IDS.filter(isGame)).toEqual([...GAME_IDS]);
  expect(storyAt(top, whole, SCREEN)).toMatchObject({ part: 'end', chapter: 6, live: 'end' });
});

test('a game can be used while it holds still, and only one part can be used at a time', () => {
  for (const id of GAME_IDS) for (const p of [0, 0.5, 1]) expect(storyAt(scrollFor({ part: id, p }, whole, SCREEN), whole, SCREEN).live, `${id} at ${p}`).toBe(id);
  every((y) => { const { live, part } = storyAt(y, whole, SCREEN); expect([null, part]).toContain(live); });
});

test('the next part opens like the mouth of a burrow in the one screen before it, and nothing opens while a part holds still', () => {
  for (const [i, s] of whole.entries()) {
    for (const p of [0, 0.5, 1]) expect(ringAt(scrollFor({ part: s.id, p }, whole, SCREEN), whole, SCREEN), `${s.id} at ${p}`).toBeNull();
    if (i === 0) continue;
    expect(ringAt(s.top - SCREEN / 2, whole, SCREEN)).toEqual({ part: s.id, open: 0.5 });
  }
  let before = 0;
  every((y) => { const open = ringAt(y, whole, SCREEN)?.open ?? 0; if (open > 0 && before > 0) expect(open).toBeGreaterThan(before); before = open; });
});
