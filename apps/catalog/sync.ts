// The catalog's models, laid out as the engine reads them. The catalog repository keeps a folder per process
// (processes/<industry>/<name>/: <name>.bpmn, its tests <name>.feature, its diagram, its .md) and its policies at its
// root (policies/); bpmn-server reads one flat folder of models, with their policies in policies/ beside them. So each
// process's files are copied into SERVED, flat, and policies/ beside them. The catalog itself is never written.
//
//   npm run sync        copy once and say what was copied
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ModelHistory } from 'bpmn-server';

const ROOT = import.meta.dirname;

/** The catalog checkout: CATALOG_PATH, else the catalog beside bpmn-server (../catalog from its folder). */
export const catalogPath = () => path.resolve(process.env.CATALOG_PATH || path.join(ROOT, '..', '..', '..', 'catalog'));

/** Where the engine reads the models: generated, never edited (a change in the model editor is lost at the next copy). */
export const servedPath = path.join(ROOT, '.served', 'processes');

/** A process's files the engine and the catalog page use. */
const SERVED = /\.(bpmn|feature|svg|dmn|md)$|\.dmn\.xml$/;

const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => !e.name.startsWith('.'))
    .flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);

/**
 * The catalog's release: the commit a release bundle was made from (its test-results.json), else the checkout's; none
 * when neither says. A kept version says it.
 */
export function releaseOf(catalog: string): string | null {
    try { return JSON.parse(fs.readFileSync(path.join(catalog, 'test-results.json'), 'utf8')).catalog.commit.slice(0, 7); } catch { /* not a bundle */ }
    try { return execFileSync('git', ['-C', catalog, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { return null; }
}

export type Copied = { models: number; policies: number; testCases: number; kept: number; keptPolicies: number };

/**
 * Copies the catalog into `into` (servedPath), replacing what was there. Two processes' files of the same name are refused.
 * The models' history is kept: the engine's  (.history/<name>/ in it, what the catalog's History tab lists),
 * carried over from the copy before, and a version more of each model this copy changed, kept by "catalog <release>";
 * the policies' the same, in policies/.history/<name>/.
 */
export async function sync(catalog = catalogPath(), into = servedPath): Promise<Copied> {
    const processes = path.join(catalog, 'processes');
    if (!fs.existsSync(processes))
        throw new Error(`No catalog at ${catalog} (no processes/ in it): set CATALOG_PATH to a checkout of the catalog repository`);

    const files = walk(processes).filter(f => SERVED.test(path.basename(f)));
    const from = new Map<string, string>();
    for (const f of files) {
        const name = path.basename(f);
        if (from.has(name)) throw new Error(`Two files are named ${name}: ${path.relative(catalog, from.get(name))} and ${path.relative(catalog, f)}`);
        from.set(name, f);
    }

    // built beside, then swapped in, so a running server never reads half a copy
    const next = `${into}.next`;
    fs.rmSync(next, { recursive: true, force: true });
    fs.mkdirSync(next, { recursive: true });
    for (const [name, f] of from) fs.copyFileSync(f, path.join(next, name));

    // a release bundle's test cases (processes/<industry>/<name>/test-cases/*.json, made by the try app's
    // catalog-bundle): each scenario's run, where bpmn-web reads them, test-cases/<model>/, to show and simulate
    let testCases = 0;
    for (const f of files.filter(f => f.endsWith('.bpmn'))) {
        const cases = path.join(path.dirname(f), 'test-cases');
        if (!fs.existsSync(cases)) continue;
        const to = path.join(next, 'test-cases', path.basename(f, '.bpmn'));
        fs.mkdirSync(to, { recursive: true });
        for (const c of fs.readdirSync(cases).filter(c => c.endsWith('.json'))) { fs.copyFileSync(path.join(cases, c), path.join(to, c)); testCases++; }
    }

    let policies = 0;
    const policiesDir = path.join(catalog, 'policies');
    if (fs.existsSync(policiesDir))
        for (const f of walk(policiesDir)) {
            const to = path.join(next, 'policies', path.relative(policiesDir, f));
            fs.mkdirSync(path.dirname(to), { recursive: true });
            fs.copyFileSync(f, to);
            if (f.endsWith('.rules')) policies++;
        }

    // the history so far, the models' and the policies', from the copy before
    for (const kept of ['.history', path.join('policies', '.history')])
        if (fs.existsSync(path.join(into, kept))) {
            fs.mkdirSync(path.dirname(path.join(next, kept)), { recursive: true });
            fs.renameSync(path.join(into, kept), path.join(next, kept));
        }

    fs.rmSync(into, { recursive: true, force: true });
    fs.renameSync(next, into);

    // a version of each model this copy changed (the first copy: each model's first version)
    const history = new ModelHistory(into), release = releaseOf(catalog);
    const models = [...from.keys()].filter(n => n.endsWith('.bpmn')).map(n => n.slice(0, -'.bpmn'.length));
    let versions = 0;
    for (const name of models)
        if (await history.keep(name, fs.readFileSync(path.join(into, `${name}.bpmn`), 'utf8'), release ? `catalog ${release}` : 'catalog')) versions++;
    // and of each policy this copy changed (its rules: policies/<Name>.rules)
    const policyHistory = new ModelHistory(path.join(into, 'policies'));
    let policyVersions = 0;
    for (const f of fs.existsSync(path.join(into, 'policies')) ? fs.readdirSync(path.join(into, 'policies')).filter(f => f.endsWith('.rules')) : [])
        if (await policyHistory.keep(f.slice(0, -'.rules'.length), fs.readFileSync(path.join(into, 'policies', f), 'utf8'), release ? `catalog ${release}` : 'catalog')) policyVersions++;
    return { models: models.length, policies, testCases, kept: versions, keptPolicies: policyVersions };
}

/** Copies again when the catalog changes (a pull, an edit), a second after the last change. */
export function watch(catalog = catalogPath(), onCopied: (r: Copied) => void = () => {}) {
    let timer: NodeJS.Timeout | undefined;
    const again = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            sync(catalog).then(onCopied, e => console.error(`catalog: not copied: ${e?.message ?? e}`));
        }, 1000);
    };
    for (const d of ['processes', 'policies'].map(d => path.join(catalog, d)).filter(d => fs.existsSync(d)))
        fs.watch(d, { recursive: true }, again);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'sync.ts')) {
    const r = await sync();
    console.log(`catalog: ${r.models} models and ${r.policies} policies, ${r.testCases} test cases from ${catalogPath()} into ${servedPath}; versions kept: ${r.kept} of models, ${r.keptPolicies} of policies`);
}
