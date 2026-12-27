/** Keeps the documents in step with the code. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../../server/database/schema.ts';
import { routes } from '../../server/api/routes.ts';
import { all } from '../support/games.ts';

// Markdown inside a code folder is a template that a script fills in, not a page
const pages = ['README.md', ...readdirSync('docs', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.md') && !/[\\/]code[\\/]/.test(f)).map(f => join('docs', f))];
const read = (file: string) => readFileSync(file, 'utf8');
const anchor = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

test('every link and picture in the documents leads somewhere', () => {
    const broken = [];
    for (const page of pages) {
        const links = [...read(page).matchAll(/\]\(([^)\s]+)\)/g), ...read(page).matchAll(/<img src="([^"]+)"/g)].map(m => m[1]).filter(l => !/^[a-z]+:/.test(l));
        for (const link of links) {
            const [path, part] = link.split('#');
            const file = path ? join(dirname(page), path) : page;
            const headings = part && existsSync(file) ? [...read(file).matchAll(/^#+ (.+)$/gm)].map(m => anchor(m[1])) : [];
            if (!existsSync(file) || (part && !headings.includes(part))) broken.push(`${page}: ${link}`);
        }
    }
    assert.deepEqual(broken, []);
});

test('every table, game and count in the documents matches the code', () => {
    const tables = Object.values(schema).filter(x => is(x, PgTable)).map(x => getTableConfig(x as PgTable).name);
    const [model, master, architecture] = ['data-model.md', 'MASTER_CONTEXT.md', 'architecture.md'].map(f => read(join('docs', f)));
    assert.deepEqual(tables.filter(t => !model.includes(`| \`${t}\` |`)), [], 'missing from docs/data-model.md');
    assert.deepEqual(Object.keys(all).filter(g => !master.includes(`| \`${g}\` |`)), [], 'missing from docs/MASTER_CONTEXT.md');
    assert.ok(master.includes(`${tables.length} tables in the schema`), `docs/MASTER_CONTEXT.md must say ${tables.length} tables`);
    assert.ok(architecture.includes(`${routes.length} routes`), `docs/architecture.md must say ${routes.length} routes`);
});
