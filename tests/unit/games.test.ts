import { expect, test } from 'vitest';
import known from '../../content/numbers.json';
import { scatter } from '../../site/src/draw/canvas.ts';
import { DEEP, HALF as TUNNEL, LOAD, newDig, pushOut, stepDig, stretch, warmth, wayOut, type Dig } from '../../site/src/games/dig.ts';
import { HALF, matching, newRound, ROWS } from '../../site/src/games/father.ts';
import { beside, crossing, inBeam, layTraps, listen, TRAPS } from '../../site/src/games/trap.ts';
import { farOf, layBurrows, NINE, shortest } from '../../site/src/games/visit.ts';
import { CLIPS, HINTS, LOOKS, NAMES, pickClips } from '../../site/src/games/watch.ts';

const seeds = Array.from({ length: 60 }, (_, i) => i * 7 + 1);
const DT = 1 / 60;

/* ---- Dig a burrow ---- */
/** Digs towards a place, and pushes the sand out whenever there is too much of it. */
function digTo(d: Dig, x: number, y: number, seconds = 30): string[] {
  const seen: string[] = [];
  d.state = 'digging'; d.toX = x; d.toY = y;
  for (let t = 0; t < seconds; t += DT) {
    const what = stepDig(d, DT);
    if (what) seen.push(what);
    if (what === 'full') pushOut(d);
    if (what === 'back') { d.toX = x; d.toY = y; }
    if (what === 'deep') break;
  }
  return seen;
}

test('straight down there is a warm place to sleep, after pushing the sand out along the way', () => {
  const d = { ...newDig(7, scatter(1)), stones: [] };
  const seen = digTo(d, d.x, 4);
  expect(seen.at(-1)).toBe('deep');
  expect(d.state).toBe('asleep');
  expect(d.y).toBeGreaterThanOrEqual(DEEP);
  expect(DEEP).toBe(known.burrow.deepM);
  expect(TUNNEL * 2).toBeLessThan(0.5);
  expect(d.pushed).toBe(Math.floor(DEEP / LOAD));
  expect(seen.filter((s) => s !== 'deep')).toEqual(Array.from({ length: d.pushed }, () => ['full', 'out', 'back']).flat());
});

test('it gets warmer on the way down, from freezing to what a burrow never gets colder than', () => {
  expect(warmth(0)).toBeLessThanOrEqual(2);
  expect(warmth(DEEP)).toBe(known.burrow.neverBelowC);
  for (let y = 0; y < 4; y += 0.1) expect(warmth(y + 0.1)).toBeGreaterThanOrEqual(warmth(y));
});

test('with too much loose sand it cannot dig on, but it can walk back', () => {
  const d = { ...newDig(7, scatter(1)), stones: [], state: 'digging' as Dig['state'], toY: 4 };
  let what: string | null = null;
  while (what !== 'full') what = stepDig(d, DT);
  const y = d.y;
  for (let i = 0; i < 60; i++) stepDig(d, DT);
  expect(d.y).toBeCloseTo(y, 1);
  d.toY = 0.3;
  for (let i = 0; i < 60; i++) stepDig(d, DT);
  expect(d.y).toBeLessThan(0.5);
});

test('it never digs through a stone, and there is always a way past them', () => {
  for (const seed of seeds) for (const wide of [4, 7]) {
    const d = newDig(wide, scatter(seed));
    expect(d.stones.length).toBeGreaterThan(2);
    // Somebody who aims beside the next stone that is in the way.
    d.state = 'digging';
    for (let t = 0; t < 90 && d.state !== ('asleep' as Dig['state']); t += DT) {
      const next = d.stones.filter((s) => s.y > d.y - 0.1 && s.y - d.y < 1.2 && Math.abs(s.x - d.x) < s.r + TUNNEL).sort((a, b) => a.y - b.y)[0];
      const side = next && (next.x - next.r - 0.5 < TUNNEL ? 1 : next.x + next.r + 0.5 > wide - TUNNEL ? -1 : d.x < next.x ? -1 : 1);
      if (d.state === 'digging') { d.toX = next ? next.x + side! * (next.r + 0.42) : d.x; d.toY = d.y + 0.5; }
      if (stepDig(d, DT) === 'full') pushOut(d);
      for (const s of d.stones) expect(Math.hypot(d.x - s.x, d.y - s.y), `${seed} ${wide}`).toBeGreaterThan(s.r + 0.05);
    }
    expect(d.state, `${seed} ${wide}`).toBe('asleep');
  }
});

test('the way out goes through what has been dug, back to the grass', () => {
  const d = { ...newDig(7, scatter(1)), stones: [] };
  digTo(d, d.x + 1.5, 2, 6);
  const way = wayOut(d);
  expect(way.at(-1)).toMatchObject({ y: 0 });
  for (const [i, p] of way.slice(1).entries()) expect(Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y)).toBeLessThan(0.35);
});

test('when the phone is turned the dig goes on', () => {
  const d = { ...newDig(7, scatter(1)) };
  digTo(d, d.x, 1, 3);
  const { y, sand, pushed } = d;
  const share = d.x / d.wide;
  stretch(d, 4.2);
  expect({ y: d.y, sand: d.sand, pushed: d.pushed }).toEqual({ y, sand, pushed });
  expect(d.x / d.wide).toBeCloseTo(share, 6);
});

/* ---- Which trap shut? ---- */
test('fifty traps, all in the picture and none on top of another', () => {
  expect(TRAPS).toBe(known.traps.perWombat);
  for (const [w, h] of [[760, 600], [345, 390], [290, 260]] as const) for (const seed of seeds.slice(0, 12)) {
    const traps = layTraps(w, h, scatter(seed));
    expect(traps).toHaveLength(TRAPS);
    for (const t of traps) expect(t.x > 8 && t.x < w - 8 && t.y > 8 && t.y < h - 8, `${w}`).toBe(true);
    for (const [i, a] of traps.entries()) for (const b of traps.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(Math.min(w, h) / 24);
  }
});

test('the shut trap is always inside the beam, and two beams from different sides leave only a few traps', () => {
  for (const seed of seeds) {
    const random = scatter(seed);
    const traps = layTraps(760, 600, random);
    const shut = traps[Math.floor(random() * TRAPS)]!;
    const [a, b] = [listen({ x: 380, y: 590 }, shut, random), listen({ x: shut.x < 380 ? 740 : 20, y: 300 }, shut, random)];
    expect(inBeam(shut, a) && inBeam(shut, b)).toBe(true);
    expect(traps.filter((t) => inBeam(t, a)).length).toBeLessThan(TRAPS / 2);
    if (crossing(a, b) > 0.42) expect(traps.filter((t) => inBeam(t, a) && inBeam(t, b)).length).toBeLessThanOrEqual(12);
  }
});

test('beams side by side do not count as crossing', () => {
  const to = { x: 100, y: 0 };
  expect(crossing(listen({ x: 0, y: 0 }, to, () => 0.5), listen({ x: 10, y: 0 }, to, () => 0.5))).toBeLessThan(0.1);
  expect(crossing(listen({ x: 0, y: 0 }, to, () => 0.5), listen({ x: 100, y: 90 }, to, () => 0.5))).toBeCloseTo(1);
});

test('only a trap that is near can be opened', () => {
  const traps = [{ x: 0, y: 0 }, { x: 50, y: 0 }];
  expect([beside(traps, { x: 40, y: 0 }, 20), beside(traps, { x: 25, y: 60 }, 20)]).toEqual([1, -1]);
});

/* ---- Nine before sunrise ---- */
test('nine burrows with room for a finger between them, on wide pictures and tall ones', () => {
  expect(NINE).toBe(known.male.burrows);
  for (const [w, h] of [[760, 600], [345, 390], [290, 260], [700, 260]] as const) for (const seed of seeds.slice(0, 15)) {
    const { start, burrows } = layBurrows(scatter(seed), w / h);
    expect(burrows).toHaveLength(NINE);
    for (const [i, a] of [start, ...burrows].entries()) for (const b of [start, ...burrows].slice(i + 1)) expect(farOf(a, b, w / h) * h, `${w} by ${h}`).toBeGreaterThan(40);
  }
});

test('the shortest way is as short as the best of all ways, and longer than going nowhere', () => {
  const { start, burrows } = layBurrows(scatter(3), 1.2);
  const some = burrows.slice(0, 5);
  const ways = (left: typeof some, from: typeof start): number => (left.length ? Math.min(...left.map((p) => farOf(from, p, 1.2) + ways(left.filter((o) => o !== p), p))) : 0);
  expect(shortest(start, some, 1.2)).toBeCloseTo(ways(some, start), 9);
});

test('going to the nearest burrow each time is often good enough, and going at random is not', () => {
  let [near, random] = [0, 0];
  for (const seed of seeds) {
    const { start, burrows } = layBurrows(scatter(seed), 1.2);
    const night = shortest(start, burrows, 1.2) * 1.2;
    const long = (choose: (from: typeof start, left: typeof burrows) => number) => { let [from, left, sum] = [start, [...burrows], 0]; while (left.length) { const i = choose(from, left); const to = left[i]!; sum += farOf(from, to, 1.2); from = to; left = left.filter((o) => o !== to); } return sum; };
    if (long((from, left) => left.reduce((best, p, i) => (farOf(from, p, 1.2) < farOf(from, left[best]!, 1.2) ? i : best), 0)) < night) near++;
    if (long(() => 0) < night) random++;
  }
  expect(near).toBeGreaterThan(seeds.length * 0.5);
  expect(random).toBeLessThan(seeds.length * 0.1);
});

/* ---- Who is on camera? ---- */
test('six videos: all four animals, two wombats or more, a little one once, and never the same animal twice in a row', () => {
  for (const seed of seeds) {
    const clips = pickClips(scatter(seed));
    expect(clips).toHaveLength(CLIPS);
    expect(new Set(clips.map((c) => c.who)).size).toBe(4);
    expect(clips.filter((c) => c.who === 'wombat').length).toBeGreaterThanOrEqual(2);
    expect(clips.filter((c) => c.young).map((c) => c.who)).toEqual(['wombat']);
    clips.forEach((c, i) => expect(c.who).not.toBe(clips[i - 1]?.who));
  }
});

test('neither what can be heard nor a hint gives the name away', () => {
  for (const [who, name] of Object.entries(NAMES) as [keyof typeof NAMES, string][]) for (const text of [LOOKS[who], HINTS[who]]) for (const word of name.toLowerCase().split(' ')) expect(text.toLowerCase()).not.toContain(word);
});

/* ---- Who is the father? ---- */
test('half of the young one’s stripes are its mother’s, and exactly one male has all the others', () => {
  for (const seed of seeds) {
    const round = newRound(scatter(seed), true);
    expect(round.young).toHaveLength(HALF * 2);
    expect(round.young.filter((r) => round.mother.includes(r))).toHaveLength(HALF);
    expect(round.rest.some((r) => round.mother.includes(r))).toBe(false);
    expect(round.males.map((m) => matching(round, m) === HALF)).toEqual([0, 1, 2].map((i) => i === round.father));
    for (const lane of [round.mother, round.young, ...round.males]) { expect(new Set(lane).size).toBe(HALF * 2); for (const r of lane) expect(r >= 0 && r < ROWS).toBe(true); }
  }
});

test('when none of them fits, each has some of the stripes and none has all', () => {
  for (const seed of seeds) {
    const round = newRound(scatter(seed), false);
    expect(round.father).toBe(-1);
    for (const male of round.males) { expect(matching(round, male)).toBeGreaterThan(0); expect(matching(round, male)).toBeLessThan(HALF); }
  }
});
