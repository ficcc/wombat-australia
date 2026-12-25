import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { fillPage } from '../../build/pages.ts';
import { LABELS, PARTS, WHYS, type DataSource, type Sourced } from '../../content/schema.ts';
import { exactDay, todayInSydney } from '../../shared/dates.ts';
import { CHAPTERS, PART_IDS } from '../../site/src/tale.ts';

const read = <T>(name: string) => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')) as T;
const page = (name: string) => readFileSync(`site/${name}.html`, 'utf8');
const whys = (html: string) => [...html.matchAll(/data-why="([^"]*)"/g)].map((m) => m[1]);

/** Every one of the names has at least one fact, and every fact says where it comes from. */
function expectSourced(content: Record<string, Sourced>, names: readonly string[]): void {
  expect(Object.keys(content).sort()).toEqual([...names].sort());
  const ids = Object.values(content).flatMap(({ facts }) => facts.map((f) => f.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const name of names) {
    expect(content[name]!.facts.length, name).toBeGreaterThan(0);
    for (const f of content[name]!.facts) {
      for (const key of ['id', 'text', 'authors', 'title', 'where'] as const) expect(f[key], `${f.id} ${key}`).toMatch(/\S/);
      expect(f.url, f.id).toMatch(/^https:\/\//);
      expect(LABELS).toContain(f.label);
      if (f.year !== undefined) expect(f.year).toBeGreaterThan(1950);
      expect(exactDay(f.checked), f.id).toBe(f.checked);
      expect(f.checked <= todayInSydney(new Date()), `${f.id} checked in the future`).toBe(true);
    }
  }
}

test('every part of the wombat has a sourced fact', () => { expectSourced(read('parts'), PARTS); });

test('the parts own up to what is drawn', () => {
  const parts = read<Record<string, Sourced>>('parts');
  for (const words of ['fur', 'colours', 'plain', 'not a copy of a real animal']) expect(parts.fur!.ours).toContain(words);
  expect(parts.legs!.ours).toContain('much more slowly');
});

test('every part of the story that says how we know has a sourced fact, in order', () => {
  const said = whys(page('story'));
  expectSourced(read('story'), said as string[]);
  expect(said).toEqual(PART_IDS.filter((id) => id !== 'end'));
  expect(said).toEqual([...WHYS]);
});

const sources = read<DataSource[]>('sources');
const sourced = { ...read<Record<string, Sourced>>('parts'), ...read<Record<string, Sourced>>('story') };
const facts = Object.values(sourced).flatMap((s) => s.facts);
test('every fact on the site, with its page, is on the sources page', () => {
  const html = fillPage(page('sources'), { sourced, sources });
  for (const f of facts) { expect(html, f.id).toContain(`href="${f.url}"`); expect(html, f.id).toContain(f.text); }
  expect(new Set(sources.map((s) => s.id)).size).toBe(sources.length);
  for (const s of sources) for (const key of ['name', 'use', 'credit'] as const) expect(s[key], `${s.id} ${key}`).toMatch(/\S/);
  // The words on the page link to sources that are there.
  for (const [, id] of page('sources').matchAll(/href="#source-([a-z]+)"/g)) expect(sources.map((s) => s.id)).toContain(id);
});

test('on the sources page each fact makes sense without its chapter', () => {
  // The first word that stands for someone has to come after the one it stands for.
  for (const f of facts) expect(f.text, f.id).not.toMatch(/^(It|Its|They|He|She|There (?!was|were))\b|\bthere\.$/);
  // Two panels may share a fact. It is then the same one, from the same place.
  for (const f of facts) for (const other of facts) if (other.text === f.text) expect([other.url, other.where], other.id).toEqual([f.url, f.where]);
});

test('SOURCES.md has every source with its terms, and every page', () => {
  const file = readFileSync('SOURCES.md', 'utf8');
  for (const s of sources) {
    const row = file.split('\n').find((line) => line.includes(s.name) && line.includes('|'));
    expect(row, s.name).toBeDefined();
    // Who it is, what we use, and what we may do with it.
    expect(row!.split('|').map((cell) => cell.trim()).filter(Boolean), s.name).toHaveLength(3);
  }
  for (const f of facts) expect(file, f.id).toContain(f.url);
});

test('the README says what this is and how to start it', () => {
  const file = readFileSync('README.md', 'utf8');
  for (const words of ['npm ci', 'npm run dev', 'npm run build', 'npm test', 'npm run e2e']) expect(file).toContain(words);
});

test('the chapters and games own up to what is drawn', () => {
  const story = read<Record<string, Sourced>>('story');
  for (const id of WHYS) expect(story[id]!.ours, id).toMatch(/\S/);
});

test('the front page says how we know every part, in order', () => { expect(whys(page('index'))).toEqual([...PARTS]); });

test('there are seven chapter pictures, and no two are the same', () => {
  const names = readdirSync('site/src/front/cards').filter((f) => !f.startsWith('wombat-'));
  expect(names.sort()).toEqual(CHAPTERS.map((c) => `${c.id}.webp`).sort());
  expect(new Set(names.map((f) => readFileSync(`site/src/front/cards/${f}`, 'latin1'))).size).toBe(7);
  for (const name of names) expect(page('index')).toContain(`./src/front/cards/${name}`);
});

test('the pages use curly apostrophes', () => {
  for (const name of ['index', 'story', 'sources']) expect(page(name).replace(/<[^>]*>/g, ''), name).not.toMatch(/\w'\w/);
  for (const f of facts) expect(f.text, f.id).not.toMatch(/\w'\w/);
});
