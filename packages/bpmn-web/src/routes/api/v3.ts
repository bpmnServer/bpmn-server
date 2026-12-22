import express from 'express';
import { performanceReport, mayMeasure, byPersonOn } from '../performance.js';
import { Endpoints, EndpointError } from './endpoints.js';
import { receivedFromApp } from '../integrationSteps.js';
import { accessDirectory } from '../caseAccess.js';
import { door } from './door.js';
import { Tokens, TokenError } from './tokens.js';
import { Handoffs, HandoffError } from './handoffs.js';
import { canDesign, isAdminGroups } from '../../userAccess/roles.js';
import { TaskOperations, DEFAULT_LIMIT } from './tasks.js';
import { v2TaskError } from '../taskApi.js';
import { openApiV3 } from './openapi-v3.js';
import { ModelOperations, ModelError } from './models.js';
import { PolicyOperations, PolicyError, POLICY_KINDS } from './policies.js';
import { SettingsOperations, SettingsError, settingsSchema } from './settings.js';
import { UserOperations, UserError } from './users.js';
import type { UserService } from '../../userAccess/UserService.js';
import { hostUserManager } from '../../userAccess/UserManager.js';
import { originOf } from '../modelApi.js';
import { isSafeModelName } from '../middleware/modelName.js';
import { InstanceOperations, InstanceError, DEFAULT_LIMIT as INSTANCES_LIMIT } from './instances.js';
import { invokeDecision } from '../decisions.js';
import { labelFilterQuery, labeledTasks, labeledInstances, LabelFilterError, listViewOf } from './labels.js';
import { ListColumnError } from '../../index.js';
import { serverEnvironment, environmentFor } from '../../runtime/environment.js';
import { levelsFor } from '../aiAccess.js';
import { GuideOperations, GuideError } from './guide.js';
import { WorkloadOperations, WorkloadError } from './workload.js';
import { contractProblems } from '../../index.js';

/*
 * API v3, /api/v3 (docs/design/api-v3.md): every call through the door (a user's token, or the service key) and as
 * that user. Errors are { error: { code, message } } with the status their kind gives; lists are { items, next }, and
 * the next page is asked with ?cursor=<next> (next is absent on the last page; the cursor is opaque).
 */

/** A rule that can not be evaluated: not there (404), or failing on the data given (422). */
class RuleError extends Error {
    constructor(public status: number, message: string, public code: string) { super(message); }
}

/** A page's bookmark as the client sees it: opaque. */
const toCursor = (position: string | null) => position ? Buffer.from(position).toString('base64url') : undefined;
const fromCursor = (cursor: unknown) => typeof cursor === 'string' ? Buffer.from(cursor, 'base64url').toString() : undefined;
/** API v3; `users`: the users bpmn-web manages (its own user manager's; null: the application manages them). */
export function v3Router(server, { users: managed }: { users?: UserService | null } = {}) {
    const router = express.Router();
    const tokens = new Tokens(server);
    const handoffs = new Handoffs(server);
    const str = (value: unknown) => typeof value === 'string' && value ? value : undefined;
    const tasks = new TaskOperations(server);
    const guides = new GuideOperations(server);
    const instances = new InstanceOperations(server);
    const models = new ModelOperations(server);
    const policies = new PolicyOperations(server);
    const settings = new SettingsOperations(server);
    const users = managed === undefined ? new UserOperations(server) : new UserOperations(server, managed);
    /** Where a person opens a model: the editor (signed in to the site; a token does not open it). */
    const editorUrl = (req, name: string) => `${originOf(req)}/model/edit/${encodeURIComponent(name)}`;
    /** Changing models and running tests: design on, and a designer's token or the service key. */
    const designer = (req, res, next) => {
        try { models.assertDesign(req.apiUser, { service: req.apiCredential === 'service' }); next(); }
        catch (error) { res.status(error.status).json({ error: { code: error.code, message: error.message } }); }
    };

    // the contract, with no credential: the address as the client used it (https behind a proxy)
    router.get('/openapi.json', (req, res) => {
        const proto = String(req.get('x-forwarded-proto') ?? req.protocol).split(',')[0].trim();
        const host = String(req.get('x-forwarded-host') ?? req.get('host')).split(',')[0].trim();
        res.json(openApiV3(`${proto}://${host}`));
    });
    router.use(door('v3', tokens));

    /**
     * A person's AI link reaches only its level (aiAccess.ts): work everywhere but models and settings; design, models
     * too; administer, the settings too. A token with no level (an application's, the pages') only its user's rights.
     */
    const needs = (level: 'design' | 'administer') => (req, res, next) => !req.apiScope || req.apiScope === level ? next()
        : res.status(403).json({ error: { code: 'LEVEL_REFUSED', message: `This link's level is ${req.apiScope}: this needs a ${level} link` } });
    router.use('/models', needs('design'));
    router.use('/policies', needs('design'));
    // the settings: an administrator's (or the service key's), and an AI link's at the administer level
    router.use('/settings', needs('administer'), (req: any, res, next) => req.apiCredential === 'service' || isAdminGroups(req.apiUser.userGroups) ? next()
        : res.status(403).json({ error: { code: 'ADMIN_REQUIRED', message: 'Only an administrator reads the settings' } }));

    // the users: an administrator's own token or the service key; never an AI link, whatever its level
    router.use('/users', (req: any, res, next) => req.apiScope
        ? res.status(403).json({ error: { code: 'LEVEL_REFUSED', message: 'An AI link does not reach the users' } })
        : req.apiCredential === 'service' || isAdminGroups(req.apiUser.userGroups) ? next()
        : res.status(403).json({ error: { code: 'ADMIN_REQUIRED', message: 'Only an administrator manages the users' } }));

    // performance (docs/design/scheduling-performance.md §4): the service key, administrators, designers, the groups
    // PERFORMANCE_GROUPS names; an AI link at the design level
    router.use('/performance', needs('design'), (req: any, res, next) => req.apiCredential === 'service' || mayMeasure(req.apiUser) ? next()
        : res.status(403).json({ error: { code: 'PERFORMANCE_REFUSED', message: 'Performance is for administrators, designers and the groups PERFORMANCE_GROUPS names' } }));

    /** Only with the service key: an application's back end, never a user's token. */
    const serviceOnly = (req, res, next) => req.apiCredential === 'service' ? next()
        : res.status(403).json({ error: { code: 'SERVICE_KEY_REQUIRED', message: 'Only the service key (x-api-key) may do this' } });

    /** An operation's answer, with its status (or the status its result gives: 201 for a model created), or its error. */
    const handler = (fn, status: number | ((result) => number) = 200) => async (req, res, next) => {
        try {
            const result = await fn(req, req.apiUser);
            res.status(typeof status === 'function' ? status(result) : status).json(result);
        }
        catch (error) {
            if (error instanceof ModelError || error instanceof PolicyError)
                return res.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } });
            if (error instanceof TokenError || error instanceof HandoffError || error instanceof InstanceError || error instanceof SettingsError || error instanceof UserError || error instanceof RuleError || error instanceof LabelFilterError || error instanceof ListColumnError || error instanceof GuideError || error instanceof WorkloadError || error instanceof EndpointError)
                return res.status(error.status).json({ error: { code: error.code, message: error.message } });
            // the task operations' errors, and the engine's, as v2 sorts them; in v3's shape
            const [code, body] = v2TaskError(error) as [number, any];
            if (body.code === 'BAD_AFTER')
                return res.status(400).json({ error: { code: 'BAD_CURSOR', message: 'cursor is a page\'s next' } });
            res.status(code).json({ error: { code: body.code, message: body.errors, ...(body.details ? { details: body.details } : {}) } });
        }
    };

    // the application's contract (app-contract.json, docs/design/app-contract.md): what a model may use of it; 404 without one
    router.get('/application', (req, res) => {
        let contract = null;
        try { contract = server.appDelegate?.describe?.() ?? null; } catch { contract = null; }
        if (!contract) return res.status(404).json({ error: { code: 'NO_CONTRACT', message: 'This application publishes no contract (app-contract.json)' } });
        res.json({ ...contract, problems: contractProblems(contract) });
    });

    // who I am, and what I may do
    router.get('/me', handler(async (req, user) => ({
        userName: user.userName,
        groups: user.userGroups,
        credential: req.apiCredential,
        // aiLink: a link for their AI agent (/ai/key), with the AI Agents add-on on and a level for them
        may: { start: true, design: canDesign(user), administer: isAdminGroups(user.userGroups),
            aiLink: req.app?.locals?.addOnOn?.('ai') !== false && levelsFor(user).length > 0 },
        // the server's environment, for an application's own layout to show (runtime/environment.ts)
        environment: environmentFor(req.user),      // exempt from READ_ONLY: a person signed in to the pages (a token is not)
    })));

    // ---- processes: what this user may start, and starting one as them

    router.get('/processes/startable', handler(async (req, user) => ({ items: await tasks.startable(user) })));
    // a process explained, for whoever may start it or works in it (guide.ts)
    router.get('/processes/:name/guide', handler((req, user) => guides.guide(user, req.params.name)));
    router.post('/processes/:name/start', handler(async (req, user) => {
        const { instance, task, confirmation } = await tasks.start(user, req.params.name, { data: req.body?.data ?? {}, startNodeId: req.body?.startNodeId });
        return { instance: (await labeledInstances(server, [instance]))[0], task: task ? (await labeledTasks(server, [task]))[0] : null, ...(confirmation ? { confirmation } : {}) };
    }, 201));
    // a start form's field with a list or a lookup: its choices, for { text, data, startNodeId } (docs/design/form-lookups.md)
    router.post('/processes/:name/choices/:field', handler(async (req, user) => tasks.startChoices(user, req.params.name, req.params.field, req.body ?? {})));

    // ---- workload: a person's or a team's open work (workload.ts, docs/design/workload.md): ?user= or ?group=
    const workload = new WorkloadOperations(server);
    router.get('/workload', handler(async (req, user) => workload.of(
        { userName: user.userName, userGroups: user.userGroups ?? [], tenantId: user.tenantId ?? null },
        { user: typeof req.query.user === 'string' ? req.query.user : undefined, group: typeof req.query.group === 'string' ? req.query.group : undefined },
        await accessDirectory(req, server), { userManager: req.app?.get?.('userManager') })));

    // ---- tasks: the waiting tasks this user has a part in; one with its form; claim; complete. Each labeled (labels.ts).

    const oneTask = async task => (await labeledTasks(server, [task]))[0];
    router.get('/tasks', handler(async (req, user) => {
        // a filter by label: ?model=&field=&op=&value=&search=
        const query = await labelFilterQuery(server, req.query, typeof req.query.model === 'string' ? req.query.model : undefined) ?? {};
        // the ones this user completed, newest first
        if (req.query.status === 'completed')
            return { items: await labeledTasks(server, await tasks.completed(user, { limit: req.query.limit === undefined ? 10 : Number(req.query.limit), query })) };
        // the person's columns, and what it is sorted by: ?columns=Client,data.amount&sort=Client&order=asc
        const view = await listViewOf(server, req.query, typeof req.query.model === 'string' ? req.query.model : undefined);
        const { tasks: items, next } = await tasks.list(user, {
            limit: req.query.limit === undefined ? DEFAULT_LIMIT : Number(req.query.limit),
            after: fromCursor(req.query.cursor),
            query, ...view,
        });
        return { items: await labeledTasks(server, items), ...(next ? { next: toCursor(next) } : {}) };
    }));
    router.get('/tasks/:id', handler(async (req, user) => oneTask(await tasks.get(user, req.params.id))));
    // a form field with a list or a lookup: its choices, for { text, data } (docs/design/form-lookups.md)
    router.post('/tasks/:id/choices/:field', handler(async (req, user) => tasks.choices(user, req.params.id, req.params.field, req.body ?? {})));
    router.post('/tasks/:id/claim', handler(async (req, user) => ({ task: await oneTask((await tasks.claim(user, req.params.id)).task) })));
    // who has it, or is offered it: a person; groups or people, no one holding it; released (pages-decisions.md T25)
    router.post('/tasks/:id/assign', handler(async (req, user) => ({ task: await oneTask((await tasks.reassign(user, req.params.id, req.body ?? {})).task) })));
    router.post('/tasks/:id/release', handler(async (req, user) => ({ task: await oneTask((await tasks.reassign(user, req.params.id, { assignee: null })).task) })));
    router.post('/tasks/:id/complete', handler(async (req, user) => {
        const { task, instance, confirmation } = await tasks.complete(user, req.params.id, req.body?.data ?? {});
        return { task: await oneTask(task), instance: (await labeledInstances(server, [instance]))[0], ...(confirmation ? { confirmation } : {}) };
    }));

    // ---- instances: those this user may see; one; why it went the way it did; what moves it on

    const limitOf = (req, fallback) => req.query.limit === undefined ? fallback : Number(req.query.limit);
    router.get('/instances', handler(async (req, user) => {
        const name = typeof req.query.name === 'string' ? req.query.name : undefined;
        const { instances: items, next } = await instances.list(user, {
            status: typeof req.query.status === 'string' ? req.query.status : undefined,
            name,
            limit: limitOf(req, INSTANCES_LIMIT),
            after: fromCursor(req.query.cursor),
            // a filter by label, within the model named: ?field=&op=&value=&search=
            query: await labelFilterQuery(server, req.query, name),
            // the person's columns, and what it is sorted by: ?columns=Client,data.amount&sort=Client&order=asc
            ...await listViewOf(server, req.query, name),
        });
        return { items, ...(next ? { next: toCursor(next) } : {}) };
    }));
    // before /instances/:id: the running instances held at a join nothing can reach any more (?name=<model>)
    router.get('/instances/stuck-joins', handler((req, user) => {
        const name = req.query.name;
        if (name !== undefined && (typeof name !== 'string' || !isSafeModelName(name)))
            throw new InstanceError(400, 'name is a model name', 'BAD_NAME');
        return instances.stuckJoins(user, name || undefined);
    }));
    router.get('/instances/:id', handler((req, user) => instances.get(user, req.params.id)));
    router.get('/instances/:id/rationale', handler((req, user) => instances.rationale(user, req.params.id)));
    router.get('/instances/:id/diagram', handler((req, user) => instances.diagram(user, req.params.id)));
    router.get('/instances/:id/notifications', handler((req, user) => instances.notifications(user, req.params.id)));
    // who may do what with a case names people: an administrator's own token or the service key; never an AI link
    router.get('/instances/:id/access', (req: any, res, next) => req.apiScope
        ? res.status(403).json({ error: { code: 'LEVEL_REFUSED', message: 'An AI link does not reach who may do what' } })
        : req.apiCredential === 'service' || isAdminGroups(req.apiUser?.userGroups) ? next()
        : res.status(403).json({ error: { code: 'ADMIN_REQUIRED', message: 'Only an administrator sees who may do what with an instance' } }),
        handler(async (req, user) => instances.whoMay(user, req.params.id, await accessDirectory(req, server))));
    router.post('/instances/:id/events/:elementId', handler(async (req, user) => ({ instance: await instances.startEvent(user, req.params.id, req.params.elementId, req.body?.data ?? {}) })));
    router.post('/instances/:id/restart', handler(async (req, user) => ({ instance: await instances.restart(user, req.params.id, req.body?.itemId, req.body?.data ?? {}) })));
    router.post('/instances/:id/data', handler(async (req, user) => ({ instance: await instances.updateData(user, req.params.id, req.body?.data) })));
    router.delete('/instances/:id', handler((req, user) => instances.remove(user, req.params.id)));

    // ---- models and their tests: read by anyone the door lets in; changed and tested by design

    // ---- performance: how long cases and their steps take; days (1 to 3650, default 30), model, type (a step's), tests
    const performanceOf = async (req) => {
        const days = Math.min(3650, Math.max(1, Math.round(Number(req.query.days ?? 30)) || 30));
        const model = typeof req.query.model === 'string' && req.query.model.trim() ? req.query.model.trim() : null;
        const now = new Date();
        return performanceReport(server, { from: new Date(now.getTime() - days * 86400000), to: now, model, includeTests: req.query.tests === 'true', byPerson: byPersonOn() }, now);
    };
    const range = r => ({ from: r.from, to: r.to, model: r.model, cases: r.cases, capped: r.capped });
    router.get('/performance/processes', handler(async req => { const r = await performanceOf(req); return { ...range(r), periods: r.periods, items: r.models }; }));
    router.get('/performance/steps', handler(async req => {
        const r = await performanceOf(req);
        const type = typeof req.query.type === 'string' && req.query.type ? req.query.type : null;
        return { ...range(r), items: type ? r.steps.filter(s => s.type === type) : r.steps };
    }));
    router.get('/performance/people', (req: any, res, next) => byPersonOn() ? next()
        : res.status(404).json({ error: { code: 'PERFORMANCE_BY_PERSON_OFF', message: "Each person's figures are off: the setting PERFORMANCE_BY_PERSON" } }),
        handler(async req => { const r = await performanceOf(req); return { ...range(r), items: r.people ?? [] }; }));

    router.get('/models', handler(async req => ({ items: (await models.list()).map(name => ({ name, url: editorUrl(req, name) })) })));
    router.get('/models/:name', handler(async req => ({ ...await models.get(req.params.name), url: editorUrl(req, req.params.name) })));
    router.put('/models/:name', designer, handler(async (req, user) => {
        const saved = await models.save(user, req.params.name, req.body?.source, { force: req.query.force === 'true' });
        return { ...saved, url: editorUrl(req, saved.name) };
    }, saved => saved.created ? 201 : 200));
    router.delete('/models/:name', designer, handler(req => models.remove(req.params.name)));
    router.post('/models/:name/rename', designer, handler(req => models.rename(req.params.name, req.body?.newName)));
    router.post('/models/:name/verify', handler(req => models.verify(req.params.name, req.body?.source)));
    router.get('/models/:name/elements/:elementId', handler(req => models.element(req.params.name, req.params.elementId)));
    router.get('/models/:name/feature', handler(req => models.feature(req.params.name)));
    router.put('/models/:name/feature', designer, handler(req => models.saveFeature(req.params.name, req.body?.text, req.body?.base)));
    router.post('/models/:name/test', designer, handler(req => models.test(req.params.name, req.body?.source, { raw: req.query.raw === 'true', model: req.body?.model, models: req.body?.models })));

    // ---- policies (routes/api/policies.ts): ?kind=rules (the default; policies/<Name>.rules and its .rules.feature) or
    // assignment, security, notification (<kind>/<Name>.dmn.xml and its decision tests). Read and checked by anyone the
    // door lets in; saved, tested and deleted by design. Each kind is the Policies add-on's: off, 404
    const addOnOn = (req, kind: string) => req.app?.locals?.addOnOn?.(kind) !== false;
    const policyKind = (req) => {
        const kind = policies.kind(req.query.kind ?? req.body?.kind);
        if (!addOnOn(req, kind)) throw new PolicyError(404, `The Policies add-on is off (app-config.json): no ${kind} policies`, 'POLICIES_OFF');
        return kind;
    };
    router.get('/policies', handler(req => {
        const asked = req.query.kind === undefined || req.query.kind === '' ? null : policyKind(req);
        const kinds = asked ? [asked] : POLICY_KINDS.filter(k => addOnOn(req, k));
        if (!kinds.length) throw new PolicyError(404, 'The Policies add-on is off (app-config.json)', 'POLICIES_OFF');
        return { items: kinds.flatMap(k => policies.list(k)) };
    }));
    router.get('/policies/:name', handler(req => policies.get(req.params.name, policyKind(req))));
    router.put('/policies/:name', designer, handler((req, user) => policies.save(user, req.params.name, policyKind(req), req.body), saved => saved.created ? 201 : 200));
    router.post('/policies/:name/check', handler(req => policies.check(req.params.name, policyKind(req), req.body)));
    router.post('/policies/:name/test', designer, handler(req => policies.test(req.params.name, policyKind(req), req.body)));
    router.delete('/policies/:name', designer, handler(req => policies.remove(req.params.name, policyKind(req), { force: req.query.force === 'true' })));

    // ---- the settings, read (secrets masked), and their checks; nothing here changes one

    router.get('/settings', handler(() => settings.list()));
    router.get('/settings/schema', handler(() => settingsSchema()));
    router.post('/settings/checks/:name', handler(req => settings.check(req.params.name)));

    // ---- the users (an administrator's)

    router.get('/users', handler(() => users.list()));
    router.post('/users', handler(req => users.add(req.body ?? {}), 201));
    router.put('/users/:userName/groups', handler(req => users.setGroups(req.params.userName, req.body?.groups)));
    router.post('/users/:userName/password', handler(req => users.setPassword(req.params.userName, req.body?.password)));
    router.delete('/users/:userName', handler((req, user) => users.remove(req.params.userName, user.userName)));

    // ---- messages and signals (the system's)

    router.post('/messages/:id', handler((req, user) => instances.message(user, req.params.id, req.body?.data ?? {}, req.body?.matchingKey ?? {})));
    router.post('/signals/:id', handler((req, user) => instances.signal(user, req.params.id, req.body?.data ?? {}, req.body?.matchingKey ?? {})));
    router.post('/conditions/evaluate', handler((req, user) => instances.evaluateConditions(user, req.body?.data ?? {}, req.body?.models)));

    // ---- rules: a decision table of the models folder, evaluated with the data given; anyone the door lets in (it changes nothing)

    router.post('/rules/:name', handler(async req => {
        const data = req.body?.data ?? {};
        if (typeof data !== 'object' || Array.isArray(data))
            throw new RuleError(400, "data is an object: the decision's inputs by name", 'BAD_DATA');
        try { return await invokeDecision(server, { decision: req.params.name, data }); }
        catch (error) {
            if (/^Decision '.*' not found/.test(error?.message ?? ''))
                throw new RuleError(404, error.message, 'RULE_NOT_FOUND');
            throw new RuleError(422, error?.message ?? String(error), 'RULE_FAILED');
        }
    }));

    // ---- tokens

    // a token for one of the application's users: { userName, groups, minutes }
    // (none with the application's user manager: the application issues the credentials)
    const ownTokens = (req, res, next) => hostUserManager(req)
        ? res.status(409).json({ error: { code: 'TOKENS_ELSEWHERE', message: 'The application issues the credentials: ask it' } })
        : next();
    router.post('/tokens', serviceOnly, ownTokens, handler(async req => {
        const issued = await tokens.issue(req.body ?? {}, req.apiUser.userName);
        receivedFromApp('token', { userName: req.body?.userName, groups: req.body?.groups, issuedBy: req.apiUser.userName });
        return issued;
    }, 201));

    // a handoff: a one-visit link that opens one page of this server for one of the application's users, with no second
    // sign-in: { userName, groups, page: { type: 'task', id }, returnTo, minutes } (routes/embed.ts)
    router.post('/handoffs', serviceOnly, ownTokens, handler(async req => {
        const issued = await handoffs.issue(req.body ?? {}, req.apiUser.userName, process.env.SITE_URL || originOf(req));
        // what arrived is shown on the contract card (the step: the key, the application to OWF)
        receivedFromApp('handoff', { userName: issued.userName, groups: req.body?.groups, page: issued.page, issuedBy: req.apiUser.userName });
        return issued;
    }, 201));

    // interaction endpoints (the endpoints add-on, docs/docs/endpoints.md): a secret address that does one operation without a sign-in.
    // Made, listed and revoked with the service key; the token is in the url answered once, and is not kept
    const endpoints = new Endpoints(server);
    const endpointsOn = (req, res, next) => req.app?.locals?.addOnOn?.('endpoints') ? next()
        : res.status(404).json({ error: { code: 'ADDON_OFF', message: 'The endpoints add-on is off: turn it on in Settings, or in app-config.json ({ "addOns": ["endpoints"] })' } });
    router.post('/endpoints', serviceOnly, endpointsOn, handler(async req => endpoints.issue(req.body ?? {}, req.apiUser.userName, process.env.SITE_URL || originOf(req)), 201));
    router.get('/endpoints', serviceOnly, endpointsOn, handler(async req => ({
        items: await endpoints.list({ task: str(req.query.task), instance: str(req.query.instance), process: str(req.query.process), messageId: str(req.query.messageId) }),
    })));
    router.delete('/endpoints/:id', serviceOnly, endpointsOn, handler(async req => ({ revoked: await endpoints.revoke(req.params.id) })));

    // revoke a user's tokens: ?userName=
    router.delete('/tokens', serviceOnly, ownTokens, handler(async req => {
        const userName = req.query.userName;
        if (typeof userName !== 'string' || !userName)
            throw new TokenError(400, 'userName is required', 'BAD_USER');
        return { revoked: await tokens.revoke(userName) };
    }));

    router.use((req, res) => res.status(404).json({ error: { code: 'NO_ROUTE', message: `No API v3 route ${req.method} ${req.originalUrl.split('?')[0]}` } }));
    return router;
}

/** The token store's indexes: part of a server's setup. */
export const installTokens = server => new Tokens(server).install();
export const installHandoffs = server => new Handoffs(server).install();
