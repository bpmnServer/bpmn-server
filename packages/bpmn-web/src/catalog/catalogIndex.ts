/**
 * The catalog's index (docs/design/catalog.md): a models folder compiled into one file, `catalog.index.json`, so the
 * catalog's list never reads every model. It reads files only; no engine runs.
 *
 * Each model: its title, description, category and keywords (the model's own `owf:` attributes), the BPMN features it
 * uses, its parts (tests, logs, policies, mocks, a layout), each scenario of its tests with the state of its log
 * (`test-cases/<model>/<scenario>.json`: current, out of date, none), and its files with their hashes. Then `by`: the
 * models of each keyword, category, policy and feature, for the list's filters and their counts.
 *
 * Built again, an entry whose files have the same hashes is taken from the earlier index as it was: only a changed model
 * is parsed again.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
// that file alone: the engine's whole package takes seconds to load, and the index runs none of it
import { modelSummary, featureScenarios } from 'bpmn-server/dist/engine/ModelNeeds.js';
import { modelFeatures } from '../modelFeatures.js';
import { MODEL_FEATURES } from '../modelFeatureCatalog.js';
import { TEST_CASES_FOLDER, caseFileName, fingerprint } from '../testing/testCases.js';

export const CATALOG_INDEX_FILE = 'catalog.index.json';
export const CATALOG_INDEX_FORMAT = 'owf-catalog-index';

/** A scenario's log: its last run saved by the tests (test-cases/), and whether the model is still as it was then. */
export type LogState = 'current' | 'out of date' | 'none';

export interface CatalogScenario {
    log: LogState;
    /** how its last run came out, and when; none without a log */
    ok?: boolean;
    ranAt?: string;
}

export interface CatalogModel {
    title: string;
    description: string;
    category: string | null;
    keywords: string[];
    /** the BPMN features it uses (the feature catalog's names) */
    features: string[];
    parts: {
        /** its tests' scenarios */
        tests: number;
        /** the scenarios with a current log: the ones Simulate plays */
        logs: number;
        /** the policies it attaches (owf:policy) that the folder has */
        policies: string[];
        /** its own mocks (<model>.mocks.js) */
        mocks: boolean;
        /** a layout to draw its diagram from */
        diagram: boolean;
    };
    scenarios: Record<string, CatalogScenario>;
    /** its files, from the models folder, each with its sha1 */
    files: Record<string, string>;
}

export interface CatalogIndex {
    format: typeof CATALOG_INDEX_FORMAT;
    version: 1;
    built: string;
    models: Record<string, CatalogModel>;
    by: { keyword: Record<string, string[]>; category: Record<string, string[]>; policy: Record<string, string[]>; feature: Record<string, string[]> };
}

const sha1 = (content: Buffer | string) => crypto.createHash('sha1').update(content).digest('hex');
const exists = (file: string) => { try { return fs.statSync(file).isFile(); } catch { return false; } };
const sorted = (object: Record<string, any>) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

/** The policies a model's source attaches (owf:policy, on its process or its tasks, comma separated). */
export function attachedPolicies(source: string): string[] {
    return [...new Set([...String(source).matchAll(/owf:policy="([^"]+)"/g)].flatMap(m => m[1].split(',').map(p => p.trim()).filter(Boolean)))].sort();
}

/** A model's files, as paths in the folder (forward slashes): the model, its tests, diagram, mocks, policies, logs. */
function modelFiles(folder: string, name: string, source: string): string[] {
    const files = [`${name}.bpmn`];
    for (const own of [`${name}.feature`, `${name}.svg`, `${name}.mocks.js`])
        if (exists(path.join(folder, own))) files.push(own);
    for (const policy of attachedPolicies(source))
        for (const file of [`policies/${policy}.rules`, `policies/${policy}.rules.feature`])
            if (exists(path.join(folder, file))) files.push(file);
    const logs = path.join(folder, TEST_CASES_FOLDER, name);
    if (fs.existsSync(logs))
        for (const file of fs.readdirSync(logs).filter(f => f.endsWith('.json')).sort())
            files.push(`${TEST_CASES_FOLDER}/${name}/${file}`);
    return files;
}

/** A log's state and outcome (test-cases/<model>/<file>.json), the model's source hash being `modelHash`. */
function logOf(folder: string, name: string, scenario: string, modelHash: string): CatalogScenario {
    const file = path.join(folder, TEST_CASES_FOLDER, name, caseFileName(scenario));
    let log: any = null;
    try { log = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none, or not readable */ }
    if (log?.format !== 'owf-test-case') return { log: 'none' };
    return { log: log.modelHash === modelHash ? 'current' : 'out of date', ok: log.ok !== false, ranAt: String(log.ranAt ?? '') };
}

/** One model's entry, from its files. */
function modelEntry(folder: string, name: string, source: string, files: Record<string, string>): CatalogModel {
    const summary = modelSummary(source);
    const feature = path.join(folder, `${name}.feature`);
    const names = exists(feature) ? featureScenarios(fs.readFileSync(feature, 'utf8')) : [];
    const modelHash = fingerprint(source);
    const scenarios: Record<string, CatalogScenario> = {};
    for (const scenario of names) scenarios[scenario] = logOf(folder, name, scenario, modelHash);
    let features: string[] = [];
    try { features = modelFeatures(source, MODEL_FEATURES).map((f: any) => f.name).sort(); } catch { /* not readable: none */ }
    const policies = attachedPolicies(source).filter(p => files[`policies/${p}.rules`]);
    return {
        title: summary.processName || name, description: summary.description, category: summary.category, keywords: summary.keywords,
        features,
        parts: {
            tests: names.length, logs: Object.values(scenarios).filter(s => s.log === 'current').length, policies,
            mocks: !!files[`${name}.mocks.js`], diagram: /<(?:[\w-]+:)?BPMNDiagram\b/.test(source),
        },
        scenarios, files,
    };
}

/**
 * The index of a models folder. `previous`: an earlier index, whose entries are kept when their files are unchanged.
 * `built`: when, the earlier one's when nothing changed.
 */
export function buildCatalogIndex(folder: string, previous?: CatalogIndex | null): CatalogIndex {
    const models: Record<string, CatalogModel> = {};
    const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter(f => f.endsWith('.bpmn') && exists(path.join(folder, f))).map(f => f.slice(0, -'.bpmn'.length)) : [];
    for (const name of names.sort((a, b) => a.localeCompare(b))) {
        const source = fs.readFileSync(path.join(folder, `${name}.bpmn`), 'utf8');
        const files: Record<string, string> = {};
        for (const file of modelFiles(folder, name, source)) files[file] = sha1(fs.readFileSync(path.join(folder, file)));
        const known = previous?.models?.[name];
        models[name] = known && JSON.stringify(known.files) === JSON.stringify(files) ? known : modelEntry(folder, name, source, files);
    }
    const by: CatalogIndex['by'] = { keyword: {}, category: {}, policy: {}, feature: {} };
    const add = (table: Record<string, string[]>, key: string | null, name: string) => { if (key) (table[key] ??= []).push(name); };
    for (const [name, m] of Object.entries(models)) {
        m.keywords.forEach(k => add(by.keyword, k, name));
        add(by.category, m.category, name);
        m.parts.policies.forEach(p => add(by.policy, p, name));
        m.features.forEach(f => add(by.feature, f, name));
    }
    const index: CatalogIndex = {
        format: CATALOG_INDEX_FORMAT, version: 1, built: new Date().toISOString(), models,
        by: { keyword: sorted(by.keyword), category: sorted(by.category), policy: sorted(by.policy), feature: sorted(by.feature) },
    };
    if (previous && sameIndex(previous, index)) index.built = previous.built;
    return index;
}

/** Whether two indexes say the same, apart from when they were built. */
export function sameIndex(a: CatalogIndex | null, b: CatalogIndex | null): boolean {
    const content = (i: CatalogIndex | null) => i ? JSON.stringify({ ...i, built: '' }) : '';
    return !!a && !!b && content(a) === content(b);
}

/** The index file of a folder (catalog.index.json), or null when there is none or it is not one. */
export function readCatalogIndex(folder: string): CatalogIndex | null {
    try {
        const index = JSON.parse(fs.readFileSync(path.join(folder, CATALOG_INDEX_FILE), 'utf8'));
        return index?.format === CATALOG_INDEX_FORMAT ? index : null;
    }
    catch { return null; }
}

/**
 * The folder's index file brought up to date: written only when what it says changed. `check`: nothing written, and
 * the models that differ (an empty list: up to date).
 */
export function updateCatalogIndex(folder: string, { check = false } = {}): { changed: boolean; models: string[]; index: CatalogIndex } {
    const previous = readCatalogIndex(folder);
    const index = buildCatalogIndex(folder, previous);
    const changed = !sameIndex(previous, index);
    const models = !changed ? [] : [...new Set([...Object.keys(previous?.models ?? {}), ...Object.keys(index.models)])]
        .filter(name => JSON.stringify(previous?.models?.[name] ?? null) !== JSON.stringify(index.models[name] ?? null)).sort();
    if (changed && !check) fs.writeFileSync(path.join(folder, CATALOG_INDEX_FILE), JSON.stringify(index, null, 1) + '\n');
    return { changed, models, index };
}

/**
 * The files that say whether an index could have changed: every file in the folder, its policies/ and its test-cases/,
 * each by its time and size. Cheap: no file is read.
 */
export function catalogSignature(folder: string): string {
    const parts: string[] = [];
    const list = (dir: string, prefix: string) => {
        let entries: fs.Dirent[] = [];
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of entries) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (prefix === '' && (e.name === 'policies' || e.name === TEST_CASES_FOLDER)) list(full, `${e.name}/`);
                else if (prefix === `${TEST_CASES_FOLDER}/`) list(full, `${prefix}${e.name}/`);
            }
            else if (e.name !== CATALOG_INDEX_FILE) {
                try { const s = fs.statSync(full); parts.push(`${prefix}${e.name}:${s.mtimeMs}:${s.size}`); } catch { /* gone */ }
            }
        }
    };
    list(folder, '');
    return sha1(parts.sort().join('\n'));
}
