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

/** The panels' canonical names (ui/page/panels.json): a page's blocks name only these. */
function panelNames(): Set<string> {
    const reg = readJson(path.join(__dirname, '../../ui/page/panels.json')) ?? {};
    return new Set(Object.keys(reg.panels ?? {}));
}

/**
 * A page's layout as the designer saves it (docs/design/pages-decisions.md B3): its blocks on a grid of `columns`, each
 * one panel or several (`panels`, as tabs, or `together`), by their canonical names; each inside the grid, no two over
 * each other. The layout, or what is wrong with it.
 */
/** A block's bar and its controls, each on unless turned off (B37). */
export const CONTROLS = ['bar', 'autoHide', 'max', 'min', 'close'];

export function layoutOf(body: any): { columns: number, blocks: any[] } | { error: string } {
    const columns = Number(body?.columns ?? 12);
    if (!Number.isInteger(columns) || columns < 1 || columns > 48) return { error: 'columns: a whole number from 1 to 48' };
    if (!Array.isArray(body?.blocks) || !body.blocks.length) return { error: "blocks: a list of the page's blocks" };
    const known = panelNames(), blocks: any[] = [], seen = new Set<string>();
    for (const [i, b] of body.blocks.entries()) {
        // a tab may be a group of panels (B41): { panels: [..], dir: 'column' } (side by side unless 'column')
        // an empty place ('' or none: B42) is a container, kept as it is: no panel in it yet
        const items = (Array.isArray(b?.panels) ? b.panels : [b?.panel]).map((x: any) => x == null ? '' : x);
        const emptyGroup = (x: any): boolean => x && typeof x === 'object' && Array.isArray(x.panels) && (!x.panels.length || x.panels.some(emptyGroup));
        if (items.some(emptyGroup)) return { error: `block ${i + 1}: a split block has no blocks` };
        // a tab split holds blocks (B43): each its panel's name, or { panel, controls } (a block like the page's)
        // a block split into 2 holds blocks, and so on (B46): { panels: [..], dir }
        const partName = (p: any) => p && typeof p === 'object' ? p.panel ?? '' : p ?? '';
        const leaves = (p: any): any[] => p && typeof p === 'object' && Array.isArray(p.panels) ? p.panels.flatMap(leaves) : [partName(p)];
        const names = items.flatMap(leaves).filter((n: any) => n !== '');
        const bad = names.find((n: any) => typeof n !== 'string' || !known.has(n));
        if (bad !== undefined) return { error: `block ${i + 1}: no panel ${JSON.stringify(bad)} (ui/page/panels.json names them)` };
        const twice = names.find((n: string) => seen.has(n) || names.indexOf(n) !== names.lastIndexOf(n));
        if (twice) return { error: `block ${i + 1}: ${twice} is on the page already (a panel is on a page once)` };
        names.forEach((n: string) => seen.add(n));
        const [x, y, w, h] = [b.x ?? 0, b.y ?? 0, b.w ?? columns, b.h ?? 1].map(Number);
        if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || x + w > columns)
            return { error: `block ${i + 1}: its place (x ${x}, y ${y}, w ${w}, h ${h}) is not inside ${columns} columns` };
        // its bar and controls (B37): only those turned off are kept (bar, autoHide, max, min, close)
        const off = Object.fromEntries(CONTROLS.filter(k => b.controls?.[k] === false).map(k => [k, false]));
        const part = (p: any): any => {
            if (p && typeof p === 'object' && Array.isArray(p.panels)) {
                // its sizes (B49): a weight each, kept when there is one for each block and they are not all the same
                const ps = p.panels.map(part), sz = Array.isArray(p.sizes) && p.sizes.length === ps.length && p.sizes.every((w: any) => typeof w === 'number' && w > 0 && w < 100) && new Set(p.sizes).size > 1 ? p.sizes : null;
                return ps.length === 1 ? ps[0] : { panels: ps, ...(p.dir === 'column' ? { dir: 'column' } : {}), ...(sz ? { sizes: sz } : {}) }; }
            const n = partName(p), c = p && typeof p === 'object' ? Object.fromEntries(CONTROLS.filter(k => p.controls?.[k] === false).map(k => [k, false])) : {};
            return Object.keys(c).length ? { panel: n, controls: c } : n; };
        const kept = items.map((x: any) => typeof x === 'string' ? x : part(x));
        blocks.push({ ...(Array.isArray(b.panels) ? { panels: kept } : { panel: names[0] ?? '' }), ...(b.together === true ? { together: true } : {}), x, y, w, ...(h > 1 ? { h } : {}),
            ...(Object.keys(off).length ? { controls: off } : {}),
            // its size (B53): as tall as its contents (not stretched to its rows); resizing by a person turned off, across or up and down
            ...(b.fit === true ? { fit: true } : {}),
            ...(b.resize?.w === false || b.resize?.h === false ? { resize: { ...(b.resize.w === false ? { w: false } : {}), ...(b.resize.h === false ? { h: false } : {}) } } : {}) });
    }
    const over = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + (b.h ?? 1) && b.y < a.y + (a.h ?? 1);
    for (let i = 0; i < blocks.length; i++) for (let k = i + 1; k < blocks.length; k++)
        if (over(blocks[i], blocks[k])) return { error: `blocks ${i + 1} and ${k + 1} are over each other` };
    return { columns, blocks };
}

/** The kinds of page the pages' code draws (ui/page/catalog.js SKINS): a page of the application's is one of them. */
const SKINS = ['catalog', 'editor', 'cases', 'instance', 'analytics'];

/** Every page there is: the product's and the application's own, each with where its layout comes from. */
/**
 * Where a page is opened (the provider's, OWF's: B55): its address, and whether it shows a case (then a case's id goes
 * after it: #case=<id>). The pages' own code (the designer, the customizer, the list) only uses what it is given here.
 */
export function pageAddress(name: string, page: any): { href: string, withCase?: boolean } {
    if (page.url) return { href: Array.isArray(page.blocks) ? `${page.url}?page=${encodeURIComponent(name)}` : page.url };
    return { href: `/ui/page/index.html?${new URLSearchParams({ skin: page.skin ?? 'catalog', page: name })}`, ...(page.skin === 'instance' ? { withCase: true } : {}) };
}
/** Where the first case to show is read from (the provider's: a list of cases, newest first). */
export const CASES_AT = '/ui/data/cases';

export function allPages(): any[] {
    const own = (() => { try { return FS.readdirSync(APP_PAGES()).filter(f => f.endsWith('.page.json')).map(f => f.slice(0, -'.page.json'.length)); } catch { return []; } })();
    return [...new Set([...pageNames(), ...own])].filter(n => NAME.test(n)).map(name => {
        const page = pageOf(name), product = readJson(path.join(PRODUCT_PAGES(), `${name}.page.json`)), app = readJson(path.join(APP_PAGES(), `${name}.page.json`));
        if (!page) return null;
        // a page of the workspace not drawn as blocks (the task list): where it is, its own layout
        if (page.url && !Array.isArray(page.blocks)) return { name, title: page.title ?? name, skin: null, blocks: 0, layout: 'its own', url: page.url, ...pageAddress(name, page) };
        // a page of blocks; one with a page of its own (Analytics: analytics.html) says where
        return { name, title: page.title ?? name, skin: page.skin ?? null, blocks: Array.isArray(page.blocks) ? page.blocks.length : 0,
            layout: app?.blocks ? (product ? 'application' : 'own page') : 'product', ...(page.url ? { url: page.url } : {}), ...pageAddress(name, page) };
    }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}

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
    // an application's own page: its layout (blocks, or the first builder's layout)
    if (!product) return app && typeof app === 'object' && (Array.isArray(app.blocks) || app.layout) ? { ...app, page: name } : null;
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

        // who is reading: an administrator may design the pages (B3)
        router.get('/data/me', (req: any, res) => res.json({ admin: req.isAdmin === true || process.env.REQUIRE_AUTHENTICATION === 'false', user: req.user?.userName ?? null }));

        // the designer's: a page's layout saved as the application's (<app>/pages/<name>.page.json, its other keys kept),
        // or taken back to the product's; administrators only
        const appFile = (name: string) => path.join(APP_PAGES(), `${name}.page.json`);
        // every page there is (the customizer's list): the product's and the application's own
        router.get('/data/pages', this.isAdmin, (req: any, res) => res.json({ pages: allPages(), skins: SKINS, casesAt: CASES_AT }));
        router.put('/:name.json', this.isAdmin, express.json({ limit: '200kb' }), (req: any, res) => {
            const name = String(req.params.name);
            if (!NAME.test(name)) return res.status(400).json({ error: "A page's name: lower-case letters, digits and -, starting with a letter" });
            // a new page of the application's own: its kind (skin) and title said
            const isNew = !pageOf(name);
            if (isNew && !SKINS.includes(req.body?.skin)) return res.status(400).json({ error: `A new page says its kind: skin, one of ${SKINS.join(', ')}` });
            const layout = layoutOf(req.body);
            if ('error' in layout) return res.status(400).json(layout);
            const own = readJson(appFile(name)) ?? {};
            FS.mkdirSync(APP_PAGES(), { recursive: true });
            // a new page's kind; one drawn by a page of its own (Analytics) keeps that page's address
            const url = typeof req.body?.url === 'string' && /^\/ui\/page\/[\w-]+\.html$/.test(req.body.url) ? req.body.url : undefined;
            const fresh = isNew ? { title: String(req.body?.title || name), skin: req.body.skin, ...(url ? { url } : {}) } : {};
            FS.writeFileSync(appFile(name), JSON.stringify({ ...fresh, ...own, ...layout }, null, 2) + '\n');
            res.json(pageOf(name));
        });
        router.delete('/:name.json', this.isAdmin, (req: any, res) => {
            const name = String(req.params.name);
            if (!NAME.test(name)) return res.status(404).json({ error: `No page ${name}` });
            const own = readJson(appFile(name));
            // the application's own page (no product page of that name): deleted
            if (own && !readJson(path.join(PRODUCT_PAGES(), `${name}.page.json`))) { FS.rmSync(appFile(name)); return res.json({ deleted: name }); }
            if (own) {
                const { columns, blocks, ...rest } = own;
                if (Object.keys(rest).length) FS.writeFileSync(appFile(name), JSON.stringify(rest, null, 2) + '\n'); else FS.rmSync(appFile(name));
            }
            const page = pageOf(name);
            return page ? res.json(page) : res.status(404).json({ error: `No page ${name}` });
        });

        // the prototype's data (catalog.json, diagrams/, owf.json), from the application's pages folder: data/
        router.use('/data', (req, res, next) => express.static(path.join(APP_PAGES(), 'data'))(req, res, next));

        // /ui/page/ for an administrator: every page of the workspace, each a link (/ui/page/<name>), its kind and where its
        // layout comes from; the customizer to design them. For others, as before (the builder's own index).
        router.get('/', (req: any, res, next) => {
            if (req.isAdmin !== true) return next();
            const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            const where: Record<string, string> = { product: 'the product\'s', application: 'the application\'s', 'own page': 'the application\'s own page', 'its own': 'its own, not blocks' };
            res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Pages</title><link rel="stylesheet" href="page-customizer.css"></head><body>
<div id="top"><h1>Pages</h1><span class="muted">every page of the workspace (administrators)</span><a id="new" href="page-customizer.html">Page customizer ↗</a></div>
<table class="pages"><thead><tr><th>Page</th><th>Name</th><th>Kind</th><th>Its layout</th><th>Blocks</th><th></th></tr></thead><tbody>
${allPages().map(p => `<tr><td><a href="${esc(p.href)}" ${p.withCase ? 'data-case' : ''}><b>${esc(p.title)}</b></a></td><td><code>${esc(p.name)}</code></td><td>${esc(p.skin ?? '—')}</td><td>${esc(where[p.layout] ?? p.layout)}</td><td>${p.blocks}</td>
<td class="acts"><a href="${esc(p.href)}" ${p.withCase ? 'data-case' : ''}>Open</a>${p.layout === 'its own' ? '' : ` <a href="design.html?page=${encodeURIComponent(p.name)}" target="_blank" rel="noopener">Design ↗</a>`}</td></tr>`).join('\n')}
</tbody></table>
<script type="module">
// a case's page opens a case: the newest the person may see (as the customizer does)
const first = await fetch('${CASES_AT}', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(a => a?.cases?.[0]?.id).catch(() => null);
document.querySelectorAll('a[data-case]').forEach(a => { if (first) a.href += '#case=' + encodeURIComponent(first); else a.title = 'No case yet to show'; });
</script></body></html>`);
        });

        router.get('/:file', (req: any, res, next) => {
            const file = String(req.params.file);
            const json = file.endsWith('.json');
            const name = json ? file.slice(0, -'.json'.length) : file;
            const page = pageOf(name);
            // not a page: one of the builder's own files (page.js, actions.json), served as /ui's
            if (!page) return next();
            if (json) return res.json(page);
            // a page of the workspace with a place of its own (the task list, Analytics): there
            if (page.url) return res.redirect(Array.isArray(page.blocks) ? `${page.url}?page=${encodeURIComponent(name)}` : page.url);
            // the builder, the page's JSON in it (no second request), its params from the address
            res.type('html').send(shell().replace('<!--PAGE-->', `<script id="page-json" type="application/json">${JSON.stringify(page).replace(/</g, '\\u003c')}</script>`));
        });
        return router;
    }
}
