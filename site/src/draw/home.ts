import { mix, rise, scatter } from './canvas.ts';
import { freeOf, stacked } from './frame.ts';
import { keep } from './keep.ts';
import { drawStars, paintSky, paintTrees } from './night.ts';
import { along, drawBurrow, drawMound, paintEarth, type Burrow } from './under.ts';
import { drawSleeper, drawWombat } from './wombat.ts';

/* The second home, cut open: chapter 2, and the start of chapter 3. */

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };

/** The burrows on a screen of this size, and the top of the ground. */
export function homeOf(w: number, h: number, alone = false): { ground: number; burrows: Burrow[]; sides: number[]; mouths: number[]; long: number } {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const wide = right - left;
  const ground = mix(top, bottom, stacked(w, h) && !alone ? 0.3 : 0.36);
  const deep = bottom - ground;
  const hole = Math.min(wide * 0.072, deep * 0.17);
  // Each from its mouth, in shares of the width and the depth.
  const plans: [number, number][][] = [
    [[0.2, -0.02], [0.13, 0.2], [0.06, 0.42], [0.2, 0.52]],
    [[0.45, -0.02], [0.4, 0.28], [0.34, 0.6], [0.42, 0.82], [0.27, 0.86]],
    [[0.62, -0.02], [0.68, 0.18], [0.52, 0.42], [0.62, 0.5]],
    [[0.8, -0.02], [0.86, 0.26], [0.74, 0.5], [0.72, 0.8], [0.88, 0.84]],
  ];
  return {
    ground, long: hole * 2.1, sides: [1, -1, 1, 1], mouths: plans.map((p) => left + p[0]![0] * wide),
    burrows: plans.map((plan) => ({ wide: hole, way: plan.map(([x, y]) => [left + x * wide, ground + y * deep] as const) })),
  };
}

const paintSide = (g: Ctx, { w, h }: Size, ground: number): void => { paintSky(g, w, ground); paintTrees(g, w, ground, Math.min(ground * 0.5, 120), 58, 0, 0.09); paintEarth(g, w, h, ground); };

/** A small plane with its lights on, long from nose to tail. */
function drawPlane(g: Ctx, x: number, y: number, long: number, time: number): void {
  g.save(); g.translate(x, y); g.scale(long / 100, long / 100);
  g.fillStyle = '#cfc3cf';
  g.beginPath(); g.moveTo(50, 2); g.quadraticCurveTo(44, -9, 22, -11); g.lineTo(-30, -7); g.lineTo(-44, -26); g.lineTo(-53, -26); g.lineTo(-47, -2); g.lineTo(-46, 4); g.quadraticCurveTo(20, 13, 44, 8); g.closePath(); g.fill();
  g.fillStyle = '#9d8fa3'; g.beginPath(); g.moveTo(18, -10); g.lineTo(-10, -14); g.lineTo(-22, -14); g.lineTo(-2, -8); g.closePath(); g.fill();
  g.fillStyle = '#ffd9a0'; for (const wx of [28, 14, 0, -14]) { g.beginPath(); g.arc(wx, -3, 3.4, 0, 7); g.fill(); }
  g.fillStyle = 'rgb(230 220 235 / .35)'; g.beginPath(); g.ellipse(52, 1, 2.4, 17, 0, 0, 7); g.fill();
  g.fillStyle = `rgb(255 120 100 / ${0.55 + 0.45 * Math.sin(time * 4)})`; g.beginPath(); g.arc(-50, -27, 3, 0, 7); g.fill();
  g.restore();
}

/** The trough for water, and the fence behind it. */
function drawCare(g: Ctx, left: number, right: number, y: number, t: number): void {
  if (t <= 0) return;
  g.strokeStyle = '#c9a58c'; g.lineCap = 'round';
  const [many, high] = [12, 26];
  for (let i = 0; i <= many * t; i++) { const x = mix(left, right, i / many); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - high); g.stroke(); if (i > 0) { g.lineWidth = 0.9; for (const wire of [0.3, 0.6, 0.9]) { g.beginPath(); g.moveTo(mix(left, right, (i - 1) / many), y - high * wire); g.lineTo(x, y - high * wire); g.stroke(); } } }
  const [x, wide] = [mix(left, right, 0.53), (right - left) * 0.09];
  g.globalAlpha = rise(0.6, 1, t);
  g.fillStyle = '#7d8a99'; g.fillRect(x - wide / 2, y - wide * 0.24, wide, wide * 0.26);
  g.fillStyle = '#a9c4d6'; g.beginPath(); g.ellipse(x, y - wide * 0.24, wide / 2, wide * 0.06, 0, 0, 7); g.fill();
  g.globalAlpha = 1;
}

export function drawSecond(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { ground, burrows, sides, mouths, long } = homeOf(w, h, alone);
  const { left, right, top } = freeOf(w, h, alone);
  ctx.drawImage(keep(ctx, { w, h }, 'side', ground, (g) => paintSide(g, { w, h }, ground)), 0, 0, w, h);
  drawStars(ctx, w, ground, { turn: time * 0.004, seed: 21 });
  drawCare(ctx, left, right, ground, rise(0.42, 0.66, p));
  const dug = (i: number) => rise(0.22 + i * 0.06, 0.44 + i * 0.06, p);
  for (const [i, b] of burrows.entries()) { drawBurrow(ctx, b, dug(i), 0.5 * rise(0.8, 1, p)); drawMound(ctx, mouths[i]! + sides[i]! * b.wide * 0.4, ground, b.wide * 2.3, b.wide * 0.72 * dug(i), sides[i]!); }
  const fly = (p - 0.62) / 0.24;
  if (fly > 0 && fly < 1) drawPlane(ctx, mix(-60, w + 80, fly), mix(top, ground, 0.24) + Math.sin(fly * 9) * 4, Math.max(64, (right - left) * 0.13), time);
  // Each walks to a burrow and lies down at its end.
  for (const [i, b] of burrows.entries()) {
    const t = alone && p >= 1 ? 1 : (p - 0.74 - i * 0.035) / 0.17;
    if (t <= 0) continue;
    if (t >= 1) { const [x, y] = b.way.at(-1)!; drawSleeper(ctx, { x, y: y + b.wide * 0.5, long: long * 0.94, face: i % 2 ? -1 : 1, breath: Math.sin(time * 1.3 + i) }); continue; }
    const from = i % 2 ? right + long : left - long;
    if (t < 0.45) { const x = mix(from, mouths[i]!, t / 0.45); drawWombat(ctx, { x, y: ground + 2, long, face: x > mouths[i]! ? -1 : 1, step: x / (long * 0.55), walk: 1 }); continue; }
    const at = along(b.way, (t - 0.45) / 0.55);
    const face = Math.cos(at.angle) < 0 ? -1 : 1;
    drawWombat(ctx, { x: at.x, y: at.y + b.wide * 0.42, long: long * 0.8, face, step: t * 14, walk: 1, tilt: face > 0 ? at.angle * 0.7 : (at.angle - Math.PI * Math.sign(at.angle)) * 0.7 });
  }
}

/** The lights in the burrows go out, one after the other. */
export function drawLamps(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { ground, burrows, sides, mouths, long } = homeOf(w, h, alone);
  ctx.drawImage(keep(ctx, { w, h }, 'side', ground, (g) => paintSide(g, { w, h }, ground)), 0, 0, w, h);
  drawStars(ctx, w, ground, { turn: time * 0.004, seed: 21 });
  for (const [i, b] of burrows.entries()) {
    const light = 1 - rise(0.18 + i * 0.17, 0.4 + i * 0.17, p);
    drawBurrow(ctx, b, 1, light * (0.92 + 0.08 * Math.sin(time * 2 + i)));
    drawMound(ctx, mouths[i]! + sides[i]! * b.wide * 0.4, ground, b.wide * 2.3, b.wide * 0.72, sides[i]!);
    const [x, y] = b.way.at(-1)!;
    ctx.globalAlpha = mix(0.35, 1, light);
    drawSleeper(ctx, { x, y: y + b.wide * 0.5, long: long * 0.94, face: i % 2 ? -1 : 1, breath: Math.sin(time * 1.3 + i) });
    ctx.globalAlpha = 1;
  }
}

/** A plain at night with rows of traps, one of which shuts. Then we see who is in it. */
export function drawCatch(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const horizon = mix(top, bottom, 0.26);
  ctx.drawImage(keep(ctx, { w, h }, 'traps', horizon, (g) => { paintSky(g, w, horizon); paintTrees(g, w, horizon, Math.min(70, h * 0.08), 13); const ground = g.createLinearGradient(0, horizon, 0, h); ground.addColorStop(0, '#5d3038'); ground.addColorStop(1, '#32181f'); g.fillStyle = ground; g.fillRect(0, horizon, w, h); const random = scatter(9); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgb(255 190 150 / .1)'; g.fillRect(random() * w, mix(horizon + 4, h, random()), 3, 1.4); } }), 0, 0, w, h);
  drawStars(ctx, w, horizon, { turn: time * 0.004, seed: 33 });
  const near = rise(0.46, 0.7, p);
  if (near < 1) {
    ctx.globalAlpha = 1 - near;
    for (let i = 0; i < 50; i++) {
      const [col, row] = [i % 10, Math.floor(i / 10)];
      const v = (row + 0.6) / 5.2;
      const y = mix(horizon + 18, bottom - 6, v ** 1.2);
      const spread = mix(0.76, 1, v);
      const x = mix(left, right, 0.5 + ((col + 0.5 + (row % 2 ? 0.22 : -0.22)) / 10 - 0.5) * spread);
      const mine = i === 33;
      drawTrap(ctx, x, y, ((right - left) / 10) * 0.72 * spread, mine ? rise(0.2, 0.26, p) : 0, mine);
      const call = mine ? rise(0.26, 0.3, p) : 0;
      if (call > 0) for (let k = 0; k < 3; k++) { const t = (time * 0.45 + k / 3) % 1; ctx.strokeStyle = `rgb(255 178 122 / ${0.8 * (1 - t) * call * (1 - near)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - 6, mix(8, (right - left) * 0.13, t), 0, 7); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  if (near <= 0) return;
  const [x, y, long] = [(left + right) / 2, mix(top, bottom, 0.74), Math.min((right - left) * 0.62, (bottom - top) * 0.82) * mix(0.5, 1, near)];
  ctx.globalAlpha = near;
  const pool = ctx.createRadialGradient(x, y, 0, x, y, long); pool.addColorStop(0, 'rgb(255 214 160 / .34)'); pool.addColorStop(1, 'rgb(255 190 130 / 0)');
  ctx.fillStyle = pool; ctx.save(); ctx.translate(0, y * 0.7); ctx.scale(1, 0.3); ctx.fillRect(0, y - long, w, long * 2); ctx.restore();
  // The doors open, and he walks out.
  const out = rise(0.84, 1, p);
  drawTrap(ctx, x, y + 4, long * 1.5, 1 - out, false, true);
  drawWombat(ctx, { x, y, long: long * 0.86, step: time * 0.02, nose: 0.25 + 0.15 * Math.sin(time * 0.7) });
  drawTrap(ctx, x, y + 4, long * 1.5, 1 - out, false, false);
  ctx.globalAlpha = 1;
}

/** A cage with a door at each end. shut runs from 0 to 1. back draws what is behind the wombat, and front what is before it. */
export function drawTrap(g: Ctx, x: number, y: number, long: number, shut: number, lit: boolean, back?: boolean): void {
  const high = long * 0.42;
  const [l, r] = [x - long / 2, x + long / 2];
  const line = Math.max(1, long * 0.012);
  g.lineCap = 'round';
  g.strokeStyle = lit ? '#ffcf9f' : back ? '#7d6a72' : '#b9a5a8';
  g.lineWidth = line;
  if (back !== true) {
    g.beginPath(); g.rect(l, y - high, long, high);
    const wires = long > 120 ? 16 : 5;
    for (let i = 1; i < wires; i++) { g.moveTo(l + (long * i) / wires, y); g.lineTo(l + (long * i) / wires, y - high); }
    if (long > 120) { g.save(); g.globalAlpha *= 0.55; g.stroke(); g.restore(); } else g.stroke();
  } else {
    const [dx, dy] = [long * 0.05, -long * 0.06];
    g.beginPath(); g.rect(l + dx, y - high + dy, long, high); for (const cx of [l, r]) for (const cy of [y, y - high]) { g.moveTo(cx, cy); g.lineTo(cx + dx, cy + dy); } g.stroke();
  }
  if (back === true) return;
  // The doors slide down.
  g.lineWidth = line * 2.6;
  for (const door of [l, r]) { g.beginPath(); g.moveTo(door, y - high * mix(1, 0, shut)); g.lineTo(door, y - high * mix(1.85, 1, shut)); g.stroke(); }
}
