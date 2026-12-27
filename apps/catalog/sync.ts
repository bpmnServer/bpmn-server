// The catalog's models, laid out as the engine reads them. The catalog repository keeps a folder per process
// (processes/<industry>/<name>/: <name>.bpmn, its tests <name>.feature, its diagram, its .md) and its policies at its
// root (policies/); bpmn-server reads one flat folder of models, with their policies in policies/ beside them. So each
// process's files are copied into SERVED, flat, and policies/ beside them. The catalog itself is never written.
//
//   npm run sync        copy once and say what was copied
import fs from 'node:fs';
import path from 'node:path';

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

/** Copies the catalog into servedPath, replacing what was there. Two processes' files of the same name are refused. */
export function sync(catalog = catalogPath()): { models: number; policies: number; testCases: number } {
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
    const next = `${servedPath}.next`;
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

    fs.rmSync(servedPath, { recursive: true, force: true });
    fs.renameSync(next, servedPath);
    return { models: [...from.keys()].filter(n => n.endsWith('.bpmn')).length, policies, testCases };
}

/** Copies again when the catalog changes (a pull, an edit), a second after the last change. */
export function watch(catalog = catalogPath(), onCopied: (r: { models: number; policies: number; testCases: number }) => void = () => {}) {
    let timer: NodeJS.Timeout | undefined;
    const again = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            try { onCopied(sync(catalog)); }
            catch (e) { console.error(`catalog: not copied: ${e?.message ?? e}`); }
        }, 1000);
    };
    for (const d of ['processes', 'policies'].map(d => path.join(catalog, d)).filter(d => fs.existsSync(d)))
        fs.watch(d, { recursive: true }, again);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'sync.ts')) {
    const r = sync();
    console.log(`catalog: ${r.models} models and ${r.policies} policies, ${r.testCases} test cases from ${catalogPath()} into ${servedPath}`);
}
