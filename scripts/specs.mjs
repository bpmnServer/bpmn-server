// The specs catalog (docs/specs.yaml): the rules the engine follows, and the tests that verify them.
//
//   node scripts/specs.mjs            check, write docs/docs/specs.md
//   node scripts/specs.mjs --check    check only: a broken reference, a test naming no spec, or the page out of date fails
//
// A test names its spec in its title: "@spec:<id>" (the rule holds: the positive test), "@never:<id>" (what the rule
// forbids does not happen: the negative test). A spec that holds without a positive test, or that says `never` without a
// negative one, is a gap: listed on the page, not a failure, so the catalog can lead its tests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = path.join(ROOT, 'docs', 'specs.yaml');
const FEATURES = path.join(ROOT, 'docs', 'features.yaml');
const PAGE = path.join(ROOT, 'docs', 'docs', 'specs.md');
const REPO = 'https://github.com/bpmnServer/bpmn-server/blob/main/';
const STATUSES = ['holds', 'decision', 'open'];
const TEST_FOLDERS = ['packages/bpmn-server/test', 'packages/bpmn-web/test', 'apps/testSampleApp/test', 'apps/testSampleApp/processes'];
const TAG = /@(spec|never):([a-z0-9-]+)/g;
const BPMN_REF = /^(BPMN (tables? )?\d+\.\d|BPMN has no rule|Not BPMN)/;

export const load = () => YAML.parse(fs.readFileSync(CATALOG, 'utf8'));

/** Every test naming a spec: { id: { spec: [{file, title}], never: [...] } }, and the tags naming none. */
export function taggedTests() {
    const found = {};
    const walk = dir => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) { if (!['node_modules', 'dist', '.git'].includes(e.name)) walk(full); continue; }
            if (!/\.(m?js|ts|feature)$/.test(e.name)) continue;
            const file = path.relative(ROOT, full).replaceAll('\\', '/');
            for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
                if (!line.includes('@spec:') && !line.includes('@never:')) continue;
                // the test's title: the quoted string the tags are in, without them
                const title = (/(['`"])(.*?@(?:spec|never):.*?)\1/.exec(line)?.[2] ?? line.trim()).replace(TAG, '').trim();
                for (const [, kind, id] of line.matchAll(TAG)) ((found[id] ??= { spec: [], never: [] })[kind]).push({ file, title });
            }
        }
    };
    for (const dir of TEST_FOLDERS) if (fs.existsSync(path.join(ROOT, dir))) walk(path.join(ROOT, dir));
    return found;
}

/** The catalog's problems, each a line. */
export function check(catalog = load(), tagged = taggedTests()) {
    const problems = [];
    const features = new Set(YAML.parse(fs.readFileSync(FEATURES, 'utf8')).features.map(f => f.id));
    const ids = new Set();
    for (const s of catalog.specs) {
        const at = `spec ${s.id}`;
        if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) problems.push(`${at}: an id of lower-case words joined by -`);
        if (ids.has(s.id)) problems.push(`${at}: the id is used twice`);
        ids.add(s.id);
        if (!catalog.areas[s.area]) problems.push(`${at}: no area '${s.area}'`);
        if (!STATUSES.includes(s.status)) problems.push(`${at}: status is one of ${STATUSES.join(', ')}`);
        if (!s.rule) problems.push(`${at}: its rule`);
        if (!BPMN_REF.test(s.bpmn ?? '')) problems.push(`${at}: its bpmn, starting with the section it rests on (BPMN 13.2.4, BPMN table 13.3), 'BPMN has no rule' or 'Not BPMN'`);
        if (s.status !== 'holds' && !s.question) problems.push(`${at}: a ${s.status} says its question`);
        for (const f of s.feature ?? []) if (!features.has(f)) problems.push(`${at}: no feature '${f}' in docs/features.yaml`);
    }
    for (const [id, t] of Object.entries(tagged))
        if (!ids.has(id)) for (const { file, title } of [...t.spec, ...t.never]) problems.push(`${file}: "${title}" names no spec '${id}'`);
    return problems;
}

/** What each spec still lacks. */
export function gaps(catalog = load(), tagged = taggedTests()) {
    const out = { positive: [], negative: [], decision: [], open: [] };
    for (const s of catalog.specs) {
        const t = tagged[s.id] ?? { spec: [], never: [] };
        if (s.status === 'decision') out.decision.push(s);
        else if (s.status === 'open') out.open.push(s);
        else {
            if (!t.spec.length) out.positive.push(s);
            if (s.never && !t.never.length) out.negative.push(s);
        }
    }
    return out;
}

function page(catalog, tagged) {
    const testLink = ({ file, title }) => `[${path.basename(file).replace(/\.(test\.)?(m?js|ts|feature)$/, '')}](${REPO}${encodeURI(file)} "${title.replaceAll('"', "'")}")`;
    const links = list => [...new Map(list.map(t => [t.file, t])).values()].map(testLink).join(', ');
    const esc = s => String(s ?? '').replaceAll('|', '\\|');
    const g = gaps(catalog, tagged);
    const count = status => catalog.specs.filter(s => s.status === status).length;
    const lines = ['# Specs', '',
        'The rules the engine follows, one behaviour each, and the tests that verify them. [Features](features.md) say what',
        'BPMN Server does; specs say how it behaves. Made from [docs/specs.yaml](' + REPO + 'docs/specs.yaml) by `npm run specs`;',
        'edit the catalog, not this page. Each rule names, in italics, the BPMN section it rests on (numbered as in BPMN 2.0,',
        'formal/11-01-03), and where OWF differs from BPMN or BPMN leaves it to the engine.', '',
        'A test names the spec it verifies in its title: `@spec:<id>` shows the rule holding (**+**), `@never:<id>` shows that',
        'what the rule forbids does not happen (**−**). A **decision** is a rule proposed where the engine does otherwise today;',
        'its tests run as todo until it is decided.', '',
        `**${catalog.specs.length} specs:** ${count('holds')} hold, ${count('decision')} decisions, ${count('open')} open.`, ''];
    for (const [area, title] of Object.entries(catalog.areas)) {
        const specs = catalog.specs.filter(s => s.area === area);
        if (!specs.length) continue;
        lines.push(`## ${title}`, '', '| Spec | The rule | Never | Status | Tests + | Tests − |', '|---|---|---|---|---|---|');
        for (const s of specs) {
            const t = tagged[s.id] ?? { spec: [], never: [] };
            const status = s.status === 'holds' ? `holds${s.fixed ? ` (fixed ${s.fixed})` : ''}` : `**${s.status}**: ${esc(s.question)}`;
            const rule = `${esc(s.rule)}${s.bpmn ? ` *${esc(s.bpmn)}*` : ''}`;
            lines.push(`| \`${s.id}\` | ${rule} | ${esc(s.never)} | ${status} | ${links(t.spec)} | ${links(t.never)} |`);
        }
        lines.push('');
    }
    const ids = list => list.map(s => '`' + s.id + '`').join(', ') || 'none';
    lines.push('## Gaps', '',
        `- **Decisions for the product owner:** ${ids(g.decision)}`,
        `- **Open:** ${ids(g.open)}`,
        `- **Holds, no positive test:** ${ids(g.positive)}`,
        `- **Says never, no negative test:** ${ids(g.negative)}`, '');
    return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    const catalog = load(), tagged = taggedTests();
    const problems = check(catalog, tagged);
    for (const p of problems) console.error(p);
    const text = page(catalog, tagged);
    if (process.argv.includes('--check')) {
        const current = fs.existsSync(PAGE) ? fs.readFileSync(PAGE, 'utf8').replace(/\r\n/g, '\n') : '';
        if (current !== text) problems.push('docs/docs/specs.md is out of date: npm run specs');
        if (problems.length) { console.error(problems.at(-1)); process.exit(1); }
        console.log(`${catalog.specs.length} specs: the catalog and its tests agree`);
    } else {
        if (problems.length) process.exit(1);
        fs.writeFileSync(PAGE, text);
        const g = gaps(catalog, tagged);
        console.log(`${catalog.specs.length} specs; ${path.relative(ROOT, PAGE)} written; gaps: ${g.positive.length} with no positive test, ${g.negative.length} with no negative, ${g.decision.length} decisions, ${g.open.length} open`);
    }
}
