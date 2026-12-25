import { byId, intoSight } from '../dom.ts';
import { clamp, mix, paperOf, rise } from '../draw/canvas.ts';
import { paintSand } from '../draw/above.ts';
import { keep } from '../draw/keep.ts';
import { drawAbove } from '../draw/wombat.ts';
import type { Game, Table } from './games.ts';
import { mountSteer } from './steer.ts';

type Ctx = CanvasRenderingContext2D;
type Spot = { x: number; y: number };
/** A beam that points to where the signal comes from. It is never quite exact. */
export interface Beam extends Spot { angle: number; /** How far it is off. */ off: number }
export const TRAPS = 50;
/** Half of a beam. The trap is always inside it. */
export const HALF = 0.13;
const WALKS = 0.55;

/** Fifty traps in rows that fit the picture. Places are in points. */
export function layTraps(w: number, h: number, random: () => number): Spot[] {
  const across = clamp(Math.round(Math.sqrt((TRAPS * w) / h)), 5, 12);
  const deep = Math.ceil(TRAPS / across);
  const [cw, ch] = [(w - 24) / across, (h - 24) / deep];
  return Array.from({ length: TRAPS }, (_, i) => {
    const row = Math.floor(i / across);
    const inRow = Math.min(across, TRAPS - row * across);
    return { x: 12 + ((i % across) + 0.5 + (across - inRow) / 2 + (random() - 0.5) * 0.34) * cw, y: 12 + (row + 0.5 + (random() - 0.5) * 0.34) * ch };
  });
}
const beamFrom = ({ x, y }: Spot, to: Spot, off: number): Beam => ({ x, y, angle: Math.atan2(to.y - y, to.x - x) + off, off });
export const listen = (from: Spot, to: Spot, random: () => number): Beam => beamFrom(from, to, (random() - 0.5) * HALF * 1.5);
export const turnBetween = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const inBeam = (s: Spot, b: Beam): boolean => turnBetween(Math.atan2(s.y - b.y, s.x - b.x), b.angle) <= HALF;
/** How well two beams cross: 1 is a right angle, 0 is side by side. */
export const crossing = (a: Beam, b: Beam): number => Math.abs(Math.sin(a.angle - b.angle));
/** The trap beside somebody, or -1. */
export function beside(traps: Spot[], at: Spot, reach: number): number {
  let best = { i: -1, far: reach };
  for (const [i, t] of traps.entries()) { const far = Math.hypot(t.x - at.x, t.y - at.y); if (far < best.far) best = { i, far }; }
  return best.i;
}

export function mountTrap({ calm, step }: Table): Game {
  const [pad, says, go, look] = [byId<HTMLCanvasElement>('trap-pad'), byId('trap-say'), byId<HTMLButtonElement>('trap-go'), byId<HTMLButtonElement>('trap-look')];
  const paper = paperOf(pad, step);
  let [w, h] = [0, 0];
  let traps: Spot[] = [];
  let shut = 0;
  let me = { x: 0, y: 0, toX: 0, toY: 0, angle: -Math.PI / 2 };
  let beams: Beam[] = [];
  let empty = new Set<number>();
  let [listens, found, since] = [0, false, 0];
  const reach = () => Math.min(w, h) * 0.11;

  function lay(): void {
    traps = layTraps(w, h, Math.random);
    me = { ...me, x: w * 0.5, y: h - 14, toX: w * 0.5, toY: h - 14 };
    // Not one that is found by chance at the start.
    do shut = Math.floor(Math.random() * TRAPS); while (Math.hypot(traps[shut]!.x - me.x, traps[shut]!.y - me.y) < Math.min(w, h) * 0.42);
    beams = []; empty = new Set(); [listens, found, since] = [0, false, 0];
  }
  /** The same traps in a picture of another size, such as when a phone is turned. */
  function resize(toW: number, toH: number): void {
    const [by, down] = [toW / w, toH / h];
    for (const o of [...traps, me, ...beams]) { o.x *= by; o.y *= down; }
    [me.toX, me.toY] = [me.toX * by, me.toY * down];
    beams = beams.map((b) => beamFrom(b, traps[shut]!, b.off));
    [w, h] = [toW, toH];
  }
  function again(): void {
    lay();
    says.textContent = 'Another trap has shut. Walk to a good place to listen.';
    go.textContent = 'Listen here';
    look.hidden = false;
    pad.classList.add('on');
    intoSight(pad, calm);
  }
  go.addEventListener('click', () => {
    if (found) { again(); return; }
    listens++;
    pad.classList.add('on');
    intoSight(pad, calm);
    [me.toX, me.toY] = [me.x, me.y];
    const now = listen(me, traps[shut]!, Math.random);
    const before = beams.at(-1);
    beams = [...beams, now].slice(-3);
    if (!before) says.textContent = 'The signal comes from somewhere along this beam. Now listen from another side.';
    else if (crossing(before, now) < 0.42) says.textContent = 'These beams are almost side by side. Walk further round, and listen again.';
    else says.textContent = 'The beams cross. Walk there, and look in the traps.';
  });
  look.addEventListener('click', () => {
    const near = beside(traps, me, reach());
    if (near < 0) { says.textContent = 'Walk up to a trap first.'; return; }
    if (near !== shut) { empty.add(near); says.textContent = 'This one is still open, and empty.'; return; }
    [found, since] = [true, 0];
    // One step back, to see him well.
    const at = traps[near]!;
    [me.toX, me.toY] = [at.x + (at.x < w / 2 ? 1 : -1) * Math.min(90, w * 0.2), at.y];
    says.textContent = `There he is! You listened ${listens === 1 ? 'only once' : `${listens} times`}.`;
    if (listens === 0) says.textContent = 'There he is! That was a lucky guess.';
    go.textContent = 'Find another one';
    look.hidden = true;
    go.focus({ preventScroll: true });
    pad.classList.remove('on');
    steer.drop();
  });
  const steer = mountSteer(pad, {
    playing: () => !found, begin: again,
    aim: (x, y) => { [me.toX, me.toY] = [clamp(x * w, 8, w - 8), clamp(y * h, 8, h - 8)]; },
    tap: (dx, dy) => { [me.toX, me.toY] = [clamp(me.x + dx * 26, 8, w - 8), clamp(me.y + dy * 26, 8, h - 8)]; },
  });
  // Until somebody has walked or listened, a finger that slides over the picture scrolls the page.
  pad.addEventListener('click', () => { if (!found) pad.classList.add('on'); });
  pad.addEventListener('keydown', (e) => { if (found) return; if (e.key === 'Enter') { e.preventDefault(); go.click(); } if (e.key === ' ') { e.preventDefault(); look.click(); } });

  function drawTrapAbove(g: Ctx, { x, y }: Spot, i: number, size: number): void {
    const lit = found && i === shut;
    g.save(); g.translate(x, y); g.rotate(((i * 37) % 60) / 60 - 0.5);
    g.fillStyle = 'rgb(18 8 14 / .45)'; g.fillRect(-size * 0.62, -size * 0.28 + 3, size * 1.24, size * 0.56);
    g.fillStyle = lit ? '#ffcf9f' : empty.has(i) ? '#6b5a62' : '#a5949c';
    g.fillRect(-size * 0.62, -size * 0.28, size * 1.24, size * 0.56);
    g.fillStyle = lit ? '#7a4030' : '#4a3a42';
    g.fillRect(-size * 0.52, -size * 0.19, size * 1.04, size * 0.38);
    g.strokeStyle = lit ? '#ffcf9f' : empty.has(i) ? '#6b5a62' : '#a5949c'; g.lineWidth = 1; g.beginPath();
    for (let k = 1; k < 5; k++) { const wx = -size * 0.52 + (size * 1.04 * k) / 5; g.moveTo(wx, -size * 0.2); g.lineTo(wx, size * 0.2); }
    g.stroke();
    g.restore();
    if (!empty.has(i)) return;
    g.strokeStyle = '#e8d6cf'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke();
  }

  return {
    draw(time, dt) {
      const paperNow = paper();
      const g = paperNow.ctx;
      if (paperNow.w !== w || paperNow.h !== h) { if (w > 0 && paperNow.w > 0) resize(paperNow.w, paperNow.h); else { [w, h] = [paperNow.w, paperNow.h]; lay(); } }
      const keys = steer.keys();
      if (keys && !found) [me.toX, me.toY] = [clamp(me.x + keys[0] * 30, 8, w - 8), clamp(me.y + keys[1] * 30, 8, h - 8)];
      const [dx, dy] = [me.toX - me.x, me.toY - me.y];
      const far = Math.hypot(dx, dy);
      const moving = far > 0.5 && dt > 0;
      if (moving) { const go = Math.min(far, dt * WALKS * Math.max(w, h)); me.x += (dx / far) * go; me.y += (dy / far) * go; me.angle = Math.atan2(dy, dx); }
      if (found) since += dt;
      const near = beside(traps, me, reach());
      Object.assign(pad.dataset, { x: (me.x / w).toFixed(3), y: (me.y / h).toFixed(3), near: String(near), shut: String(shut), found: String(found), traps: traps.map((t) => `${(t.x / w).toFixed(3)},${(t.y / h).toFixed(3)}`).join(' ') });

      g.drawImage(keep(g, { w, h }, 'traps above', 0, (f) => { paintSand(f, { w, h }, 12); f.fillStyle = 'rgb(18 10 34 / .62)'; f.fillRect(0, 0, w, h); }), 0, 0, w, h);
      const all = Math.hypot(w, h);
      for (const b of beams) {
        const light = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, all);
        light.addColorStop(0, 'rgb(255 190 130 / .5)'); light.addColorStop(1, 'rgb(255 178 122 / .24)');
        g.fillStyle = light;
        g.beginPath(); g.moveTo(b.x, b.y); g.arc(b.x, b.y, all, b.angle - HALF, b.angle + HALF); g.closePath(); g.fill();
        g.fillStyle = '#ffb27a'; g.beginPath(); g.arc(b.x, b.y, 4, 0, 7); g.fill();
      }
      const size = Math.min(26, Math.sqrt((w * h) / TRAPS) * 0.42);
      for (const [i, t] of traps.entries()) drawTrapAbove(g, t, i, size);
      if (near >= 0 && !found) { const t = traps[near]!; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(t.x, t.y, size * 0.95, 0, 7); g.stroke(); }
      if (found) {
        const t = traps[shut]!;
        const come = calm ? 1 : rise(0, 0.7, since);
        const glow = g.createRadialGradient(t.x, t.y, 0, t.x, t.y, size * 5); glow.addColorStop(0, `rgb(255 214 160 / ${0.7 * come})`); glow.addColorStop(1, 'rgb(255 200 140 / 0)');
        g.fillStyle = glow; g.fillRect(t.x - size * 5, t.y - size * 5, size * 10, size * 10);
        drawAbove(g, { x: t.x, y: t.y, long: size * mix(1, 2.7, come), angle: -0.3 });
      }
      // The one who looks for him: a hat, seen from above, and a torch.
      const torch = g.createRadialGradient(me.x, me.y, 0, me.x, me.y, size * 5); torch.addColorStop(0, 'rgb(255 244 220 / .5)'); torch.addColorStop(1, 'rgb(255 244 220 / 0)');
      g.fillStyle = torch; g.beginPath(); g.moveTo(me.x, me.y); g.arc(me.x, me.y, size * 5, me.angle - 0.5, me.angle + 0.5); g.closePath(); g.fill();
      g.fillStyle = '#e9d9bf'; g.beginPath(); g.arc(me.x, me.y, size * 0.52, 0, 7); g.fill();
      g.fillStyle = '#b99a6c'; g.beginPath(); g.arc(me.x, me.y, size * 0.29, 0, 7); g.fill();
      g.strokeStyle = '#2b1206'; g.lineWidth = 1.5; g.beginPath(); g.arc(me.x, me.y, size * 0.52, 0, 7); g.stroke();
      return moving || keys !== null || (found && since < 1) || (!calm && time < 1);
    },
  };
}
