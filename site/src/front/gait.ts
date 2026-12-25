import { mix, rise } from './curve.ts';

/** What the wombat is doing. Each is 0 to 1. */
export interface Hold { walk: number; run: number; dig: number; sniff: number; listen: number }
export const REST: Hold = { walk: 0, run: 0, dig: 0, sniff: 0, listen: 0 };

/** Where a foot is, from where it stands still: how far in front, and how high. `on` is true while it pushes on the ground. */
export interface Step { x: number; y: number; on: boolean }

/** How one way of going looks: how far a foot reaches, for which share of a step it is on the ground, how long a step takes in seconds, and how high it lifts. */
interface Way { reach: number; down: number; takes: number; lift: number }
const WALK: Way = { reach: 0.62, down: 0.62, takes: 1.25, lift: 0.34 };
const RUN: Way = { reach: 0.78, down: 0.44, takes: 0.5, lift: 0.62 };
const DIG: Way = { reach: 0.62, down: 0.5, takes: 0.62, lift: 0.66 };

/** When each leg starts its step: right front, left front, right back, left back. Walking, one leg after another. */
const WALK_FROM = [0.25, 0.75, 0, 0.5];
/** Running, the front legs and the back legs nearly in pairs. */
const RUN_FROM = [0.5, 0.6, 0, 0.1];

const blended = (hold: Hold): Way => {
  const t = hold.run;
  return { reach: mix(WALK.reach, RUN.reach, t), down: mix(WALK.down, RUN.down, t), takes: mix(WALK.takes, RUN.takes, t), lift: mix(WALK.lift, RUN.lift, t) };
};
const going = (hold: Hold): number => Math.min(1, hold.walk + hold.run);

function stepOf({ reach, down, lift }: Way, at: number): Step {
  const t = ((at % 1) + 1) % 1;
  if (t < down) return { x: mix(reach, -reach, t / down), y: 0, on: true };
  const u = (t - down) / (1 - down);
  return { x: mix(-reach, reach, rise(0, 1, u)), y: Math.sin(u * Math.PI) * lift, on: false };
}

/** How many steps it takes in a second, */
export const pace = (hold: Hold): number => (going(hold) > 0.002 ? 1 / blended(hold).takes : 0);
/** and how fast the ground goes by. A foot on the ground stays where it is on the ground. */
export function speed(hold: Hold): number {
  const { reach, down, takes } = blended(hold);
  return (going(hold) * 2 * reach) / (down * takes);
}
export const digPace = 1 / DIG.takes;

/** Where foot `leg` is. `beat` counts steps, `scoop` counts strokes of digging. */
export function footOf(leg: number, beat: number, scoop: number, hold: Hold): Step {
  const go = going(hold);
  const from = mix(WALK_FROM[leg]!, RUN_FROM[leg]!, hold.run);
  const step = stepOf(blended(hold), beat + from);
  if (leg > 1 || hold.dig < 0.002) return { x: step.x * go, y: step.y * go, on: step.on };
  // The front feet dig in turns: reach out, scrape back, reach out.
  const dig = stepOf(DIG, scoop + leg / 2);
  return { x: mix(step.x * go, dig.x + 0.3, hold.dig), y: mix(step.y * go, dig.y - (dig.on ? 0.1 : 0), hold.dig), on: dig.on };
}
