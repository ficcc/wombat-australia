import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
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

test('chapters 1 and 2 have the numbers of the sources', () => {
  expect(says('few')).toContain(`It is the early ${known.few.decade}s. Only ${known.few.left} northern hairy-nosed wombats are left`);
  expect(says('few')).toContain(`In ${known.cattle.year} a fence keeps the cows out.`);
  expect(says('second')).toContain(`${known.flight.year}: wombats in the air. The first ${inWords(known.flight.first)} fly ${known.flight.km} kilometres.`);
  expect(says('second')).toContain(`By the end of ${known.moved.until}, ${known.moved.wombats} wombats have moved in.`);
});

test('chapters 3 to 5 have the numbers of the sources', () => {
  expect(says('quiet')).toContain(`${known.male.year}. They need a new male.`);
  expect(says('quiet')).toContain(`about ${known.traps.perWombat} traps to catch one in a night`);
  expect(says('quiet')).toContain(`He weighs ${known.male.kg} kilograms`);
  expect(says('nine')).toContain(`One night, ${inWords(known.male.burrows)} burrows.`);
  expect(says('pouch')).toContain(`Late in ${known.male.year}: a full pouch.`);
  expect(says('pouch')).toContain(`July ${known.joey.year}. The first little one here in ${inWords(known.joey.firstInYears)} years`);
});

test('chapters 6 and 7 have the numbers of the sources', () => {
  expect(says('where')).toContain(`at least ${known.age.years} years`);
  expect(says('more')).toContain(`October ${known.now.year}.`);
  expect(says('more')).toContain(`From ${known.few.left} to more than ${known.now.moreThan}. They have ${inWords(known.now.homes)} homes now.`);
});

const everything = [front, story, sources].map(plain).join(' ') + Object.values(panels).flatMap((p) => [...p.facts.map((f) => f.text), p.ours ?? '']).join(' ');
test('nobody is called a father for sure', () => {
  // The people who moved him think so, and no page tells of a test.
  expect(says('pouch')).toContain('The people who moved our wombat think that he is its father.');
  expect(panels.pouch!.ours).toContain('We found no page that tells of a test');
  expect(plain(sources)).toContain('So this site says that people think so, and not that it is sure.');
  expect(says('more')).toContain('Who is its father? Nobody knows yet.');
  expect(everything).not.toMatch(/\b(his|our wombat’s) (young|joey|child|children|son|daughter|little one)/i);
  expect(everything).not.toMatch(/he (is|became|was) (a|the) (father|dad)|saved (them|the colony|his kind)/i);
});

test('what we cannot know about him is not told', () => {
  // How he travelled, in which month, and what happened to him later is in no source.
  expect(says('quiet')).not.toMatch(/\b(fl(y|ies|ew)|plane|truck|drive)/i);
  expect(says('quiet') + says('nine')).not.toMatch(/January|February|March|April|May|June|July|August|September|October|November|December/);
  expect(says('where')).toContain('We don’t know.');
  // There were young ones before him.
  expect(says('quiet')).toContain('The first years bring new young.');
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
    ['quiet', says('quiet'), 'for several years'],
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
