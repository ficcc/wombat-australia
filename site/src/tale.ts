import { clamp } from './draw/canvas.ts';

/** Every part of the story, in the order of the page: the chapters, the games between them, and the end. */
export const PART_IDS = ['few', 'second', 'dig', 'quiet', 'trap', 'nine', 'visit', 'pouch', 'watch', 'where', 'more', 'father', 'end'] as const;
export type PartId = (typeof PART_IDS)[number];
export const GAME_IDS = ['dig', 'trap', 'visit', 'watch', 'father'] as const;
export type GameId = (typeof GAME_IDS)[number];
export const isGame = (id: PartId): id is GameId => (GAME_IDS as readonly string[]).includes(id);

export const CHAPTERS: { id: PartId; name: string }[] = [
  { id: 'few', name: 'Only 35 left' }, { id: 'second', name: 'A second home' }, { id: 'quiet', name: 'Then it goes quiet' }, { id: 'nine', name: 'His busy night' },
  { id: 'pouch', name: 'Something in a pouch' }, { id: 'where', name: 'Where is he now?' }, { id: 'more', name: 'A new little one' },
];

/** Where a part is on the page. */
export interface Span { id: PartId; top: number; height: number }
export interface Now {
  part: PartId;
  /** How far through the time it holds still, 0 to 1. */
  p: number;
  /** Whose words and controls are on show. */
  live: PartId | null;
  chapter: number;
}

/** The next part takes over when it is this many screens away. */
const NEARLY = 0.45;

/** How far through a part the page has been scrolled, 0 to 1. */
export const through = (y: number, { top, height }: Span, screen: number): number => clamp((y - top) / Math.max(1, height - screen));

/** Where the visitor is, from how far the page has been scrolled. */
export function storyAt(y: number, spans: Span[], screen: number): Now {
  let i = spans.length - 1;
  // A visitor who has landed on the top of a short block is at that block, however near the next one is.
  while (i > 0 && (y < spans[i]!.top - screen * NEARLY || y <= spans[i - 1]!.top + 1)) i--;
  const { id: part, top, height } = spans[i]!;
  const usable = !isGame(part) || (y > top - screen * 0.22 && y < top + height - screen * 0.92);
  const order = PART_IDS.indexOf(part);
  return { part, p: through(y, spans[i]!, screen), live: usable ? part : null, chapter: CHAPTERS.filter((c) => PART_IDS.indexOf(c.id) <= order).length - 1 };
}

/** Between two parts lies one screen of scrolling. In it the next part opens over the one before, like the mouth of a burrow. */
export function ringAt(y: number, spans: Span[], screen: number): { part: PartId; open: number } | null {
  const next = spans.slice(1).find((s) => y > s.top - screen && y < s.top);
  return next ? { part: next.id, open: (y - next.top) / screen + 1 } : null;
}

/** Where to scroll to be at a moment of a part. */
export function scrollFor({ part, p }: { part: PartId; p: number }, spans: Span[], screen: number): number {
  const s = spans.find(({ id }) => id === part)!;
  return s.top + p * Math.max(0, s.height - screen);
}

/** The part that a link names. */
export const partFor = (hash: string, spans: Span[]): PartId | null => spans.find((s) => s.id === hash.slice(1))?.id ?? null;
