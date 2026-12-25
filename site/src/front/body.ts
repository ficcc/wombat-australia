import { clamp, curve, mix, rise } from './curve.ts';

export type Vec3 = [x: number, y: number, z: number];

/** From the tip of the nose to the end of the body, in the units of the drawing: ten to the metre. The nose is at +x, the back at +y and its right side at +z. */
export const LENGTH = 10;
/** Where its feet stand. A leg ends this far above that, inside the foot. */
export const GROUND = -2.2;
export const ANKLE = 0.2;

/** Its middle line, half its width, and how far it reaches above and below that line, along the body. All are shares of its length. */
const middle = curve([[0, -0.066], [0.05, -0.058], [0.1, -0.036], [0.16, -0.012], [0.22, 0.002], [0.32, 0.008], [0.42, 0.012], [0.55, 0.018], [0.7, 0.018], [0.85, 0.004], [1, -0.03]]);
const wide = curve([[0, 0.078], [0.03, 0.082], [0.06, 0.087], [0.1, 0.106], [0.14, 0.128], [0.18, 0.138], [0.23, 0.137], [0.3, 0.142], [0.38, 0.163], [0.5, 0.186], [0.62, 0.196], [0.74, 0.196], [0.86, 0.178], [1, 0.14]]);
const above = curve([[0, 0.05], [0.03, 0.057], [0.06, 0.066], [0.1, 0.089], [0.14, 0.112], [0.18, 0.126], [0.23, 0.13], [0.31, 0.138], [0.4, 0.158], [0.52, 0.176], [0.64, 0.18], [0.76, 0.172], [0.88, 0.148], [1, 0.11]]);
const below = curve([[0, 0.05], [0.03, 0.06], [0.06, 0.068], [0.1, 0.08], [0.16, 0.098], [0.22, 0.104], [0.3, 0.112], [0.4, 0.136], [0.52, 0.152], [0.64, 0.158], [0.76, 0.154], [0.88, 0.14], [1, 0.11]]);
/** Its nose is blunt and its behind is round. */
const NOSE_ROUND = 0.046;
const REAR_ROUND = 0.2;
const ends = (s: number): number => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, s / NOSE_ROUND)) ** 2.6)) * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (1 - s) / REAR_ROUND)) ** 2.2));

/** Where a share of the length is: 0 is the tip of the nose, 1 the end of the body. */
export const X = (s: number): number => LENGTH / 2 - LENGTH * s;
/** Rows of points lie closer together where it is round. */
export const rowAt = (t: number): number => mix(t, 0.5 - 0.5 * Math.cos(Math.PI * t), 0.72);

/** A place on the body: a share of its length, and an angle. 0 is its right side, a quarter turn is its back. */
export type Spot = readonly [s: number, a: number];
export const EYE: Spot = [0.105, 0.56];
export const EAR: Spot = [0.196, 0.96];
export const NOSTRIL: Spot = [0.0105, 0.78];

/** Its snout is squarer than its body. */
const squareness = (s: number): number => mix(0.8, 0.96, rise(0.05, 0.24, s));
const bent = (v: number, power: number): number => Math.sign(v) * Math.abs(v) ** power;

/** Muscles over its legs, cheeks, and a brow over each eye. */
function bumps(s: number, a: number): number {
  const angle = Math.asin(clamp(Math.sin(a), -1, 1));
  const bump = (s0: number, a0: number, high: number, long: number, round: number) => high * Math.exp(-(((s - s0) / long) ** 2)) * Math.exp(-(((angle - a0) / round) ** 2));
  return bump(0.375, -0.6, 0.36, 0.075, 0.55) + bump(0.79, -0.55, 0.4, 0.09, 0.62) + bump(0.15, -0.2, 0.09, 0.035, 0.5) + bump(0.113, 0.9, 0.07, 0.018, 0.2) - bump(0.104, 0.52, 0.075, 0.016, 0.2);
}

/** A point on its skin. `puff` is how far above the skin. */
export function skin(s: number, a: number, puff = 0): Vec3 {
  const [c, n] = [Math.cos(a), Math.sin(a)];
  const e = ends(s);
  const out = puff + bumps(s, a) * e;
  const p = squareness(s);
  // The puff goes forwards at the nose and backwards behind.
  const lean = puff * (rise(NOSE_ROUND, 0, s) - rise(1 - REAR_ROUND * 0.5, 1, s));
  return [X(s) + lean, middle(s) * LENGTH + ((n > 0 ? above(s) : below(s)) * LENGTH * e + out) * bent(n, p), (wide(s) * LENGTH * e + out) * bent(c, p)];
}
/** A place on its right side (1) or the same place on its left side (-1). */
export const onSide = ([s, a]: Spot, side: 1 | -1, puff = 0): Vec3 => skin(s, side > 0 ? a : Math.PI - a, puff);

const far = ([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): number => Math.hypot(ax - bx, ay - by, az - bz);
const EYE_AT = onSide(EYE, 1);
const EAR_AT = onSide(EAR, 1);
const NOSTRIL_AT = onSide(NOSTRIL, 1);

/** How far a point of the skin is from the nearest eye, ear or nostril. */
export function nearFace(s: number, a: number): { eye: number; ear: number; nostril: number } {
  const [x, y, z] = skin(s, a);
  const p: Vec3 = [x, y, Math.abs(z)];
  return { eye: far(p, EYE_AT), ear: far(p, EAR_AT), nostril: far(p, NOSTRIL_AT) };
}

/** How long the fur is: very short on the nose, short on the face, long and soft on the body. It leaves the eyes and the nostrils clear. */
export function furAt(s: number, a: number): number {
  const { eye, nostril } = nearFace(s, a);
  const long = mix(mix(0.03, 0.09, rise(0.04, 0.17, s)), 0.21, rise(0.19, 0.4, s)) * rise(0.004, 0.022, s);
  return long * mix(0.12, 1, rise(0.1, 0.26, eye)) * mix(0.1, 1, rise(0.07, 0.17, nostril));
}

/** Where the head starts to turn, and from where on it turns as one piece. */
export const NECK = { from: X(0.35), to: X(0.215), pivot: [X(0.28), 0.02, 0] as Vec3 };

/** An ear: long and pointed, and rolled like a leaf. `t` goes from where it grows to its tip, `v` from one edge (-1) to the other (1). `y` is up along the ear, `z` across it, and it opens towards +x. */
export const EAR_LONG = 1.44;
export function earAt(t: number, v: number, inside = 0): Vec3 {
  const half = 0.4 * Math.sqrt(Math.max(0, Math.min(1, (t + 0.12) * 3.4))) * (1 - t ** 2.3) ** 0.86;
  const roll = mix(1.35, 0.55, rise(0, 0.9, t));
  const th = v * roll;
  const r = half / Math.sin(Math.max(0.2, roll));
  return [-(Math.cos(th) - Math.cos(roll)) * r * 0.9 + inside * (1 - v * v) + 0.12 * t * t, t * EAR_LONG, Math.sin(th) * r];
}

/** A leg. It goes down from inside the body to the ankle, `t` from 0 to 1, bent a little at the knee. */
export interface Limb { hip: Vec3; long: number; thick: [top: number, middle: number, ankle: number]; bend: number; foot: Paw }
/** A foot, seen from above: how long and wide it is, how far its toes reach past it, and how long its claws are. Shares of nothing: units of the drawing. */
export interface Paw { long: number; half: number; high: number; toe: number; claw: number; back: number }

export const FRONT: Limb = { hip: [X(0.37), -0.45, 1.1], long: 1.55, thick: [0.74, 0.68, 0.5], bend: -0.06, foot: { long: 0.72, half: 0.5, high: 0.36, toe: 0.12, claw: 0.36, back: 0.34 } };
export const BACK: Limb = { hip: [X(0.79), -0.4, 1.18], long: 1.6, thick: [0.98, 0.84, 0.52], bend: 0.1, foot: { long: 0.86, half: 0.46, high: 0.34, toe: 0.12, claw: 0.24, back: 0.46 } };

export function limbAt({ long, thick: [top, mid, ankle], bend }: Limb, t: number, a: number): Vec3 {
  const r = (t < 0.5 ? mix(top, mid, rise(0, 0.5, t)) : mix(mid, ankle, rise(0.5, 1, t))) * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 4)) ** 2));
  return [Math.cos(a) * r * 1.05 + bend * Math.sin(t * Math.PI), -t * long, Math.sin(a) * r * 0.88];
}

/** The top of a foot is round and furry, and it lies flat on the ground. `t` goes from the heel to the toes, `a` round it. Its middle is under the ankle. */
export function pawAt({ long, half, high, back }: Paw, t: number, a: number): Vec3 {
  const x = mix(-back, long, t);
  const end = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 2.6));
  const w = half * mix(0.74, 1, rise(0, 0.7, t)) * end;
  const up = Math.sin(a);
  return [x, up > 0 ? high * (1 - 0.35 * t) * end * up : -0.05 * end * -up, Math.cos(a) * w];
}
/** Five toes, side by side across the front of the foot. `i` goes from the inside to the outside. */
export function toeAt({ long, half, toe, claw }: Paw, i: number): { base: Vec3; knuckle: Vec3; tip: Vec3 } {
  const v = (i - 2) / 2;
  const reach = (1 - 0.3 * Math.abs(v) ** 2) * long;
  const z = v * half * 0.84;
  const out = v * 0.16;
  return { base: [reach * 0.72, 0.09, z * 0.92], knuckle: [reach + toe * 0.6, 0.1, z + out * 0.3], tip: [reach + toe + claw * (1 - 0.22 * Math.abs(v)), -0.02, z + out] };
}
