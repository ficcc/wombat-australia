import { mix, rise, scatter } from './canvas.ts';
import { freeOf, middleOf } from './frame.ts';
import { keep } from './keep.ts';
import { drawMoon, drawStars, drawTuft, hourOf, paintSky, paintTrees } from './night.ts';
import { drawWombat } from './wombat.ts';

/* One burrow: chapter 6 looks at it from outside, and the end looks out of it. */

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

function paintMouth(g: Ctx, { w, h }: Size, { x, y, r }: { x: number; y: number; r: number }, horizon: number): void {
  const ground = g.createLinearGradient(0, horizon, 0, h);
  ground.addColorStop(0, '#64323c'); ground.addColorStop(1, '#2f161c');
  g.fillStyle = ground; g.fillRect(0, horizon, w, h - horizon);
  const random = scatter(51);
  for (let i = 0; i < 90; i++) { const v = random(); drawTuft(g, random() * w, mix(horizon + 4, h, v), mix(5, 26, v), '#8d6250', i); }
  // The heap of sand, and the way in.
  const heap = g.createLinearGradient(0, y - r * 1.05, 0, y + r * 0.6);
  heap.addColorStop(0, '#c0795a'); heap.addColorStop(0.5, '#86483a'); heap.addColorStop(1, '#4c2527');
  g.fillStyle = heap;
  g.beginPath(); g.moveTo(x - r * 1.7, y + r * 0.42); g.bezierCurveTo(x - r * 1.1, y - r * 0.5, x - r * 0.6, y - r * 1.05, x + r * 0.05, y - r * 1.06); g.bezierCurveTo(x + r * 0.75, y - r, x + r * 1.15, y - r * 0.3, x + r * 1.7, y + r * 0.42); g.closePath(); g.fill();
  const run = g.createLinearGradient(0, y, 0, y + r * 1.3);
  run.addColorStop(0, '#1c0c10'); run.addColorStop(1, 'rgb(106 54 46 / 0)');
  g.fillStyle = run;
  g.beginPath(); g.moveTo(x - r * 0.52, y + r * 0.2); g.quadraticCurveTo(x - r * 0.7, y + r * 0.8, x - r * 0.95, y + r * 1.3); g.lineTo(x + r * 0.95, y + r * 1.3); g.quadraticCurveTo(x + r * 0.7, y + r * 0.8, x + r * 0.52, y + r * 0.2); g.closePath(); g.fill();
  g.fillStyle = '#12070b';
  g.beginPath(); g.ellipse(x, y, r * 0.58, r * 0.56, 0, Math.PI, TAU); g.lineTo(x + r * 0.56, y + r * 0.34); g.quadraticCurveTo(x, y + r * 0.5, x - r * 0.56, y + r * 0.34); g.closePath(); g.fill();
  g.strokeStyle = 'rgb(224 146 106 / .5)'; g.lineWidth = Math.max(2, r * 0.025);
  g.beginPath(); g.ellipse(x, y, r * 0.6, r * 0.58, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
  // Paw prints go in.
  g.fillStyle = 'rgb(28 10 14 / .5)';
  for (let i = 0; i < 9; i++) { const t = i / 9; const size = mix(r * 0.075, r * 0.04, t); g.beginPath(); g.ellipse(x + (i % 2 ? 1 : -1) * r * mix(0.2, 0.1, t) + r * 0.34 * (1 - t) ** 2, mix(y + r * 1.32, y + r * 0.42, t), size, size * 0.62, 0, 0, TAU); g.fill(); }
}

/** Nothing happens here. Only the sky turns, and the moon goes by. */
export function drawWhere(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const horizon = mix(top, bottom, 0.46);
  const r = Math.min((right - left) * 0.27, (bottom - top) * 0.36);
  const [x, y] = [(left + right) / 2, mix(top, bottom, 0.66)];
  ctx.drawImage(keep(ctx, { w, h }, 'still sky', horizon, (g) => paintSky(g, w, horizon)), 0, 0, w, h);
  drawStars(ctx, w, horizon, { turn: p * 0.5 + time * 0.006, seed: 91, many: 220 });
  drawMoon(ctx, mix(left, right, mix(0.08, 0.94, p)), mix(top, horizon, 0.72 - Math.sin(p * Math.PI) * 0.5), Math.min(24, w * 0.03));
  ctx.drawImage(keep(ctx, { w, h }, 'mouth', horizon, (g) => { paintTrees(g, w, horizon + 2, Math.min(110, h * 0.12), 19, 0, 0.11); paintMouth(g, { w, h }, { x, y, r }, horizon); }), 0, 0, w, h);
}

/** From inside: walls of earth round a hole full of sky. Somebody comes and stands in it. */
export function drawEnd(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { x, y, r: room } = middleOf(w, h, alone);
  const r = room * 0.8;
  const day = 0.55;
  const { grass, land } = hourOf(day);
  ctx.drawImage(keep(ctx, { w, h }, 'out', Math.round(x), (g) => {
    g.fillStyle = '#12080b'; g.fillRect(0, 0, w, h);
    g.save();
    g.beginPath(); g.arc(x, y, r * 1.06, 0, TAU); g.clip();
    const horizon = y + r * 0.42;
    paintSky(g, w, horizon, day);
    drawStars(g, w, horizon - r * 0.4, { day: 0.2, seed: 8, many: 160 });
    paintTrees(g, w, horizon, r * 0.34, 27, day * 0.6, 0.05);
    g.fillStyle = land[0]!; g.fillRect(0, horizon, w, h);
    g.restore();
  }), 0, 0, w, h);
  const come = rise(0.35, 0.85, p);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 1.06, 0, TAU); ctx.clip();
  if (come > 0) drawWombat(ctx, { x: mix(x + r * 1.7, x + r * 0.08, come), y: y + r * 0.72, long: r * 1.1, face: -1, step: (alone ? 0.1 : 0) + come * 5, walk: come < 1 ? 1 : 0, nose: come < 1 ? 0.15 : 0.1 + 0.25 * Math.sin(time * 0.7) });
  for (let i = 0; i < 13; i++) drawTuft(ctx, x + (i / 6 - 1) * r, y + r * mix(0.8, 0.98, (i * 0.37) % 1), r * 0.24, grass, i, Math.sin(time * 0.8 + i) * 0.05);
  ctx.restore();
  // The walls, lit from outside.
  ctx.drawImage(keep(ctx, { w, h }, 'walls', Math.round(x), (g) => {
    const random = scatter(6);
    const all = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
    const wall = g.createRadialGradient(x, y, r * 0.98, x, y, Math.min(all, r * 2.4));
    wall.addColorStop(0, '#c56f49'); wall.addColorStop(0.12, '#7d402f'); wall.addColorStop(0.5, '#34191a'); wall.addColorStop(1, '#12080b');
    g.fillStyle = wall;
    g.beginPath(); g.rect(0, 0, w, h);
    for (let i = 0; i <= 80; i++) { const a = -(i / 80) * TAU; const d = r * (1 + 0.02 * Math.sin(a * 7) + 0.014 * Math.sin(a * 13 + 2)); if (i === 0) g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.fill('evenodd');
    // The marks of claws.
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { const [a, d, l] = [random() * TAU, r * mix(1.05, 2, random() ** 1.6), mix(0.03, 0.09, random())]; g.strokeStyle = random() > 0.5 ? 'rgb(255 180 130 / .13)' : 'rgb(20 6 8 / .3)'; g.lineWidth = mix(1.5, 4, random()); g.beginPath(); g.arc(x, y, d, a, a + l); g.stroke(); }
  }), 0, 0, w, h);
}
