import { clamp, mix, rise, scatter } from './canvas.ts';
import { drawTuft, hourOf } from './night.ts';

/* The ground cut open, so that burrows can be seen from the side. */

type Ctx = CanvasRenderingContext2D;
export type Spot = readonly [x: number, y: number];
const TAU = Math.PI * 2;

/** The ground from its top at y down, with stones, roots and darker layers. */
export function paintEarth(g: Ctx, w: number, h: number, y: number, seed = 8, day = 0): void {
  const { land, grass } = hourOf(day);
  const random = scatter(seed);
  const deep = g.createLinearGradient(0, y, 0, h);
  deep.addColorStop(0, '#9c5135'); deep.addColorStop(0.16, '#8a4530'); deep.addColorStop(0.55, '#653025'); deep.addColorStop(1, '#3f1d1b');
  g.fillStyle = deep;
  g.fillRect(0, y, w, h - y);
  for (let i = 0; i < 5; i++) {
    // Layers of sand, a little darker or lighter.
    const at = mix(y + 14, h, (i + random() * 0.6) / 5);
    g.strokeStyle = random() > 0.5 ? 'rgb(255 180 130 / .06)' : 'rgb(30 8 10 / .13)';
    g.lineWidth = mix(5, 18, random());
    g.beginPath(); g.moveTo(0, at);
    for (let x = 0; x <= w + 60; x += 60) g.lineTo(x, at + Math.sin(x * 0.011 + i * 2) * 7 + (random() - 0.5) * 5);
    g.stroke();
  }
  const many = Math.min(700, (w * (h - y)) / 900);
  for (let i = 0; i < many; i++) {
    const [sx, sy, r] = [random() * w, mix(y + 6, h, random()), mix(0.6, 2.4, random() ** 3)];
    g.fillStyle = random() > 0.45 ? 'rgb(255 194 150 / .26)' : 'rgb(28 8 10 / .3)';
    g.beginPath(); g.ellipse(sx, sy, r * 1.3, r, random() * 3, 0, TAU); g.fill();
  }
  g.fillStyle = land[0]!;
  g.fillRect(0, y - 1, w, 5);
  for (let x = 0; x < w; x += mix(7, 26, random())) drawTuft(g, x, y + 1, mix(6, 15, random()), grass, Math.floor(random() * 500));
}

/** A burrow: from its mouth on the ground to where it ends. */
export interface Burrow { way: Spot[]; wide: number }
const smooth = (g: Ctx, way: readonly Spot[]): void => {
  g.beginPath();
  g.moveTo(...way[0]!);
  for (let i = 1; i < way.length - 1; i++) g.quadraticCurveTo(...way[i]!, (way[i]![0] + way[i + 1]![0]) / 2, (way[i]![1] + way[i + 1]![1]) / 2);
  g.lineTo(...way.at(-1)!);
};
/** The first part of a way, as far as t from 0 to 1, and where it is then. */
export function along(way: readonly Spot[], t: number): { way: Spot[]; x: number; y: number; angle: number } {
  // The bends are round, so small steps are taken along them.
  const steps: Spot[] = [way[0]!];
  let from: Spot = way[0]!;
  for (let i = 1; i < way.length - 1; i++) {
    const [bend, to] = [way[i]!, [(way[i]![0] + way[i + 1]![0]) / 2, (way[i]![1] + way[i + 1]![1]) / 2] as const];
    for (let j = 1; j <= 8; j++) { const u = j / 8; steps.push([(1 - u) ** 2 * from[0] + 2 * u * (1 - u) * bend[0] + u * u * to[0], (1 - u) ** 2 * from[1] + 2 * u * (1 - u) * bend[1] + u * u * to[1]]); }
    from = to;
  }
  steps.push(way.at(-1)!);
  const lengths = steps.slice(1).map((s, i) => Math.hypot(s[0] - steps[i]![0], s[1] - steps[i]![1]));
  let left = lengths.reduce((a, b) => a + b, 0) * clamp(t);
  const done: Spot[] = [steps[0]!];
  let angle = 0;
  for (const [i, long] of lengths.entries()) {
    const [a, b] = [steps[i]!, steps[i + 1]!];
    if (long === 0) continue;
    angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const u = Math.min(1, left / long);
    done.push([mix(a[0], b[0], u), mix(a[1], b[1], u)]);
    left -= long;
    if (left <= 0) break;
  }
  const [x, y] = done.at(-1)!;
  return { way: done, x, y, angle };
}

/** The hole of a burrow, dug as far as t, with its light on or off. */
export function drawBurrow(g: Ctx, { way, wide }: Burrow, t = 1, light = 0): void {
  if (t <= 0) return;
  const done = along(way, t);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const end = way.at(-1)!;
  const room = rise(0.82, 1, t);
  const shape = (grow: number) => { smooth(g, done.way); g.lineWidth = wide + grow; g.stroke(); if (room > 0) { g.beginPath(); g.ellipse(end[0], end[1] - wide * 0.12, (wide * 1.15 + grow / 2) * room, (wide * 0.72 + grow / 2) * room, 0, 0, TAU); g.fill(); } };
  g.strokeStyle = g.fillStyle = '#b8643f'; shape(6);
  g.strokeStyle = g.fillStyle = '#2a1316'; shape(0);
  if (light > 0) {
    const glow = g.createRadialGradient(...end, wide * 0.2, ...end, wide * 3.6);
    glow.addColorStop(0, `rgb(255 190 120 / ${0.85 * light})`); glow.addColorStop(0.45, `rgb(255 150 90 / ${0.42 * light})`); glow.addColorStop(1, 'rgb(255 140 80 / 0)');
    g.strokeStyle = g.fillStyle = glow; shape(0);
  }
}

/** The sand that was dug out, beside the mouth. */
export function drawMound(g: Ctx, x: number, y: number, wide: number, high: number, side: number): void {
  if (high <= 0) return;
  const sand = g.createLinearGradient(0, y - high, 0, y);
  sand.addColorStop(0, '#d98a5c'); sand.addColorStop(1, '#a05437');
  g.fillStyle = sand;
  g.beginPath();
  g.moveTo(x, y + 3);
  g.bezierCurveTo(x + side * wide * 0.12, y - high * 0.9, x + side * wide * 0.34, y - high * 1.1, x + side * wide * 0.5, y - high);
  g.bezierCurveTo(x + side * wide * 0.72, y - high * 0.8, x + side * wide * 0.86, y - high * 0.1, x + side * wide, y + 3);
  g.closePath();
  g.fill();
}
