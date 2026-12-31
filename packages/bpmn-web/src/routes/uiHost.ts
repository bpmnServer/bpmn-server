/**
 * The host API (@omnibuilder/ui docs/host-api.md) at /ui/app/host/: what the framework's host app reads to run here, as
 * the person signed in (the /ui router's session). The app is the framework's one page, served unchanged at /ui/app/
 * from its copy (ui/vendor/omnibuilder-ui/<v>/; routes/ui.ts): what is OWF's is the flavor and the session here. OWF implements these services: identity, settings, storage and secrets (each plugin's own, kept
 * in the site's data folder), events (this server's own bus), notify (shown in the page; `send` refused), and the domain
 * service processes (TaskOperations and InstanceOperations, as API v3 does), and catalog (the model catalog's own routes,
 * routes/ui.ts: /ui/app/host/catalog/… answered as /ui/data/catalog/…). files, http, search, model and workspace:
 * not here; a plugin requiring them is refused by the host app, saying which.
 *
 *   GET  /ui/app/host/session              signed in, where to sign in, the CSRF cookie and header a change carries
 *   GET  /ui/app/host/flavor                 ui-flavor.json (the app's folder; UI_FLAVOR names another), else OWF's default
 *   GET  /ui/app/host/services, /ui/app/host/me
 *   GET  /ui/app/host/plugins/<id>/<file>    the plugins' folders: the site's (UI_PLUGINS), else OWF's own (ui/plugins/)
 *   GET  /ui/app/host/catalog/…              the catalog service (routes/ui.ts)
 *   GET|PUT|DELETE /ui/app/host/settings|storage|secrets/<plugin>[/<key>]
 *   GET  /ui/app/host/events (text/event-stream), POST /ui/app/host/events { topic, data }
 *   GET  /ui/app/host/processes/models[/<name>], /processes/cases[/<id>] (?status=&model=&mine=1&limit=; each with href, its page), /processes/tasks (each with href, its form); POST /processes/start, /processes/tasks/<id>/complete
 */
import express from 'express';
import FS from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { SecureUser } from '../index.js';
import { TaskOperations } from './api/tasks.js';
import { InstanceOperations, DEFAULT_LIMIT, MAX_LIMIT } from './api/instances.js';
import { canDesign, isAdminGroups } from '../userAccess/roles.js';

export const HOST_SERVICES = { identity: '1.0.0', settings: '1.0.0', storage: '1.0.0', secrets: '1.0.0', events: '1.0.0', notify: '1.0.0', processes: '1.0.0', catalog: '1.0.0' };
const DEFAULT_FLAVOR = { id: 'owf', title: 'OmniWorkflow', layout: 'app', layouts: ['app', 'workbench'], brand: { name: 'OmniWorkflow', href: '#/' }, home: 'tasks', plugins: ['tasks', 'cases', 'catalog'] };
const ID = /^[a-z0-9][a-z0-9-]*$/;
const KEY = /^[\w.:-]{1,200}$/;

/** A plugin's records in one JSON file (<data>/<kind>/<plugin>.json), read and written whole: a plugin's own, small. */
class Store {
    private file(kind: string, plugin: string) { return path.join(path.resolve(process.env.UI_HOST_DATA || 'data/ui-host'), kind, `${plugin}.json`); }
    read(kind: string, plugin: string): Record<string, unknown> {
        try { return JSON.parse(FS.readFileSync(this.file(kind, plugin), 'utf8')); } catch { return {}; }
    }
    write(kind: string, plugin: string, all: Record<string, unknown>) {
        FS.mkdirSync(path.dirname(this.file(kind, plugin)), { recursive: true });
        const tmp = `${this.file(kind, plugin)}.${process.pid}.tmp`;
        FS.writeFileSync(tmp, JSON.stringify(all, null, 2)); FS.renameSync(tmp, this.file(kind, plugin));
    }
}

export function uiHostRouter(server) {
    const router = express.Router();
    const store = new Store();
    const bus = new EventEmitter(); bus.setMaxListeners(0);
    const tasks = new TaskOperations(server), instances = new InstanceOperations(server);
    const userOf = (req) => new SecureUser({ userName: req.user.userName, userGroups: req.user.userGroups ?? [], tenantId: req.user.tenantId });
    const admin = (req) => process.env.REQUIRE_AUTHENTICATION === 'false' || isAdminGroups(req.user?.userGroups);
    const pluginsDir = () => path.resolve(process.env.UI_PLUGINS || 'ui-plugins');
    // OWF's own plugins (ui/plugins/: its pages as plugins, such as the catalog), after the site's (UI_PLUGINS) of the same id
    const ownPlugins = path.join(import.meta.dirname, '../../ui/plugins');
    const answer = (fn) => async (req, res) => {
        try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); else if (!res.headersSent) res.status(204).end(); }
        catch (err) { res.status(err.status ?? (err.code === 'NOT_FOUND' ? 404 : 500)).json({ error: err.message }); }
    };
    const refuse = (status, message) => Object.assign(new Error(message), { status });
    const plugin = (req) => { const p = req.params.plugin; if (!ID.test(p)) throw refuse(400, 'not a plugin id'); return p; };
    const key = (req) => { const k = req.params.key; if (!KEY.test(k)) throw refuse(400, 'not a key'); return k; };

    const flavorOf = () => {
        const file = path.resolve(process.env.UI_FLAVOR || 'ui-flavor.json');
        if (!FS.existsSync(file)) return DEFAULT_FLAVOR;
        try { return { ...DEFAULT_FLAVOR, ...JSON.parse(FS.readFileSync(file, 'utf8')) }; }
        catch (err) { throw refuse(500, `${path.basename(file)}: ${err.message}`); }
    };
    router.get('/flavor', answer(flavorOf));
    // the session: the page reads it first; a change carries the session's CSRF token (userAccess/pages.ts, lusca)
    // A guest (GUEST_ACCESS: a visitor the site lets in without an account, as a catalog site does) is in, as Guest, a
    // viewer, who changes nothing here
    router.get('/session', (req: any, res) => res.json({
        signedIn: !!req.user, ...(req.user?.guest ? { guest: true } : {}), title: flavorOf().title, signIn: '/login',
        csrf: { cookie: '_csrf', header: 'x-csrf-token' },
    }));
    router.get('/services', (req, res) => res.json(HOST_SERVICES));
    router.use((req: any, res, next) => req.user?.guest && !['GET', 'HEAD'].includes(req.method)
        ? res.status(403).json({ error: 'Sign in to change anything here' }) : next());
    router.get('/me', (req: any, res) => {
        if (!req.user) return res.status(401).json({ error: 'not signed in' });
        if (req.user.guest) return res.json({ id: 'guest', name: 'Guest', roles: ['guest'], rights: ['viewer'] });
        const rights = admin(req) ? ['admin'] : canDesign(req.user) ? ['editor'] : ['viewer'];
        res.json({ id: req.user.userName, name: req.user.name || req.user.userName, roles: req.user.userGroups ?? [], rights });
    });

    // the plugins' folders: a file inside one, nothing else
    router.get('/plugins/:plugin/*file', (req: any, res) => {
        if (!ID.test(req.params.plugin)) return res.status(404).json({ error: 'not found' });
        // the site's folder of that id, else OWF's own
        const site = path.join(pluginsDir(), req.params.plugin);
        const base = FS.existsSync(site) ? site : path.join(ownPlugins, req.params.plugin);
        const parts: string[] = [].concat(req.params.file ?? []);
        if (!parts.length || parts.some((p) => !p || p.startsWith('.'))) return res.status(404).json({ error: 'not found' });
        const file = path.resolve(base, ...parts);
        if (!file.startsWith(base + path.sep) || !FS.existsSync(file) || FS.statSync(file).isDirectory()) return res.status(404).json({ error: 'not found' });
        res.set('cache-control', 'no-cache').sendFile(file);
    });

    // settings (an admin sets one), storage, secrets: each plugin's own
    router.get('/settings/:plugin', answer((req) => store.read('settings', plugin(req))));
    router.put('/settings/:plugin/:key', answer((req) => {
        if (!admin(req)) throw refuse(403, 'only an administrator sets a plugin\'s settings');
        const p = plugin(req), all = store.read('settings', p); all[key(req)] = req.body?.value; store.write('settings', p, all);
    }));
    router.get('/storage/:plugin', answer((req) => {
        const prefix = String(req.query.prefix ?? '');
        return Object.entries(store.read('storage', plugin(req))).filter(([id]) => id.startsWith(prefix)).sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => ({ id, value }));
    }));
    for (const kind of ['storage', 'secrets']) {
        router.get(`/${kind}/:plugin/:key`, answer((req) => {
            const all = store.read(kind, plugin(req)), k = key(req);
            if (!(k in all)) throw refuse(404, `no ${kind === 'storage' ? 'record' : 'secret'} ${k}`);
            return { value: all[k] };
        }));
        router.put(`/${kind}/:plugin/:key`, answer((req) => {
            if (kind === 'secrets' && !admin(req)) throw refuse(403, 'only an administrator sets a secret');
            const p = plugin(req), all = store.read(kind, p); all[key(req)] = req.body?.value; store.write(kind, p, all);
        }));
        router.delete(`/${kind}/:plugin/:key`, answer((req) => {
            if (kind === 'secrets' && !admin(req)) throw refuse(403, 'only an administrator removes a secret');
            const p = plugin(req), all = store.read(kind, p); delete all[key(req)]; store.write(kind, p, all);
        }));
    }

    // events: this server's bus, to every page open
    router.get('/events', (req, res) => {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(': open\n\n');
        const send = (m) => res.write(`data: ${JSON.stringify(m)}\n\n`);
        bus.on('message', send);
        const beat = setInterval(() => res.write(': beat\n\n'), 25000);
        req.on('close', () => { clearInterval(beat); bus.off('message', send); });
    });
    router.post('/events', answer((req) => {
        const topic = String(req.body?.topic ?? '');
        if (!/^[\w.:-]{1,100}$/.test(topic)) throw refuse(400, 'not a topic');
        bus.emit('message', { type: topic, data: req.body?.data ?? null, from: req.user?.userName ?? null });
    }));
    router.post('/notify', answer(() => { throw refuse(501, 'OWF sends no notifications from a plugin'); }));

    // processes, as the person: what they may start, their cases, their tasks
    // what the person may start: each process once (its start events are TaskOperations.startable's)
    router.get('/processes/models', answer(async (req) => {
        const seen = new Map();
        for (const s of await tasks.startable(userOf(req)) as any[]) if (!seen.has(s.processName)) seen.set(s.processName, { name: s.processName, title: s.processName, start: s.name });
        return [...seen.values()];
    }));
    router.get('/processes/models/:name', answer(async (req) => {
        const name = String(req.params.name);
        if (!/^[\w .-]{1,200}$/.test(name)) throw refuse(400, 'not a model name');
        const file = path.join(server.configuration.definitionsPath, `${name}.bpmn`);
        if (!FS.existsSync(file)) throw refuse(404, `no model ${name}`);
        return { name, title: name, xml: FS.readFileSync(file, 'utf8') };
    }));
    // a case, with the address of its page (OWF's case page, which a plugin frames or links to)
    const caseOf = (i) => ({ ...i, id: i.id, model: i.name, status: i.status, data: i.data ?? {}, href: `/instanceDetails?id=${encodeURIComponent(i.id)}` });
    // the person's cases, newest first: status=, model=, mine=1 (a step of theirs: assigned to them or done by them), limit= (50, at most 200)
    router.get('/processes/cases', answer(async (req) => {
        const q = req.query, limit = Math.min(MAX_LIMIT, Math.max(1, Number(q.limit) || DEFAULT_LIMIT));
        const { instances: items } = await instances.list(userOf(req), { status: typeof q.status === 'string' && q.status ? q.status : undefined,
            name: typeof q.model === 'string' && q.model ? q.model : undefined, limit, ...(q.mine === '1' ? { query: { $or: [{ 'items.assignee': req.user?.userName }, { 'items.userName': req.user?.userName }] } } : {}) });
        return items.map(caseOf);
    }));
    router.get('/processes/cases/:id', answer(async (req) => caseOf(await instances.get(userOf(req), String(req.params.id)))));
    router.post('/processes/start', answer(async (req) => {
        const { instance, task } = await tasks.start(userOf(req), String(req.body?.model ?? ''), { data: req.body?.data ?? {} });
        return { ...caseOf(instance), task: task ? { ...task, caseId: task.instanceId } : null };
    }));
    // a task, with the address of its form (OWF's task page)
    const taskOf = (t) => ({ ...t, caseId: t.instanceId, name: t.name ?? t.elementId,
        href: `/invokeItem?${new URLSearchParams({ id: String(t.id ?? ''), processName: String(t.processName ?? ''), elementId: String(t.elementId ?? '') })}` });
    router.get('/processes/tasks', answer(async (req) => {
        const user = userOf(req);
        if (req.query.status === 'completed') return (await tasks.completed(user, {})).map(taskOf);
        return (await tasks.list(user, {})).tasks.map(taskOf);
    }));
    router.post('/processes/tasks/:id/complete', answer(async (req) => taskOf((await tasks.complete(userOf(req), String(req.params.id), req.body?.data ?? {})).task)));

    return router;
}
