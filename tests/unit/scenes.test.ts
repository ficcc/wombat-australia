import { expect, test } from 'vitest';
import known from '../../content/numbers.json';
import { between, ninePlaces } from '../../site/src/draw/above.ts';
import { FEW, herd, MANY, plainOf } from '../../site/src/draw/field.ts';
import { freeOf, middleOf, stacked } from '../../site/src/draw/frame.ts';
import { homeOf } from '../../site/src/draw/home.ts';
import { along } from '../../site/src/draw/under.ts';

const SCREENS = [[1280, 800], [1920, 1080], [768, 1024], [375, 812], [320, 568], [812, 375]] as const;

test('the pictures keep clear of the words, which stand beside them on a wide screen and below them on a tall one', () => {
  for (const [w, h] of SCREENS) {
    const free = freeOf(w, h);
    expect(free.right - free.left, `${w}`).toBeGreaterThan(w * 0.4);
    expect(free.bottom - free.top, `${w}`).toBeGreaterThan(h * 0.3);
    if (stacked(w, h)) expect(free.bottom).toBeLessThan(h * 0.75); else expect(free.left).toBeGreaterThan(w * 0.35);
    const { x, y, r } = middleOf(w, h);
    expect(x - r >= free.left - 1 && x + r <= free.right + 1 && y - r >= free.top - 1 && y + r <= free.bottom + 1, `${w} by ${h}`).toBe(true);
  }
});

test('there are as many wombats in the pictures as the words say, and all of them can be seen', () => {
  expect(FEW[0] * FEW[1]).toBe(known.few.left);
  expect(MANY[0] * MANY[1]).toBe(known.now.moreThan);
  for (const [w, h] of SCREENS) for (const [across, deep] of [FEW, MANY]) {
    const plain = plainOf(w, h);
    const all = herd(plain, across, deep, 12);
    expect(all).toHaveLength(across * deep);
    for (const o of all) { expect(o.x - o.long / 2).toBeGreaterThanOrEqual(plain.left - 1); expect(o.x + o.long / 2).toBeLessThanOrEqual(plain.right + 1); expect(o.y).toBeGreaterThan(plain.horizon); }
  }
  // Nobody hides behind another: 35 can be counted.
  for (const [w, h] of SCREENS.slice(0, 5)) {
    const all = herd(plainOf(w, h), ...FEW, 12);
    for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${w}`).toBeGreaterThan(Math.min(a.long, b.long) * 0.45);
  }
});

test('nine burrows, apart from each other and in the free part of the picture', () => {
  for (const [w, h] of SCREENS) {
    const free = freeOf(w, h);
    const nine = ninePlaces(w, h);
    expect(nine).toHaveLength(known.male.burrows);
    for (const p of nine) expect(p.x > free.left && p.x < free.right && p.y > free.top && p.y < free.bottom).toBe(true);
    for (const [i, a] of nine.entries()) for (const b of nine.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(Math.min(free.right - free.left, free.bottom - free.top) * 0.15);
  }
});

test('the way from one burrow to the next starts at the one and ends at the other', () => {
  const [a, b] = [{ x: 10, y: 20 }, { x: 110, y: 60 }];
  expect(between(a, b, 0, 1)).toMatchObject(a);
  expect(between(a, b, 1, 1).x).toBeCloseTo(b.x);
  expect(between(a, b, 1, -1).y).toBeCloseTo(b.y);
});

test('a burrow goes from its mouth down into the ground, and never leaves the picture', () => {
  for (const [w, h] of SCREENS) {
    const { ground, burrows, mouths } = homeOf(w, h);
    expect(mouths).toHaveLength(burrows.length);
    for (const { way, wide } of burrows) {
      expect(way[0]![1]).toBeLessThanOrEqual(ground);
      const end = along(way, 1);
      expect(end.x).toBeCloseTo(way.at(-1)![0], 3);
      expect(end.y).toBeGreaterThan(ground + wide);
      for (const t of [0.2, 0.5, 0.8, 1]) { const p = along(way, t); expect(p.x > 0 && p.x < w && p.y < h, `${w} by ${h}`).toBe(true); }
    }
  }
});
