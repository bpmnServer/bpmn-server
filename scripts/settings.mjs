// The settings page's tables (docs/docs/settings.md, "Everything .env can hold") from bpmn-web's settings schema
// (packages/bpmn-web/settings/settings.schema.json), so the page and the schema can not drift.
//
//   node scripts/settings.mjs            write the tables into the page
//   node scripts/settings.mjs --check    check only: the page out of date fails
//
// npm run features runs it too (and --check with --check). The rest of the page is written by hand.
//
// It also writes the commented settings of a sample's .env.example (EXAMPLES, and any file named with --example <path>),
// between two marker lines, so an example can not drift from the schema either. The lines above the markers are the sample's
// own (its port, its keys); a setting already written there is not repeated.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA = path.join(ROOT, 'packages', 'bpmn-web', 'settings', 'settings.schema.json');
const PAGE = path.join(ROOT, 'docs', 'docs', 'settings.md');
const START = '## Everything `.env` can hold';
const END = '## What `settings/config.ts` can hold';

/** The page's sections, in order: the schema's x-group, a title, and what is said before the table. */
const GROUPS = [
    ['server', 'The server'],
    ['database', 'The database *(host and engine)*'],
    ['engine', 'The engine'],
    ['access', 'Signing in and access'],
    ['api', 'REST APIs'],
    ['models', 'Models and connectors'],
    ['email', 'Email'],
    ['diagnostics', 'Diagnostics'],
    ['clients', 'Clients of the server',
        '`bpmn-mcp` and `bpmn-client`\'s command line read their own `.env`, from the folder they start in. An application\'s `.env` already works for them: they read `PORT`, `API_KEY` and `ADMIN_API_KEY` (above), and these.'],
];

const READS = { host: 'Host', engine: 'Engine', both: 'Both' };

/** The .env.example files this repository keeps (relative to the root). */
const EXAMPLES = ['apps/sampleApp/.env.example'];
/** Settings no example lists: a sample's own, or going (docs/design/configuration-inventory.md section 7, rows 6, 22, 23). */
const NOT_IN_EXAMPLE = new Set(['SERVE', 'DEMO_MODE', 'API_SERVICE_USER_NAME', 'API_SERVICE_USER_GROUPS']);
const BEGIN = '# --- from here: made from bpmn-web\'s settings schema by npm run features. Edit the schema, not these lines';
const END_LINE = '# --- to here';

/** The tables, from the schema: settings with the same description (and process) share a row. */
export function settingsTables(schema = JSON.parse(fs.readFileSync(SCHEMA, 'utf8'))) {
    const all = Object.entries(schema.properties).filter(([, s]) => s['x-where'] === 'env');
    // an old name (x-replaced-by): in the table of old names, after the others
    const env = all.filter(([, s]) => !s['x-replaced-by']);
    const old = all.filter(([, s]) => s['x-replaced-by']);
    const known = new Set(GROUPS.map(g => g[0]));
    const stray = env.filter(([, s]) => !known.has(s['x-group'])).map(([n]) => n);
    if (stray.length)
        throw new Error(`settings with a group the page does not have: ${stray.join(', ')}`);
    const out = [START, '', 'All are optional unless marked. Made from bpmn-web\'s settings schema',
        '([settings.schema.json](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-web/settings/settings.schema.json))',
        'by `npm run features`: edit the schema, not these tables.', ''];
    for (const [group, title, intro] of GROUPS) {
        const rows = new Map();
        for (const [name, s] of env.filter(([, s]) => s['x-group'] === group)) {
            const key = `${s['x-reads'] ?? ''}|${s.description ?? ''}`;
            if (!rows.has(key)) rows.set(key, { names: [], reads: s['x-reads'], description: s.description ?? '' });
            rows.get(key).names.push(name);
        }
        if (!rows.size) continue;
        const withReads = [...rows.values()].some(r => r.reads);
        out.push(`### ${title}`, '');
        if (intro) out.push(intro, '');
        out.push(withReads ? '| Setting | On | Means |' : '| Setting | Means |', withReads ? '|---|---|---|' : '|---|---|');
        for (const r of rows.values()) {
            const names = r.names.map(n => '`' + n + '`').join(', ');
            const means = r.description.replace(/\|/g, '\\|');
            out.push(withReads ? `| ${names} | ${READS[r.reads] ?? ''} | ${means} |` : `| ${names} | ${means} |`);
        }
        out.push('');
    }
    if (old.length) {
        out.push('### Old names, read until 4.0', '',
            'A server still reads these, and says at its start which of them its `.env` sets and what replaces each. A new name set wins over its old one.', '',
            '| Setting | Now | Means |', '|---|---|---|');
        for (const [name, s] of old.sort((a, b) => a[1]['x-replaced-by'].localeCompare(b[1]['x-replaced-by']) || a[0].localeCompare(b[0])))
            out.push(`| \`${name}\` | \`${s['x-replaced-by']}\` | ${(s.description ?? '').replace(/\|/g, '\\|')} |`);
        out.push('');
    }
    return out.join('\n');
}

/** One sentence of a setting's description, as a comment. */
const sentence = (s = '') => {
    const flat = s.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
    const parts = flat.split(/\.(?:\s|$)/).map(p => p.trim()).filter(Boolean);
    const first = parts[0] && parts[0].length < 24 && parts[1] ? parts[0] + '. ' + parts[1] : (parts[0] ?? '');
    return first.length > 150 ? first.slice(0, 147) + '...' : first;
};

/** An .env.example with its generated lines made again (and the settings in NOT_IN_EXAMPLE taken out of the lines above). */
export function exampleText(file, schema = JSON.parse(fs.readFileSync(SCHEMA, 'utf8'))) {
    const eol = file.includes('\r\n') ? '\r\n' : '\n';
    let lines = file.replace(/\r\n/g, '\n').split('\n');
    // the sample's own part: without the generated lines, and without a setting that is going
    let begin = lines.indexOf(BEGIN), end = lines.indexOf(END_LINE);
    let head, tail = [];
    if (begin >= 0 && end > begin) { head = lines.slice(0, begin); tail = lines.slice(end + 1); }
    else {
        const ops = lines.findIndex(l => l.startsWith('# --- Operations'));
        if (ops < 0) head = lines;
        else {
            head = lines.slice(0, ops);
            const own = lines.findIndex((l, i) => i > ops && /^# (A demonstration|No sign-in)/.test(l));
            tail = own < 0 ? [] : lines.slice(own);
        }
    }
    const strip = part => {
        const out = [];
        for (const line of part) {
            const m = line.match(/^#?\s*([A-Z][A-Z0-9_]+)=/);
            if (m && NOT_IN_EXAMPLE.has(m[1])) {
                while (out.length && /^#/.test(out[out.length - 1]) && !/^#\s*[A-Z][A-Z0-9_]+=/.test(out[out.length - 1])) out.pop();
                continue;
            }
            out.push(line);
        }
        return out;
    };
    head = strip(head); tail = strip(tail);
    while (head.length && head[head.length - 1] === '') head.pop();
    const known = new Set([...head, ...tail].map(l => l.match(/^#?\s*([A-Z][A-Z0-9_]+)=/)?.[1]).filter(Boolean));
    const env = Object.entries(schema.properties).filter(([n, s]) => s['x-where'] === 'env' && !known.has(n) && !NOT_IN_EXAMPLE.has(n) && !s['x-replaced-by']);
    const block = [BEGIN];
    for (const [group, title] of GROUPS) {
        const rows = env.filter(([, s]) => s['x-group'] === group);
        if (!rows.length) continue;
        block.push('# --- ' + title.replace(/\s*\*\(.*\)\*/, ''));
        let said = null;
        for (const [name, s] of rows.sort((a, b) => (a[1].description ?? '').localeCompare(b[1].description ?? '') || a[0].localeCompare(b[0]))) {
            const value = s.default !== undefined && typeof s.default !== 'object' && !s['x-secret'] ? String(s.default) : '';
            const says = sentence(s.description);
            if (says !== said) block.push('# ' + says);   // settings with one description share it
            said = says;
            block.push('#' + name + '=' + value);
        }
    }
    block.push(END_LINE);
    const out = [...head, '', ...block, ...(tail.length ? ['', ...tail.filter((l, i) => !(i === 0 && l === ''))] : [])];
    return (out.join('\n').replace(/\n+$/, '') + '\n').replace(/\n/g, eol);
}

/** The page with its tables replaced. */
export function settingsPage(page = fs.readFileSync(PAGE, 'utf8'), tables = settingsTables()) {
    const eol = page.includes('\r\n') ? '\r\n' : '\n';
    const text = page.replace(/\r\n/g, '\n');
    const start = text.indexOf(START), end = text.indexOf(END);
    if (start < 0 || end < start)
        throw new Error(`${PAGE}: the headings "${START}" and "${END}" are needed around the tables`);
    return (text.slice(0, start) + tables + '\n' + text.slice(end)).replace(/\n/g, eol);
}

/** Writes the page, or with check only says whether it is up to date. */
export function run(check = false, examples = []) {
    const problems = [];
    const now = fs.readFileSync(PAGE, 'utf8');
    const next = settingsPage(now);
    if (now !== next) {
        if (check) problems.push('docs/docs/settings.md: its tables differ from the settings schema: run npm run features');
        else fs.writeFileSync(PAGE, next);
    }
    for (const f of [...EXAMPLES.map(e => path.join(ROOT, e)), ...examples]) {
        if (!fs.existsSync(f)) continue;
        const had = fs.readFileSync(f, 'utf8'), made = exampleText(had);
        if (had === made) continue;
        if (check) problems.push(`${path.relative(ROOT, f)}: its generated settings differ from the schema: run npm run features`);
        else fs.writeFileSync(f, made);
    }
    return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2);
    const extra = args.flatMap((a, i) => a === '--example' && args[i + 1] ? [path.resolve(args[i + 1])] : []);
    const problems = run(args.includes('--check'), extra);
    for (const p of problems) console.error(p);
    process.exit(problems.length ? 1 : 0);
}
