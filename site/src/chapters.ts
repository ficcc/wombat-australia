import { byId } from './dom.ts';
import { drawNight } from './draw/above.ts';
import { drawPouch } from './draw/camera.ts';
import { clamp, fitCanvas, mix, type Paper } from './draw/canvas.ts';
import { drawFew, drawMany } from './draw/field.ts';
import { drawAwake, drawCatch, drawSecond } from './draw/home.ts';
import { drawEnd, drawWhere } from './draw/mouth.ts';
import { tryTo, type Frames } from './frames.ts';
import type { Story } from './story.ts';
import type { PartId } from './tale.ts';

/** Draws one moment of a chapter: p is how far through it we are. */
export type Painter = (ctx: CanvasRenderingContext2D, at: { w: number; h: number; p: number; time: number; calm: boolean }) => void;

/** A moment of dark between two pictures of one chapter, so that only one of them is drawn at a time. */
const dark = (ctx: CanvasRenderingContext2D, w: number, h: number, p: number, cuts: number[]): void => {
  const most = Math.max(...cuts.map((at) => clamp(1 - Math.abs(p - at) / 0.05)));
  if (most > 0) { ctx.fillStyle = `rgb(16 8 14 / ${most})`; ctx.fillRect(0, 0, w, h); }
};
/** The burrow with nobody in front of it, then what a camera saw in 2026, then the morning with all of them. */
const more: Painter = (ctx, { w, h, p, time, calm }) => {
  const cuts = [0.335, 0.655];
  if (p < cuts[0]!) drawWhere(ctx, { w, h }, { p: p / cuts[0]!, time, alone: calm });
  else if (p < cuts[1]!) drawPouch(ctx, { w, h }, { p: mix(0.2, 0.64, (p - cuts[0]!) / 0.32), time, alone: calm });
  else drawMany(ctx, { w, h }, { p: (p - cuts[1]!) / 0.33, alone: calm });
  dark(ctx, w, h, p, cuts);
};

export const PAINTERS: Partial<Record<PartId, Painter>> = {
  shut: (ctx, { w, h, p, time, calm }) => drawCatch(ctx, { w, h }, { p, time, alone: calm }),
  few: (ctx, { w, h, p, time, calm }) => drawFew(ctx, { w, h }, { p, time, alone: calm }),
  second: (ctx, { w, h, p, time, calm }) => drawSecond(ctx, { w, h }, { p, time, alone: calm }),
  nine: (ctx, { w, h, p, time, calm }) => drawNight(ctx, { w, h }, { p, time, alone: calm }),
  pouch: (ctx, { w, h, p, time, calm }) => drawPouch(ctx, { w, h }, { p, time, alone: calm, moons: 8 }),
  small: (ctx, { w, h, p, time, calm }) => drawAwake(ctx, { w, h }, { p, time, alone: calm }),
  more,
  end: (ctx, { w, h, p, time, calm }) => drawEnd(ctx, { w, h }, { p, time, alone: calm }),
};
/** The moment shown when nothing may move. */
export const STILL_AT: Partial<Record<PartId, number>> = { shut: 0.55, few: 0.62, second: 0.62, nine: 1, pouch: 0.5, small: 1, more: 1, end: 1 };
const STILL_TIME = 20;

/** Draws the chapters that can be seen, and only those. */
export function mountChapters(story: Story, frames: Frames): void {
  const scenes = (Object.keys(PAINTERS) as PartId[]).flatMap((id) => {
    const canvas = byId('tale').querySelector<HTMLCanvasElement>(`[data-part="${id}"] .scene`);
    return canvas ? [{ id, paint: PAINTERS[id]!, canvas, paper: null as Paper | null, step: 0 }] : [];
  });

  frames.add((time) => {
    const { seen, tall } = story.view();
    if (!tall) return false;
    let drew = false;
    for (const s of scenes) {
      if (seen.has(s.id)) {
        if (!s.paper || s.step !== frames.step()) { s.step = frames.step(); s.paper = fitCanvas(s.canvas, s.step); }
        const { ctx, w, h } = s.paper;
        drew = tryTo(() => { s.paint(ctx, { w, h, p: story.far(s.id), time, calm: false }); return true; }) || drew;
      } else if (s.canvas.width > 0) {
        // A picture that nobody sees gives its memory back.
        s.canvas.width = 0;
        s.paper = null;
      }
    }
    return drew;
  });

  story.onLayout((_, tall) => {
    for (const s of scenes) s.paper = null;
    if (tall) return;
    for (const { id, paint, canvas } of scenes) {
      const { ctx, w, h } = fitCanvas(canvas);
      tryTo(() => { paint(ctx, { w, h, p: STILL_AT[id] ?? 1, time: STILL_TIME, calm: true }); return true; });
    }
  });
}
