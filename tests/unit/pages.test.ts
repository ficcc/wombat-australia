import { expect, test } from 'vitest';
import { fillPage } from '../../build/pages.ts';
import type { DataSource, Fact } from '../../content/schema.ts';

const fact: Fact = { id: 'a', text: 'Wombats dig.', authors: 'Someone', year: 2020, title: 'A title', url: 'https://example.org/a', where: 'Page 1', label: 'News report', checked: '2026-12-25' };
const none = { sourced: { few: { facts: [fact], ours: 'The plain is our drawing.' } }, sources: [] };

test('a why becomes a closed panel with its links and what we made up', () => {
  const html = fillPage('<div data-why="few"></div>', none);
  expect(html).toContain('<details class="why"><summary>How do we know?</summary>');
  expect(html).toContain('Wombats dig. <a href="https://example.org/a">Someone, 2020: A title</a>');
  expect(html).toContain('The plain is our drawing.');
});

test('a panel gives the first half of a long title, and the link gives the rest', () => {
  const html = fillPage('<div data-why="few"></div>', { ...none, sourced: { few: { facts: [{ ...fact, title: 'Life below: how wombats dig' }] } } });
  expect(html).toContain('>Someone, 2020: Life below</a>');
});

test('letters that mean something in HTML are written out', () => {
  const html = fillPage('<div data-why="few"></div>', { ...none, sourced: { few: { facts: [{ ...fact, title: 'A & <b>' }] } } });
  expect(html).toContain('A &amp; &lt;b&gt;');
});

test('an unknown why stops the build', () => { expect(() => fillPage('<div data-why="nope"></div>', none)).toThrow('nope'); });

const source: DataSource = { id: 'someone', name: 'Someone', use: 'They look at wombats.', credit: 'Someone & Sons.', url: 'https://example.org/' };
const [other, again]: Fact[] = [
  { ...fact, id: 'b', text: 'Wombats sleep.', url: 'https://example.org/b', title: 'Another: with all of its title', year: undefined, where: 'Page 2', checked: '2026-12-20' },
  { ...fact, id: 'c', text: 'Wombats eat grass.', where: 'Page 3' },
];
const told = { sourced: { few: { facts: [fact, other!] }, second: { facts: [again!] } }, sources: [source] };

test('a source has each of its pages once, with everything it told us and where it says so', () => {
  const html = fillPage('<div data-sources></div>', told);
  expect(html).toContain('<article class="fact" id="source-someone"><h3>Someone</h3>');
  expect(html).toContain('Someone &amp; Sons.');
  for (const link of ['<a href="https://example.org/a">A title</a>', '<a href="https://example.org/b">Another: with all of its title</a>']) expect(html.split(link)).toHaveLength(2);
  // What one page says stays together.
  const places = ['Wombats dig.', 'Page 1', 'Wombats eat grass.', 'Page 3', 'Wombats sleep.', 'Page 2'].map((words) => html.indexOf(words));
  expect(Math.min(...places)).toBeGreaterThan(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  expect(html).not.toContain('undefined');
});

test('what two panels both say is there once', () => {
  const html = fillPage('<div data-sources></div>', { ...told, sourced: { few: { facts: [fact] }, second: { facts: [{ ...fact, id: 'again' }] } } });
  expect(html.split('Wombats dig.')).toHaveLength(2);
});

test('a fact that nobody on the sources page told us stops the build', () =>
  expect(() => fillPage('<div data-sources></div>', { ...told, sources: [{ ...source, url: 'https://example.org/b' }] })).toThrow('https://example.org/a'));

test('a page can say since when every fact has been checked', () =>
  expect(fillPage('<span data-checked></span>', told)).toBe('20 December 2026'));
