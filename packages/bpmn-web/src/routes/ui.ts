/**
 * The 3.9 product UI (/ui/): one shell of plain pages (packages/bpmn-web/ui), each drawn from JSON. Its data comes
 * from here, as the person signed in may read it; a page's sample file (ui/fixtures/<page>.json, `?fixture`) has
 * the same shape: the contract between a page and the server.
 *
 *   GET  /ui/data/me                the person and what they may open
 *   GET  /ui/data/workbench         the application's artifacts (the tree) and their tests, with each one's last result
 *   POST /ui/data/workbench/run     run the tests of a node of the tree (`node`) or one test (`test`); the workbench again
 *   GET  /ui/data/admin             the running system: the server, the cases by status, what failed or hangs, the locks,
 *                                   the outbox, the users and connectors (administrators)
 *   POST /ui/data/admin/action      retry a failed item, recover a hung one, release a lock (or all), retry or discard an
 *                                   outbox entry; the page again
 *   GET  /ui/tasks/data/tasklist.json   the Tasklist's data (ui/tasks, from the Tasklist prototype): the person's tasks,
 *                                   waiting and completed, each with its form, instructions and case; its sample file is
 *                                   ui/tasks/fixtures/tasklist.json (?fixture)
 *   POST /ui/tasks/data/tasks/:id/complete | /assign, /ui/tasks/data/start   what is done there, as the person
 *   GET  /ui/tasks/data/tasks/:id   a task's form and instructions, as the person sees them (ui/form.js: its pop-up)
 *   GET  /ui/tasks/data/directory   whom a task may be given to (ui/assign.js: the assignment's pop-up on any page)
 *   GET  /ui/tasks/data/diagrams/:process.svg   a process's diagram, as its guide shows it
 *   GET  /ui/data/catalog           the models, read only: each one's name, category, keywords, description, test scenarios
 *                                   and files (designers; on a site without sign-in, every visitor)
 *   GET  /ui/data/catalog/diagram/:name   a model's diagram (SVG)
 *   POST /ui/data/catalog/simulate  a scenario run apart, nothing kept: its steps and `runId`
 *   GET  /ui/data/catalog/run/:id   that run, as a case's page shows one (Simulate, a step's details), read-only
 *                                   `?format=json` returns the Model View's normalized selected-run data
 *   GET  /ui/data/catalog/report/:name    a model's report (the editor's Report tab's)
 *   GET  /ui/data/catalog/history/:name   a model's kept versions (the engine's model history, .history/<name>/)
 *   GET  /ui/data/catalog/history/:name/:version   one of them: the model as it was
 *   GET  /ui/data/catalog/policy/:name    a policy: what it is, its rules, its tests run here, the models that attach it
 *   GET  /ui/data/catalog/policy-history/:name[/:version]   a policy's kept versions (policies/.history/<name>/); one of them
 *   GET  /ui/data/catalog/take/:name?part=download|install|contribute   taking a model: its package, installing OWF, the catalog's PR
 *   GET  /ui/data/cases?status=&after=   the cases the person may see, newest first, a page at a time (the case itself:
 *                                   its page, /instanceDetails, framed)
 */
import express from 'express';
import FS from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Common } from './common.js';
import { uiHostRouter } from './uiHost.js';

/** The release of @omnibuilder/ui this server's copy is (ui/vendor/omnibuilder-ui/<it>/): its pages and its host app. */
export const UI_FRAMEWORK = '0.14.0';
import { readAppContract, APP_CONTRACT_FILE, verifyModel } from '../index.js';
import { modelDescription } from '../testing/modelCoverage.js';
import { listSuite, runSuite, type SuiteTest, type Which } from '../testing/suite.js';
import { listTestCases, readTestCase, caseFileName } from '../testing/testCases.js';
import { policySummaries, runPolicyTests } from './policyView.js';
import { rulePolicyNames, policyFileOf } from '../index.js';
import { ModelHistory } from 'bpmn-server';
import { adminDisabled, canDesign, isAdminGroups } from '../userAccess/roles.js';
import { ownUsers } from '../userAccess/UserManager.js';
import { outboxCounts, listOutbox, retryOutbox, discardOutbox, SecureUser } from '../index.js';
import { pageApi } from './api/pageClient.js';
import { asField } from './api/tasks.js';
import { caseTimeline } from './caseTimeline.js';
import { bpmnToSvg } from './bpmnToSvg.js';
import { notificationsOf, modelSummary, featureScenarios } from '../index.js';
import { rationaleSteps, itemStories } from '../testing/rationale.js';
import { planExport, buildPackage } from './modelPackage.js';
import { modelFeatures } from '../modelFeatures.js';
import { MODEL_FEATURES } from '../modelFeatureCatalog.js';

/**
 * The application's ui-shell.json says only the new pages (`classic: false`): its home (`/`) is the shell (/ui/), not
 * today's first page. Read each time, as the shell reads it.
 */
export function classicOff(): boolean {
    try { return JSON.parse(FS.readFileSync(path.resolve(process.env.UI_SHELL || 'ui-shell.json'), 'utf8'))?.classic === false; }
    catch { return false; }
}
/** OWF's places in the shell's menu (ui-shell.json's `places` names some of them: only those are offered). */
export const SHELL_PLACES = ['tasks', 'cases', 'analytics', 'workbench', 'testing', 'catalog', 'admin', 'settings'];
/**
 * A feature file with one of its scenarios (by name; the first when none matches): the lines before the first scenario
 * (the feature, a background) and that scenario's own. For Simulate: one scenario's run.
 */
export function oneScenario(source: string, name: string): string {
    const lines = String(source ?? '').split(/\r?\n/);
    const starts = lines.map((l, i) => /^\s*Scenario( Outline)?:/.test(l) ? i : -1).filter(i => i >= 0);
    if (!starts.length) return source;
    const at = starts.find(i => lines[i].replace(/^\s*Scenario( Outline)?:\s*/, '').trim() === String(name).trim()) ?? starts[0];
    // a scenario begins at its tags (@generated, @wip above it): they are its own, not the one before's
    const begin = (i: number) => { while (i > 0 && /^\s*@/.test(lines[i - 1])) i--; return i; };
    const next = starts.find(i => i > at);
    return [...lines.slice(0, begin(starts[0])), ...lines.slice(begin(at), next === undefined ? lines.length : begin(next))].join('\n');
}
const handler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const __dirname = import.meta.dirname;
const DMN_FILE = /\.dmn(\.xml)?$/i;
const VERSION = (() => { try { return JSON.parse(FS.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')).version; } catch { return ''; } })();

export interface TreeNode { id: string; name: string; kind?: string; href?: string; kids?: TreeNode[] }

/** A lifecycle step's state: not started, in progress, needs attention, done, not applicable; and its evidence. */
export interface Step { s: 'not' | 'prog' | 'attn' | 'done' | 'na'; ev: string }
export type Lifecycle = Record<'design' | 'develop' | 'test' | 'document' | 'review', Step>;
/** The model check's codes about what the application provides (services, connectors, scripts): Develop's; the rest Design's. */
const DEVELOP = /^(connector-|unknown-app-service|script-|job-|service-)/;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A step from problems found: errors need attention, warnings are in progress, none is done. */
function fromIssues(issues: { severity: string; message: string }[], done: string): Step {
    const errors = issues.filter(i => i.severity === 'error'), warnings = issues.filter(i => i.severity === 'warning');
    if (errors.length) return { s: 'attn', ev: `${plural(errors.length, 'error')}: ${errors[0].message}` };
    if (warnings.length) return { s: 'prog', ev: `${plural(warnings.length, 'warning')}: ${warnings[0].message}` };
    return { s: 'done', ev: done };
}
/** Test's step from an artifact's tests. */
function fromTests(tests: SuiteTest[]): Step {
    if (!tests.length) return { s: 'not', ev: 'No tests yet' };
    const failed = tests.filter(t => t.result === 'failed').length, notRun = tests.filter(t => t.result === 'not-run').length;
    if (failed) return { s: 'attn', ev: `${failed} of ${tests.length} fail` };
    if (notRun) return { s: 'prog', ev: `${tests.length - notRun} of ${tests.length} pass, ${notRun} not run` };
    return { s: 'done', ev: `${plural(tests.length, 'test')}, all pass` };
}

export class Ui extends Common {
    config() {
        const router = express.Router();
        const server = this.webApp.bpmnServer;
        const folder = () => server.configuration.definitionsPath;
        router.use(this.isAuthenticated);

        const may = (req) => ({
            design: canDesign(req.user),
            // the model catalog: designers, and a guest (GUEST_ACCESS: a visitor not signed in, on a catalog site)
            catalog: canDesign(req.user) || req.user?.guest === true,
            administer: !adminDisabled() && (process.env.REQUIRE_AUTHENTICATION === 'false' || isAdminGroups(req.user?.userGroups)),
        });
        const designers = (req, res, next) => may(req).design ? next() : res.status(403).json({ error: 'For designers' });
        const on = (req) => (name: string) => req.app.locals.addOnOn?.(name) !== false;
        const contract = () => readAppContract(server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE)).contract;

        /**
         * The application's place in the shell (ui-shell.json, in its folder: UI_SHELL to name another): its brand, its home,
         * its sections of pages (each shown framed, to whoever its `groups` name, or `may: design | administer`), and
         * whether today's pages are offered too (`classic`, default true). Read each time: an edit shows at the next load.
         */
        const shellOf = (req) => {
            let config: any = null;
            try { config = JSON.parse(FS.readFileSync(path.resolve(process.env.UI_SHELL || 'ui-shell.json'), 'utf8')); } catch { return null; }
            const groups: string[] = req.user?.userGroups ?? [];
            const mayHere = may(req);
            const shown = (p: any) => typeof p?.to === 'string' && p.to.startsWith('/') && !p.to.startsWith('//') && typeof p.label === 'string'
                && (!p.groups?.length || p.groups.some((g: string) => groups.includes(g)) || mayHere.administer)
                && (!p.may || (mayHere as any)[p.may]);
            const sections = (Array.isArray(config.sections) ? config.sections : [])
                .map((s: any) => ({ title: String(s.title ?? ''), pages: (Array.isArray(s.pages) ? s.pages : []).filter(shown).map((p: any) => ({ label: p.label, to: p.to })) }))
                .filter((s: any) => s.pages.length);
            const path_ = (v: any) => typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : null;
            // where work belongs (a project and its part): the application's tree of scopes (`source`, read by the page with
            // the person's session), and the case data fields that place a task in it (`from`: their values, joined by /)
            const scope = config.scope && path_(config.scope.source) && Array.isArray(config.scope.from) && config.scope.from.every((f: any) => typeof f === 'string')
                ? { label: typeof config.scope.label === 'string' ? config.scope.label : 'Scope', source: path_(config.scope.source), from: config.scope.from } : null;
            // home: an address, or one of the shell's own pages (#catalog); places: only these of OWF's places in the menu
            const home = typeof config.home === 'string' && /^#[a-z]+(\?.*)?$/.test(config.home) ? config.home : path_(config.home);
            const places = Array.isArray(config.places) && !mayHere.administer ? config.places.filter((p: any) => typeof p === 'string' && SHELL_PLACES.includes(p)) : null;
            // the site's home page (pages/welcome.js): what it is for, shown at a first visit until the visitor says not to
            const strings = (v: any): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v : []).filter((x: any) => typeof x === 'string' && x.trim());
            const w = config.welcome && typeof config.welcome === 'object' ? config.welcome : null;
            const welcome = w ? { title: typeof w.title === 'string' ? w.title : null, text: strings(w.text), points: strings(w.points),
                links: (Array.isArray(w.links) ? w.links : []).filter((l: any) => typeof l?.label === 'string' && typeof l.href === 'string'
                    && (/^https?:\/\/[^\s"'<>]+$/.test(l.href) || /^#[a-z]+(\?[^\s"'<>]*)?$/.test(l.href) || path_(l.href))).map((l: any) => ({ label: l.label, href: l.href })),
                start: typeof w.start === 'string' ? w.start : null } : null;
            return { brand: typeof config.brand === 'string' ? config.brand : null, home, account: path_(config.account), signOut: path_(config.signOut), welcome,
                classic: config.classic !== false,
                // menu: false (a catalog site): a guest has no menu; one signs in at /login, typed
                menu: config.menu !== false, sections, ...(scope ? { scope } : {}), ...(places ? { places } : {}) };
        };
        router.get('/data/me', (req: any, res) => res.json({
            userName: req.user?.userName, guest: req.user?.guest === true,
            // a viewer guest (GUEST_ACCESS=viewer): sees a designer's pages; changing anything asks them to sign in
            ...(req.user?.viewer === true ? { viewer: true } : {}), groups: req.user?.userGroups ?? [], may: may(req), version: VERSION,
            environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '',
            shell: shellOf(req),
        }));

        /** The tree: the artifacts of the models folder and the contract, by kind. */
        const tree = async (req): Promise<TreeNode[]> => {
            const dir = folder();
            const files = FS.existsSync(dir) ? FS.readdirSync(dir) : [];
            const leaf = (kind: string, name: string, href: string): TreeNode => ({ id: `${kind}:${name}`, name, kind, href });
            const c = contract();
            const connectors = await server.connectors?.list().catch(() => []) ?? [];
            return [
                { id: 'processes', name: 'Processes', kids: files.filter(f => f.endsWith('.bpmn')).map(f => f.slice(0, -5)).sort()
                    .map(n => leaf('model', n, `/model/edit/${encodeURIComponent(n)}`)) },
                { id: 'policies', name: 'Policies', kids: on(req)('policies') ? policySummaries(dir).map(p => leaf('policy', p.name, `/model/policy/${encodeURIComponent(p.name)}`)) : [] },
                { id: 'decisions', name: 'Decisions', kids: files.filter(f => DMN_FILE.test(f)).map(f => f.replace(DMN_FILE, '')).sort()
                    .map(n => leaf('decision', n, `/model/decision/${encodeURIComponent(n)}`)) },
                { id: 'connectors', name: 'Connectors', kids: connectors.map(k => leaf('connector', k.name || k.id, `/dashboard/connectors/${encodeURIComponent(k.id)}`)) },
                { id: 'integration', name: 'Application Integration', kids: [
                    ...(c?.apis ?? []).map(a => leaf('api', a.id, '/dashboard/integration')),
                    ...(c?.roles ?? []).map(r => leaf('role', r.title || r.name, '/dashboard/integration')),
                    ...(c?.pages ?? []).map(p => leaf('page', p.title || p.id, p.url)),
                ] },
            ];
        };
        // a model's check and description, again only when its file changed
        const checked = new Map<string, { mtime: number; issues: any[]; description: string }>();
        const checkOf = async (name: string) => {
            const file = path.join(folder(), name + '.bpmn');
            const mtime = FS.statSync(file).mtimeMs;
            let c = checked.get(name);
            if (!c || c.mtime !== mtime) {
                const source = FS.readFileSync(file, 'utf8');
                const result = await verifyModel(source, server, name).catch(error => ({ issues: [{ severity: 'error', code: 'unreadable', message: error.message }] }));
                c = { mtime, issues: result.issues ?? [], description: await modelDescription(source).catch(() => '') };
                checked.set(name, c);
            }
            return c;
        };
        /** Each artifact's lifecycle (design, develop, test, document, review), from what exists: its check, its tests, its description. */
        const lifecycles = async (req, nodes: TreeNode[], tests: (SuiteTest & { node: string })[]): Promise<Record<string, Lifecycle>> => {
            const out: Record<string, Lifecycle> = {};
            const summaries = new Map((on(req)('policies') ? policySummaries(folder()) : []).map(p => [p.name, p]));
            const na: Step = { s: 'na', ev: '' }, noReview: Step = { s: 'not', ev: 'No review yet' };
            for (const group of nodes) for (const n of group.kids ?? []) {
                const mine = tests.filter(t => t.node === n.id);
                if (n.kind === 'model') {
                    const c = await checkOf(n.name);
                    out[n.id] = {
                        design: fromIssues(c.issues.filter(i => !DEVELOP.test(i.code)), 'No problems in the check'),
                        develop: fromIssues(c.issues.filter(i => DEVELOP.test(i.code)), 'Its services and connectors are there'),
                        test: fromTests(mine),
                        document: c.description ? { s: 'done', ev: c.description.slice(0, 120) } : { s: 'not', ev: 'No description' },
                        review: noReview,
                    };
                }
                else if (n.kind === 'policy') {
                    const p: any = summaries.get(n.name);
                    out[n.id] = { design: !p ? na : p.errors ? { s: 'attn', ev: plural(p.errors, 'error') } : p.warnings ? { s: 'prog', ev: plural(p.warnings, 'warning') } : { s: 'done', ev: `Decides: ${(p.decides ?? []).join(', ') || 'its rules'}` },
                        develop: na, test: fromTests(mine), document: na, review: noReview };
                }
                else if (n.kind === 'decision')
                    out[n.id] = { design: { s: 'done', ev: 'Decision table' }, develop: na, test: fromTests(mine), document: na, review: noReview };
                else if (n.kind === 'connector')
                    out[n.id] = { design: na, develop: { s: 'done', ev: 'Added' }, test: { s: 'not', ev: 'Test its connection on its page' }, document: na, review: na };
                else
                    out[n.id] = { design: { s: 'done', ev: 'In the application contract' }, develop: na, test: na, document: na, review: na };
            }
            return out;
        };
        const workbench = async (req) => {
            const nodes = await tree(req);
            const tests = (await listSuite(server, folder(), req.session.suiteResults ?? {}, on(req))).map(t => ({ ...t, node: `${t.artifact.kind}:${t.artifact.name}` }));
            return {
                app: contract()?.name || 'This application',
                version: VERSION, environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '',
                tree: nodes, tests, lifecycle: await lifecycles(req, nodes, tests),
                runs: req.session.uiRuns ?? [],
            };
        };

        /**
         * The catalog (pages/catalog.js): every model of the folder, read only. Its name (the file's), its process's name and
         * documentation, its owf:category and owf:keywords (else its page's front matter: <name>.md), the BPMN features it uses (the feature catalog's), its tests'
         * scenarios (<name>.feature) and its files. Read again when a file changed. Who may read it: designers, and a guest
         * of a site that offers guests the catalog (GUEST_ACCESS: common.ts lets a guest reach the catalog's data only).
         */
        /**
         * A model's page (<name>.md beside it, as the catalog repository keeps one): its front matter's description, category
         * and tags, for what the model does not say itself. A value is a string, quoted ("…", as JSON) or not, or a list
         * ([a, "b c"]). No page, or none of these: nothing.
         */
        const pageFacts = (file: string): { description?: string; category?: string; tags?: string[] } => {
            let text: string;
            try { text = FS.readFileSync(path.join(folder(), file), 'utf8'); } catch { return {}; }
            const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
            if (!head) return {};
            const one = (v: string) => { v = v.trim(); if (v.startsWith('"')) try { return String(JSON.parse(v)); } catch { /* as written */ } return v.replace(/^'(.*)'$/, '$1'); };
            const facts: any = {};
            for (const line of head.split(/\r?\n/)) {
                const m = /^(description|category|tags):\s*(.*)$/.exec(line);
                if (!m || !m[2].trim()) continue;
                const v = m[2].trim();
                if (m[1] === 'tags') {
                    const inner = /^\[(.*)\]$/.exec(v)?.[1] ?? v;
                    facts.tags = [...new Set((inner.match(/"(?:[^"\\]|\\.)*"|[^,]+/g) ?? []).map(one).filter(Boolean))];
                }
                else facts[m[1]] = one(v);
            }
            return facts;
        };
        /** A policy's file, by its name: policies/<Name>.rules in the models folder, or null. */
        const policyFile = (name: string): string | null => {
            const n = String(name);
            if (!n || n !== path.basename(n) || n.startsWith('.') || !rulePolicyNames(folder()).includes(n)) return null;
            const file = policyFileOf(folder(), n);
            return file && FS.existsSync(file) ? file : null;
        };
        /** What a policy says it is: its comment above `Policy:`, as one paragraph. */
        const policyDescription = (name: string): string => {
            const file = policyFile(name);
            if (!file) return '';
            const lines: string[] = [];
            for (const line of FS.readFileSync(file, 'utf8').split(/\r?\n/)) {
                if (/^\s*#/.test(line)) lines.push(line.replace(/^\s*#\s?/, '').trim());
                else if (line.trim()) break;
            }
            return lines.join(' ').replace(/\s+/g, ' ').trim();
        };
        /** A policy's tests' last run here, kept while its files are as they were. */
        const policyRuns = new Map<string, { at: number; scenarios: { name: string; passed: boolean; failures: string[] }[] }>();
        const catalogReaders = (req, res, next) => may(req).catalog ? next() : res.status(403).json({ error: 'For designers' });
        const summaries = new Map<string, { at: number; entry: any }>();
        const catalog = () => {
            const dir = folder();
            const files = FS.existsSync(dir) ? FS.readdirSync(dir) : [];
            const has = new Set(files);
            // a policy changed: the models are read again (their policies' files)
            const policiesAt = (() => { try { return FS.readdirSync(path.join(dir, 'policies')).reduce((t, f) => t + mtime(path.join('policies', f)), 0); } catch { return 0; } })();
            const mtime = (f: string) => { try { return FS.statSync(path.join(dir, f)).mtimeMs; } catch { return 0; } };
            const models = files.filter(f => f.endsWith('.bpmn')).map(file => {
                const name = file.slice(0, -'.bpmn'.length), feature = `${name}.feature`;
                const page = `${name}.md`;
                const at = mtime(file) + (has.has(feature) ? mtime(feature) : 0) + (has.has(page) ? mtime(page) : 0) + policiesAt + mtime(path.join('test-cases', name))
                    + (() => { try { return FS.readdirSync(path.join(dir, 'test-cases', name)).reduce((t, f) => t + mtime(path.join('test-cases', name, f)), 0); } catch { return 0; } })();
                const known = summaries.get(name);
                if (known?.at === at) return known.entry;
                const source = FS.readFileSync(path.join(dir, file), 'utf8');
                // what the model says of itself, else what its page says
                const own = modelSummary(source), facts = has.has(page) ? pageFacts(page) : {};
                const summary = { ...own, description: own.description || facts.description || '', category: own.category ?? facts.category ?? null,
                    keywords: own.keywords.length ? own.keywords : facts.tags ?? [] };
                const scenarios = has.has(feature) ? featureScenarios(FS.readFileSync(path.join(dir, feature), 'utf8')) : [];
                let features: string[] = [];
                try { features = modelFeatures(source, MODEL_FEATURES).map((f: any) => f.name); } catch { /* not readable: none */ }
                // the policies it attaches (owf:policy on its tasks or its process: policies/<Name>.rules), with their tests
                const policies = [...new Set([...source.matchAll(/owf:policy="([^"]+)"/g)].flatMap(m => m[1].split(',').map(p => p.trim()).filter(Boolean)))]
                    .filter(p => FS.existsSync(path.join(dir, 'policies', `${p}.rules`))).sort();
                const policyFiles = policies.flatMap(p => [`policies/${p}.rules`, ...(FS.existsSync(path.join(dir, 'policies', `${p}.rules.feature`)) ? [`policies/${p}.rules.feature`] : [])]);
                // how each scenario last ran, as the catalog shipped it (test-cases/<model>/: a release bundle's runs), and
                // whether its model is still the one it ran
                const tested = Object.fromEntries(listTestCases(dir, name).map(c => [c.scenario, { ok: c.ok, ranAt: c.ranAt, current: c.current }]));
                const entry = { name, title: summary.processName || name, description: summary.description, category: summary.category,
                    keywords: summary.keywords, features, scenarios, policies, tested,
                    files: [file, ...(has.has(feature) ? [feature] : []), ...(has.has(`${name}.svg`) ? [`${name}.svg`] : []), ...policyFiles] };
                summaries.set(name, { at, entry });
                return entry;
            }).sort((a, b) => a.title.localeCompare(b.title));
            // the try site (TRY_URL): a model's "Try" opens it there, which reads it from here (its CATALOG_URL: /catalog.json)
            // the policies (policies/<Name>.rules): each with what it says it is and the models that attach it
            const policies = rulePolicyNames(dir).map(name => ({ name, description: policyDescription(name),
                models: models.filter((m: any) => m.policies.includes(name)).map((m: any) => m.name) }));
            return { models, policies, tryUrl: /^https?:\/\//.test(process.env.TRY_URL ?? '') ? process.env.TRY_URL.replace(/\/+$/, '') : null };
        };
        const modelFile = (name: string) => {
            const file = `${path.basename(String(name))}.bpmn`;
            return FS.existsSync(path.join(folder(), file)) ? file : null;
        };
        router.get('/data/catalog', catalogReaders, handler(async (req, res) => res.json(catalog())));
        // a model's diagram, for the catalog page (its process's, as the model page draws it)
        router.get('/data/catalog/diagram/:name', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.params.name);
            if (!modelFile(name)) return res.status(404).send('');
            // a model saved without its picture (copied into the folder): drawn from its source, as the model page does
            let svg = null;
            try { svg = await server.definitions.getSVG(name); } catch { /* none kept */ }
            if (!svg) try { svg = await bpmnToSvg(await server.definitions.getSource(name)); } catch { /* not drawable */ }
            if (!svg) return res.status(404).send('');
            res.type('image/svg+xml').send(svg);
        }));
        // one of a model's files (its .bpmn, .feature, .svg; a policy it attaches, policies/<Name>.rules and its tests): to
        // download, or for the try site to fetch
        /**
         * This server's models as a model catalog (catalog.json, format bpmn-server-catalog): what another server's CATALOG_URL
         * reads, to browse and import them (Design ▸ Catalog) and to open one (a try site's from-catalog). Each model under its
         * file's name, its files by this catalog's file route.
         */
        router.get('/catalog.json', catalogReaders, handler(async (req: any, res) => {
            const file = (f: string) => `ui/data/catalog/file/${encodeURIComponent(f)}`;
            const { models } = catalog();
            res.json({ format: 'bpmn-server-catalog', version: 1, updated: new Date().toISOString(),
                entries: models.map((m: any) => ({ id: m.name, name: m.name, title: m.title, description: m.description, tags: m.keywords,
                    category: m.category, bpmn: file(`${m.name}.bpmn`),
                    svg: m.files.includes(`${m.name}.svg`) ? file(`${m.name}.svg`) : null,
                    feature: m.files.includes(`${m.name}.feature`) ? file(`${m.name}.feature`) : null })) });
        }));
        router.get('/data/catalog/file/:file', catalogReaders, handler(async (req: any, res) => {
            const m = /^(policies\/)?([^/\\]+)$/.exec(String(req.params.file));
            const file = m?.[2] ?? '', sub = m?.[1] ? 'policies' : '';
            const full = path.join(folder(), sub, file);
            const kinds = sub ? /\.rules(\.feature)?$/ : /\.(bpmn|feature|svg)$/;
            if (!m || file.startsWith('.') || !kinds.test(file) || !FS.existsSync(full)) return res.status(404).json({ error: 'No such file' });
            res.download(full, file, { dotfiles: 'allow' });     // the catalog app serves from .served/: a dot folder
        }));
        // a model as an OWF package (.zip: the model, what it needs, its tests and diagram), for Import on any OWF site
        router.get('/data/catalog/package/:name', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.params.name);
            if (!modelFile(name)) return res.status(404).json({ error: 'No such model' });
            const chosen = [`process:${name}`];
            const plan = await planExport(server, chosen, { dependencies: true, companions: true, cases: false, admin: false });
            const zip: Buffer = buildPackage(server, plan, chosen, 'catalog');
            res.attachment(`${name}.owf.zip`).type('application/zip').send(zip);
        }));
        /**
         * Simulate a model's scenario: run it in an engine of its own, in memory (its services stubbed by the scenario, as
         * its tests are), nothing kept, and answer the steps it took, in order, for the page to play on the diagram. One at a
         * time (a small site's memory); the site's own models, cases and settings untouched.
         */
        let simulating: Promise<any> = Promise.resolve();
        router.post('/data/catalog/simulate', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.body?.name ?? ''), scenario = String(req.body?.scenario ?? '');
            const feature = path.join(folder(), `${path.basename(name)}.feature`);
            if (!modelFile(name) || !FS.existsSync(feature)) return res.status(404).json({ error: 'No such model, or it has no tests' });
            // a shipped run of this scenario (test-cases/), of the model as it is: shown as it ran, with its logs, not run
            // again; `live` asks for a new run
            const shipped = req.body?.live ? null : readTestCase(folder(), path.basename(name), caseFileName(scenario).slice(0, -'.json'.length));
            if (shipped?.current && shipped.scenario === scenario) return res.json(recordedRun(name, shipped));
            const run = simulating.then(() => simulate(name, scenario, FS.readFileSync(feature, 'utf8')));
            simulating = run.catch(() => null);
            res.json(await run);
        }));
        /**
         * The runs Simulate made, kept in memory a short while (the newest RUNS_KEPT, for RUN_TTL) for the case page to show
         * one: GET /ui/data/catalog/run/:id renders it as a case's page (renderInstance), read-only, its Simulate (popups, a
         * node's details) the same as any case's. Never in the database.
         */
        const RUNS_KEPT = 30, RUN_TTL = 60 * 60 * 1000;
        const runs = new Map<string, { at: number; instance: any; testCase: any }>();
        const stepsOf = (instance: any) => (instance?.items ?? []).filter((i: any) => i.seq != null).sort((a: any, b: any) => a.seq - b.seq)
            .map((i: any) => ({ elementId: i.elementId, name: i.name ?? null, type: i.type, status: i.status }));
        const recordedRun = (name: string, c: any) => {
            const instance = { ...c.instance, source: c.source };
            const runId = keepRun(instance, { model: name, scenario: c.scenario, ranAt: c.ranAt, ok: c.ok, error: c.error ?? null, current: true, catalog: true, recorded: true });
            return { scenario: c.scenario, ok: c.ok, error: c.error ?? null, status: instance.status ?? null, steps: stepsOf(instance), runId, recorded: { ranAt: c.ranAt } };
        };
        const keepRun = (instance: any, testCase: any) => {
            const id = crypto.randomUUID();
            const now = Date.now();
            for (const [k, r] of runs) if (now - r.at > RUN_TTL) runs.delete(k);
            runs.set(id, { at: now, instance, testCase });
            while (runs.size > RUNS_KEPT) runs.delete(runs.keys().next().value);
            return id;
        };
        router.get('/data/catalog/run/:id', catalogReaders, handler(async (req: any, res) => {
            const run = runs.get(String(req.params.id));
            if (!run) return res.status(404).send('This run is no longer kept: simulate it again.');
            if (req.query.format === 'json') {
                const instance = structuredClone(run.instance);
                const items = instance.items ?? [];
                const logs = instance.logs ?? [];
                return res.json({
                    id: String(req.params.id),
                    label: run.testCase?.scenario ?? run.testCase?.name ?? instance.name,
                    kind: 'simulation',
                    status: instance.status ?? 'unknown',
                    ...(run.testCase?.ok == null ? {} : { passed: !!run.testCase.ok }),
                    selectedRun: {
                        id: String(req.params.id),
                        instance,
                        items,
                        logs,
                        rationale: rationaleSteps(logs, items, instance.startedAt),
                        // each item's what and why, as the case page's items show them (the pages' Simulate and items read them)
                        stories: itemStories(rationaleSteps(logs, items, instance.startedAt), items),
                        timeline: caseTimeline({ instance, items, logs, notifications: [] }),
                        data: instance.data ?? {},
                    },
                });
            }
            const { renderInstance } = await import('./workflow.js');
            return renderInstance(req, res, structuredClone(run.instance), undefined, run.testCase);
        }));
        // a model's report, as the editor's Report tab and a case's page show it (report/view.js), for the catalog's Report tab
        router.get('/data/catalog/report/:name', catalogReaders, handler(async (req: any, res) => {
            const file = modelFile(String(req.params.name));
            if (!file) return res.status(404).send('No such model');
            res.render('catalogReport', { title: file.slice(0, -5), modelJson: JSON.stringify(FS.readFileSync(path.join(folder(), file), 'utf8')).replace(/</g, '\\u003c') });
        }));
        /**
         * Taking a model (views/takeModel.pug): download it for an install you have (its package) or a new one, install
         * OWF to run it (@omniworkflow/owf), or contribute it to the catalog (a pull request on CATALOG_REPO_URL, by
         * GitHub's upload page: GitHub makes the contributor's copy and the pull request). ?part= one of them.
         */
        router.get('/data/catalog/take/:name', catalogReaders, handler(async (req: any, res) => {
            const entry = catalog().models.find((m: any) => m.name === path.basename(String(req.params.name)));
            if (!entry) return res.status(404).send('No such model');
            const part = ['download', 'install', 'contribute'].includes(String(req.query.part)) ? String(req.query.part) : null;
            const repo = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(process.env.CATALOG_REPO_URL ?? '')
                ? process.env.CATALOG_REPO_URL : 'https://github.com/omniWorkflow/catalog';
            res.render('takeModel', { title: entry.title, name: entry.name, files: entry.files.filter((f: string) => !f.endsWith('.svg')), part, repo,
                // the catalog's Contribute: a model of the reader's own, not this one (already in it)
                yours: req.query.yours != null,
                // a change to it: opened on the try site (TRY_URL), where there is one
                tryUrl: /^https?:\/\//.test(process.env.TRY_URL ?? '') ? process.env.TRY_URL.replace(/\/+$/, '') : null });
        }));
        /**
         * A model's history, for the catalog's History tab: its versions as the engine keeps them (.history/<name>/ in the
         * models folder, the editor's History tab's), newest first; a catalog site keeps one each time a release changes the
         * model (apps/catalog's sync). And a version, to read: the model as it was.
         */
        router.get('/data/catalog/history/:name', catalogReaders, handler(async (req: any, res) => {
            const file = modelFile(String(req.params.name));
            if (!file) return res.status(404).json({ error: 'No such model' });
            res.json({ versions: await server.definitions.history?.(file.slice(0, -5)) ?? [] });
        }));
        /**
         * A policy, for the catalog's policy page: what it says it is, its rules (its text), its tests run here (each scenario
         * passed or not, and why), the models that attach it, its files.
         */
        router.get('/data/catalog/policy/:name', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.params.name), file = policyFile(name);
            if (!file) return res.status(404).json({ error: 'No such policy' });
            const feature = file.replace(/\.rules$/, '.rules.feature'), common = path.join(folder(), 'common.rules');
            const mtime = (f: string) => { try { return FS.statSync(f).mtimeMs; } catch { return 0; } };
            const at = mtime(file) + mtime(feature) + mtime(common);
            let run = policyRuns.get(name);
            if (run?.at !== at) {
                const scenarios = (await runPolicyTests(folder(), name)).map(x => ({ name: x.name, passed: x.ok, failures: x.ok ? [] : String(x.error ?? '').split('; ').filter(Boolean) }));
                policyRuns.set(name, run = { at, scenarios });
            }
            const models = catalog().models.filter((m: any) => m.policies.includes(name)).map((m: any) => ({ name: m.name, title: m.title }));
            res.json({ name, description: policyDescription(name), source: FS.readFileSync(file, 'utf8'), models,
                tests: { scenarios: run.scenarios, ranAt: new Date().toISOString() },
                files: [`policies/${name}.rules`, ...(FS.existsSync(feature) ? [`policies/${name}.rules.feature`] : [])] });
        }));
        /** A policy's history: its kept versions (policies/.history/<name>/, as a model's), newest first; and one of them. */
        const policyHistory = () => new ModelHistory(path.join(folder(), 'policies'));
        router.get('/data/catalog/policy-history/:name', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.params.name);
            if (!policyFile(name)) return res.status(404).json({ error: 'No such policy' });
            res.json({ versions: await policyHistory().list(name) });
        }));
        router.get('/data/catalog/policy-history/:name/:version', catalogReaders, handler(async (req: any, res) => {
            const name = String(req.params.name);
            const version = /^\d+$/.test(String(req.params.version)) ? Number(req.params.version) : NaN;
            const source = policyFile(name) && !Number.isNaN(version) ? await policyHistory().source(name, version) : null;
            if (source == null) return res.status(404).send('No such version');
            res.type('text/plain').send(source);
        }));
        router.get('/data/catalog/history/:name/:version', catalogReaders, handler(async (req: any, res) => {
            const file = modelFile(String(req.params.name));
            const version = /^\d+$/.test(String(req.params.version)) ? Number(req.params.version) : NaN;
            const source = file && !Number.isNaN(version) ? await server.definitions.historySource?.(file.slice(0, -5), version) : null;
            if (source == null) return res.status(404).send('No such version');
            res.type('application/xml').send(source);
        }));
        const simulate = async (name: string, scenario: string, featureSource: string) => {
            const web: any = await import('../index.js');
            const dir = FS.mkdtempSync(path.join(os.tmpdir(), 'owf-simulate-'));
            for (const f of FS.readdirSync(folder())) if (/\.(bpmn|dmn)$|\.dmn\.xml$/.test(f)) FS.copyFileSync(path.join(folder(), f), path.join(dir, f));
            // its policies, as on a site (policies/, common.rules): the run decides as it would there
            if (FS.existsSync(path.join(folder(), 'policies'))) FS.cpSync(path.join(folder(), 'policies'), path.join(dir, 'policies'), { recursive: true });
            if (FS.existsSync(path.join(folder(), 'common.rules'))) FS.copyFileSync(path.join(folder(), 'common.rules'), path.join(dir, 'common.rules'));
            const store = new web.MemoryDocumentStore();
            const logger = () => new web.Logger({ toConsole: false });
            class Stubbed extends web.WebAppDelegate { async getServicesProvider() { return {}; } }
            const configuration = web.webConfiguration({ definitionsPath: dir + path.sep, timers: { precision: 1000, pollInterval: 0 }, documentStore: () => store, logger }, Stubbed);
            const sim = new web.BPMNServer(configuration, logger(), { cron: false });
            try {
                await sim.ready; await sim.dataStore.install(); await sim.definitions.rebuild();
                const [report] = await web.runFeature(sim, oneScenario(featureSource, scenario), `${name}.feature`);
                const run = report?.elements?.[0];
                if (!run) return { scenario, ok: false, error: 'No such scenario', steps: [] };
                const failed = run.steps.find((s: any) => s.result.status === 'failed');
                const instance = run.instances?.[0] ? await sim.dataStore.findInstance({ id: run.instances[0] }, 'full') : null;
                const steps = stepsOf(instance);
                const ok = !failed && run.steps.every((s: any) => s.result.status === 'passed');
                const error = failed ? String(failed.result.error_message ?? '').split('\n')[0] : null;
                // the run, for the case page to show (GET /data/catalog/run/:id)
                const runId = instance ? keepRun(JSON.parse(JSON.stringify(instance)),
                    { model: name, scenario: run.name, ranAt: new Date().toISOString(), ok, error, current: true, catalog: true }) : null;
                return { scenario: run.name, ok, error, status: instance?.status ?? null, steps, runId };
            }
            finally {
                try { await sim.shutdown?.(); } catch { /* gone */ }
                FS.rmSync(dir, { recursive: true, force: true });
            }
        };
        router.get('/data/workbench', designers, handler(async (req, res) => res.json(await workbench(req))));

        // run a node's tests (the root: all; a group: each of its artifacts'; an artifact: its own) or one test
        router.post('/data/workbench/run', designers, handler(async (req, res) => {
            const { node, test } = req.body ?? {};
            const tests: SuiteTest[] = await listSuite(server, folder(), req.session.suiteResults ?? {}, on(req));
            const runs: Which[] = [];
            const one = tests.find(t => t.id === test);
            if (one) runs.push(one.category === 'process' ? { model: one.artifact.name, test: one.name } : { [one.artifact.kind]: one.artifact.name });
            else if (!node || node === 'root') runs.push({});
            else {
                const [kind, ...rest] = String(node).split(':'), name = rest.join(':');
                const artifacts = name ? [{ kind, name }] : [...new Map(tests.filter(t => ({ processes: 'model', policies: 'policy', decisions: 'decision' } as any)[kind] === t.artifact.kind)
                    .map(t => [t.artifact.name, { kind: t.artifact.kind, name: t.artifact.name }])).values()];
                for (const a of artifacts) if (['model', 'policy', 'decision'].includes(a.kind)) runs.push({ [a.kind]: a.name });
            }
            let passed = 0, failed = 0;
            const kept = req.session.suiteResults ??= {};
            for (const which of runs) {
                const r = await runSuite(server, folder(), which, req.user?.userName, kept, on(req));
                passed += r.passed; failed += r.failed;
            }
            const scope = one ? one.name : !node || node === 'root' ? 'All' : String(node).split(':').slice(1).join(':') || String(node);
            (req.session.uiRuns ??= []).unshift({ at: new Date().toISOString(), scope, passed, failed, by: req.user?.userName, version: VERSION,
                environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '' });
            req.session.uiRuns.splice(20);
            res.json({ ...(await workbench(req)), ran: { scope, passed, failed } });
        }));

        // ---- Administration: the running system (what the Administration dashboard shows, as JSON)
        const admins = (req, res, next) => may(req).administer ? next() : res.status(403).json({ error: 'For administrators' });
        const admin = async () => {
            const counts: Record<string, number> = {};
            for (const status of ['running', 'end', 'terminated', 'error'])
                counts[status] = await server.dataStore.countInstances({ status });
            counts.waiting = await server.dataStore.countInstances({ 'items.status': 'wait' });
            const item = (i: any) => ({ id: i.id, instanceId: i.instanceId, process: i.processName ?? '', element: i.name || i.elementId,
                startedAt: i.startedAt ?? null, error: (i.statusDetails as any)?.error ?? null });
            const failed = (await server.dataStore.findItems({ 'items.status': 'error' })).slice(0, 50).map(item);
            const hung = (await server.dataStore.findItems({ 'items.status': 'start' })).slice(0, 50).map(item);
            const locks = (await server.dataStore.locker.list()).map((l: any) => ({ id: l.id, time: l.time, server: l.server ?? null }));
            const outbox = { counts: await outboxCounts(server), problems: (await listOutbox(server, { limit: 100 }))
                .filter((e: any) => ['failed', 'dead'].includes(e.status)).slice(0, 30)
                .map((e: any) => ({ key: e.key, kind: e.kind, status: e.status, instanceId: e.instanceId ?? null, attempts: e.attempts ?? 0, error: e.error ?? e.lastError ?? null, at: e.at ?? e.updatedAt ?? null })) };
            const own = ownUsers(this.webApp.userManager);
            const users = own ? (await own.listUsers()).map((u: any) => ({ userName: u.userName, email: u.email ?? '', groups: u.userGroups ?? [] })) : null;
            const connectors = (await server.connectors?.list().catch(() => []) ?? []).map((c: any) => ({ id: c.id, name: c.name, enabled: c.enabled !== false }));
            return {
                server: { bpmnWeb: VERSION, node: process.version, uptimeSeconds: Math.round(process.uptime()), models: folder(),
                    serverId: process.env.SERVER_ID || '', environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '' },
                counts, failed, hung, locks, outbox, users, connectors,
            };
        };
        router.get('/data/admin', admins, handler(async (req, res) => res.json(await admin())));
        router.post('/data/admin/action', admins, handler(async (req, res) => {
            const { act, id, instanceId } = req.body ?? {};
            const user = new SecureUser({ userName: req.user.userName, userGroups: req.user.userGroups, tenantId: req.user.tenantId });
            let done: string;
            try {
                if (act === 'retry') { await server.engine.retry({ 'items.id': String(id) }, user); done = 'Run again'; }
                else if (act === 'recover') {
                    await server.engine.releaseLocks(instanceId ? String(instanceId) : undefined).catch(() => { });
                    await server.engine.invoke({ 'items.id': String(id) }, {}, req.user?.userName, { recover: true });
                    done = 'Invoked again';
                }
                else if (act === 'release') { await server.engine.releaseLocks(id ? String(id) : undefined); done = id ? 'Lock released' : 'All locks released'; }
                else if (act === 'outboxRetry') done = (await retryOutbox(server, String(id))) ? 'It will be sent again on the next pass' : 'Nothing to retry';
                else if (act === 'outboxDiscard') done = (await discardOutbox(server, String(id), `Discarded by ${req.user?.userName ?? 'an administrator'}`)) ? 'Discarded' : 'Nothing to discard';
                else return res.status(400).json({ error: `No such action: ${act}` });
            }
            catch (error) { return res.status(400).json({ error: error.message }); }
            res.json({ ...(await admin()), done });
        }));

        // ---- Cases: the list, as API v3 gives it to the person; a case is its 3.8 page, framed
        // filtered here: the status, the process, mine (a step of it is mine); the page filters the rest (search, started, sort)
        router.get('/data/cases', handler(async (req: any, res) => {
            const status = ['running', 'end', 'terminated', 'error'].includes(req.query.status) ? req.query.status : undefined;
            const after = typeof req.query.after === 'string' && req.query.after ? req.query.after : undefined;
            const process = typeof req.query.process === 'string' && req.query.process ? req.query.process : undefined;
            const mine = req.query.mine === '1';
            const query = { ...(mine ? { 'items.assignee': req.user.userName } : {}) };
            const page: any = await (await pageApi(req, server) as any).instances(50, after, Object.keys(query).length ? query : undefined,
                { ...(status ? { status } : {}), ...(process ? { name: process } : {}) });
            const processes = ((await server.definitions.getList({}).catch(() => [])) as any[]).map(m => m.name).filter(Boolean).sort();
            res.json({
                cases: (page.instances ?? []).map((c: any) => ({ id: c.id, name: c.name, status: c.status, startedAt: c.startedAt, endedAt: c.endedAt ?? null,
                    label: c.label ?? c.caseLabel ?? null, test: !!c.test })),
                next: page.next ?? null, status: status ?? 'all', processes,
            });
        }));

        // a case's timeline, the data the case page draws (routes/caseTimeline.ts), for any page that draws the same one
        // (/modeler/timeline.js: Fit, zoom, across or down); read as the case page reads the case
        router.get('/data/cases/:id/timeline', handler(async (req: any, res) => {
            const page: any = await (await pageApi(req, server) as any).instancePage(req.params.id).catch(error => ({ error }));
            if (!page?.instance) return res.status(page?.error?.status ?? 404).json({ error: page?.error?.message ?? 'Not found' });
            const instance = page.instance;
            const notifications = await notificationsOf(server, instance.id).catch(() => []);
            res.json(caseTimeline({ instance, items: instance.items ?? [], logs: instance.logs ?? [], notifications }));
        }));

        // ---- Tasks (the Tasklist prototype, ui/tasks): the person's work, as API v3's operations give it to them
        const sample = (() => { try { return JSON.parse(FS.readFileSync(path.join(__dirname, '../../ui/tasks/fixtures/tasklist.json'), 'utf8')); } catch { return {}; } })();
        const label = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
        const shown = (v: any) => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
        /** A case as the Tasklist shows it: its data as label and value, its steps as a trail. */
        const caseOf = (instance: any) => ({
            status: instance.status, startedAt: instance.startedAt,
            data: Object.entries(instance.data ?? {}).filter(([k, v]) => !k.startsWith('_') && (v == null || typeof v !== 'object')).slice(0, 20).map(([k, v]) => [label(k), shown(v)]),
            trail: (instance.items ?? []).filter((i: any) => !/SequenceFlow$/.test(i.type)).map((i: any) => ({
                id: i.elementId, at: i.endedAt ?? i.startedAt, by: i.userName ?? i.assignee ?? '',
                text: `${i.name || i.elementId} ${i.status === 'end' ? 'done' : i.status === 'wait' ? 'waiting' : i.status}`,
                state: i.status === 'end' ? 'done' : i.status === 'wait' ? 'wait' : undefined })),
        });
        // who a task is offered to, always a list: a model's camunda:candidateGroups="staff" (or "HR, Manager") is text;
        // the Tasklist reads lists (a text broke it: "groups.some is not a function")
        const asList = (v: any): string[] => Array.isArray(v) ? v : v == null || v === '' ? [] : String(v).split(',').map(x => x.trim()).filter(Boolean);
        router.get('/tasks/data/tasklist.json', handler(async (req: any, res) => {
            const api: any = await pageApi(req, server);
            const waiting: any[] = await api.waiting(200);
            const completed: any[] = await api.completed(50).catch(() => []);
            const tasks = [], cases: Record<string, any> = {}, processes: Record<string, any> = {};
            // the application's scope (ui-shell.json): each task's key in it, from its case's data
            const scope = shellOf(req)?.scope ?? null;
            const scopeKeyOf = (data: any) => {
                if (!scope || !data) return null;
                const values = scope.from.map((f: string) => data[f] == null ? '' : String(data[f]));
                return values[0] ? values.join('/') : null;
            };
            for (const t of waiting) {
                const page = await api.taskPage(t.id).catch(() => null);
                if (page?.instance && !cases[t.instanceId]) cases[t.instanceId] = caseOf(page.instance);
                const scopeKey = scopeKeyOf(page?.instance?.data);
                processes[t.processName] ??= { doc: { about: '', elements: {} } };
                tasks.push({ id: t.id, instanceId: t.instanceId, processName: t.processName, elementId: t.elementId, name: t.name || t.elementId, status: 'wait',
                    ownLabel: t.name || t.elementId, caseLabel: `${t.processName} · ${String(t.instanceId).slice(0, 8)}`,
                    assignee: t.assignee ?? null, candidateGroups: asList(t.candidateGroups), candidateUsers: asList(t.candidateUsers),
                    startedAt: t.startedAt, dueDate: t.dueDate ?? null, priority: t.priority ?? 'Normal',
                    instructions: page?.instructions ?? '', form: { fields: (page?.fields ?? []).map(asField) }, ...(scopeKey ? { scopeKey } : {}) });
            }
            for (const t of completed) {
                processes[t.processName] ??= { doc: { about: '', elements: {} } };
                cases[t.instanceId] ??= { status: 'end', startedAt: t.startedAt, data: [], trail: [] };
                tasks.push({ id: t.id, instanceId: t.instanceId, processName: t.processName, elementId: t.elementId, name: t.name || t.elementId, status: 'end',
                    ownLabel: t.name || t.elementId, caseLabel: `${t.processName} · ${String(t.instanceId).slice(0, 8)}`, assignee: t.assignee ?? t.completedBy ?? null,
                    candidateGroups: asList(t.candidateGroups), startedAt: t.startedAt, endedAt: t.endedAt, completedBy: t.completedBy ?? req.user.userName,
                    priority: t.priority ?? 'Normal', form: { fields: [] } });
            }
            const own = ownUsers(this.webApp.userManager);
            const people = own ? (await own.listUsers()).map((u: any) => ({ id: u.userName, name: u.name || u.userName, groups: u.userGroups ?? [] }))
                : [{ id: req.user.userName, name: req.user.userName, groups: req.user.userGroups ?? [] }];
            const starts = ((await api.startable().catch(() => [])) as any[]).map(s => ({ id: s.startNodeId, processName: s.processName, name: s.name || s.processName,
                kind: 'none', groups: [], prefix: '', about: '', owf: true }));
            res.json({
                about: 'The Tasklist\'s data from this server (routes/ui.ts): the shape of ui/tasks/fixtures/tasklist.json',
                now: new Date().toISOString(),
                user: { userName: req.user.userName, name: req.user.name || req.user.userName, userGroups: req.user.userGroups ?? [] },
                processes, tasks, cases,
                views: (sample.views ?? []).filter((v: any) => v.id === 'default'),
                directory: { people, groups: [...new Set(people.flatMap(p => p.groups))], teams: [] },
                collaboration: { relations: [], comments: [], attachments: [] }, sharedViews: [], watches: {}, starts,
                ...(scope ? { scope: { label: scope.label, source: scope.source } } : {}),
            });
        }));
        const answer = (fn) => handler(async (req: any, res) => {
            try { res.json(await fn(await pageApi(req, server), req) ?? {}); }
            catch (error) { res.status(error?.status ?? 400).json({ error: error?.message ?? String(error) }); }
        });
        // a task's form and instructions, as the person sees them (the form's pop-up on any page: ui/form.js)
        router.get('/tasks/data/tasks/:id', answer(async (api, req) => {
            const page: any = await api.taskPage(req.params.id);
            return { id: req.params.id, instructions: page?.instructions ?? '', fields: (page?.fields ?? []).map(asField) };
        }));
        router.post('/tasks/data/tasks/:id/complete', answer((api, req) => api.complete(req.params.id, req.body?.data ?? {})));
        router.post('/tasks/data/tasks/:id/assign', answer((api, req) => {
            const { assignee, candidateGroups, candidateUsers } = req.body ?? {};
            return api.assign(req.params.id, { assignee: assignee ?? null, ...(Array.isArray(candidateGroups) ? { candidateGroups } : {}), ...(Array.isArray(candidateUsers) ? { candidateUsers } : {}) }, {});
        }));
        // whom a task may be given to, for the assignment's pop-up on any page (ui/assign.js): the person, the people, groups, teams
        router.get('/tasks/data/directory', handler(async (req: any, res) => {
            const own = ownUsers(this.webApp.userManager);
            const people = own ? (await own.listUsers()).map((u: any) => ({ id: u.userName, name: u.name || u.userName, groups: u.userGroups ?? [] }))
                : [{ id: req.user.userName, name: req.user.userName, groups: req.user.userGroups ?? [] }];
            res.json({ me: { userName: req.user.userName, name: req.user.name || req.user.userName }, people, groups: [...new Set(people.flatMap(p => p.groups))], teams: [] });
        }));
        // the person's to-do and what they may start, for the small panels any page may have (ui/page/widgets.js, B33):
        // theirs, offered to them (no one has it yet), the last they did; the processes they may start
        router.get('/tasks/data/mine', answer(async (api, req) => {
            const me = req.user.userName;
            const short = (t: any) => ({ id: t.id, instanceId: t.instanceId, processName: t.processName, name: t.name || t.elementId,
                assignee: t.assignee ?? null, startedAt: t.startedAt, endedAt: t.endedAt, dueDate: t.dueDate ?? null, priority: t.priority ?? 'Normal' });
            const waiting: any[] = await api.waiting(200);
            const done: any[] = await api.completed(5).catch(() => []);
            const starts = ((await api.startable().catch(() => [])) as any[]).map(s => ({ id: s.startNodeId, processName: s.processName, name: s.name || s.processName }));
            return { me, mine: waiting.filter(t => t.assignee === me).map(short), offered: waiting.filter(t => !t.assignee).map(short), done: done.map(short), starts };
        }));
        router.post('/tasks/data/start', answer((api, req) => api.start(String(req.body?.processName ?? ''), { startNodeId: req.body?.startNodeId || undefined, data: req.body?.data ?? {} })));
        router.get('/tasks/data/diagrams/:file', handler(async (req: any, res) => {
            const svg = await (await pageApi(req, server) as any).guideDiagram(String(req.params.file).replace(/\.svg$/, '')).catch(() => null);
            if (!svg) return res.status(404).send('');
            res.type('image/svg+xml').send(svg);
        }));

        // the shell's files: plain HTML, CSS and ES modules, no build (packages/bpmn-web/ui)
        // the framework's host app, as @omnibuilder/ui serves it (its docs/host-api.md, "Serving the host app"): its one
        // page unchanged at /ui/app/, the copy's src/ at /ui/app/ui/, OWF's host API at /ui/app/host/ (routes/uiHost.ts)
        const framework = path.join(__dirname, '../../ui/vendor/omnibuilder-ui', UI_FRAMEWORK, 'src');
        // its addresses are relative to the page: /ui/app without the slash goes to /ui/app/
        router.get('/app', (req, res) => req.originalUrl.split('?')[0].endsWith('/')
            ? res.sendFile(path.join(framework, 'host', 'index.html'), { headers: { 'cache-control': 'no-store' } })
            : res.redirect(301, req.originalUrl.replace(/^([^?]*)/, '$1/')));
        router.use('/app/ui', express.static(framework, { index: false, maxAge: 0, dotfiles: 'deny' }));
        // the host API's catalog service (its docs/host-api.md: the same addresses as /ui/data/catalog/…): what it reads
        // (the list, a diagram, a simulation and its run, a model's or a policy's versions, a policy) is answered by the
        // catalog's own routes above, with their rights; the pages and files it links to (a file, a report, taking a model,
        // a run's page, a kept version) are where they have always been, at /ui/data/catalog/…
        router.use('/app/host/catalog', (req: any, res, next) => {
            const [pathname, query = ''] = req.url.split('?');
            const parts = pathname.split('/').filter(Boolean);
            const reads = parts.length === 0 || (parts[0] === 'simulate' && req.method === 'POST')
                || (parts.length === 2 && ['diagram', 'history', 'policy', 'policy-history'].includes(parts[0]))
                || (parts[0] === 'run' && parts.length === 2 && new URLSearchParams(query).get('format') === 'json');
            if (!reads) return req.method === 'GET' ? res.redirect(302, `${req.baseUrl.replace(/\/app\/host\/catalog$/, '/data/catalog')}${req.url === '/' ? '' : req.url}`) : next();
            req.url = `/data/catalog${pathname === '/' ? '' : pathname}${query ? `?${query}` : ''}`;
            return (router as any)(req, res, next);
        });
        router.use('/app/host', uiHostRouter(server));
        router.use('/', express.static(path.join(__dirname, '../../ui'), { index: 'index.html', maxAge: 0 }));
        return router;
    }
}
