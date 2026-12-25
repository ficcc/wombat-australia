import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import type { DataSource, Sourced } from '../content/schema.ts';
import { fillPage } from './pages.ts';

const content = <T>(name: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../content/${name}.json`, import.meta.url)), 'utf8')) as T;

/** Fills the pages with their sources while the site is built, so that they need no JavaScript. */
export const pagesPlugin = (): Plugin => ({
  name: 'wombat-pages',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => fillPage(html, { sourced: { ...content<Record<string, Sourced>>('parts'), ...content<Record<string, Sourced>>('story') }, sources: content<DataSource[]>('sources') }),
  },
});
