import { byId, el, intoSight } from '../dom.ts';
import { mix, paperOf, rise, roundBox, scatter } from '../draw/canvas.ts';
import { drawWombat } from '../draw/wombat.ts';
import type { Game, Table } from './games.ts';

/** Stripes are rows, counted from the top. */
export const ROWS = 18;
/** How many of the rows have a stripe in each pattern. */
export const STRIPES = 6;
export interface Round { /** The pattern of the hair on the tape. */ tape: number[]; known: number[][]; /** Whose hair it is, or -1 for somebody new. */ who: number }

function shuffled<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}
const sorted = (rows: number[]) => [...rows].sort((a, b) => a - b);

export function newRound(random: () => number, met: boolean): Round {
  const rows = shuffled(Array.from({ length: ROWS }, (_, i) => i), random);
  const [tape, others] = [rows.slice(0, STRIPES), rows.slice(STRIPES)];
  const who = met ? Math.floor(random() * 3) : -1;
  const turn = Math.floor(random() * 3);
  const known = [0, 1, 2].map((i) => {
    // The wrong ones have two, three or four of the six, so it takes more than one look.
    const shared = i === who ? STRIPES : 2 + ((i + turn) % 3);
    return sorted([...shuffled(tape, random).slice(0, shared), ...shuffled(others, random).slice(0, STRIPES - shared)]);
  });
  return { tape: sorted(tape), known, who };
}
export const matching = ({ tape }: Round, pattern: number[]): number => tape.filter((row) => pattern.includes(row)).length;

const ROUNDS = 3;
const NEXT_S = 2.6;

export function mountHair({ calm, step }: Table): Game {
  const [pad, picks, go, says] = [byId<HTMLCanvasElement>('hair-pad'), byId('hair-picks'), byId<HTMLButtonElement>('hair-go'), byId('hair-say')];
  const paper = paperOf(pad, step);
  /** The first time somebody new comes last. After that nobody can know. */
  let met = [true, true, false];
  let [at, since] = [0, -1];
  let round = newRound(Math.random, true);
  /** The wombat that is being looked at. */
  let chosen = -1;
  const CHOICES = ['Wombat 1', 'Wombat 2', 'Wombat 3', 'Somebody new'];
  const buttons = CHOICES.map((words, i) => {
    const b = el('button', { type: 'button' }, words);
    b.addEventListener('click', () => answer(i));
    return b;
  });
  picks.replaceChildren(...buttons);
  const describe = () => pad.setAttribute('aria-label', `The hair on the tape has stripes ${round.tape.map((r) => r + 1).join(', ')}. ${round.known.map((k, i) => `Wombat ${i + 1} has ${k.map((r) => r + 1).join(', ')}.`).join(' ')}`);

  function ask(i: number): void {
    [at, since, chosen] = [i, -1, -1];
    round = newRound(Math.random, met[i]!);
    says.textContent = i === 0 ? 'Whose hair is on the tape? One of them may have the same stripes.' : 'Here is another hair. Who was it this time?';
    describe();
  }
  function answer(i: number): void {
    if (since >= 0) return;
    chosen = i;
    if (i === 3) {
      if (round.who >= 0) { says.textContent = 'One of them does fit. Look at each stripe again.'; return; }
      says.textContent = 'Right, none of the three! Somebody new walked by. That is one more to count.';
    } else {
      const has = matching(round, round.known[i]!);
      if (has < STRIPES) { says.textContent = `Wombat ${i + 1} has only ${has} of the ${STRIPES} stripes.`; return; }
      says.textContent = `Yes, all ${STRIPES} are the same. Wombat ${i + 1} walked by.`;
    }
    since = 0;
    if (at < ROUNDS - 1) return;
    picks.hidden = true;
    go.hidden = false;
    go.focus({ preventScroll: true });
  }
  go.addEventListener('click', () => {
    met = shuffled([true, true, false], Math.random);
    picks.hidden = false;
    go.hidden = true;
    ask(0);
    buttons[0]!.focus({ preventScroll: true });
    intoSight(pad, calm);
  });
  ask(0);

  /** A strip of tape across the mouth of a burrow, with hairs on it. */
  function drawTape(g: CanvasRenderingContext2D, x: number, y: number, wide: number): void {
    const r = wide * 0.36;
    g.fillStyle = '#a35638'; g.beginPath(); g.ellipse(x, y, r * 1.16, r * 1.1, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#12070b'; g.beginPath(); g.ellipse(x, y, r, r * 0.94, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#e9dcc6'; g.fillRect(x - r * 1.1, y - r * 0.56, r * 2.2, r * 0.2);
    const random = scatter(17 + at);
    g.strokeStyle = '#b3a29b'; g.lineCap = 'round'; g.lineWidth = Math.max(1, r * 0.035); g.beginPath();
    for (let i = 0; i < 9; i++) { const [hx, lean] = [x + (random() - 0.5) * r * 1.5, (random() - 0.5) * r * 0.34]; g.moveTo(hx, y - r * 0.5); g.quadraticCurveTo(hx + lean * 0.2, y - r * 0.3, hx + lean, y - r * 0.12); }
    g.stroke();
  }

  return {
    draw(time, dt) {
      const { ctx: g, w, h } = paper();
      if (since >= 0) { since += dt; if (since >= NEXT_S && at < ROUNDS - 1) ask(at + 1); }
      g.fillStyle = '#1c1220'; g.fillRect(0, 0, w, h);
      const lanes = [round.tape, ...round.known];
      const lane = Math.min((w - 20) / 4.5, 150);
      const left = (w - lane * 4.5) / 2;
      const head = Math.min(lane * 0.6, h * 0.17);
      const [top, bottom] = [head + 38, h - 14];
      const row = (bottom - top) / ROWS;
      const x = (i: number) => left + (i + 0.5 + (i > 0 ? 0.5 : 0)) * lane;
      const size = Math.max(13, Math.min(18, lane * 0.17));
      g.font = `600 ${size}px "Source Sans 3", "Segoe UI", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const won = since >= 0;
      // Where the stripes of the hair are, all the way across, to compare by.
      for (const r of round.tape) { g.fillStyle = 'rgb(255 178 122 / .13)'; g.fillRect(x(0) - lane * 0.4, top + r * row, x(3) - x(0) + lane * 0.8, row); }
      for (const [i, stripes] of lanes.entries()) {
        const wombat = i - 1;
        const it = won && wombat >= 0 && wombat === round.who;
        const looked = wombat >= 0 && wombat === chosen;
        g.fillStyle = it ? 'rgb(255 178 122 / .26)' : 'rgb(255 236 226 / .07)';
        g.beginPath(); roundBox(g, x(i) - lane * 0.4, top - 5, lane * 0.8, bottom - top + 9, 8); g.fill();
        if (it || looked) { g.strokeStyle = it ? '#ffb27a' : '#a88d98'; g.lineWidth = 2.5; g.stroke(); }
        if (i === 0) drawTape(g, x(i), top - 34, Math.min(head * 1.5, lane * 0.9)); else drawWombat(g, { x: x(i) - lane * 0.02, y: top - 34, long: head * 1.05 });
        g.fillStyle = '#ddcfcb';
        g.fillText(['on the tape', '1', '2', '3'][i]!, x(i), top - 13);
        for (const r of stripes) {
          const same = i === 0 || (round.tape.includes(r) && (won || looked));
          g.fillStyle = same ? '#ffb27a' : '#c9b6b4';
          g.beginPath(); roundBox(g, x(i) - lane * 0.33, top + (r + 0.18) * row, lane * 0.66, row * 0.64, 3); g.fill();
        }
        // What is missing.
        if (looked && !it) for (const r of round.tape) if (!stripes.includes(r)) { g.strokeStyle = '#ffb27a'; g.lineWidth = 1.6; g.setLineDash([4, 4]); g.beginPath(); roundBox(g, x(i) - lane * 0.33, top + (r + 0.18) * row, lane * 0.66, row * 0.64, 3); g.stroke(); g.setLineDash([]); }
      }
      // Somebody new: a wombat that has no place among the three.
      if (won && round.who < 0) { g.globalAlpha = calm ? 1 : rise(0, 0.8, since); g.fillStyle = '#ffb27a'; g.font = `400 ${mix(30, 46, Math.min(1, w / 800))}px "Source Serif 4", Georgia, serif`; g.fillText('+1', x(0.75), top - 22); g.globalAlpha = 1; }
      Object.assign(pad.dataset, { round: String(at), who: String(round.who), won: String(won) });
      return (won && (at < ROUNDS - 1 || since < 1)) || (!calm && time < 1);
    },
  };
}
