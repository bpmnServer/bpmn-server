/**
 * The 3.9 product UI (/ui/): one shell of plain pages (packages/bpmn-web/ui), each drawn from JSON. Its data comes
 * from here, as the person signed in may read it; a page's sample file (ui/fixtures/<page>.json, `?fixture`) has
 * the same shape: the contract between a page and the server.
 *
 *   GET  /ui/data/me                the person and what they may open
 *   GET  /ui/data/workbench         the application's artifacts (the tree) and their tests, with each one's last result
 *   POST /ui/data/workbench/run     run the tests of a node of the tree (`node`) or one test (`test`); the workbench again
 */
import express from 'express';
import FS from 'node:fs';
import path from 'node:path';
import { Common } from './common.js';
import { readAppContract, APP_CONTRACT_FILE } from '../index.js';
import { listSuite, runSuite, type SuiteTest, type Which } from '../testing/suite.js';
import { policySummaries } from './policyView.js';
import { adminDisabled, canDesign, isAdminGroups } from '../userAccess/roles.js';

const handler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const __dirname = import.meta.dirname;
const DMN_FILE = /\.dmn(\.xml)?$/i;
const VERSION = (() => { try { return JSON.parse(FS.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')).version; } catch { return ''; } })();

export interface TreeNode { id: string; name: string; kind?: string; href?: string; kids?: TreeNode[] }

export class Ui extends Common {
    config() {
        const router = express.Router();
        const server = this.webApp.bpmnServer;
        const folder = () => server.configuration.definitionsPath;
        router.use(this.isAuthenticated);

        const may = (req) => ({
            design: canDesign(req.user),
            administer: !adminDisabled() && (process.env.REQUIRE_AUTHENTICATION === 'false' || isAdminGroups(req.user?.userGroups)),
        });
        const designers = (req, res, next) => may(req).design ? next() : res.status(403).json({ error: 'For designers' });
        const on = (req) => (name: string) => req.app.locals.addOnOn?.(name) !== false;
        const contract = () => readAppContract(server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE)).contract;

        router.get('/data/me', (req: any, res) => res.json({
            userName: req.user?.userName, groups: req.user?.userGroups ?? [], may: may(req), version: VERSION,
            environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '',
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
        const workbench = async (req) => ({
            app: contract()?.name || 'This application',
            version: VERSION, environment: process.env.APP_ENV_LABEL || process.env.APP_ENV || '',
            tree: await tree(req),
            tests: (await listSuite(server, folder(), req.session.suiteResults ?? {}, on(req))).map(t => ({ ...t, node: `${t.artifact.kind}:${t.artifact.name}` })),
            runs: req.session.uiRuns ?? [],
        });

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

        // the shell's files: plain HTML, CSS and ES modules, no build (packages/bpmn-web/ui)
        router.use('/', express.static(path.join(__dirname, '../../ui'), { index: 'index.html', maxAge: 0 }));
        return router;
    }
}
