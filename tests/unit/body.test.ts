import { expect, test } from 'vitest';
import { BACK, EAR, EAR_LONG, earAt, EYE, FRONT, furAt, LENGTH, limbAt, NOSTRIL, onSide, pawAt, skin, toeAt, X } from '../../site/src/front/body.ts';
import { curve } from '../../site/src/front/curve.ts';
import { footOf, pace, REST, speed } from '../../site/src/front/gait.ts';

test('a curve passes through its points and never overshoots', () => {
  const points: [number, number][] = [[0, 0.1], [0.2, 0.9], [0.5, 0.95], [0.6, 0.2], [1, 0.25]];
  const f = curve(points);
  for (const [x, y] of points) expect(f(x)).toBeCloseTo(y, 9);
  for (let i = 0; i < points.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
    for (let j = 0; j <= 200; j++) {
      const y = f(x0 + ((x1 - x0) * j) / 200);
      expect(y).toBeGreaterThanOrEqual(Math.min(y0, y1) - 1e-9);
      expect(y).toBeLessThanOrEqual(Math.max(y0, y1) + 1e-9);
    }
  }
  expect([f(-1), f(2)]).toEqual([0.1, 0.25]);
});

test('it is a heavy animal with a broad head, widest over its back legs and closed at both ends', () => {
  const width = (s: number) => skin(s, 0)[2];
  expect(width(0.68)).toBeGreaterThan(width(0.2));
  expect(width(0.18)).toBeGreaterThan(width(0.05));
  // As a share of its length, its head is broad: more than a quarter of it.
  expect((width(0.18) * 2) / LENGTH).toBeGreaterThan(0.25);
  for (const end of [0, 1]) expect(Math.abs(width(end))).toBeLessThan(0.02);
  expect(X(0) - X(1)).toBe(LENGTH);
});

test('both sides match', () => {
  for (const s of [0.15, 0.5, 0.9]) expect(skin(s, 0.4)[2]).toBeCloseTo(-skin(s, Math.PI - 0.4)[2]);
  for (const spot of [EYE, EAR, NOSTRIL]) {
    const [right, left] = [onSide(spot, 1), onSide(spot, -1)];
    expect([left[0], left[1], -left[2]]).toEqual(right.map((v) => expect.closeTo(v, 9)));
  }
});

test('its ears are longer than they are wide, and pointed, as those of a northern hairy-nosed wombat are', () => {
  const wide = (t: number) => earAt(t, 1)[2] - earAt(t, -1)[2];
  expect(EAR_LONG).toBeGreaterThan(Math.max(...[0.1, 0.3, 0.5].map(wide)) * 1.4);
  expect(wide(0.97)).toBeLessThan(wide(0.4) * 0.4);
});

test('its legs are short, and its front claws are longer than its back ones', () => {
  for (const leg of [FRONT, BACK]) {
    expect(leg.long).toBeLessThan(LENGTH * 0.2);
    // A leg ends in its foot, and does not stick out over the toes.
    expect(Math.abs(limbAt(leg, 1, 0)[0])).toBeLessThan(leg.foot.long);
    expect(pawAt(leg.foot, 0.5, Math.PI / 2)[1]).toBeGreaterThan(0.2);
  }
  const claw = (leg: typeof FRONT) => { const { knuckle, tip } = toeAt(leg.foot, 2); return tip[0] - knuckle[0]; };
  expect(claw(FRONT)).toBeGreaterThan(claw(BACK));
});

test('the fur leaves the eyes and the nostrils clear, and is longest on the body', () => {
  const back = furAt(0.6, Math.PI / 2);
  for (const [s, a] of [EYE, NOSTRIL]) for (const angle of [a, Math.PI - a]) expect(furAt(s, angle)).toBeLessThan(back * 0.25);
  expect(furAt(0.05, Math.PI / 2)).toBeLessThan(back * 0.5);
});

const still = ({ x, y }: { x: number; y: number }) => x === 0 && y === 0;
const every = Array.from({ length: 200 }, (_, i) => i / 200);
test('while it walks two feet or more are on the ground, and none slides on it', () => {
  const walk = { ...REST, walk: 1 };
  for (const beat of every) expect([0, 1, 2, 3].filter((leg) => footOf(leg, beat, 0, walk).on).length).toBeGreaterThanOrEqual(2);
  // Its whole weight goes over a foot that stands still: the foot goes back as fast as the ground goes by.
  const [a, b] = [footOf(2, 0.1, 0, walk), footOf(2, 0.2, 0, walk)];
  expect((a.x - b.x) / (0.1 / pace(walk))).toBeCloseTo(speed(walk), 6);
});

test('it runs faster than it walks, and at rest nothing moves', () => {
  expect(speed({ ...REST, run: 1 })).toBeGreaterThan(speed({ ...REST, walk: 1 }) * 2);
  expect([speed(REST), pace(REST)]).toEqual([0, 0]);
  for (const leg of [0, 1, 2, 3]) expect(still(footOf(leg, 0.3, 0.6, REST))).toBe(true);
});

test('it digs with its front feet, one after the other, and stands on its back ones', () => {
  const dig = { ...REST, dig: 1 };
  for (const scoop of every) for (const leg of [2, 3]) expect(still(footOf(leg, 0, scoop, dig))).toBe(true);
  const high = (leg: number) => every.reduce((best, s) => (footOf(leg, 0, s, dig).y > footOf(leg, 0, best, dig).y ? s : best));
  expect(Math.abs(high(0) - high(1))).toBeCloseTo(0.5, 1);
});
