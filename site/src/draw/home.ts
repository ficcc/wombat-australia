import { clamp, mix, rise, scatter } from './canvas.ts';
import { freeOf, stacked } from './frame.ts';
import { keep } from './keep.ts';
import { drawStars, paintSky, paintTrees } from './night.ts';
import { along, drawBurrow, drawMound, paintEarth, type Burrow } from './under.ts';
import { drawSleeper, drawWombat } from './wombat.ts';

/* The second home, cut open: chapter 3, where it goes quiet, and chapter 6, where it wakes up. And the night of the traps, where the story begins. */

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

type Look = { p: number; time: number; alone: boolean };

/** The four burrows with their lamps, each as bright as light says, and who sleeps in them. */
function drawHome(ctx: Ctx, home: ReturnType<typeof homeOf>, time: number, { dug = () => 1, light, there }: { dug?: (i: number) => number; light: (i: number) => number; there: (i: number) => boolean }): void {
  const { ground, burrows, sides, mouths, long } = home;
  for (const [i, b] of burrows.entries()) {
    drawBurrow(ctx, b, dug(i), light(i) * (0.92 + 0.08 * Math.sin(time * 2 + i)));
    drawMound(ctx, mouths[i]! + sides[i]! * b.wide * 0.4, ground, b.wide * 2.3, b.wide * 0.72 * dug(i), sides[i]!);
    if (!there(i)) continue;
    const [x, y] = b.way.at(-1)!;
    drawSleeper(ctx, { x, y: y + b.wide * 0.5, long: long * 0.94, face: i % 2 ? -1 : 1, breath: Math.sin(time * 1.3 + i) });
  }
}

type Who = { collar?: boolean; young?: boolean };
/** Somebody on the way between the mouth of a burrow and its end, t from 0 at the mouth. out is the way up. */
function drawInside(ctx: Ctx, b: Burrow, t: number, long: number, out: boolean, who: Who = {}): void {
  const at = along(b.way, t);
  const angle = out ? at.angle + Math.PI : at.angle;
  const face = Math.cos(angle) < 0 ? -1 : 1;
  const level = face > 0 ? angle : angle - Math.PI;
  drawWombat(ctx, { x: at.x, y: at.y + b.wide * 0.42, long, face, step: t * 14, walk: 1, tilt: Math.atan2(Math.sin(level), Math.cos(level)) * 0.7, ...who });
}
/** Somebody comes up out of a burrow and stops beside its mouth: t from 0 to 1. With back it goes down again. */
function drawStroll(ctx: Ctx, b: Burrow, ground: number, t: number, { reach, long, time, face = 1, back = false, ...who }: { reach: number; long: number; time: number; face?: number; back?: boolean } & Who): void {
  if (t <= 0) return;
  if (t < 0.5) { drawInside(ctx, b, 1 - t / 0.5, long * 0.86, !back, who); return; }
  const x = b.way[0]![0] + reach * ((t - 0.5) / 0.5);
  const way = Math.sign(reach) * (back ? -1 : 1);
  drawWombat(ctx, { x, y: ground + 2, long, face: t < 1 ? way : face, step: x / (long * 0.55), walk: t < 1 ? 1 : 0, nose: t < 1 ? 0.15 : (who.young ? 0.05 : 0.4) + 0.3 * Math.sin(time * 0.7 + b.wide + reach), ...who });
}

/** People dig burrows, and wombats move in. Then the lamps go out, one after the other, and somebody stands at the edge of the picture. */
export function drawSecond(ctx: Ctx, { w, h }: Size, { p, time, alone }: Look): void {
  const home = homeOf(w, h, alone);
  const { ground, burrows, mouths, long } = home;
  const { left, right } = freeOf(w, h, alone);
  ctx.drawImage(keep(ctx, { w, h }, 'side', ground, (g) => paintSide(g, { w, h }, ground)), 0, 0, w, h);
  drawStars(ctx, w, ground, { turn: time * 0.004, seed: 21 });
  drawCare(ctx, left, right, ground, rise(0.2, 0.32, p));
  /** How far each has come: it walks to a burrow, and lies down at its end. */
  const come = (i: number) => (p - 0.33 - i * 0.035) / 0.16;
  drawHome(ctx, home, time, {
    dug: (i) => rise(-0.08 + i * 0.03, 0.15 + i * 0.03, p),
    light: (i) => rise(0.86, 1.05, come(i)) * (1 - 0.94 * rise(0.64 + i * 0.05, 0.71 + i * 0.05, p)),
    there: (i) => come(i) >= 1,
  });
  for (const [i, b] of burrows.entries()) {
    const t = come(i);
    if (t <= 0 || t >= 1) continue;
    const from = i % 2 ? right + long : left - long;
    if (t < 0.45) { const x = mix(from, mouths[i]!, t / 0.45); drawWombat(ctx, { x, y: ground + 2, long, face: x > mouths[i]! ? -1 : 1, step: x / (long * 0.55), walk: 1 }); } else drawInside(ctx, b, (t - 0.45) / 0.55, long * 0.8, false);
  }
  // The first years bring little ones.
  const [out, home1] = [clamp((p - 0.5) / 0.07), clamp((p - 0.62) / 0.05)];
  if (home1 < 1) drawStroll(ctx, burrows[1]!, ground, home1 > 0 ? 1 - home1 : out, { reach: (right - left) * 0.035, long: long * 0.5, time, young: true, back: home1 > 0 });
  // One more wombat. He looks at the burrows, and goes no further yet.
  const new1 = rise(0.86, 0.97, p);
  if (new1 > 0) { const x = mix(right + long, right - long * 0.62, new1); drawWombat(ctx, { x, y: ground + 2, long: long * 1.1, face: -1, step: x / (long * 0.6), walk: new1 < 1 ? 1 : 0, collar: true, nose: 0.12 + 0.12 * Math.sin(time * 0.7) }); }
}

/** The same home, years later. A little one comes out behind its mother, and the lamps come back. In the end the one who was new stands where he stood on his first day. */
export function drawAwake(ctx: Ctx, { w, h }: Size, { p, time, alone }: Look): void {
  const home = homeOf(w, h, alone);
  const { ground, burrows, mouths, long } = home;
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const wide = right - left;
  // Close to the mouth they come out of, then the whole home.
  const near = 1 - rise(0.28, 0.42, p);
  const zoom = 1 + 1.1 * near;
  const [mid, high] = [(left + right) / 2, mix(top, bottom, 0.6)];
  const [fx, fy] = [mix(mid, mouths[1]! + wide * 0.07, near), mix(high, ground - long * 0.1, near)];
  // The land reaches as far as the edges of the picture.
  const place = (to: number, from: number, size: number) => clamp(to - from * zoom, size - size * zoom, 0);
  ctx.save();
  ctx.translate(place(mid, fx, w), place(high, fy, h)); ctx.scale(zoom, zoom);
  ctx.drawImage(keep(ctx, { w, h }, 'side', ground, (g) => paintSide(g, { w, h }, ground)), 0, 0, w, h);
  drawStars(ctx, w, ground, { turn: time * 0.004, seed: 21 });
  drawCare(ctx, left, right, ground, 1);
  drawHome(ctx, home, time, { light: (i) => mix(0.06, 1, i === 1 ? rise(0, 0.05, p) : rise(0.36 + i * 0.05, 0.46 + i * 0.05, p)), there: (i) => i === 2 || (i === 0 && p < 0.46) || (i === 3 && p < 0.7) });
  // She comes up first, and it stays close behind her.
  drawStroll(ctx, burrows[1]!, ground, clamp((p + 0.09) / 0.17), { reach: wide * 0.125, long, time });
  drawStroll(ctx, burrows[1]!, ground, clamp((p - 0.01) / 0.17), { reach: wide * 0.025, long: long * 0.5, time, young: true });
  // Somebody else comes out too, on the other side, and then he does.
  drawStroll(ctx, burrows[0]!, ground, clamp((p - 0.46) / 0.16), { reach: wide * -0.09, long: long * 0.96, time, face: 1 });
  drawStroll(ctx, burrows[3]!, ground, clamp((p - 0.7) / 0.18), { reach: right - long * 0.62 - mouths[3]!, long: long * 1.1, time, face: -1, collar: true });
  ctx.restore();
}

/** A plain at night with rows of traps, one of which shuts. Then we see who is in it, and stars light up on the way to a far home. */
export function drawCatch(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const horizon = mix(top, bottom, 0.26);
  ctx.drawImage(keep(ctx, { w, h }, 'traps', horizon, (g) => { paintSky(g, w, horizon); paintTrees(g, w, horizon, Math.min(70, h * 0.08), 13); const ground = g.createLinearGradient(0, horizon, 0, h); ground.addColorStop(0, '#5d3038'); ground.addColorStop(1, '#32181f'); g.fillStyle = ground; g.fillRect(0, horizon, w, h); const random = scatter(9); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgb(255 190 150 / .1)'; g.fillRect(random() * w, mix(horizon + 4, h, random()), 3, 1.4); } }), 0, 0, w, h);
  drawStars(ctx, w, horizon, { turn: time * 0.004, seed: 33 });
  const near = rise(0.27, 0.42, p);
  if (near < 1) {
    ctx.globalAlpha = 1 - near;
    for (let i = 0; i < 50; i++) {
      const [col, row] = [i % 10, Math.floor(i / 10)];
      const v = (row + 0.6) / 5.2;
      const y = mix(horizon + 18, bottom - 6, v ** 1.2);
      const spread = mix(0.76, 1, v);
      const x = mix(left, right, 0.5 + ((col + 0.5 + (row % 2 ? 0.22 : -0.22)) / 10 - 0.5) * spread);
      const mine = i === 33;
      drawTrap(ctx, x, y, ((right - left) / 10) * 0.72 * spread, mine ? rise(0.1, 0.15, p) : 0, mine);
      const call = mine ? rise(0.15, 0.19, p) : 0;
      if (call > 0) for (let k = 0; k < 3; k++) { const t = (time * 0.45 + k / 3) % 1; ctx.strokeStyle = `rgb(255 178 122 / ${0.8 * (1 - t) * call * (1 - near)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - 6, mix(8, (right - left) * 0.13, t), 0, 7); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  if (near <= 0) return;
  // Then the trap is gone, and he stands small under a wide sky.
  const far = rise(0.66, 0.8, p);
  const [wide, high] = [right - left, bottom - top];
  const [x, y] = [mix((left + right) / 2, mix(left, right, 0.2), far), mix(mix(top, bottom, 0.74), mix(top, bottom, 0.9), far)];
  const long = Math.min(wide * 0.62, high * 0.82) * mix(0.5, 1, near) * mix(1, 0.42, far);
  ctx.globalAlpha = near;
  const pool = ctx.createRadialGradient(x, y, 0, x, y, long); pool.addColorStop(0, `rgb(255 214 160 / ${0.34 * (1 - 0.6 * far)})`); pool.addColorStop(1, 'rgb(255 190 130 / 0)');
  ctx.fillStyle = pool; ctx.save(); ctx.translate(0, y * 0.7); ctx.scale(1, 0.3); ctx.fillRect(0, y - long, w, long * 2); ctx.restore();
  const cage = near * (1 - rise(0.62, 0.7, p));
  ctx.globalAlpha = cage; drawTrap(ctx, x, y + 4, long * 1.5, 1, false, true);
  ctx.globalAlpha = near; drawWombat(ctx, { x, y, long: long * 0.86, step: time * 0.02, nose: mix(0.25, -0.15, far) + 0.12 * Math.sin(time * 0.7) });
  ctx.globalAlpha = cage; drawTrap(ctx, x, y + 4, long * 1.5, 1, false, false);
  ctx.globalAlpha = 1;
  if (far <= 0) return;
  // Far away there is another burrow with its light on.
  const home = { x: mix(left, right, 0.86), y: horizon + high * 0.05, r: Math.min(wide, high) * 0.045 };
  const lit = rise(0.9, 0.98, p);
  const glow = ctx.createRadialGradient(home.x, home.y, 0, home.x, home.y, home.r * 5); glow.addColorStop(0, `rgb(255 190 120 / ${0.55 * lit})`); glow.addColorStop(1, 'rgb(255 170 100 / 0)');
  ctx.fillStyle = glow; ctx.fillRect(home.x - home.r * 5, home.y - home.r * 5, home.r * 10, home.r * 10);
  ctx.globalAlpha = far;
  ctx.fillStyle = '#7a4238'; ctx.beginPath(); ctx.ellipse(home.x, home.y + home.r * 0.7, home.r * 2.1, home.r * 1.5, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = lit > 0 ? `rgb(${Math.round(mix(24, 255, lit))} ${Math.round(mix(12, 190, lit))} ${Math.round(mix(16, 120, lit))})` : '#180c10';
  ctx.beginPath(); ctx.ellipse(home.x, home.y + home.r * 0.7, home.r * 0.72, home.r * 0.86, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  // One star after the other lights up, from him to there.
  const [from, many] = [{ x: x + long * 0.3, y: y - long * 0.8 }, 13];
  for (let i = 0; i < many; i++) {
    const t = (i + 0.5) / many;
    const on = rise(0.74 + t * 0.15, 0.78 + t * 0.15, p);
    if (on <= 0) continue;
    const [sx, sy] = [mix(from.x, home.x, t), mix(from.y, home.y - home.r, t) - Math.sin(t * Math.PI) * high * 0.42];
    const size = Math.max(2, wide * 0.0045) * (i % 3 ? 1 : 1.45) * (0.9 + 0.1 * Math.sin(time * 2 + i));
    const shine = ctx.createRadialGradient(sx, sy, 0, sx, sy, size * 5); shine.addColorStop(0, `rgb(255 226 180 / ${0.55 * on})`); shine.addColorStop(1, 'rgb(255 210 150 / 0)');
    ctx.fillStyle = shine; ctx.fillRect(sx - size * 5, sy - size * 5, size * 10, size * 10);
    ctx.fillStyle = `rgb(255 240 214 / ${on})`; ctx.beginPath(); ctx.arc(sx, sy, size, 0, 7); ctx.fill();
  }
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
