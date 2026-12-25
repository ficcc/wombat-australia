import { clamp, mix, rise, scatter } from './canvas.ts';
import { freeOf, type Free } from './frame.ts';
import { keep } from './keep.ts';
import { drawStars, drawTuft, hourOf, paintSky, paintTrees } from './night.ts';
import { denseOf, drawWombat, NIGHT, stampWombat, type Tone } from './wombat.ts';

/* The plain where the last ones lived. Chapter 1 has 35 wombats on it, and chapter 7 has 400. */

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

export interface Grazer { x: number; y: number; long: number; face: 1 | -1; /** When it comes, 0 to 1. */ turn: number; own: number }

/** Where the plain begins, and how far the wombats stand to the back and the front. */
export function plainOf(w: number, h: number, alone = false): Free & { horizon: number } {
  const free = freeOf(w, h, alone);
  const horizon = mix(free.top, free.bottom, 0.2);
  return { ...free, horizon, top: mix(free.top, free.bottom, 0.32), bottom: mix(free.top, free.bottom, 0.95) };
}

/** So many wombats, each with a place of its own, from the back to the front. */
export function herd({ left, right, top, bottom }: Free, across: number, deep: number, seed: number): Grazer[] {
  const random = scatter(seed);
  const wide = (right - left) / across;
  return Array.from({ length: across * deep }, (_, i): Grazer => {
    const [col, row] = [i % across, Math.floor(i / across)];
    const v = (row + 0.5) / deep;
    const near = v ** 1.25;
    const long = Math.min(wide * 0.92, ((bottom - top) / deep) * 1.7) * mix(0.62, 1, near);
    const shift = row % 2 ? 0.2 : -0.2;
    return {
      x: clamp(left + (col + 0.5 + shift + (random() - 0.5) * 0.3) * wide, left + long * 0.6, right - long * 0.6),
      y: mix(top, bottom, near) + (random() - 0.5) * ((bottom - top) / deep) * 0.35,
      long, face: random() > 0.5 ? 1 : -1, turn: random(), own: random(),
    };
  }).sort((a, b) => a.y - b.y);
}
export const FEW = [7, 5] as const;
export const MANY = [25, 16] as const;

export function paintPlain(g: Ctx, { w, h }: Size, horizon: number, day: number): void {
  const { land, grass } = hourOf(day);
  paintSky(g, w, horizon, day);
  if (day > 0.05) {
    // The sun is still under the edge of the land.
    const sun = g.createRadialGradient(w * 0.7, horizon, 0, w * 0.7, horizon, h * 0.6);
    sun.addColorStop(0, `rgb(255 226 160 / ${0.75 * day})`); sun.addColorStop(1, 'rgb(255 190 130 / 0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, horizon);
  }
  paintTrees(g, w, horizon, Math.min(74, h * 0.085), 31, day);
  const ground = g.createLinearGradient(0, horizon, 0, h);
  ground.addColorStop(0, land[0]!); ground.addColorStop(1, land[1]!);
  g.fillStyle = ground;
  g.fillRect(0, horizon, w, h - horizon);
  const random = scatter(77);
  for (let i = 0; i < 170; i++) {
    const v = random();
    drawTuft(g, random() * w, mix(horizon + 5, h + 6, v ** 1.5), mix(3, 20, v), grass, i);
  }
}

/** Posts and wires all round, as far as t. */
function drawFence(g: Ctx, { left, right, top, bottom }: Free, t: number, colour: string): void {
  if (t <= 0) return;
  const wide = right - left;
  const corners = [[left + wide * 0.02, bottom + 12], [left + wide * 0.07, top - 14], [right - wide * 0.07, top - 14], [right - wide * 0.02, bottom + 12]] as const;
  const high = (y: number) => mix(11, 30, clamp((y - top) / (bottom - top)));
  const posts: [number, number][] = [];
  const sides = [[0, 1, 9], [1, 2, 14], [2, 3, 9], [3, 0, 10]] as const;
  for (const [a, b, n] of sides) for (let i = 0; i < n; i++) posts.push([mix(corners[a][0], corners[b][0], i / n), mix(corners[a][1], corners[b][1], (i / n) ** (a === 0 ? 0.8 : a === 2 ? 1.25 : 1))]);
  posts.push([...corners[0]]);
  const many = t * (posts.length - 1);
  g.strokeStyle = colour; g.lineCap = 'round';
  for (let i = 0; i <= many; i++) {
    const [x, y] = posts[i]!;
    const own = clamp(many - i + 0.4);
    g.lineWidth = high(y) * 0.11; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - high(y) * own); g.stroke();
    const before = posts[i - 1];
    if (!before) continue;
    g.lineWidth = 0.9; g.beginPath();
    for (const wire of [0.35, 0.65, 0.92]) { g.moveTo(before[0], before[1] - high(before[1]) * wire); g.lineTo(x, y - high(y) * wire * own); }
    g.stroke();
  }
}

/** A cow, far away. It is 100 long in its own numbers. */
function drawCow(g: Ctx, x: number, y: number, long: number, face: number, colour: string): void {
  g.save(); g.translate(x, y); g.scale((long / 100) * face, long / 100); g.fillStyle = colour;
  g.beginPath(); g.moveTo(-44, -62); g.quadraticCurveTo(0, -56, 30, -64); g.lineTo(46, -70); g.lineTo(62, -54); g.lineTo(58, -46); g.lineTo(42, -46); g.lineTo(32, -28); g.quadraticCurveTo(0, -20, -40, -28); g.closePath(); g.fill();
  for (const leg of [-40, -30, 20, 29]) g.fillRect(leg, -34, 7, 34);
  g.fillRect(-47, -60, 3.5, 34);
  g.strokeStyle = colour; g.lineWidth = 4; g.beginPath(); g.moveTo(44, -70); g.quadraticCurveTo(48, -80, 56, -78); g.stroke();
  g.restore();
}

export function drawFew(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const free = plainOf(w, h, alone);
  ctx.drawImage(keep(ctx, { w, h }, 'plain', 0, (g) => paintPlain(g, { w, h }, free.horizon, 0)), 0, 0, w, h);
  drawStars(ctx, w, free.horizon, { turn: time * 0.004 });
  // The cows go away as the fence comes.
  const gone = rise(0.34, 0.62, p);
  for (const [at, face, far] of [[0.16, 1, -1], [0.3, -1, -1], [0.8, 1, 1]] as const) if (gone < 1) drawCow(ctx, mix(free.left, free.right, at) + far * gone * w * 0.7, free.horizon + 10, (free.right - free.left) * 0.06, gone > 0 ? far : face, '#1d1220');
  const few = herd(free, ...FEW, 12);
  const more = herd(free, 10, 7, 90).filter((o) => few.every((f) => Math.hypot(f.x - o.x, (f.y - o.y) * 2) > f.long * 0.9));
  const extra = rise(0.6, 0.8, p);
  const all = [...few.map((o) => ({ ...o, there: 1 })), ...(extra > 0 ? more.map((o) => ({ ...o, long: o.long * 1.25, there: rise(o.turn * 0.7, o.turn * 0.7 + 0.3, extra) })) : [])].sort((a, b) => a.y - b.y);
  drawFence(ctx, free, rise(0.33, 0.62, p), '#d8b295');
  for (const o of all) {
    if (o.there <= 0) continue;
    ctx.globalAlpha = o.there;
    // Now and then one lifts its head from the grass.
    drawWombat(ctx, { x: o.x, y: o.y, long: o.long, face: o.face, nose: rise(-0.2, 0.5, Math.sin(time * 0.35 + o.own * TAU)) });
  }
  ctx.globalAlpha = 1;
  // All of them are in this one place, and round it there are none.
  const dark = rise(0.68, 0.94, p);
  if (dark <= 0) return;
  const [x, y] = [(free.left + free.right) / 2, (free.top + free.bottom) / 2];
  const [rx, ry] = [(free.right - free.left) * 0.62, (free.bottom - free.top) * 0.8];
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, ry / rx);
  const night = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx);
  night.addColorStop(0, 'rgb(16 8 16 / 0)'); night.addColorStop(1, `rgb(16 8 16 / ${0.94 * dark})`);
  ctx.fillStyle = night;
  ctx.fillRect(-w * 2, -h * 4, w * 4, h * 8);
  ctx.restore();
}

const SHADE: Tone = { fur: '#2a1a28', back: '#3d2838', belly: '#1c1019', muzzle: '#33212f', dark: '#1c1019', ear: '#33212f', eye: '#1c1019' };
/** The camera's picture of 2026: a mother and her young one. Behind them are the three males that are known, and the place of one that nobody has met. */
function drawPair(ctx: Ctx, { left, right, top, bottom }: Free, p: number, time: number): void {
  const there = 1 - rise(0.58, 0.64, p);
  if (there <= 0) return;
  const [wide, high] = [right - left, bottom - top];
  const [x, y, long] = [(left + right) / 2, mix(top, bottom, 0.86), Math.min(wide * 0.42, high * 0.62)];
  const ask = rise(0.3, 0.42, p);
  if (ask > 0) {
    const [each, back] = [Math.min(wide * 0.17, long * 0.5), mix(top, bottom, 0.24)];
    for (let i = 0; i < 4; i++) {
      const [at, come] = [left + wide * (0.14 + i * 0.24), clamp(ask * 2.2 - i * 0.4) * there];
      ctx.globalAlpha = come;
      if (i < 3) drawWombat(ctx, { x: at, y: back, long: each, face: i === 1 ? -1 : 1, tone: SHADE });
      else {
        ctx.strokeStyle = '#ffb27a'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.ellipse(at, back - each * 0.27, each * 0.52, each * 0.32, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = '#ffb27a'; ctx.font = `600 ${each * 0.4}px "Source Serif 4", Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', at, back - each * (i < 3 ? 0.78 : 0.26));
    }
  }
  ctx.globalAlpha = there;
  drawWombat(ctx, { x: x + long * 0.16, y, long, nose: 0.1 + 0.2 * Math.sin(time * 0.6) });
  drawWombat(ctx, { x: x - long * 0.62, y: y + long * 0.05, long: long * 0.42, young: true, nose: 0.1 + 0.2 * Math.sin(time * 0.9 + 1) });
  ctx.globalAlpha = 1;
}

const MORNING: Tone = { ...NIGHT, back: '#e2c3a4', fur: '#a48f86', belly: '#6d5553' };
/** The mother and her young one, and then the plain of the first chapter at sunrise: 35 wombats, and more and more until there are 400. */
export function drawMany(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const free = plainOf(w, h, alone);
  // The light comes in small steps, so the land is painted only now and then.
  const day = Math.round(rise(0, 0.8, p) * 14) / 14;
  ctx.drawImage(keep(ctx, { w, h }, 'morning', day, (g) => paintPlain(g, { w, h }, free.horizon, day)), 0, 0, w, h);
  drawStars(ctx, w, free.horizon, { day });
  drawPair(ctx, free, p, time);
  const come = rise(0.76, 0.97, p);
  const dense = denseOf(ctx, w);
  const few = herd(free, ...FEW, 12);
  // The first 35 go into the crowd.
  for (const o of few) { ctx.globalAlpha = rise(0.61, 0.67, p) * (1 - rise(0.76, 0.84, p)); if (ctx.globalAlpha > 0) stampWombat(ctx, { ...o, nose: o.own, tone: MORNING, name: 'morning' }, dense); }
  if (come > 0) for (const o of herd(free, ...MANY, 44)) {
    const there = rise(o.turn * 0.8, o.turn * 0.8 + 0.2, come);
    if (there <= 0) continue;
    ctx.globalAlpha = there;
    stampWombat(ctx, { ...o, long: o.long * 1.12, nose: o.own, tone: MORNING, name: 'morning' }, dense);
  }
  ctx.globalAlpha = 1;
}
