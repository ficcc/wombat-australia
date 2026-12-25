import { byId, el, intoSight } from '../dom.ts';
import { mix, paperOf, rise } from '../draw/canvas.ts';
import { drawFinder, drawReel, drawSeen, paintSeen, SEEN, type Seen } from '../draw/camera.ts';
import { keep } from '../draw/keep.ts';
import type { Game, Table } from './games.ts';

export interface Clip { who: Seen; from: 1 | -1; young: boolean }
export const CLIPS = 6;
export const NAMES: Record<Seen, string> = { wombat: 'Wombat', kangaroo: 'Kangaroo', rabbit: 'Rabbit', dog: 'Wild dog' };
/** What can be seen, for people who listen. It does not give the name away. */
export const LOOKS: Record<Seen, string> = {
  wombat: 'A broad round animal on short legs, with a wide nose and pointed ears',
  kangaroo: 'A tall animal that hops on two long feet, with a thick tail behind it',
  rabbit: 'A small animal that hops, with long ears and a short white tail',
  dog: 'An animal that trots on four long thin legs, with a bushy tail',
};
export const HINTS: Record<Seen, string> = {
  wombat: 'Look at the short legs and the broad nose.', kangaroo: 'Look at the long tail.', rabbit: 'Look at the ears.', dog: 'Look at the thin legs and the bushy tail.',
};
/** Relative to a wombat of the same length on the page. */
const SIZE: Record<Seen, number> = { wombat: 1, kangaroo: 0.92, rabbit: 0.5, dog: 0.92 };

/** Six videos. Two or more are of wombats, and once a little one walks behind. The same animal never comes twice in a row. */
export function pickClips(random: () => number): Clip[] {
  const pool: Seen[] = ['wombat', 'wombat', 'kangaroo', 'rabbit', 'dog', SEEN[1 + Math.floor(random() * 3)]!];
  for (;;) {
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    if (pool.every((who, i) => who !== pool[i - 1])) break;
  }
  const last = pool.lastIndexOf('wombat');
  return pool.map((who, i) => ({ who, from: random() > 0.5 ? 1 : -1, young: i === last }));
}
/** One video lasts this long, and then it starts again. */
const LONG_S = 7;
const NEXT_S = 1.7;

export function mountWatch({ calm, step }: Table): Game {
  const [pad, picks, go, says] = [byId<HTMLCanvasElement>('watch-pad'), byId('watch-picks'), byId<HTMLButtonElement>('watch-go'), byId('watch-say')];
  const paper = paperOf(pad, step);
  let clips = pickClips(Math.random);
  let [at, clock, right] = [-1, 0, -1];
  let tries = 0;
  /** The animal is painted here first, so that it comes out of the dark as one shape. */
  const layer = document.createElement('canvas').getContext('2d')!;
  const article = (who: Seen) => `a ${NAMES[who].toLowerCase()}`;

  const buttons = SEEN.map((who) => {
    const b = el('button', { type: 'button' }, NAMES[who]);
    b.addEventListener('click', () => answer(who));
    return b;
  });
  picks.replaceChildren(...buttons);

  function play(i: number): void {
    [at, clock, right, tries] = [i, 0, -1, 0];
    pad.setAttribute('aria-label', `Video ${i + 1} of ${CLIPS}. ${LOOKS[clips[i]!.who]}`);
  }
  function answer(who: Seen): void {
    const clip = clips[at];
    if (!clip || right >= 0) return;
    if (who !== clip.who) { tries++; says.textContent = `Not ${article(who)}. ${HINTS[clip.who]}`; return; }
    right = 0;
    says.textContent = `${clip.young ? 'Yes, a wombat, and a little one behind her!' : `Yes, ${article(who)}.`} ${at < CLIPS - 1 ? `That is ${at + 1} of ${CLIPS}.` : ''}`.trim();
    if (at < CLIPS - 1) return;
    says.textContent = `Yes! You named all ${CLIPS}. Scientists watched thousands.`;
    picks.hidden = true;
    go.hidden = false;
    go.textContent = 'Watch six more';
    go.focus({ preventScroll: true });
  }
  go.addEventListener('click', () => {
    clips = pickClips(Math.random);
    says.textContent = 'Who is this?';
    picks.hidden = false;
    go.hidden = true;
    play(0);
    buttons[0]!.focus({ preventScroll: true });
    intoSight(pad, calm);
  });

  return {
    draw(time, dt) {
      const { ctx: g, w, h } = paper();
      clock += dt;
      if (right >= 0) { right += dt; if (at < CLIPS - 1 && right >= NEXT_S) { play(at + 1); says.textContent = 'And who is this?'; } }
      const [x, ground, wide] = [w / 2, h * 0.8, Math.min(w, h * 1.5)];
      g.drawImage(keep(g, { w, h }, 'video', 0, (f) => paintSeen(f, { w, h }, x, ground, wide, false)), 0, 0, w, h);
      const clip = clips[at];
      if (clip) {
        const t = calm ? 0.5 : (clock % LONG_S) / LONG_S;
        // It is dark at first, and only its eyes send the light back. Once it is named it stays to be seen.
        const there = calm || right >= 0 ? 1 : rise(0.1, 0.42, t);
        const long = Math.min(w * 0.42, h * 0.52) * SIZE[clip.who];
        const place = x + mix(-0.62, 0.62, t) * w * clip.from;
        const dark = 1 - there;
        g.fillStyle = `rgb(6 9 7 / ${0.82 * dark})`; g.fillRect(0, 0, w, h);
        const steps = calm ? 0.1 : (t * LONG_S * (clip.who === 'wombat' ? 1.25 : 1.7));
        const paint = (to: CanvasRenderingContext2D, light: number) => {
          if (clip.young) drawSeen(to, 'wombat', { x: place - clip.from * long * 0.86, y: ground + long * 0.03, long: long * 0.44, face: clip.from, step: steps * 1.7, there: light, young: true });
          drawSeen(to, clip.who, { x: place, y: ground, long, face: clip.from, step: steps, there: light });
        };
        if (there >= 1) paint(g, 1);
        else {
          const { width, height } = g.canvas;
          if (layer.canvas.width !== width || layer.canvas.height !== height) { layer.canvas.width = width; layer.canvas.height = height; }
          layer.setTransform(1, 0, 0, 1, 0, 0); layer.clearRect(0, 0, width, height);
          layer.setTransform(width / w, 0, 0, height / h, 0, 0);
          paint(layer, 1);
          g.globalAlpha = there; g.drawImage(layer.canvas, 0, 0, w, h); g.globalAlpha = 1;
          paint(g, 0);
        }
        drawReel(g, w * 0.5 - Math.min(90, w * 0.2), h - 22, Math.min(180, w * 0.4), t);
      } else { g.fillStyle = 'rgb(6 9 7 / .55)'; g.fillRect(0, 0, w, h); }
      drawFinder(g, { x: 14, y: 14, w: w - 28, h: h - 28 }, calm ? 0 : time);
      Object.assign(pad.dataset, { clip: String(at), who: clip?.who ?? '', young: String(clip?.young ?? false) });
      return !calm || (right >= 0 && at < CLIPS - 1);
    },
  };
}
