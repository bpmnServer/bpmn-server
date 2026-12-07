/**
 * Pages as JSON (docs/design/pages.md): one page builder in the browser (ui/page/), each page a JSON file that says
 * which panels it has and where. The product's pages are in ui/page/pages/<name>.page.json; an application may change
 * one by its own <app>/pages/<name>.page.json (PAGES_DIR), merged by panel: `{ "panels": { "timeline": false } }` drops
 * a panel, an object changes its options. Read each time: an edit shows at the next load.
 *
 *   GET /ui/page/:name             the page (the builder, with the page's JSON); `?embed` without the shell's menu
 *   GET /ui/page/:name.json        the page's JSON, merged
 *   GET /ui/page/data/case/:id     a case as its viewer shows it (routes/workflow.ts, instanceView), read as API v3 lets
 *                                  this person read it: a case seen as a summary only answers `{ summaryOnly }`
 *
 * Signed in, as the shell's pages (/ui). A page names its data; the data routes ask API v3, which decides who sees what.
 */
import express from 'express';
import FS from 'node:fs';
import path from 'node:path';
import { Common } from './common.js';
import { pageApi } from './api/pageClient.js';
import { instanceView } from './workflow.js';

const __dirname = import.meta.dirname;
const serverOf = req => req.app.get('bpmnServer');
const NAME = /^[a-z][a-z0-9-]{0,40}$/;
const PRODUCT_PAGES = () => path.join(__dirname, '../../ui/page/pages');
const APP_PAGES = () => path.resolve(process.env.PAGES_DIR || 'pages');

const readJson = (file: string) => { try { return JSON.parse(FS.readFileSync(file, 'utf8')); } catch { return null; } };

/** Every page the product has, by name. */
export function pageNames(): string[] {
    try { return FS.readdirSync(PRODUCT_PAGES()).filter(f => f.endsWith('.page.json')).map(f => f.slice(0, -'.page.json'.length)).sort(); }
    catch { return []; }
}

/**
 * A page's JSON: the product's, the application's changes over it. The application's `panels` change the product's by
 * name (false: without it; an object: its options); its other keys replace the product's (title, look). An application
 * may also have a page of its own name, not the product's: then it is the page.
 */
export function pageOf(name: string): any | null {
    if (!NAME.test(name)) return null;
    const product = readJson(path.join(PRODUCT_PAGES(), `${name}.page.json`));
    const app = readJson(path.join(APP_PAGES(), `${name}.page.json`));
    if (!product) return app && typeof app === 'object' && app.layout ? { ...app, page: name } : null;
    if (!app || typeof app !== 'object') return { ...product, page: name };
    const { panels: changes, ...rest } = app;
    const panels = { ...(product.panels ?? {}) };
    for (const [key, change] of Object.entries(changes ?? {})) {
        if (change === false) panels[key] = false;
        else if (change && typeof change === 'object') panels[key] = { ...(panels[key] ?? {}), ...change };
    }
    return { ...product, ...rest, page: name, panels };
}

export class Pages extends Common {
    config() {
        const router = express.Router();
        router.use(this.isAuthenticated);
        // the builder's page, read each time (an edit to it shows at the next load, as the pages' JSON does)
        const shell = () => FS.readFileSync(path.join(__dirname, '../../ui/page/index.html'), 'utf8');

        router.get('/data/case/:id', async (req: any, res) => {
            try {
                const page: any = await (await pageApi(req, serverOf(req)) as any).instancePage(String(req.params.id));
                if (page.summaryOnly) return res.json({ summaryOnly: page.summaryOnly });
                const view: any = await instanceView(req, page.instance);
                const { instance } = view;
                res.json({
                    instance: { id: instance.id, name: instance.name, label: instance.label ?? null, status: instance.status,
                        startedAt: instance.startedAt ?? null, endedAt: instance.endedAt ?? null, data: instance.data ?? {} },
                    items: (view.items ?? []).map((i: any) => ({ id: i.id, seq: i.seq, elementId: i.elementId, name: i.name ?? '', type: String(i.type ?? '').replace('bpmn:', ''),
                        status: i.status, startedAt: i.startedAt ?? null, endedAt: i.endedAt ?? null, userName: i.userName ?? null, assignee: i.assignee ?? null,
                        candidateUsers: i.candidateUsers ?? null, candidateGroups: i.candidateGroups ?? null, dueDate: i.dueDate ?? null, followUpDate: i.followUpDate ?? null,
                        priority: i.priority ?? null, label: i.label ?? null, itemKey: i.itemKey ?? null, error: i.statusDetails?.error ?? null })),
                    svg: view.svg ?? null, stories: view.stories ?? {}, rationale: view.rationale ?? [], timeline: view.caseTimeline ?? null,
                    actors: view.actors ?? [], notifications: view.notifications ?? [], lastElement: view.lastItem?.name ?? view.lastItem?.elementId ?? null,
                    // its model's XML (its diagram's details, the report)
                    source: view.source ?? null,
                });
            }
            catch (error: any) {
                const status = error?.status === 404 ? 404 : error?.status && error.status < 500 ? error.status : 500;
                res.status(status).json({ error: status === 404 ? 'This case is not there, or not yours to open' : status < 500 ? error.message : 'The case could not be read' });
            }
        });

        // the prototype's data (catalog.json, diagrams/, owf.json), from the application's pages folder: data/
        router.use('/data', (req, res, next) => express.static(path.join(APP_PAGES(), 'data'))(req, res, next));

        router.get('/:file', (req: any, res, next) => {
            const file = String(req.params.file);
            const json = file.endsWith('.json');
            const name = json ? file.slice(0, -'.json'.length) : file;
            const page = pageOf(name);
            // not a page: one of the builder's own files (page.js, actions.json), served as /ui's
            if (!page) return next();
            if (json) return res.json(page);
            // the builder, the page's JSON in it (no second request), its params from the address
            res.type('html').send(shell().replace('<!--PAGE-->', `<script id="page-json" type="application/json">${JSON.stringify(page).replace(/</g, '\\u003c')}</script>`));
        });
        return router;
    }
}
