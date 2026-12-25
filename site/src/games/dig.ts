import { byId, intoSight } from '../dom.ts';
import { clamp, mix, paperOf, rise, roundBox, scatter } from '../draw/canvas.ts';
import { keep } from '../draw/keep.ts';
import { drawStars, paintSky, paintTrees } from '../draw/night.ts';
import { drawMound, paintEarth } from '../draw/under.ts';
import { drawSleeper, drawWombat } from '../draw/wombat.ts';
import type { Game, Table } from './games.ts';
import { mountSteer } from './steer.ts';

type Ctx = CanvasRenderingContext2D;
/* Everything is in metres. The ground is at 0, and down is more. */
export interface Hole { x: number; y: number; /** The one before it on the way out. */ back: number }
export interface Stone { x: number; y: number; r: number }
export interface Dig {
  wide: number; x: number; y: number; toX: number; toY: number; angle: number;
  holes: Hole[]; stones: Stone[];
  /** Loose sand behind the wombat, in metres of tunnel, and how often it has been pushed out. */
  sand: number; pushed: number;
  state: 'ready' | 'digging' | 'pushing' | 'asleep';
  /** On the way out and back: the places, and how far along them. */
  way: { x: number; y: number }[]; gone: number;
}
/** The picture shows this much sky and this much earth. */
export const SKY = 1.1;
export const EARTH = 4.1;
/** Half of a tunnel. It is just under half a metre wide. */
export const HALF = 0.24;
/** Deep enough to sleep. */
export const DEEP = 3;
/** After so many metres the loose sand is in the way. */
export const LOAD = 1.1;
const STEP = 0.1;
const [WALKS, DIGS] = [2.6, 0.85];
const MOUTH = 0.28;

export function newDig(wide: number, random: () => number): Dig {
  const x = wide * MOUTH;
  const stones: Stone[] = [];
  for (let i = 0; i < 400 && stones.length < Math.min(7, Math.round(wide * 1.05)); i++) {
    const s = { x: mix(0.3, wide - 0.3, random()), y: mix(0.95, 3.1, random()), r: mix(0.2, 0.34, random()) };
    // The way in is free, and between any two of them there is room for a wombat.
    if (Math.hypot(s.x - x, s.y) > 0.95 + s.r && stones.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > o.r + s.r + HALF * 2 + 0.32)) stones.push(s);
  }
  return { wide, x, y: 0, toX: x, toY: 0, angle: 0.6, holes: [{ x, y: 0, back: -1 }], stones, sand: 0, pushed: 0, state: 'ready', way: [], gone: 0 };
}
const nearest = ({ holes }: Dig, x: number, y: number): { i: number; far: number } => {
  let best = { i: 0, far: Infinity };
  for (const [i, o] of holes.entries()) { const far = Math.hypot(o.x - x, o.y - y); if (far < best.far) best = { i, far }; }
  return best;
};
/** The way out from where the wombat is. */
export function wayOut(d: Dig): { x: number; y: number }[] {
  const way = [{ x: d.x, y: d.y }];
  for (let i = nearest(d, d.x, d.y).i; i >= 0; i = d.holes[i]!.back) way.push(d.holes[i]!);
  return way;
}
const longOf = (way: { x: number; y: number }[]): number => way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y), 0);

/** One step towards where it is meant to go. Says what happened. */
export function stepDig(d: Dig, dt: number): 'full' | 'out' | 'back' | 'deep' | null {
  if (d.state === 'pushing') {
    const long = longOf(d.way);
    const was = d.gone;
    d.gone += dt * Math.max(2.4, long * 0.95);
    const out = d.gone <= long;
    let left = clamp(out ? d.gone : long * 2 - d.gone, 0, long);
    for (const [i, p] of d.way.slice(1).entries()) {
      const from = d.way[i]!;
      const far = Math.hypot(p.x - from.x, p.y - from.y);
      if (left <= far || i === d.way.length - 2) { const u = far ? Math.min(1, left / far) : 1; d.x = mix(from.x, p.x, u); d.y = mix(from.y, p.y, u); if (far > 0.01) d.angle = Math.atan2(from.y - p.y, from.x - p.x); break; }
      left -= far;
    }
    if (d.gone >= long * 2) { d.state = 'digging'; [d.x, d.y] = [d.way[0]!.x, d.way[0]!.y]; [d.toX, d.toY] = [d.x, d.y]; return 'back'; }
    if (was < long && d.gone >= long) { d.sand = 0; d.pushed++; return 'out'; }
    return null;
  }
  if (d.state !== 'digging') return null;
  let [dx, dy] = [d.toX - d.x, d.toY - d.y];
  const far = Math.hypot(dx, dy);
  if (far < 0.02) return null;
  [dx, dy] = [dx / far, dy / far];
  // It feels its way round a stone.
  for (const s of d.stones) {
    const [sx, sy] = [d.x - s.x, d.y - s.y];
    const off = Math.hypot(sx, sy);
    if (off > s.r + HALF * 0.72 || sx * dx + sy * dy > 0) continue;
    const side = Math.sign(sx * -dy + sy * dx) || 1;
    [dx, dy] = [(-sy / off) * side, (sx / off) * side];
    // Along the edge, on the side that leads to where it wants to go.
    if (dx * (d.toX - d.x) + dy * (d.toY - d.y) < 0) [dx, dy] = [-dx, -dy];
  }
  const loose = nearest(d, d.x + dx * 0.12, d.y + dy * 0.12).far < 0.11;
  const above = d.y <= 0.001 && dy <= 0;
  const digs = !loose && !above;
  if (digs && d.sand >= LOAD) return 'full';
  const step = Math.min(far, dt * (digs ? DIGS : WALKS));
  d.x = clamp(d.x + dx * step, HALF, d.wide - HALF);
  d.y = clamp(d.y + dy * step, 0, EARTH - HALF * 1.4);
  const turn = Math.atan2(dy, dx) - d.angle;
  d.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9);
  if (!digs) return null;
  d.sand += step;
  const close = nearest(d, d.x, d.y);
  if (close.far >= STEP) d.holes.push({ x: d.x, y: d.y, back: close.i });
  if (d.y >= DEEP) { d.state = 'asleep'; return 'deep'; }
  return null;
}
/** The same dig in a picture of another shape, such as when a phone is turned. */
export function stretch(d: Dig, wide: number): void {
  const by = wide / d.wide;
  for (const o of [...d.holes, ...d.stones, ...d.way.slice(0, 1)]) o.x *= by;
  d.x *= by; d.toX *= by; d.wide = wide;
}
export function pushOut(d: Dig): void { d.way = wayOut(d); d.gone = 0; d.state = 'pushing'; }
/** What a thermometer would say: 0 at the top, and 12 where it is deep enough. The numbers between are made up. */
export const warmth = (depth: number): number => Math.round(12 * rise(-0.5, DEEP, depth) ** 1.1);

export function mountDig({ calm, step }: Table): Game {
  const [pad, says, go] = [byId<HTMLCanvasElement>('dig-pad'), byId('dig-say'), byId<HTMLButtonElement>('dig-go')];
  const paper = paperOf(pad, step);
  let d = newDig(7, scatter(5));
  let [shape, told, asleep] = ['', '', 0];
  const say = (text: string) => { if (told !== text) says.textContent = told = text; };

  function begin(): void {
    d = { ...newDig(d.wide, Math.random), state: 'digging' };
    asleep = 0;
    say('Dig down, and go round the stones.');
    go.textContent = 'Push the sand out';
    pad.classList.add('on');
    pad.focus({ preventScroll: true });
    intoSight(pad, calm);
  }
  function happened(what: ReturnType<typeof stepDig>): void {
    if (what === 'full') say('The loose sand is in the way. Push it out!');
    if (what === 'out') say('Out it goes, and he walks backwards.');
    if (what === 'back') say('Now you can dig on.');
    if (what !== 'deep') return;
    say(`${DEEP} metres down. It stays warm here all night. Sleep well!`);
    go.textContent = 'Dig another one';
    pad.classList.remove('on');
    steer.drop();
  }
  go.addEventListener('click', () => {
    if (d.state === 'ready' || d.state === 'asleep') { begin(); return; }
    if (d.state === 'pushing') return;
    if (d.sand < 0.25) { say('There is no loose sand yet. Dig first.'); return; }
    pushOut(d);
    if (!calm) return;
    // All at once, and nothing has to move.
    for (const busy = () => d.state === 'pushing'; busy();) happened(stepDig(d, 0.5));
  });
  const steer = mountSteer(pad, {
    playing: () => d.state === 'digging' || d.state === 'pushing', begin,
    aim: (x, y) => { d.toX = clamp(x * d.wide, HALF, d.wide - HALF); d.toY = clamp(y * (SKY + EARTH) - SKY, 0, EARTH); },
    tap: (dx, dy) => { d.toX = d.x + dx * 0.2; d.toY = d.y + dy * 0.2; },
  });
  pad.addEventListener('keydown', (e) => { if (e.key === 'Enter' && d.sand > 0) { e.preventDefault(); go.click(); } });

  const drawStone = (g: Ctx, { x, y, r }: Stone, k: number) => {
    const random = scatter(Math.round(x * 100 + y * 7));
    g.beginPath();
    for (let i = 0; i <= 9; i++) { const a = (i % 9) / 9 * Math.PI * 2; const far = r * k * (i % 9 === 0 ? 1 : mix(0.84, 1.08, random())); g.lineTo(x * k + Math.cos(a) * far, (y + SKY) * k + Math.sin(a) * far * 0.86); }
    g.closePath();
    const light = g.createLinearGradient(0, (y + SKY - r) * k, 0, (y + SKY + r) * k);
    light.addColorStop(0, '#b9a7ab'); light.addColorStop(1, '#6a5a62');
    g.fillStyle = light; g.fill();
    g.strokeStyle = 'rgb(40 14 18 / .5)'; g.lineWidth = 2; g.stroke();
  };

  return {
    draw(time, dt) {
      const { ctx: g, w, h } = paper();
      const k = h / (SKY + EARTH);
      if (shape !== `${w} ${h}`) {
        shape = `${w} ${h}`;
        const wide = w / k;
        if (d.state === 'ready') d = newDig(wide, scatter(5)); else stretch(d, wide);
      }
      const was = { x: d.x, y: d.y };
      const keys = steer.keys();
      if (keys && d.state === 'digging') [d.toX, d.toY] = [d.x + keys[0] * 0.3, d.y + keys[1] * 0.3];
      if (dt > 0) happened(stepDig(d, dt));
      const moved = Math.hypot(d.x - was.x, d.y - was.y);
      if (d.state === 'asleep') asleep = calm ? 1 : Math.min(1, asleep + dt * 0.9);
      Object.assign(pad.dataset, { state: d.state, x: (d.x / d.wide).toFixed(3), y: ((d.y + SKY) / (SKY + EARTH)).toFixed(3), depth: d.y.toFixed(2), sand: d.sand.toFixed(2), pushed: String(d.pushed), stones: d.stones.map((s) => [s.x, s.y, s.r].map((v) => v.toFixed(2)).join(',')).join(' '), wide: d.wide.toFixed(3) });

      const ground = SKY * k;
      g.drawImage(keep(g, { w, h }, 'cut', 0, (f) => { paintSky(f, w, ground); paintTrees(f, w, ground, ground * 0.62, 83, 0, 0.12); paintEarth(f, w, h, ground, 17); }), 0, 0, w, h);
      drawStars(g, w, ground, { turn: calm ? 0 : time * 0.004, seed: 44 });
      // Every hole, with a rim of fresh sand. The mouth is as wide as the wombat.
      g.save(); g.beginPath(); g.rect(0, ground - 1, w, h); g.clip();
      const at = (o: { x: number; y: number }) => [o.x * k, (o.y + SKY) * k] as const;
      for (const [colour, grow] of [['#c06c45', 5], ['#26111a', 0]] as const) {
        g.fillStyle = g.strokeStyle = colour; g.lineWidth = HALF * 2 * k + grow; g.lineCap = 'round';
        g.beginPath();
        for (const o of d.holes) { const back = d.holes[o.back]; g.moveTo(...at(o)); if (back) g.lineTo(...at(back)); else g.lineTo(at(o)[0], at(o)[1] + 0.01); }
        if (d.state === 'digging') { g.moveTo(...at(d.holes[nearest(d, d.x, d.y).i]!)); if (d.y > 0.02) g.lineTo(...at(d)); }
        g.stroke();
      }
      g.restore();
      const mouth = d.wide * MOUTH;
      drawMound(g, (mouth - HALF * 0.9) * k, ground, k * 1.25, k * Math.min(0.82, d.pushed * 0.22), -1);
      for (const s of d.stones) drawStone(g, s, k);
      const [x, y] = at(d);
      // The loose sand lies behind it.
      const loose = d.state === 'pushing' && d.gone > longOf(d.way) ? 0 : clamp(d.sand / LOAD);
      const [bx, by] = [Math.cos(d.angle), Math.sin(d.angle)];
      if (loose > 0.05 && d.state !== 'asleep') { g.fillStyle = '#d98a5c'; for (let i = 0; i < 9; i++) { const a = i * 2.4; g.beginPath(); g.ellipse(x - bx * k * 0.5 + Math.cos(a) * k * 0.13 * loose, y - by * k * 0.5 + Math.sin(a) * k * 0.12 * loose + k * 0.05, k * 0.11 * loose, k * 0.09 * loose, 0, 0, 7); g.fill(); } }
      if (d.state === 'asleep') {
        const room = g.createRadialGradient(x, y, 0, x, y, k * 0.95);
        room.addColorStop(0, `rgb(255 186 120 / ${0.55 * asleep})`); room.addColorStop(1, 'rgb(255 160 100 / 0)');
        g.fillStyle = '#26111a'; g.beginPath(); g.ellipse(x, y, k * mix(HALF, 0.62, asleep), k * mix(HALF, 0.38, asleep), 0, 0, 7); g.fill();
        g.fillStyle = room; g.beginPath(); g.ellipse(x, y, k * 0.62, k * 0.38, 0, 0, 7); g.fill();
        drawSleeper(g, { x, y: y + k * 0.27, long: k * 0.9, breath: calm ? 0 : Math.sin(time * 1.4) });
      } else {
        const face = bx < 0 ? -1 : 1;
        const tilt = face > 0 ? d.angle : Math.atan2(-by, -bx);
        // On the grass it stands level, and in a tunnel it leans the way the tunnel goes.
        const inside = rise(0, 0.4, d.y);
        const lean = tilt * inside;
        drawWombat(g, { x: x - Math.sin(lean) * k * 0.21, y: y + k * mix(0.02, 0.21, inside) * Math.cos(lean), long: k * 0.86, face, tilt: lean, step: (d.x + d.y) * 1.7 + d.gone, walk: moved > 0.002 ? 1 : 0, nose: 0.15 });
      }
      // How deep, and how warm.
      const size = clamp(w * 0.034, 15, 20);
      g.font = `600 ${size}px "Source Sans 3", "Segoe UI", sans-serif`;
      g.textBaseline = 'middle'; g.textAlign = 'right';
      const text = `${d.y.toFixed(1)} m deep   ${warmth(d.y)} °C`;
      const wide = g.measureText(text).width + size * 1.4;
      g.fillStyle = 'rgb(20 10 16 / .78)'; g.beginPath(); roundBox(g, w - wide - 10, 10, wide, size * 1.8, size * 0.9); g.fill();
      g.fillStyle = '#faf0e6'; g.fillText(text, w - 10 - size * 0.7, 10 + size * 0.95);
      // It is time to sleep at this line.
      g.strokeStyle = 'rgb(255 178 122 / .55)'; g.lineWidth = 2; g.setLineDash([7, 9]); g.beginPath(); g.moveTo(0, (DEEP + SKY) * k); g.lineTo(w, (DEEP + SKY) * k); g.stroke(); g.setLineDash([]);
      return !calm || moved > 0.0005 || keys !== null;
    },
  };
}
