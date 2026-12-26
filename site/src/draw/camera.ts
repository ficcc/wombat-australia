import { clamp, mix, rise, roundBox, scatter } from './canvas.ts';
import { freeOf } from './frame.ts';
import { keep } from './keep.ts';
import { drawTuft } from './night.ts';
import { CAMERA, drawWombat } from './wombat.ts';

/* What a night camera sees: chapter 5 and its game, and a moment of chapter 7. */

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

/** Grey land in the light of a camera, brightest in the middle, with a burrow to the left of x. */
export function paintSeen(g: Ctx, { w, h }: Size, x: number, ground: number, wide: number, burrow = true): void {
  g.fillStyle = '#0c110e'; g.fillRect(0, 0, w, h);
  const land = g.createLinearGradient(0, ground - wide * 0.2, 0, h);
  land.addColorStop(0, '#3e4942'); land.addColorStop(0.35, '#78857b'); land.addColorStop(1, '#4b564f');
  g.fillStyle = land; g.fillRect(0, ground - wide * 0.16, w, h);
  const random = scatter(23);
  // Trunks behind, which the light hardly reaches.
  for (let i = 0; i < 7; i++) { const tx = random() * w; g.fillStyle = `rgb(120 134 124 / ${mix(0.1, 0.24, random())})`; g.fillRect(tx, 0, mix(8, 20, random()), ground - wide * 0.14); }
  if (burrow) {
    const m = x - wide * 0.52;
    g.fillStyle = '#93a096'; g.beginPath(); g.moveTo(m - wide * 0.42, ground + 6); g.bezierCurveTo(m - wide * 0.3, ground - wide * 0.34, m + wide * 0.06, ground - wide * 0.4, m + wide * 0.3, ground + 6); g.closePath(); g.fill();
    g.fillStyle = '#0a0e0c'; g.beginPath(); g.moveTo(m - wide * 0.13, ground + 6); g.bezierCurveTo(m - wide * 0.14, ground - wide * 0.27, m + wide * 0.17, ground - wide * 0.27, m + wide * 0.17, ground + 6); g.closePath(); g.fill();
  }
  for (let i = 0; i < 90; i++) { const v = random(); drawTuft(g, random() * w, mix(ground - wide * 0.14, h, v), mix(6, 32, v), i % 3 ? '#a4b1a7' : '#59645d', i); }
  const edge = g.createRadialGradient(x, ground - wide * 0.1, wide * 0.3, x, ground - wide * 0.1, wide * 1.25);
  edge.addColorStop(0, 'rgb(6 9 7 / 0)'); edge.addColorStop(1, 'rgb(6 9 7 / .9)');
  g.fillStyle = edge; g.fillRect(0, 0, w, h);
}
/** The corners of the camera's picture, and a small light. */
export function drawFinder(g: Ctx, { x, y, w, h }: { x: number; y: number; w: number; h: number }, time: number): void {
  const long = Math.min(w, h) * 0.09;
  g.strokeStyle = 'rgb(235 245 238 / .8)'; g.lineWidth = 2.5; g.lineCap = 'round';
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) { g.beginPath(); g.moveTo(cx + sx * long, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * long); g.stroke(); }
  g.fillStyle = `rgb(255 110 90 / ${0.65 + 0.35 * Math.sin(time * 2)})`;
  g.beginPath(); g.arc(x + long * 0.7, y + long * 0.7, Math.max(4, long * 0.13), 0, TAU); g.fill();
}

/** She walks by and stops. With moons, her pouch then grows month by month. */
export function drawPouch(ctx: Ctx, { w, h }: Size, { p, time, alone, moons = 0 }: { p: number; time: number; alone: boolean; /** How many months are shown. */ moons?: number }): void {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const [x, ground, wide] = [mix(left, right, 0.55), mix(top, bottom, 0.8), Math.min(right - left, (bottom - top) * 1.35)];
  // The camera's light comes on when something moves.
  ctx.drawImage(keep(ctx, { w, h }, 'seen', Math.round(x), (g) => paintSeen(g, { w, h }, x, ground, wide)), 0, 0, w, h);
  const long = wide * 0.52;
  const come = rise(0.03, 0.26, p);
  const at = mix(x - wide * 0.42, x + wide * 0.1, come);
  const months = moons * clamp((p - 0.7) / 0.26);
  const pouch = moons ? mix(0.5, 1.15, months / moons) * rise(0.3, 0.44, p) : rise(0.3, 0.6, p);
  ctx.save();
  // Whoever is still in the burrow is hidden by the dark.
  ctx.beginPath(); ctx.rect(x - wide * 0.6, 0, w, h); ctx.clip();
  ctx.globalAlpha = rise(0, 0.12, come + (alone ? 1 : 0));
  drawWombat(ctx, { x: at, y: ground, long, step: at / (long * 0.6), walk: come > 0 && come < 1 ? 1 : 0, tone: CAMERA, shine: true, pouch, nose: come < 1 ? 0.2 : 0.55 + 0.45 * Math.sin(time * 0.6) });
  ctx.restore();
  // The eye is led to the pouch, for a moment.
  const show = rise(0.36, 0.44, p) * (1 - rise(0.58, 0.66, p));
  if (show > 0) { ctx.strokeStyle = `rgb(255 178 122 / ${0.9 * show})`; ctx.lineWidth = 2.5; ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.ellipse(at - long * 0.1, ground - long * 0.09, long * 0.26, long * 0.15, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  const room = Math.min(18, wide * 0.03);
  drawFinder(ctx, { x: left + room, y: top + room, w: right - left - room * 2, h: bottom - top - room * 2 }, time);
  if (!moons || p < 0.64) return;
  // A moon for each month. One after the other is full.
  const [r, gap] = [Math.min(15, wide * 0.026), Math.min(46, wide * 0.085)];
  ctx.globalAlpha = rise(0.64, 0.7, p);
  for (let i = 0; i < moons; i++) {
    const [mx, my] = [(left + right) / 2 + (i - (moons - 1) / 2) * gap, top + room * 2 + r * 1.6];
    ctx.strokeStyle = 'rgb(235 245 238 / .6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#eef5ee'; ctx.beginPath(); ctx.arc(mx, my, r * clamp(months - i), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---- The animals of the game. Each is 100 long in its own numbers and looks to the right. ---- */
export const SEEN = ['wombat', 'kangaroo', 'rabbit', 'dog'] as const;
export type Seen = (typeof SEEN)[number];

/** For the game: an animal in the camera's light. there is how far the light has come up, 0 to 1. Its eyes shine first. */
export function drawSeen(g: Ctx, who: Seen, { x, y, long, face, step, there, young }: { x: number; y: number; long: number; face: number; step: number; there: number; young?: boolean }): void {
  const T = CAMERA;
  const body = clamp(there);
  if (who === 'wombat') {
    g.globalAlpha = body; if (body > 0) drawWombat(g, { x, y, long, face, step, walk: 1, tone: T, shine: true, nose: 0.2, ...(young ? { young } : {}) });
    g.globalAlpha = 1;
  }
  g.save();
  g.translate(x, y); g.scale((long / 100) * face, long / 100);
  const eye = (ex: number, ey: number, r = 2.4) => { g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, r, 0, TAU); g.fill(); };
  const fur = (top: number) => { const light = g.createLinearGradient(0, top, 0, 0); light.addColorStop(0, T.back); light.addColorStop(0.5, T.fur); light.addColorStop(1, T.belly); return light; };
  const swing = Math.sin(step * TAU);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (who === 'wombat') { if (body < 1) eye(21 + 11.5 * 0.99, -39.5, young ? 3.4 : 2.8); g.restore(); return; }
  if (who === 'kangaroo') {
    const hop = Math.abs(Math.sin(step * Math.PI)) * 9;
    g.translate(0, -hop);
    g.globalAlpha = body; g.fillStyle = g.strokeStyle = fur(-150);
    // A long tail, a big back leg with a long foot, a small upright chest, and long ears.
    g.beginPath(); g.moveTo(-8, -52); g.quadraticCurveTo(-46, -46, -74, -8 + hop * 0.4); g.quadraticCurveTo(-78, -2 + hop * 0.4, -70, -3 + hop * 0.4); g.quadraticCurveTo(-40, -20, -2, -26); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-18, -34); g.bezierCurveTo(-22, -68, 4, -84, 22, -104); g.bezierCurveTo(30, -112, 40, -104, 37, -92); g.bezierCurveTo(34, -66, 34, -34, 10, -24); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(2, -34, 21, 17, 0.7, 0, TAU); g.fill();
    g.lineWidth = 9; g.beginPath(); g.moveTo(6, -28); g.lineTo(-12, -9); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(-14, -5); g.lineTo(24, -3 + hop * 0.5); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(32, -82); g.lineTo(44, -66 + swing * 2); g.lineTo(48, -58 + swing * 2); g.stroke();
    g.beginPath(); g.moveTo(24, -108); g.bezierCurveTo(26, -126, 40, -130, 50, -120); g.lineTo(62, -112); g.quadraticCurveTo(64, -106, 56, -104); g.quadraticCurveTo(40, -100, 34, -98); g.closePath(); g.fill();
    for (const ex of [30, 37]) { g.beginPath(); g.moveTo(ex - 3, -122); g.quadraticCurveTo(ex - 8, -142, ex, -150); g.quadraticCurveTo(ex + 7, -140, ex + 5, -123); g.closePath(); g.fill(); }
    eye(46, -116);
  } else if (who === 'rabbit') {
    const hop = Math.abs(Math.sin(step * Math.PI)) * 12;
    g.translate(0, -hop);
    g.globalAlpha = body; g.fillStyle = g.strokeStyle = fur(-90);
    g.beginPath(); g.ellipse(-12, -30, 36, 27, -0.12, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(30, -46, 19, 15, 0.12, 0, TAU); g.fill();
    for (const [ex, lean] of [[18, -12], [27, -5]] as const) { g.beginPath(); g.moveTo(ex - 4, -56); g.quadraticCurveTo(ex - 10 + lean, -84, ex + lean, -98); g.quadraticCurveTo(ex + 9 + lean * 0.4, -82, ex + 6, -57); g.closePath(); g.fill(); }
    g.lineWidth = 11; g.beginPath(); g.moveTo(-22, -7); g.lineTo(4, -5 + hop * 0.6); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(18, -22); g.lineTo(23, -4 + hop * 0.3); g.stroke();
    g.fillStyle = '#e6efe8'; g.beginPath(); g.arc(-48, -34, 9, 0, TAU); g.fill();
    eye(36, -49, 3.2);
  } else {
    g.globalAlpha = body; g.fillStyle = g.strokeStyle = fur(-82);
    // Long thin legs, a deep chest, a bushy tail and pricked ears.
    g.lineWidth = 6.5;
    for (const [lx, phase] of [[-32, 0], [-26, Math.PI], [20, Math.PI], [26, 0]] as const) { const s = Math.sin(step * TAU + phase) * 9; g.beginPath(); g.moveTo(lx, -34); g.lineTo(lx + s * 0.4, -18); g.lineTo(lx + s, -2); g.lineTo(lx + s + 4, -2); g.stroke(); }
    g.beginPath(); g.moveTo(-40, -54); g.bezierCurveTo(-20, -64, 10, -60, 26, -64); g.bezierCurveTo(38, -58, 34, -34, 24, -28); g.bezierCurveTo(4, -30, -12, -42, -30, -34); g.bezierCurveTo(-42, -34, -46, -46, -40, -54); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-38, -54); g.bezierCurveTo(-58, -52, -66, -36, -72, -22); g.bezierCurveTo(-62, -20, -48, -30, -34, -44); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(18, -60); g.lineTo(32, -80); g.quadraticCurveTo(42, -84, 48, -76); g.lineTo(65, -69); g.quadraticCurveTo(66, -63, 56, -62); g.quadraticCurveTo(44, -60, 36, -48); g.closePath(); g.fill();
    for (const ex of [32, 39]) { g.beginPath(); g.moveTo(ex - 4, -78); g.lineTo(ex - 1, -95); g.lineTo(ex + 6, -79); g.closePath(); g.fill(); }
    eye(45, -74);
  }
  g.restore();
  g.globalAlpha = 1;
}

/** A sign that a video is running, for the game: how much of it is over. */
export function drawReel(g: Ctx, x: number, y: number, wide: number, t: number): void {
  g.fillStyle = 'rgb(235 245 238 / .25)'; g.beginPath(); roundBox(g, x, y, wide, 5, 2.5); g.fill();
  g.fillStyle = 'rgb(235 245 238 / .85)'; g.beginPath(); roundBox(g, x, y, Math.max(5, wide * clamp(t)), 5, 2.5); g.fill();
}
