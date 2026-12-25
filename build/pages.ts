import type { DataSource, Fact, Sourced } from '../content/schema.ts';
import { longDay } from '../shared/dates.ts';

export interface Given { sourced: Record<string, Sourced>; sources: DataSource[] }

const LETTERS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const plain = (text: string): string => text.replace(/[&<>"]/g, (c) => LETTERS[c]!);

const link = (url: string, words: string): string => `<a href="${plain(url)}">${plain(words)}</a>`;
const by = (f: Fact): string => `${f.authors}${f.year ? `, ${f.year}` : ''}`;

/** In a panel the first half of a study's long title is enough. The sources page has all of it. */
const factLine = (f: Fact): string => `<p>${plain(f.text)} ${link(f.url, `${by(f)}: ${f.title.split(': ')[0]!}`)}</p>`;

/** The "How do we know?" panel. Made when the site is built, so it needs no JavaScript. */
function whyPanel({ facts, ours }: Sourced): string {
  return `<details class="why"><summary>How do we know?</summary><div>${facts.map(factLine).join('')}${ours ? `<p>${plain(ours)}</p>` : ''}</div></details>`;
}

/** Someone who told us things: their pages, and what each page says and where. A page with no facts of its own is only linked. */
function sourceItem(s: DataSource, facts: Fact[]): string {
  // Two panels may share a fact. Here it is told once.
  const each = facts.filter((f, i) => facts.findIndex((other) => other.url === f.url && other.text === f.text) === i);
  const pages = [...new Set(each.map((f) => f.url))].map((url) => each.filter((f) => f.url === url));
  const read = pages.length === 0 ? `<li>${link(s.url, s.name)}</li>` : pages.map(([f]) => `<li>${link(f!.url, f!.title)} <span class="small">${plain(by(f!))}</span></li>`).join('');
  const told = pages.map((page) => `${pages.length > 1 ? `<h4>${plain(page[0]!.title)}</h4>` : ''}<ul>${page.map((f) => `<li>${plain(f.text)} <span class="small">${plain(f.where)}</span></li>`).join('')}</ul>`).join('');
  return `<article class="fact" id="source-${s.id}"><h3>${plain(s.name)}</h3><div><p>${plain(s.use)}</p><ul class="read">${read}</ul><p class="small">${plain([s.credit, s.terms ?? ''].join(' ').trim())}</p>${told && `<details class="why"><summary>What it told us</summary><div class="told">${told}</div></details>`}</div></article>`;
}

/** Fills a page: the panels, the list of sources, and the day of the last check. */
export function fillPage(html: string, { sourced, sources }: Given): string {
  const facts = Object.values(sourced).flatMap((why) => why.facts);
  const listed = (): string => {
    const told = new Map(sources.map((s) => [s, [] as Fact[]]));
    for (const f of facts) {
      const from = sources.find((s) => f.url.startsWith(s.url));
      if (!from) throw new Error(`nobody on the sources page told us ${f.url}`);
      told.get(from)!.push(f);
    }
    return sources.map((s) => sourceItem(s, told.get(s)!)).join('');
  };
  return html
    .replace(/<div data-why="([^"]*)"><\/div>/g, (_, name: string) => {
      const why = sourced[name];
      if (!why) throw new Error(`nothing says how we know ${name}`);
      return whyPanel(why);
    })
    .replace(/<div data-sources><\/div>/g, listed)
    // The day of the fact that was checked longest ago.
    .replace(/<span data-checked><\/span>/g, () => longDay(facts.map((f) => f.checked).sort()[0]!));
}
