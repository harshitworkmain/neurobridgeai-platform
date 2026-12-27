/** Reads and writes the test tables (CSV), so every case can be opened, sorted and changed in a spreadsheet. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export type Row = Record<string, string>;
export const DATA = join(import.meta.dirname, 'data');
export const RESULTS = process.env.SCENARIO_RESULTS || 'docs/testing/results';

/** A backslash, a line break or an unseen character inside a cell is written as in JSON, so one row is always one line. */
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\\]/g;
const cell = (value: unknown) => {
    const text = (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value))
        .replace(HIDDEN, c => c === '\\' ? '\\\\' : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    return /[",]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
};
const plain = (text: string) => text.replace(/\\(\\|u[0-9a-f]{4})/g, (_, c: string) => c === '\\' ? '\\' : String.fromCharCode(parseInt(c.slice(1), 16)));

export function toCsv(rows: Record<string, unknown>[], columns = Object.keys(rows[0] ?? {})) {
    return [columns.join(','), ...rows.map(r => columns.map(c => cell(r[c])).join(','))].join('\n') + '\n';
}
export function fromCsv(text: string): Row[] {
    const lines = text.replace(/\r/g, '').split('\n').filter(Boolean)
        .map(line => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => plain((m[1] ?? m[2] ?? '').replaceAll('""', '"'))));
    const [names, ...rows] = lines;
    return rows.map(cells => Object.fromEntries(names.map((n, i) => [n, cells[i] ?? ''])));
}
export const table = (name: string) => fromCsv(readFileSync(join(DATA, `${name}.csv`), 'utf8'));
export function save(folder: string, name: string, rows: Record<string, unknown>[]) {
    const path = join(folder, `${name}.csv`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, toCsv(rows));
}

/** One checked thing. `expected` is written down before the platform is asked. */
export type Check = { area: string; id: string; scenario: string; source: 'made-up' | 'public' | 'rule'; expected: string; actual: string; pass: boolean };
export const checks: Check[] = [];
const show = (v: unknown) => typeof v === 'string' ? v : JSON.stringify(v) ?? 'nothing';
export function check(area: string, id: string, scenario: string, expected: unknown, actual: unknown, source: Check['source'] = 'made-up', pass = show(expected) === show(actual)) {
    checks.push({ area, id, scenario, source, expected: show(expected).slice(0, 300), actual: show(actual).slice(0, 300), pass });
    return pass;
}
