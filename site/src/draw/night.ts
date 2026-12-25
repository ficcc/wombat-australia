import { mix, rise, scatter } from './canvas.ts';

type Ctx = CanvasRenderingContext2D;
type Rgb = readonly [number, number, number];
const TAU = Math.PI * 2;

/** The sky from the top down, and the land from the horizon to the front, at one time of day. */
interface Hour { sky: readonly [Rgb, Rgb, Rgb]; land: readonly [Rgb, Rgb]; tree: Rgb; grass: Rgb }
const DARK: Hour = { sky: [[16, 12, 34], [38, 27, 66], [92, 52, 88]], land: [[92, 46, 48], [58, 27, 30]], tree: [27, 17, 32], grass: [150, 108, 84] };
const DAWN: Hour = { sky: [[66, 72, 130], [196, 126, 136], [255, 202, 140]], land: [[196, 104, 68], [140, 66, 42]], tree: [84, 54, 60], grass: [226, 178, 104] };
const blend = (a: Rgb, b: Rgb, t: number): string => `rgb(${a.map((v, i) => Math.round(mix(v, b[i]!, t))).join(' ')})`;
/** day runs from 0, the middle of the night, to 1, when the sun is there. */
export const hourOf = (day: number) => ({
  sky: [0, 1, 2].map((i) => blend(DARK.sky[i as 0]!, DAWN.sky[i as 0]!, day)),
  land: [0, 1].map((i) => blend(DARK.land[i as 0]!, DAWN.land[i as 0]!, day)),
  tree: blend(DARK.tree, DAWN.tree, day),
  grass: blend(DARK.grass, DAWN.grass, day),
});

export function paintSky(g: Ctx, w: number, horizon: number, day = 0): void {
  const { sky } = hourOf(day);
  const air = g.createLinearGradient(0, 0, 0, horizon);
  air.addColorStop(0, sky[0]!); air.addColorStop(0.55, sky[1]!); air.addColorStop(1, sky[2]!);
  g.fillStyle = air;
  g.fillRect(0, 0, w, horizon + 1);
}

/** Stars, which go as the day comes. turn moves them all round a point above the picture, as they do in one night. */
export function drawStars(g: Ctx, w: number, h: number, { day = 0, turn = 0, seed = 5, many = 90 } = {}): void {
  const there = 1 - rise(0.1, 0.6, day);
  if (there <= 0) return;
  const random = scatter(seed);
  const reach = Math.hypot(w / 2, h * 1.6);
  for (let i = 0; i < many; i++) {
    const [a, d, size, light] = [random() * TAU + turn, Math.sqrt(random()) * reach, mix(0.5, 1.5, random() ** 3), mix(0.3, 1, random())];
    const [x, y] = [w / 2 + Math.cos(a) * d, -h * 0.4 + Math.sin(a) * d];
    if (x < 0 || x > w || y < 0 || y > h) continue;
    g.fillStyle = `rgb(255 240 220 / ${(light * there * rise(h, h * 0.55, y)).toFixed(2)})`;
    g.beginPath(); g.arc(x, y, size, 0, TAU); g.fill();
  }
}

export function drawMoon(g: Ctx, x: number, y: number, r: number, light = 1): void {
  if (light <= 0) return;
  const glow = g.createRadialGradient(x, y, r * 0.8, x, y, r * 4.5);
  glow.addColorStop(0, `rgb(255 232 200 / ${0.32 * light})`); glow.addColorStop(1, 'rgb(255 232 200 / 0)');
  g.fillStyle = glow; g.fillRect(x - r * 4.5, y - r * 4.5, r * 9, r * 9);
  g.globalAlpha = light;
  g.fillStyle = '#fdeed6'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = 'rgb(214 190 170 / .55)';
  for (const [mx, my, mr] of [[-0.3, -0.2, 0.24], [0.26, 0.12, 0.3], [-0.12, 0.46, 0.17], [0.3, -0.44, 0.13]] as const) { g.beginPath(); g.arc(x + mx * r, y + my * r, mr * r, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
}

/** A gum tree: a pale trunk that forks, and loose heads of leaves. Its foot is at y. */
export function drawGum(g: Ctx, x: number, y: number, tall: number, seed: number, day = 0): void {
  const { tree } = hourOf(day);
  const random = scatter(seed);
  g.strokeStyle = tree; g.lineCap = 'round';
  const lean = (random() - 0.5) * tall * 0.2;
  const limb = (x0: number, y0: number, x1: number, y1: number, wide: number) => { g.lineWidth = Math.max(1, wide); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mix(x0, x1, 0.2), mix(y0, y1, 0.6), x1, y1); g.stroke(); };
  const fork = [x + lean, y - tall * 0.42] as const;
  limb(x, y, ...fork, tall * 0.05);
  // Loose heads of leaves at different heights, with sky between them. Not one flat roof.
  const heads = Array.from({ length: 5 }, (_, i) => [x + lean + (i - 2) * tall * 0.1 + (random() - 0.5) * tall * 0.1, y - tall * (0.92 - Math.abs(i - 2) * 0.13 + (random() - 0.5) * 0.12), tall * mix(0.075, 0.115, random())] as const);
  for (const [hx, hy] of heads) limb(...fork, hx, hy, tall * 0.022);
  g.fillStyle = tree;
  // Many small leaves that hang down.
  for (const [hx, hy, size] of heads) for (let i = 0; i < 16; i++) {
    const [way, out] = [random() * TAU, size * Math.sqrt(random())];
    g.beginPath(); g.ellipse(hx + Math.cos(way) * out, hy + Math.sin(way) * out * 0.8, tall * mix(0.014, 0.026, random()), tall * mix(0.03, 0.055, random()), (random() - 0.5) * 1.3, 0, TAU); g.fill();
  }
}

/** A row of far trees along the horizon. */
export function paintTrees(g: Ctx, w: number, y: number, tall: number, seed: number, day = 0, apart = 0.05): void {
  const random = scatter(seed);
  for (let x = -w * 0.02; x < w * 1.02; x += w * apart * mix(0.4, 1.8, random())) drawGum(g, x, y + 1, tall * mix(0.45, 1, random()), Math.floor(random() * 900), day);
}

/** Tufts of dry grass. */
export function drawTuft(g: Ctx, x: number, y: number, tall: number, colour: string, seed: number, sway = 0): void {
  const random = scatter(seed);
  g.strokeStyle = colour; g.lineCap = 'round'; g.lineWidth = Math.max(0.8, tall * 0.07);
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const lean = (i - 2.5) * 0.2 + (random() - 0.5) * 0.2;
    const high = tall * mix(0.6, 1.1, random());
    g.moveTo(x + (i - 2.5) * tall * 0.05, y);
    g.quadraticCurveTo(x + lean * high * 0.3, y - high * 0.6, x + (lean + sway) * high, y - high);
  }
  g.stroke();
}
