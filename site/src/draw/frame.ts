/** Where things lie in a picture that has words on it. tale.css has the same rules. */
export interface Box { x: number; y: number; r: number }
/** The part of a picture that no words cover. */
export interface Free { left: number; right: number; top: number; bottom: number }

/** Screens where the picture lies above the words. Elsewhere it is beside them. */
export const stacked = (w: number, h: number): boolean => h >= w && w <= 1100;

/** `alone` is a picture without words on it. */
export function freeOf(w: number, h: number, alone = false): Free {
  if (alone) return { left: w * 0.03, right: w * 0.97, top: h * 0.04, bottom: h * 0.96 };
  if (stacked(w, h)) return { left: w * 0.03, right: w * 0.97, top: 60, bottom: h * 0.6 };
  return { left: Math.min(w * 0.44, w - 320), right: w * 0.985, top: 60, bottom: h * 0.96 };
}

/** The middle of a picture, where the next one opens. */
export function middleOf(w: number, h: number, alone = false): Box {
  const { left, right, top, bottom } = freeOf(w, h, alone);
  return { x: (left + right) / 2, y: (top + bottom) / 2, r: Math.min(right - left, bottom - top) / 2 };
}
