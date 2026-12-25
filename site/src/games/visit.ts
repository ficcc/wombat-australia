import { byId, el, intoSight } from '../dom.ts';
import { clamp, mix, paperOf, roundBox } from '../draw/canvas.ts';
import { between, drawHole, drawPrints, paintSand, type Point } from '../draw/above.ts';
import { keep } from '../draw/keep.ts';
import { drawAbove } from '../draw/wombat.ts';
import type { Game, Table } from './games.ts';

/* Places are shares of the picture. How far he walks is measured with the picture's own shape. */
export const NINE = 9;
/** A good way is a little longer than the best one. */
const SPARE = 1.2;
/** Pictures crossed in a second. */
const WALKS = 0.62;

export const farOf = (a: Point, b: Point, shape: number): number => Math.hypot((a.x - b.x) * shape, a.y - b.y);
/** Nine burrows that are not too close together, and the place from which he starts. */
export function layBurrows(random: () => number, shape: number): { start: Point; burrows: Point[] } {
  const start = { x: 0.5, y: 0.93 };
  for (let apart = 0.34; ; apart *= 0.96) {
    const burrows: Point[] = [];
    for (let i = 0; i < 260 && burrows.length < NINE; i++) {
      const spot = { x: mix(0.09, 0.91, random()), y: mix(0.2, 0.84, random()) };
      if ([start, ...burrows].every((o) => farOf(o, spot, shape) > apart)) burrows.push(spot);
    }
    if (burrows.length === NINE) return { start, burrows };
  }
}
/** The shortest way past all of them. */
export function shortest(start: Point, places: Point[], shape: number): number {
  const all = (1 << places.length) - 1;
  const best = Array.from({ length: all + 1 }, () => new Array<number>(places.length).fill(Infinity));
  for (const [i, p] of places.entries()) best[1 << i]![i] = farOf(start, p, shape);
  for (let been = 1; been <= all; been++) for (let i = 0; i < places.length; i++) {
    const so = best[been]![i]!;
    if (so === Infinity) continue;
    for (let j = 0; j < places.length; j++) if (!(been & (1 << j))) { const next = been | (1 << j); best[next]![j] = Math.min(best[next]![j]!, so + farOf(places[i]!, places[j]!, shape)); }
  }
  return Math.min(...best[all]!);
}

export function mountVisit({ calm, step }: Table): Game {
  const [pad, picks, go, says] = [byId<HTMLCanvasElement>('visit-pad'), byId('visit-picks'), byId<HTMLButtonElement>('visit-go'), byId('visit-say')];
  const paper = paperOf(pad, step);
  let shape = 0;
  let places = { start: { x: 0.5, y: 0.93 }, burrows: [] as Point[] };
  let night = 1;
  /** Where he has been and where he is going, in order. The first `done` of them he has reached. */
  let plan: number[] = [];
  let [done, along, walked] = [0, 0, 0];
  let over: 'won' | 'late' | null = null;
  let day = 0;
  const at = (i: number): Point => (i < 0 ? places.start : places.burrows[plan[i]!]!);

  const buttons = Array.from({ length: NINE }, (_, i) => {
    const b = el('button', { type: 'button', 'aria-label': `Burrow ${i + 1}` });
    b.addEventListener('click', () => {
      if (over || plan.includes(i)) return;
      plan.push(i);
      name();
    });
    return b;
  });
  picks.replaceChildren(...buttons);

  /** Says for each burrow how far it is from where he will be next. */
  function name(): void {
    const from = at(plan.length - 1);
    for (const [i, b] of buttons.entries()) {
      const been = plan.includes(i);
      const to = places.burrows[i]!;
      const [dx, dy] = [(to.x - from.x) * shape, to.y - from.y];
      const way = [Math.abs(dy) > 0.12 ? (dy < 0 ? 'up' : 'down') : '', Math.abs(dx) > 0.12 ? (dx < 0 ? 'left' : 'right') : ''].filter(Boolean).join(' and ');
      b.setAttribute('aria-label', been ? `Burrow ${i + 1}, visited` : `Burrow ${i + 1}, ${Math.round(farOf(from, to, shape) * 100)} steps ${way}`);
      if (been || over) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    }
  }
  function begin(fresh: boolean): void {
    if (fresh) { places = layBurrows(Math.random, shape); night = shortest(places.start, places.burrows, shape) * SPARE; }
    plan = []; [done, along, walked, over] = [0, 0, 0, null];
    says.textContent = 'Where will he go first?';
    go.hidden = true;
    name();
  }
  go.addEventListener('click', () => { begin(over === 'won'); buttons[0]!.focus({ preventScroll: true }); intoSight(pad.parentElement!, calm); });

  function finish(how: 'won' | 'late'): void {
    over = how;
    says.textContent = how === 'won' ? 'All nine, and it is still night!' : `The sun is up, and he has been to ${done} of the nine. Which way is shorter?`;
    go.textContent = how === 'won' ? 'Play another night' : 'Try another way';
    go.hidden = false;
    name();
    if (picks.contains(document.activeElement)) go.focus({ preventScroll: true });
  }
  /** He walks on. Says whether he is on his way. */
  function walk(dt: number): boolean {
    if (over || done >= plan.length) return false;
    const [a, b] = [at(done - 1), at(done)];
    const long = farOf(a, b, shape);
    const go = Math.min(long * (1 - along), dt * WALKS * Math.max(1, shape * 0.8));
    along += go / long; walked += go;
    if (walked >= night) { finish('late'); return true; }
    if (along < 1 - 1e-6) return true;
    [along, done] = [0, done + 1];
    if (done === NINE) finish('won'); else says.textContent = `${done} of nine. ${done === 1 ? 'Where next?' : done === 8 ? 'One more!' : 'And then?'}`;
    return true;
  }

  return {
    draw(time, dt) {
      const { ctx: g, w, h } = paper();
      if (Math.abs(shape - w / h) > 0.01) {
        const was = shape;
        shape = w / h;
        if (!was) begin(true);
        else {
          // The same night in a picture of another shape, such as when a phone is turned.
          night = shortest(places.start, places.burrows, shape) * SPARE;
          walked = plan.slice(0, done + 1).reduce((sum, _, i) => sum + farOf(at(i - 1), at(i), shape) * (i < done ? 1 : along), 0);
          name();
        }
      }
      let walks = false;
      // With less motion he is there at once.
      if (dt > 0) { if (calm) while (walk(0.2)) walks = true; else walks = walk(dt); }
      const late = over === 'late' ? 1 : clamp(walked / night) * 0.8;
      day += calm ? late - day : (late - day) * Math.min(1, dt * 3);
      const px = (p: Point) => ({ x: p.x * w, y: p.y * h });
      const r = Math.min(w, h * 1.2) * 0.047;
      Object.assign(pad.dataset, { done: String(done), over: over ?? '', night: (walked / night).toFixed(3), places: [places.start, ...places.burrows].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ') });

      g.drawImage(keep(g, { w, h }, 'refuge', 0, (f) => paintSand(f, { w, h }, 31)), 0, 0, w, h);
      // It is dark, and then the first light comes.
      g.fillStyle = `rgb(${Math.round(mix(18, 255, day))} ${Math.round(mix(10, 170, day))} ${Math.round(mix(40, 110, day))} / ${mix(0.5, 0.22, day)})`;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i <= Math.min(done, plan.length - 1); i++) drawPrints(g, px(at(i - 1)), px(at(i)), i < done ? 1 : along, i % 2 ? 1 : -1, r * 0.2);
      for (const [i, p] of places.burrows.entries()) {
        const order = plan.indexOf(i);
        const { x, y } = px(p);
        drawHole(g, { x, y }, r, i * 1.9, order >= 0 && order < done ? 1 : 0);
        if (order >= done) { g.strokeStyle = '#ffb27a'; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.beginPath(); g.arc(x, y, r * 1.5, 0, 7); g.stroke(); g.setLineDash([]); }
        const box = Math.max(48, r * 3);
        buttons[i]!.style.cssText = `width:${box}px;height:${box}px;border-radius:50%;transform:translate(${(x - box / 2).toFixed(1)}px,${(y - box / 2).toFixed(1)}px)`;
      }
      const going = done < plan.length && !over;
      const him = going || (over === 'late' && done < plan.length) ? between(px(at(done - 1)), px(at(done)), along, done % 2 ? 1 : -1) : { ...px(at(done - 1)), angle: done > 0 ? between(px(at(done - 2)), px(at(done - 1)), 1, 1).angle : -Math.PI / 2 };
      drawAbove(g, { ...him, long: r * 2.9, step: walked * 9, walk: walks ? 1 : 0, collar: true });

      // The night, from the moon to the sun.
      const [bar, y, high] = [Math.min(w - 90, 420), 22, 10];
      const x = (w - bar) / 2;
      g.fillStyle = 'rgb(20 10 16 / .72)'; g.beginPath(); roundBox(g, x - 34, y - 14, bar + 68, 28, 14); g.fill();
      const sky = g.createLinearGradient(x, 0, x + bar, 0); sky.addColorStop(0, '#2a1f4a'); sky.addColorStop(0.7, '#a5567a'); sky.addColorStop(1, '#ffc27f');
      g.fillStyle = sky; g.beginPath(); roundBox(g, x, y - high / 2, bar, high, high / 2); g.fill();
      g.fillStyle = '#fdeed6'; g.beginPath(); g.arc(x - 17, y, 8, 0, 7); g.fill(); g.fillStyle = '#1c1016'; g.beginPath(); g.arc(x - 13, y - 2, 7, 0, 7); g.fill();
      g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(x + bar + 17, y, 7, 0, 7); g.fill();
      g.strokeStyle = '#ffd27a'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.moveTo(x + bar + 17 + Math.cos(a) * 9, y + Math.sin(a) * 9); g.lineTo(x + bar + 17 + Math.cos(a) * 12, y + Math.sin(a) * 12); } g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + bar * clamp(walked / night), y, 8, 0, 7); g.fill(); g.strokeStyle = '#2b1206'; g.lineWidth = 2; g.stroke();
      return walks || Math.abs(late - day) > 0.004 || (!calm && time < 1);
    },
  };
}
