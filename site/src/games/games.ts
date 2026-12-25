import { byId } from '../dom.ts';
import { tryTo, type Frames } from '../frames.ts';
import type { Story } from '../story.ts';
import { GAME_IDS, type GameId } from '../tale.ts';
import { mountDig } from './dig.ts';
import { mountFather } from './father.ts';
import { mountTrap } from './trap.ts';
import { mountVisit } from './visit.ts';
import { mountWatch } from './watch.ts';

export interface Game {
  /** Draws the game's picture, and says whether something in it is still moving. dt is 0 while its words are not on show yet. */
  draw(time: number, dt: number): boolean;
}
/** What every game is given: whether nothing may move by itself, and how sharp its picture may be. */
export interface Table { calm: boolean; step: () => number }

const GAMES: Record<GameId, (table: Table) => Game> = { dig: mountDig, trap: mountTrap, visit: mountVisit, watch: mountWatch, father: mountFather };

/** Runs the games that are on show, and only those. */
export function mountGames(story: Story, frames: Frames, calm: boolean): void {
  const games = GAME_IDS.map((id) => ({ id, game: GAMES[id]({ calm, step: frames.step }) }));
  frames.add((time, dt) => {
    const { seen, shown } = story.view();
    let moving = false;
    for (const { id, game } of games) if (seen.has(id)) moving = tryTo(() => game.draw(time, shown.has(id) ? dt : 0)) || moving;
    return moving;
  });
  // With less motion a game rests until somebody does something.
  for (const sign of ['pointermove', 'pointerdown', 'pointerup', 'click', 'keydown', 'keyup']) byId('tale').addEventListener(sign, frames.wake);
}
