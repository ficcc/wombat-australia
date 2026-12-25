import { byId } from './dom.ts';
import { drawNight } from './draw/above.ts';
import { drawPouch } from './draw/camera.ts';
import { clamp, fitCanvas, type Paper } from './draw/canvas.ts';
import { drawFew, drawMany } from './draw/field.ts';
import { drawCatch, drawLamps, drawSecond } from './draw/home.ts';
import { drawEnd, drawWhere } from './draw/mouth.ts';
import { tryTo, type Frames } from './frames.ts';
import type { Story } from './story.ts';
import type { PartId } from './tale.ts';

/** Draws one moment of a chapter: p is how far through it we are. */
export type Painter = (ctx: CanvasRenderingContext2D, at: { w: number; h: number; p: number; time: number; calm: boolean }) => void;

/** The lights in the burrows go out. After a moment of dark there is another plain, full of traps. */
const quiet: Painter = (ctx, { w, h, p, time, calm }) => {
  const [first, dark] = [p < 0.335, clamp(1 - Math.abs(p - 0.335) / 0.05)];
  if (first) drawLamps(ctx, { w, h }, { p: clamp(p / 0.26), time, alone: calm }); else drawCatch(ctx, { w, h }, { p: clamp((p - 0.34) / 0.6), time, alone: calm });
  if (dark > 0) { ctx.fillStyle = `rgb(16 8 14 / ${dark})`; ctx.fillRect(0, 0, w, h); }
};

export const PAINTERS: Partial<Record<PartId, Painter>> = {
  few: (ctx, { w, h, p, time, calm }) => drawFew(ctx, { w, h }, { p, time, alone: calm }),
  second: (ctx, { w, h, p, time, calm }) => drawSecond(ctx, { w, h }, { p, time, alone: calm }),
  quiet,
  nine: (ctx, { w, h, p, time, calm }) => drawNight(ctx, { w, h }, { p, time, alone: calm }),
  pouch: (ctx, { w, h, p, time, calm }) => drawPouch(ctx, { w, h }, { p, time, alone: calm }),
  where: (ctx, { w, h, p, time, calm }) => drawWhere(ctx, { w, h }, { p, time, alone: calm }),
  more: (ctx, { w, h, p, time, calm }) => drawMany(ctx, { w, h }, { p, time, alone: calm }),
  end: (ctx, { w, h, p, time, calm }) => drawEnd(ctx, { w, h }, { p, time, alone: calm }),
};
/** The moment shown when nothing may move. */
export const STILL_AT: Partial<Record<PartId, number>> = { few: 0.62, second: 1, quiet: 0.78, nine: 1, pouch: 1, where: 0.62, more: 1, end: 1 };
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
