import { clamp, mix, rise, scatter } from './canvas.ts';
import { freeOf } from './frame.ts';
import { keep } from './keep.ts';
import { drawMoon, drawStars, drawTuft, paintSky, paintTrees } from './night.ts';
import { drawMound } from './under.ts';
import { drawAbove, drawWombat } from './wombat.ts';

/* The new one at the refuge, and one night of his: chapter 4 and its game. */

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
export type Point = { x: number; y: number };
const TAU = Math.PI * 2;

/** Red sand from above, with grass and small bushes. */
export function paintSand(g: Ctx, { w, h }: Size, seed = 4): void {
  const random = scatter(seed);
  g.fillStyle = '#7a3d31'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const [x, y, r] = [random() * w, random() * h, mix(60, 210, random())]; const patch = g.createRadialGradient(x, y, 0, x, y, r); const c = random() > 0.5 ? '168 88 62' : '70 30 34'; patch.addColorStop(0, `rgb(${c} / .3)`); patch.addColorStop(1, `rgb(${c} / 0)`); g.fillStyle = patch; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const many = (w * h) / 700;
  for (let i = 0; i < many; i++) { g.fillStyle = random() > 0.5 ? 'rgb(255 196 156 / .13)' : 'rgb(30 8 12 / .2)'; g.fillRect(random() * w, random() * h, mix(1, 3, random()), 1.4); }
  for (let i = 0; i < (w * h) / 5200; i++) {
    const [x, y, r] = [random() * w, random() * h, mix(3, 8, random())];
    g.strokeStyle = random() > 0.4 ? '#a87b55' : '#6d6a4a'; g.lineWidth = 1.1; g.beginPath();
    for (let a = 0; a < 9; a++) { const t = (a / 9) * TAU + random(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); }
    g.stroke();
  }
}

/** The mouth of a burrow from above: sand on one side, and the dark way in. light is how warm it shines. */
export function drawHole(g: Ctx, { x, y }: Point, r: number, side: number, light = 0): void {
  g.save();
  g.translate(x, y); g.rotate(side);
  g.fillStyle = '#c67850'; g.beginPath(); g.ellipse(r * 0.62, 0, r * 1.12, r * 1.05, 0, 0, TAU); g.fill();
  g.fillStyle = '#d98c60'; g.beginPath(); g.ellipse(r * 0.82, 0, r * 0.74, r * 0.7, 0, 0, TAU); g.fill();
  if (light > 0) { const glow = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.6); glow.addColorStop(0, `rgb(255 196 130 / ${0.75 * light})`); glow.addColorStop(1, 'rgb(255 170 110 / 0)'); g.fillStyle = glow; g.fillRect(-r * 2.6, -r * 2.6, r * 5.2, r * 5.2); }
  g.fillStyle = light > 0 ? `rgb(${Math.round(mix(30, 255, light * 0.95))} ${Math.round(mix(14, 186, light * 0.95))} ${Math.round(mix(18, 118, light * 0.95))})` : '#1e0e12';
  g.beginPath(); g.ellipse(0, 0, r * 0.62, r * 0.52, 0, 0, TAU); g.fill();
  g.restore();
}

/** Nine mouths in the free part of the picture, in the order in which he goes. */
export function ninePlaces(w: number, h: number, alone = false): Point[] {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  return ([[0.12, 0.2], [0.34, 0.1], [0.3, 0.42], [0.1, 0.68], [0.32, 0.88], [0.54, 0.66], [0.6, 0.26], [0.88, 0.16], [0.86, 0.62]] as const)
    .map(([u, v]) => ({ x: mix(left, right, u * 0.92 + 0.04), y: mix(top, bottom, v * 0.86 + 0.08) }));
}
/** A bend in the way from one place to the next, so that it does not look drawn with a ruler. */
export function between(a: Point, b: Point, t: number, side: number): Point & { angle: number } {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const bow = 0.14 * side;
  const at = (u: number) => ({ x: a.x + dx * u - dy * bow * Math.sin(u * Math.PI), y: a.y + dy * u + dx * bow * Math.sin(u * Math.PI) });
  const [now, next] = [at(t), at(Math.min(1, t + 0.02))];
  const back = at(Math.max(0, t - 0.02));
  return { ...now, angle: Math.atan2(next.y - back.y, next.x - back.x) };
}
/** The prints of his paws, from one place as far as t on the way to the next. */
export function drawPrints(g: Ctx, a: Point, b: Point, t: number, side: number, size: number): void {
  const many = Math.max(2, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / (size * 3.4)));
  g.fillStyle = 'rgb(255 206 164 / .62)';
  for (let i = 1; i < many; i++) {
    const u = i / many;
    if (u > t) return;
    const { x, y, angle } = between(a, b, u, side);
    const s = (i % 2 ? 1 : -1) * size * 0.9;
    g.beginPath(); g.ellipse(x - Math.sin(angle) * s, y + Math.cos(angle) * s, size * 0.72, size * 0.5, angle, 0, TAU); g.fill();
  }
}

/** How far he has come beside us, in lengths of himself: he walks, waits in front of a burrow, and goes in. */
const walked = (p: number): number => 2.2 * clamp(p / 0.25) + 1.2 * rise(0.45, 0.64, p);
/** How much of a walk it is. */
const pace = (p: number): number => (p < 0.35 ? clamp(p * 20) * (1 - rise(0.225, 0.25, p)) : rise(0.45, 0.48, p));

/** Beside him first, then high above, where nine mouths light up as he comes by. */
export function drawNight(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone: boolean }): void {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  const up = rise(0.66, 0.75, p);
  if (up < 1) {
    const horizon = mix(top, bottom, 0.4);
    ctx.drawImage(keep(ctx, { w, h }, 'walk', horizon, (g) => { paintSky(g, w, horizon); const ground = g.createLinearGradient(0, horizon, 0, h); ground.addColorStop(0, '#6b3540'); ground.addColorStop(1, '#3a1b20'); g.fillStyle = ground; g.fillRect(0, horizon, w, h); }), 0, 0, w, h);
    drawStars(ctx, w, horizon, { turn: time * 0.004, seed: 14, many: 130 });
    drawMoon(ctx, mix(left, right, 0.82), mix(top, horizon, 0.34), Math.min(26, w * 0.035));
    // What is further away goes by more slowly. He walks, stops in front of somebody else's burrow, and then goes in.
    const [x, y, long] = [mix(left, right, 0.29), mix(top, bottom, 0.82), Math.min((right - left) * 0.42, (bottom - top) * 0.7)];
    const gone = walked(p) * long;
    const trees = keep(ctx, { w, h }, 'far trees', horizon, (g) => paintTrees(g, w, horizon + 2, Math.min(130, h * 0.15), 71, 0, 0.13));
    const shift = (gone * 0.22) % w;
    ctx.drawImage(trees, -shift, 0, w, h); ctx.drawImage(trees, w - shift, 0, w, h);
    const random = scatter(66);
    const tufts = Array.from({ length: 44 }, (_, i) => { const v = random(); return { v, i, at: random() * (w + 120), y: mix(horizon + 8, h, v) }; });
    const drawTufts = (front: boolean) => { for (const { v, i, at, y: foot } of tufts) if (foot > y === front) drawTuft(ctx, ((((at - gone * mix(0.5, 1.3, v)) % (w + 120)) + w + 120) % (w + 120)) - 60, foot, mix(6, 34, v), '#a9785a', i, Math.sin(time + i) * 0.03); };
    drawTufts(false);
    // Somebody else's burrow comes nearer, and somebody looks out of it. mouth is its near edge.
    const mouth = x + long * (0.8 + 2.2) - gone;
    const hole = () => { ctx.beginPath(); ctx.ellipse(mouth + long * 0.4, y - long * 0.1, long * 0.4, long * 0.52, 0.08, Math.PI, TAU); ctx.lineTo(mouth + long * 0.8, y + 4); ctx.lineTo(mouth, y + 4); ctx.closePath(); };
    const near = mouth < w + long;
    if (near) {
      drawMound(ctx, mouth - long * 0.2, y + 4, long * 2.4, long * 0.95, 1);
      ctx.fillStyle = '#1a0b10'; hole(); ctx.fill();
      const out = rise(0.27, 0.33, p) * (1 - rise(0.46, 0.53, p));
      if (out > 0) {
        ctx.save(); hole(); ctx.clip();
        drawWombat(ctx, { x: mouth + long * mix(1.15, 0.6, out), y, long, face: -1, step: out * 1.5, walk: out < 1 ? 1 : 0, nose: 0.1 + 0.14 * Math.sin(time * 0.8 + 2) });
        const shade = ctx.createLinearGradient(mouth + long * 0.16, 0, mouth + long * 0.66, 0); shade.addColorStop(0, 'rgb(26 11 16 / 0)'); shade.addColorStop(1, '#1a0b10');
        ctx.fillStyle = shade; ctx.fillRect(mouth, y - long, long, long * 1.1);
        ctx.restore();
      }
    }
    ctx.save();
    // What is inside the burrow is in the dark.
    ctx.beginPath(); ctx.rect(0, 0, mouth + long * 0.4, h); ctx.clip();
    drawWombat(ctx, { x, y, long, step: gone / (long * 0.62), walk: pace(p), collar: true, nose: (0.16 + 0.12 * Math.sin(p * 30)) * (p < 0.25 ? 1 : 0.6) });
    if (x + long * 0.5 > mouth) { hole(); ctx.clip(); const shade = ctx.createLinearGradient(mouth + long * 0.02, 0, mouth + long * 0.36, 0); shade.addColorStop(0, 'rgb(26 11 16 / 0)'); shade.addColorStop(1, '#1a0b10'); ctx.fillStyle = shade; ctx.fillRect(mouth, y - long, long, long * 1.1); }
    ctx.restore();
    drawTufts(true);
  }
  if (up <= 0) return;
  ctx.save();
  // It opens round him.
  if (up < 1) { const [x, y] = [mix(left, right, 0.5), mix(top, bottom, 0.6)]; ctx.beginPath(); ctx.arc(x, y, Math.hypot(w, h) * up, 0, TAU); ctx.clip(); }
  ctx.drawImage(keep(ctx, { w, h }, 'sand', 0, (g) => paintSand(g, { w, h })), 0, 0, w, h);
  const places = ninePlaces(w, h, alone);
  const r = Math.min(right - left, bottom - top) * 0.045;
  const gone = clamp((p - 0.76) / 0.21) * 8;
  for (let i = 0; i < 8; i++) if (gone > i) drawPrints(ctx, places[i]!, places[i + 1]!, clamp(gone - i), i % 2 ? 1 : -1, r * 0.2);
  for (const [i, place] of places.entries()) drawHole(ctx, place, r, i * 1.7, rise(i - 0.12, i + 0.02, gone + 0.0001) * (i === 0 ? rise(0.74, 0.77, p) : 1));
  const i = Math.min(7, Math.floor(gone));
  const at = between(places[i]!, places[i + 1]!, clamp(gone - i), i % 2 ? 1 : -1);
  drawAbove(ctx, { ...at, long: r * 2.7, step: gone * 6, walk: gone > 0 && gone < 8 ? 1 : 0, collar: true });
  ctx.restore();
}
