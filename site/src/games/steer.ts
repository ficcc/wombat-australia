import { clamp } from '../draw/canvas.ts';

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export interface Steer {
  /** The way the held arrow keys point, or null. */
  keys(): readonly [number, number] | null;
  /** Lets go of everything. */
  drop(): void;
}
/** A finger, a mouse or the arrow keys in a picture. `aim` hears where the finger is, in shares of the picture, and `tap` about one short press of an arrow. */
export function mountSteer(pad: HTMLCanvasElement, { playing, begin, aim, tap }: { playing: () => boolean; begin: () => void; aim: (x: number, y: number) => void; tap: (dx: number, dy: number) => void }): Steer {
  const held = new Set<string>();
  let down = false;
  /** Whether the press that is going on began in the middle of a game. If the game ends under the finger, letting go does not start a new one. */
  let during = false;
  const at = (e: PointerEvent) => {
    const box = pad.getBoundingClientRect();
    aim(clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height));
  };
  // A click that starts the game is not yet a wish to go somewhere.
  pad.addEventListener('click', () => { if (!playing() && !during) begin(); during = false; });
  pad.addEventListener('pointerdown', (e) => { during = playing(); if (!during) return; down = true; pad.setPointerCapture(e.pointerId); at(e); });
  pad.addEventListener('pointermove', (e) => { if (playing() && down) at(e); });
  for (const over of ['pointerup', 'pointercancel'] as const) pad.addEventListener(over, () => { down = false; });
  pad.addEventListener('keydown', (e) => {
    if (!playing() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); begin(); return; }
    const way = ARROWS[e.key];
    if (!way || !playing()) return;
    e.preventDefault();
    held.add(e.key);
    if (!e.repeat) tap(...way);
  });
  pad.addEventListener('keyup', (e) => { held.delete(e.key); });
  pad.addEventListener('blur', () => { held.clear(); });
  return {
    keys: () => {
      const [x, y] = [...held].reduce<[number, number]>(([a, b], key) => [a + ARROWS[key]![0], b + ARROWS[key]![1]], [0, 0]);
      return x || y ? [x, y] : null;
    },
    drop() { held.clear(); down = false; },
  };
}
