import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { fillPage } from '../../build/pages.ts';
import type { DataSource, Sourced } from '../../content/schema.ts';
import { CHAPTERS, isGame, PART_IDS, type PartId } from '../../site/src/tale.ts';

/* Reads the pages themselves, so that a changed sentence is held against the numbers in the sources. */
const known = JSON.parse(readFileSync('content/numbers.json', 'utf8')) as typeof import('../../content/numbers.json');
const page = (name: string) => readFileSync(`site/${name}.html`, 'utf8');
const [story, front, sources] = [page('story'), page('index'), page('sources')];
const plain = (html: string) => html.replace(/<style>.*?<\/style>/gs, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const parts = [...story.matchAll(/data-part="([a-z]+)" style="--tall: (\d+)"/g)].map((m) => ({ id: m[1] as PartId, tall: Number(m[2]), from: m.index }));
const partOf = (id: PartId) => { const i = parts.findIndex((p) => p.id === id); return story.slice(parts[i]!.from, parts[i + 1]?.from).split('<div class="foot"')[0]!; };
const beatsOf = (id: PartId) => [...partOf(id).matchAll(/class="beat[^"]*" data-at="([\d.]+)"[^>]*><h3>(.*?)<\/h3>(?:<p>(.*?)<\/p>)?/g)].map((m) => ({ at: Number(m[1]), title: plain(m[2]!), text: plain(m[3] ?? '') }));
const says = (id: PartId) => beatsOf(id).map((b) => `${b.title} ${b.text}`).join(' ');
const panels = { ...JSON.parse(readFileSync('content/parts.json', 'utf8')), ...JSON.parse(readFileSync('content/story.json', 'utf8')) } as Record<string, { facts: { id: string; text: string }[]; ours?: string }>;

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number) => WORDS[n]!;

test('the parts are in the order of the story, all of them are there, and each starts with words', () => {
  expect(parts.map((p) => p.id)).toEqual([...PART_IDS]);
  for (const { id } of parts) if (!isGame(id)) expect(beatsOf(id)[0]?.at, id).toBe(0);
});

test('every sentence holds for at least half a screen, and no part is shorter than one', () => {
  for (const { id, tall } of parts) {
    expect(tall, id).toBeGreaterThan(100);
    if (!isGame(id)) [...beatsOf(id).map((b) => b.at), 1].slice(1).forEach((end, i) => expect((end - beatsOf(id)[i]!.at) * (tall - 100), `${id} ${i}`).toBeGreaterThanOrEqual(49.9));
  }
});

test('the bar, the chapter names and the cards on the front page agree', () => {
  CHAPTERS.forEach(({ id, name }, i) => {
    expect(story).toContain(`<a href="#${id}" aria-label="Chapter ${i + 1}: ${name}"><span>${i + 1}</span></a>`);
    expect(front).toContain(`<a href="story.html#${id}">${i + 1}. ${name}</a>`);
    expect(story).toContain(`<h2 id="${id}-name">${i + 1}. ${name}</h2>`);
    expect(partOf(id)).toContain(`data-chapter="${i + 1}. ${name}"`);
  });
});

test('chapters 1 to 3 have the numbers of the sources', () => {
  expect(says('shut')).toContain(`Epping Forest in Queensland, ${known.him.year}.`);
  expect(says('shut')).toContain(`about ${known.traps.perWombat} traps to catch one in a night`);
  expect(says('shut')).toContain(`He weighs ${known.him.kg} kilograms`);
  expect(says('few')).toContain(`In the early ${known.few.decade}s only ${known.few.left} of them were left`);
  expect(says('second')).toContain(`${known.moved.wombats} wombats move in. That is in ${known.moved.from} and ${known.moved.until}.`);
});

test('chapters 4 to 6 have the numbers of the sources', () => {
  expect(says('nine')).toContain(`One night, ${inWords(known.him.burrows)} burrows.`);
  expect(says('pouch')).toContain(`Late in ${known.him.year}: look at that pouch.`);
  expect(says('small')).toContain(`July ${known.joey.year}.`);
  expect(says('small')).toContain(`The first in ${inWords(known.joey.firstInYears)} years.`);
});

test('chapter 7 has the numbers of the sources', () => {
  expect(says('more')).toContain(`at least ${known.age.years} years`);
  expect(says('more')).toContain(`${known.now.year}: look, another pouch.`);
  expect(says('more')).toContain(`From ${known.few.left} to more than ${known.now.moreThan}. They have ${inWords(known.now.homes)} homes now.`);
  expect(known.now.about).toBeGreaterThan(known.now.moreThan);
  expect(CHAPTERS.at(-1)!.name).toBe(`More than ${known.now.moreThan}`);
});

/* Children read this alone, in class and at the kitchen table. Nothing on the site may start a talk that a teacher or a parent has not chosen.
   So every word a visitor can meet is read here: the finished pages with their panels, titles and labels, and what the games say. */
const given = { sourced: panels as Record<string, Sourced>, sources: JSON.parse(readFileSync('content/sources.json', 'utf8')) as DataSource[] };
const finished = Object.fromEntries(['index', 'story', 'sources'].map((name) => [name, fillPage(page(name), given)]));
const games = Object.fromEntries(readdirSync('site/src/games').map((name) => [name, readFileSync(`site/src/games/${name}`, 'utf8')]));
const NEVER = /\b(fathers?|dads?|daddy|paternity|males?|females?|breed\w*|bred|mat(e|es|ed|ing)|pregnan\w*|gender|sex\w*|births?|born|babies|droppings|dung|poo|scats?|wee|fights?|fighting|fought|die|dies|died|dead|deaths?|kill\w*|wip(e|ed|ing) out|genes?|genetics?|girlfriend|wife|charm\w*)\b/gi;
test('no word on the site leads to a talk that a teacher or a parent has not chosen', () => {
  for (const [name, text] of [...Object.entries(finished), ...Object.entries(games)]) {
    // The names of two pages that we link to. What they say there is not ours to change.
    const ours = text.replaceAll('celebrates birth of rare hairy nose wombat', '').replaceAll('Critically endangered female wombat found', '');
    expect(ours.match(NEVER) ?? [], name).toEqual([]);
  }
});

test('the numbers do not make anybody ask where the others went', () => {
  // 15 moved in, and then there were little ones. A smaller number later would need a reason.
  expect(says('second')).toContain('15 wombats move in.');
  expect(everything).not.toMatch(/\b(11|eleven|18|eighteen) (wombats|of them)/i);
});

const everything = Object.values(finished).map(plain).join(' ');
test('what we do not know about him is not told, and nothing hints at it', () => {
  // How he travelled, in which month, what he felt, and what happened to him later is in no source.
  expect(says('shut') + says('second') + says('nine')).not.toMatch(/\b(fl(y|ies|ew|own)|plane|truck|drive)/i);
  expect(says('shut') + says('nine')).not.toMatch(/January|February|March|April|May|June|July|August|September|October|November|December/);
  expect(says('nine') + says('small')).not.toMatch(/\b(lonely|afraid|scared|happy|sad|proud|brave|friends?)\b/i);
  expect(says('more')).toContain('We don’t know.');
  // His part in the little one is neither told nor denied.
  expect(everything).not.toMatch(/\b(his|our wombat’s) (young|joey|child|children|son|daughter|little one|family)/i);
  expect(everything).not.toMatch(/saved (them|the colony|his kind)|not (its|the) parent/i);
  // No reason ties the quiet years to his coming: a child would ask how one more wombat helps. Chapter 2 tells why wombats are moved.
  expect(says('second')).toContain('For several years there is no sign of a little one. In 2016 one more wombat arrives.');
  expect(everything).not.toMatch(/\b(so|that is why|because)\b[^.]*\b(one more|another|a new) wombat/i);
  // There were little ones before him.
  expect(says('second')).toContain('The first years bring little ones.');
  expect(everything).not.toMatch(/first (young|joey|baby|little one) ever/i);
});

test('no place where these wombats live can be found with this site', () => {
  expect(everything).not.toMatch(/\d+[.,]\d+\s*°|latitude|longitude|°\s*[SE]\b/);
  expect(plain(partOf('nine'))).toContain('We made up the places. This is not a map.');
  expect(panels.nine!.ours).toContain('made up');
});

test('the end says what to do, and where to go next', () => {
  expect(says('end')).toBe('You can’t visit them. All three homes are closed. But other wombats may live near you. If you see one, stay back, and tell WomSAT with a grown-up.');
  const doors = [...story.slice(parts.at(-1)!.from).split('<nav')[0]!.matchAll(/<a[^>]* href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[2], m[1]]);
  expect(doors).toEqual([
    ['Tell WomSAT', 'https://www.womsat.org.au/womsat/'],
    ['Meet a platypus', 'https://ficcc.github.io/platypus-australia/'],
    ['Meet a whale', 'https://ficcc.github.io/humpbacks-australia/'],
    ['All our animals', 'https://ficcc.github.io/bush-and-burrow/'],
    ['Back to the chapters', 'index.html#chapters'],
  ]);
});

test('the front page has the numbers of the sources', () => {
  expect(plain(front)).toContain(`Once there were only ${known.few.left} left of his kind.`);
  expect(plain(front)).toContain(`run at ${known.run.kmh} kilometres an hour`);
  expect(plain(front)).toContain(`swam ${known.whale.km.toLocaleString('en-AU')} km`);
});

test('the short texts say no more than the sources in their panels', () => {
  const card = (part: string) => plain(new RegExp(`<li data-part="${part}"[^>]*>.*?</h2><p>(.*?)</p>`).exec(front)![1]!);
  // The words that matter are the same in both.
  for (const [panel, text, words] of [
    ['nose', card('nose'), 'fine whiskers'],
    ['claws', card('claws'), 'walks out backwards'],
    ['legs', card('legs'), 'over a short distance'],
    ['fur', card('fur'), 'greyish'],
    ['behind', card('behind'), 'sways from side to side'],
    ['second', says('second'), 'food and water'],
    ['second', says('second'), 'for several years'],
    ['nine', says('nine'), 'collar'],
    ['pouch', says('pouch'), 'for months'],
    ['small', says('small'), 'settling in well'],
  ] as const) {
    expect(text.toLowerCase(), panel).toContain(words);
    expect(panels[panel]!.facts.map((f) => f.text.toLowerCase().replace('walk out', 'walks out').replace('extra food', 'food')).join(' '), panel).toContain(words);
  }
});

const numbers = Object.values(known).flatMap((s) => Object.entries(s).filter(([key]) => key !== 'checked').flatMap(([, v]) => v)).filter((v): v is number => typeof v === 'number').map(String);
const numbersIn = (text: string) => text.replace(/\b(\d),(\d{3})\b/g, '$1$2').match(/\d+(\.\d+)?/g) ?? [];
test('every number in the pages is one we can point to', () => {
  // The numbers of the seven chapters.
  const chapters = CHAPTERS.map((_, i) => String(i + 1));
  for (const page of [front, story, sources]) expect(numbersIn(plain(page.slice(page.indexOf('<main')))).filter((n) => !numbers.includes(n) && !chapters.includes(n))).toEqual([]);
});

test('every number in the sources’ panels is one we can point to', () => {
  for (const [name, { facts, ours = '' }] of Object.entries(panels)) for (const { id, text } of [...facts, { id: `${name}, what is ours`, text: ours }]) expect(numbersIn(text).filter((n) => !numbers.includes(n)), `${id}: ${text}`).toEqual([]);
});
