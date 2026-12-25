import { byId, el, intoSight } from '../dom.ts';
import { mix, paperOf, rise, roundBox } from '../draw/canvas.ts';
import { drawWombat } from '../draw/wombat.ts';
import type { Game, Table } from './games.ts';

/** Stripes are rows, counted from the top. */
export const ROWS = 18;
/** Half of the young one's stripes come from each parent. */
export const HALF = 4;
export interface Round { mother: number[]; young: number[]; /** The young one's stripes that its mother does not have. */ rest: number[]; males: number[][]; /** The father, or -1 if he is none of the three. */ father: number }

function shuffled<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}
const sorted = (rows: number[]) => [...rows].sort((a, b) => a - b);

export function newRound(random: () => number, fits: boolean): Round {
  const rows = shuffled(Array.from({ length: ROWS }, (_, i) => i), random);
  const mother = rows.slice(0, HALF * 2);
  const rest = rows.slice(HALF * 2, HALF * 3);
  const others = rows.slice(HALF * 3);
  const father = fits ? Math.floor(random() * 3) : -1;
  const males = [0, 1, 2].map((i) => {
    // The wrong ones have one, two or three of the four, so all four have to be looked at.
    const shared = i === father ? HALF : 1 + ((i + Math.floor(random() * 3)) % 3);
    return sorted([...shuffled(rest, random).slice(0, shared), ...shuffled([...others, ...mother.slice(0, 5)], random).slice(0, HALF * 2 - shared)]);
  });
  return { mother: sorted(mother), young: sorted([...mother.slice(0, HALF), ...rest]), rest: sorted(rest), males, father };
}
export const matching = ({ rest }: Round, male: number[]): number => rest.filter((row) => male.includes(row)).length;

const ROUNDS = 3;
const NEXT_S = 2.6;

export function mountFather({ calm, step }: Table): Game {
  const [pad, picks, go, says] = [byId<HTMLCanvasElement>('father-pad'), byId('father-picks'), byId<HTMLButtonElement>('father-go'), byId('father-say')];
  const paper = paperOf(pad, step);
  /** The first time the round without an answer comes last. After that nobody can know. */
  let fits = [true, true, false];
  let [at, since] = [0, -1];
  let round = newRound(Math.random, true);
  /** The male that is being looked at. */
  let chosen = -1;
  const CHOICES = ['Male 1', 'Male 2', 'Male 3', 'None of them'];
  const buttons = CHOICES.map((words, i) => {
    const b = el('button', { type: 'button' }, words);
    b.addEventListener('click', () => answer(i));
    return b;
  });
  picks.replaceChildren(...buttons);
  const describe = () => pad.setAttribute('aria-label', `Stripes of DNA. From its father the young one has stripes ${round.rest.map((r) => r + 1).join(', ')}. ${round.males.map((m, i) => `Male ${i + 1} has ${m.map((r) => r + 1).join(', ')}.`).join(' ')}`);

  function ask(i: number): void {
    [at, since, chosen] = [i, -1, -1];
    round = newRound(Math.random, fits[i]!);
    says.textContent = i === 0 ? 'The bright stripes come from its father. Which male has all four?' : 'Here is another one. Which male has all four bright stripes?';
    describe();
  }
  function answer(i: number): void {
    if (since >= 0) return;
    chosen = i;
    if (i === 3) {
      if (round.father >= 0) { says.textContent = 'One of them does fit. Look at each stripe again.'; return; }
      says.textContent = 'Right, none of them! Its father is a male that nobody has tested yet.';
    } else {
      const has = matching(round, round.males[i]!);
      if (has < HALF) { says.textContent = `Male ${i + 1} has only ${has} of the 4 bright stripes.`; return; }
      says.textContent = `Yes, male ${i + 1} has all four. He is the father.`;
    }
    since = 0;
    if (at < ROUNDS - 1) return;
    picks.hidden = true;
    go.hidden = false;
    go.focus({ preventScroll: true });
  }
  go.addEventListener('click', () => {
    fits = shuffled([true, true, false], Math.random);
    picks.hidden = false;
    go.hidden = true;
    ask(0);
    buttons[0]!.focus({ preventScroll: true });
    intoSight(pad, calm);
  });
  ask(0);

  return {
    draw(time, dt) {
      const { ctx: g, w, h } = paper();
      if (since >= 0) { since += dt; if (since >= NEXT_S && at < ROUNDS - 1) ask(at + 1); }
      g.fillStyle = '#1c1220'; g.fillRect(0, 0, w, h);
      const lanes = [round.mother, round.young, ...round.males];
      const lane = Math.min((w - 20) / 5.5, 130);
      const left = (w - lane * 5.5) / 2;
      const head = Math.min(lane * 0.62, h * 0.17);
      const [top, bottom] = [head + 38, h - 14];
      const row = (bottom - top) / ROWS;
      const x = (i: number) => left + (i + 0.5 + (i > 1 ? 0.5 : 0)) * lane;
      const size = Math.max(13, Math.min(18, lane * 0.2));
      g.font = `600 ${size}px "Source Sans 3", "Segoe UI", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const won = since >= 0;
      // Where the bright stripes are, all the way across, to compare by.
      for (const r of round.rest) { g.fillStyle = 'rgb(255 178 122 / .13)'; g.fillRect(x(1) - lane * 0.4, top + r * row, x(4) - x(1) + lane * 0.8, row); }
      for (const [i, stripes] of lanes.entries()) {
        const male = i - 2;
        const him = won && male >= 0 && male === round.father;
        g.fillStyle = him ? 'rgb(255 178 122 / .26)' : 'rgb(255 236 226 / .07)';
        g.beginPath(); roundBox(g, x(i) - lane * 0.4, top - 5, lane * 0.8, bottom - top + 9, 8); g.fill();
        if (him || (male >= 0 && male === chosen)) { g.strokeStyle = him ? '#ffb27a' : '#a88d98'; g.lineWidth = 2.5; g.stroke(); }
        drawWombat(g, { x: x(i) - lane * 0.02, y: top - 34 + (i === 1 ? 2 : 0), long: i === 1 ? head * 0.62 : head * 1.05, ...(i === 1 ? { young: true } : {}) });
        g.fillStyle = '#ddcfcb';
        g.fillText(['mother', 'young', '1', '2', '3'][i]!, x(i), top - 13);
        for (const r of stripes) {
          const own = i === 1 && round.rest.includes(r);
          const same = male >= 0 && round.rest.includes(r) && (won || male === chosen);
          g.fillStyle = own || same ? '#ffb27a' : i === 0 || (i === 1 && !own) ? '#a99bd6' : '#c9b6b4';
          if (i === 0 && !round.young.includes(r)) g.fillStyle = 'rgb(169 155 214 / .4)';
          g.beginPath(); roundBox(g, x(i) - lane * 0.33, top + (r + 0.18) * row, lane * 0.66, row * 0.64, 3); g.fill();
        }
        // What is missing.
        if (male >= 0 && male === chosen && !him) for (const r of round.rest) if (!stripes.includes(r)) { g.strokeStyle = '#ffb27a'; g.lineWidth = 1.6; g.setLineDash([4, 4]); g.beginPath(); roundBox(g, x(i) - lane * 0.33, top + (r + 0.18) * row, lane * 0.66, row * 0.64, 3); g.stroke(); g.setLineDash([]); }
      }
      if (won && at === ROUNDS - 1 && round.father < 0) { g.globalAlpha = calm ? 1 : rise(0, 0.8, since); g.fillStyle = '#ffb27a'; g.font = `400 ${mix(30, 46, Math.min(1, w / 800))}px "Source Serif 4", Georgia, serif`; g.fillText('?', (x(1) + x(2)) / 2, top - 22); g.globalAlpha = 1; }
      Object.assign(pad.dataset, { round: String(at), father: String(round.father), won: String(won) });
      return (won && (at < ROUNDS - 1 || since < 1)) || (!calm && time < 1);
    },
  };
}
