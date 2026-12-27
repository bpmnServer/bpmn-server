/**
 * The dashboards, one per role:
 *   /dashboard          my work: tasks waiting for me, tasks I completed, processes I can start
 *   /dashboard/design   designers: models and their problems, tests, decisions, templates
 *   /dashboard/admin    administrators: the server, users, operations (locks, hung items), backup, restart
 *   /dashboard/catalog  designers: browse the model catalog (CATALOG_URL) and import its models
 *   /dashboard/settings     administrators and designers: the settings, how the workflows meet the application, the add-ons
 */
import express from 'express';
import FS from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { evaluateInPlayground, SecureUser, ROLE_PERMISSIONS, BPMNAPI, contractProblems, verifyModel, dateDiff, labelItems, roleNames, saveRoleNames, roleUses, renameRole, roleNameProblem, readAppContract, saveContractApi, saveContractRoles, saveContractModels, saveContractTests, saveContractItemSyncTo, modelNeeds, featureScenarios, APP_CONTRACT_FILE, policyNames, rulePolicyNames, SecurityPolicy, DEFAULT_SECURITY_POLICY, notificationPolicyNames, findNotifications, connectorsTesting, outboxCounts, listOutbox, listInbox, retryOutbox, discardOutbox, retryInbox } from '../index.js';
import { Common } from './common.js';
import { runProcess } from './runErrors.js';
import { pageApi } from './api/pageClient.js';
import { loadTemplateCatalog, templatesOn } from './elementTemplates.js';
import { modelFeatures } from '../modelFeatures.js';
import { MODEL_FEATURES } from '../modelFeatureCatalog.js';
import { listScenarioSets, listDecisionTestSets, loadScenarios, saveScenarios, withRuns, saveRuns, runScenarioInEngine } from '../testing/scenarios.js';
import { modelDescription, modelElements, savedCoverage } from '../testing/modelCoverage.js';
import { runSuite } from '../testing/suite.js';
import { reachedIn } from '../testing/coverage.js';
import { loadDecisionTests, runDecisionTestsInEngine } from '../testing/decisionTests.js';
import { adminDisabled, afterWork, canDesign, isAdminGroups } from '../userAccess/roles.js';
import { userNameProblem } from '../userAccess/UserService.js';
import { ownUsers } from '../userAccess/UserManager.js';
import validator from 'validator';
import { labelFilterOf } from './labelFilter.js';
import { hasFormKey, formKeyAddress, withIdentifiers } from './formKey.js';
import { listViewOf, withChoices, hrefWith, MY_WORK_COLUMNS, INSTANCE_COLUMNS } from './listView.js';
import { loadCatalog, findCatalogEntry, readCatalogFile, catalogLocation } from './catalog.js';
import { loadConnectorCatalog, connectorCatalogLocation } from './connectorCatalog.js';
import { isSafeModelName, guardModelParams } from './middleware/modelName.js';
import { bpmnToSvg } from './bpmnToSvg.js';
import crypto from 'node:crypto';
import { hostSettings as hostSettingsOf } from '../runtime/hostSettings.js';
import { policySummaries, runPolicyTests } from './policyView.js';
import { performanceReport, mayMeasure as measures, byPersonOn } from './performance.js';
import { attachedInSource, servicesNeeded } from '../index.js';
import { INTEGRATION_POINTS, groupedPoints, EnvFile, settingsOf, changesFrom, appServiceNames, summaryOf, addOnArea, arrangeAreas, allSettingsArea, rolePermissions, SERVER_ROLES, contractCard, deliveryOf, SECTION_OF } from './integration.js';
import { testWhere, testDocument, testKeyOut, testCase } from './integrationSteps.js';
import { addOnsOf, readAppConfig, addOnsOn, addOnsSaid, APP_CONFIG_FILE } from '../index.js';
import type { IAddOnManifest } from '../index.js';
import { markdownHtml } from './markdown.js';

const handler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** A comma list or an array, as an array. */
/** A comma list (or a list), trimmed, its empty entries left out. */
const toList = (v): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map(s => String(s).trim()).filter(Boolean);

const DMN_FILE = /\.dmn(\.xml)?$/i;
/** My work's lists: the tasks (assigned to the person, available to them, recently completed, everyone's) and the cases. */
const TASK_KINDS = ['assigned', 'available', 'completed', 'everyone'];
const CASE_KINDS = ['running', 'completed'];
const CASES_PAGE = 50;
/**
 * What My work shows, as the person ticked it (?tasks=… &cases=…, each with its _set when every box is cleared): kept in
 * their session, so a filter, a column or the next page keeps it. At first: their waiting tasks, their running cases.
 * Everyone's tasks only for an administrator.
 */
function shownOf(req, isAdmin: boolean): { tasks: string[]; cases: string[] } {
    const kept = req.session?.myWork ?? { tasks: ['assigned', 'available'], cases: ['running'] };
    const asked = (name: string, kinds: string[], now: string[]) =>
        req.query[name] === undefined && req.query[name + '_set'] === undefined ? now : kinds.filter(k => toList(req.query[name]).includes(k));
    const show = { tasks: asked('tasks', TASK_KINDS, kept.tasks), cases: asked('cases', CASE_KINDS, kept.cases) };
    if (req.session) req.session.myWork = show;
    return { tasks: show.tasks.filter(k => k !== 'everyone' || isAdmin), cases: show.cases };
}

/** The console's commands, as `npm run cli` lists them. */
const CONSOLE_COMMANDS = [
    ['s', 'start a process'], ['lo', 'list outstanding items'], ['li', 'list items'], ['l', 'list instances of a process'],
    ['di', 'display an instance'], ['i', 'invoke (complete) a task'], ['sgl', 'signal a task'], ['msg', 'throw a message'],
    ['se', 'start event'], ['rs', 'restart an instance'], ['d', 'delete instances'], ['lm', 'list models'],
    ['lme', 'list model events'], ['ck', 'check locks (and delete them)'], ['re', 'recover hung items'],
    ['lu', 'list users'], ['spw', 'set a user\'s password'],
    ['co', 'list connectors (coa add, cok set its key, coe enable or disable, cot test, cor refresh, cod delete, coc call)'],
];

/** Why a scenario or a decision's test failed: its failed step, else its failed checks. */
function failedChecks(result): string {
    const step = result.steps?.find(s => !s.ok);
    if (step) return `step ${step.element}: ${step.error}`;
    return (result.checks ?? []).filter(c => !c.ok).map(c => `${c.what} (was ${JSON.stringify(c.actual)})`).join('; ');
}

/** What restarts this process when it exits, if anything does. */
function supervisor(): string | null {
    if (process.env.RESTART_ON_EXIT === 'true') return 'RESTART_ON_EXIT';
    if (process.env.pm_id !== undefined) return 'pm2';
    if (process.env.INVOCATION_ID) return 'systemd';
    if (FS.existsSync('/.dockerenv')) return 'Docker';
    return null;
}

function packageVersion(name: string): string {
    try {
        return JSON.parse(FS.readFileSync(createRequire(import.meta.url).resolve(`${name}/package.json`), 'utf8')).version;
    }
    catch {
        return '';
    }
}

/** The database URL without its credentials; a SQLite database's file. */
function databaseName(): string {
    if (process.env.DATABASE?.startsWith('sqlite:'))
        return process.env.DATABASE;
    try {
        const url = new URL(process.env.MONGO_DB_URL);
        return `${url.host}${url.pathname}`;
    }
    catch {
        return '';
    }
}

export class Dashboards extends Common {
    /**
     * The roles for the Administration page: the names, each with where it is used and how many users are in its
     * group; the names used (lanes, policies) that they don't list; or its error. `declared` is where the roles come
     * from when the caller has worked it out (the application's contract, since 3.7.5); without it, the models
     * folder's legacy roles.json.
     */
    async roles(definitionsPath: string, users: any[] | null, declared?: { names: string[]; where: string; writable: boolean } | null) {
        let names: string[] | null;
        try { names = declared ? declared.names : roleNames(definitionsPath); }
        catch (exc) { return { error: exc.message, list: [], unlisted: [] }; }
        const uses = await roleUses(definitionsPath);
        const members = (role: string) => users ? users.filter(u => (u.userGroups || []).includes(role)).length : null;
        const list = (names ?? []).map(name => ({ name, uses: uses.get(name) ?? [], members: members(name) }));
        const unlisted = [...uses.keys()].filter(name => !(names ?? []).includes(name) && !roleNameProblem(name)).sort()
            .map(name => ({ name, uses: uses.get(name) }));
        // where they are, and whether this page may change them (a contract from describe() is read-only)
        return { file: names !== null, list, unlisted, where: declared?.where, writable: declared ? declared.writable : true };
    }

    /** verifyModel's counts per model, kept while the file is unchanged */
    verified = new Map<string, { mtime: number; errors: number; warnings: number; description?: string; features?: { id: string; name: string; at: string[] }[] }>();

    config() {
        const router = express.Router();
        guardModelParams(router);
        const server = this.webApp.bpmnServer;
        const api = new BPMNAPI(server);
        const folder = () => server.configuration.definitionsPath;
        /**
         * Where this server's roles are, and whether the page may change them: the contract's file when it declares
         * any (or has none anywhere, so a first role starts there), the legacy roles.json when that is what has them,
         * and nothing writable when the contract comes from the delegate's describe() instead of a file.
         */
        const rolesStore = () => {
            const contractFile = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const declared = (server.appDelegate as any)?.describe?.()?.roles ?? null;
            const fromFile = readAppContract(contractFile).contract?.roles ?? null;
            // a contract from code: nothing to write back to
            if (declared?.length && !fromFile?.length)
                return { kind: 'code' as const, names: declared.map(r => r.name), roles: declared, writable: false, where: "the delegate's describe()" };
            if (fromFile?.length)
                return { kind: 'contract' as const, names: fromFile.map(r => r.name), roles: fromFile, writable: true, where: APP_CONTRACT_FILE, file: contractFile };
            const legacy = roleNames(folder());
            if (legacy?.length)
                return { kind: 'legacy' as const, names: legacy, roles: legacy.map(name => ({ name })), writable: true, where: 'roles.json' };
            // none anywhere: a first role goes where roles belong now
            return { kind: 'contract' as const, names: [], roles: [], writable: true, where: APP_CONTRACT_FILE, file: contractFile };
        };
        /** An application is integrated when its contract declares an API: its roles are the application's, so this page only adds. */
        const integrated = () => (readAppContract(server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE)).contract?.apis?.length ?? 0) > 0;
        const writeRoles = (store: ReturnType<typeof rolesStore>, roles: { name: string; title?: string; description?: string }[]) => {
            if (store.kind === 'legacy') saveRoleNames(folder(), roles.map(r => r.name));
            else saveContractRoles(store.file!, roles);
        };

        router.use(this.isAuthenticated);

        const secureUser = (req) => process.env.REQUIRE_AUTHENTICATION === 'false'
            ? SecureUser.SystemUser()
            : new SecureUser({ userName: req.user.userName, userGroups: req.user.userGroups, tenantId: req.user.tenantId });
        const roles = (req) => ({
            isAdmin: !adminDisabled() && (process.env.REQUIRE_AUTHENTICATION === 'false' || isAdminGroups(req.user?.userGroups)),
            isDesigner: canDesign(req.user),
        });
        // v3's startable processes as the start forms' views have them: their fields, from the form
        // formKey: the application's own page for this start event, when the model names one (docs/design/form-keys.md)
        const startsOf = (items) => items.map(s => ({ processName: s.processName, startNodeId: s.startNodeId, name: s.name, fields: s.form?.fields ?? [], formKey: s.form?.formKey, instructionsHtml: markdownHtml(s.instructions) }));
        /**
         * Each start event's `formAddress`: where its own page is, with the process
         * and element added (form-keys.md §4). Absent when it has no form key, or it is blank —
         * then the start page draws its fields, as before.
         */
        const withFormAddresses = async (starts, server, req) => Promise.all(starts.map(async s => {
            if (!hasFormKey(s.formKey)) return s;
            const address = formKeyAddress(s.formKey);
            if (!address) return s;
            return { ...s, formAddress: withIdentifiers(address, {
                processName: s.processName, startNodeId: s.startNodeId,
                returnTo: typeof req.query.returnTo === 'string' ? req.query.returnTo : undefined,
            }) };
        }));
        const render = (req, res, view, data) => res.render('dashboards/' + view, { ...data, ...roles(req), me: req.user?.userName, user: req.user, request: req });

        // ---- my work ----------------------------------------------------------------------------------------
        // through API v3's operations, as the person (routes/api/pageClient.ts): their waiting tasks, the ones they
        // completed, what they may start
        router.get('/', handler(async (req, res) => {
            const api = await pageApi(req, server);
            const me = api.user.userName;
            const { isAdmin } = roles(req);
            // what the lists show (the boxes the person ticked): kept in the session, so a filter or a column change keeps them
            const show = shownOf(req, isAdmin);
            // filtered by the labels' named values, as the URL says (routes/labelFilter.ts)
            // the tasks' columns and sort, as the person chose them (routes/listView.ts); the cases' their own (case_)
            const listView = await listViewOf(server, req, { list: 'my-work', action: '/dashboard#tasks', own: MY_WORK_COLUMNS, defaultSort: { sort: 'started', order: 'asc' } });
            const caseView = await listViewOf(server, req, { list: 'my-cases', prefix: 'case_', action: '/dashboard#cases', own: INSTANCE_COLUMNS, defaultSort: { sort: 'started', order: 'desc' }, sortsInStore: true });
            const labelFilter = await labelFilterOf(server, req, '/dashboard#tasks', { other: 'case_', dataFields: listView.view.filterFields });
            const caseFilter = await labelFilterOf(server, req, '/dashboard#cases', { prefix: 'case_', other: '', dataFields: caseView.view.filterFields });
            const filtered = labelFilter.query ?? {};
            // the cases: running (not ended), completed (ended or terminated), or both; none ticked, none read
            const ended = { status: { $in: ['end', 'terminated'] } }, notEnded = { status: { $nin: ['end', 'terminated'] } };
            const byStatus = show.cases.includes('running') ? (show.cases.includes('completed') ? null : notEnded) : ended;
            const caseQuery = [caseFilter.query, byStatus].filter(q => q && Object.keys(q).length);
            const after = typeof req.query.case_after === 'string' ? req.query.case_after : undefined;
            const [waiting, everyone, done, startable, cases] = await Promise.all([
                api.waiting(200, filtered, listView.asked),
                show.tasks.includes('everyone') ? api.allWaiting(200, filtered, listView.asked) : [],
                show.tasks.includes('completed') ? api.completed(20, filtered) : [],
                api.startable(),
                show.cases.length ? api.instances(CASES_PAGE, after, caseQuery.length > 1 ? { $and: caseQuery } : caseQuery[0], caseView.asked) : { instances: [], next: undefined },
            ]);
            // one list of tasks, each marked with what it is to the person: assigned to them, available, someone else's, completed
            const tasks = [];
            const theirs = new Set();
            for (const task of waiting as any[]) {
                theirs.add(task.id);
                const kind = task.assignee === me ? 'assigned' : task.assignee ? null : 'available';
                if (kind && show.tasks.includes(kind)) tasks.push({ ...task, kind, fromNow: dateDiff(task.startedAt) });
            }
            for (const task of everyone as any[])
                if (!theirs.has(task.id)) tasks.push({ ...task, kind: 'everyone', fromNow: dateDiff(task.startedAt) });
            for (const task of done as any[])
                tasks.push({ ...task, kind: 'completed', fromNow: '', endedFromNow: dateDiff(task.endedAt) });
            // what each task is for: its label and its case's (addons/labels/Labels.ts)
            await labelItems(server, tasks);
            const caseList = (cases.instances as any[]).map(c => ({ ...c, fromNow: dateDiff(c.startedAt), endFromNow: c.endedAt ? dateDiff(c.endedAt) : '' }));
            // the column pickers offer the models in each list, their label values and form fields
            await withChoices(server, listView, tasks.map(t => t.processName));
            await withChoices(server, caseView, caseList.map(c => c.name));
            render(req, res, 'user', {
                title: 'My work', show, isAdmin, tasks, starts: startsOf(startable),
                labelFilter: labelFilter.view, listView: listView.view,
                cases: caseList, caseFilter: caseFilter.view, caseView: caseView.view,
                nextCases: cases.next ? hrefWith('/dashboard', req.query, { case_after: cases.next }, 'cases') : undefined,
            });
        }));

        // the start page of a model: its start events a user can start, each with its start form
        router.get('/start/:processName', handler(async (req, res) => {
            const processName = req.params.processName;
            const startable = await (await pageApi(req, server)).startable();
            // every start event this user may start (not a timer, error, message or signal: getStartNodes's
            // userInvokable), for them to pick from. One whose form is the application's own page carries its
            // address, worked out here, for the link to go straight there (form-keys.md §6, flow E).
            const starts = await withFormAddresses(startsOf(startable.filter(s => s.processName === processName)), server, req);
            render(req, res, 'start', { title: 'Start a process', processName, starts });
        }));

        // ---- notifications ----------------------------------------------------------------------------------
        // what the notification policies made (docs/docs/notification-policies.md), newest first: an administrator's
        // all of them, filtered by whom, process, status (test runs' with them, marked); anyone else's, those to them
        // (their name or one of their groups)
        router.get('/notifications', handler(async (req, res, next) => {
            // the Notifications add-on's (docs/design/add-ons.md): off, not there
            if (req.app.locals.addOnOn?.('notification') === false) return res.status(404).send('The Notifications add-on is off (app-config.json)');
            const { isAdmin } = roles(req);
            const one = (v) => (typeof v === 'string' ? v.trim() : '');
            const filter = {
                to: one(req.query.to), process: one(req.query.process),
                status: ['recorded', 'sent', 'failed'].includes(one(req.query.status)) ? one(req.query.status) : '',
            };
            const mine = req.user ? [...new Set([req.user.userName, ...toList(req.user.userGroups)].filter(Boolean))] : [];
            const to = isAdmin ? (filter.to ? toList(filter.to) : undefined) : mine.filter(w => !filter.to || toList(filter.to).includes(w));
            const list = !isAdmin && !to.length ? [] : await findNotifications(server, {
                to, instanceName: filter.process || undefined, status: (filter.status || undefined) as any, limit: 200,
            });
            render(req, res, 'notifications', { title: 'Notifications', notifications: list, filter, all: isAdmin, mine });
        }));

        // ---- performance ------------------------------------------------------------------------------------
        // how long cases and their steps take (docs/design/scheduling-performance.md §4): for those who design or run
        // the processes; the page, and the same figures as JSON
        const performanceOf = async (req) => {
            const range = ['7', '30', '90', '365'].includes(String(req.query.range)) ? String(req.query.range) : '30';
            const model = typeof req.query.model === 'string' && req.query.model.trim() ? req.query.model.trim() : null;
            const tests = req.query.tests === '1';
            // a step type (bpmn:UserTask …): only those steps; the cases stay as they are
            const type = typeof req.query.type === 'string' && /^bpmn:\w+$/.test(req.query.type) ? req.query.type : null;
            const now = new Date();
            const report = await performanceReport(server, { from: new Date(now.getTime() - Number(range) * 86400000), to: now, model, includeTests: tests, byPerson: byPersonOn() }, now);
            const types = [...new Set(report.steps.map(s => s.type))].sort();
            if (type) report.steps = report.steps.filter(s => s.type === type);
            return { query: { range, model, tests, type }, report, types };
        };
        const mayMeasure = (req, res, next) => { const r = roles(req); return r.isAdmin || r.isDesigner || measures(req.user) ? next() : res.status(403).send('Analytics is for those who design or run the processes (and the groups PERFORMANCE_GROUPS names)'); };
        router.get('/performance', mayMeasure, handler(async (req, res) => {
            const { query, report, types } = await performanceOf(req);
            let modelNames: string[] = [];
            try { modelNames = (await server.definitions.getList?.()) ?? []; } catch { /* the names of the report's cases, then */ }
            modelNames = [...new Set([...modelNames.map((m: any) => typeof m === 'string' ? m : m?.name).filter(Boolean), ...report.models.map(m => m.model)])].sort();
            render(req, res, 'performance', { title: 'Analytics', query, report, modelNames, types });
        }));
        router.get('/performance/data', mayMeasure, handler(async (req, res) => res.json((await performanceOf(req)).report)));
        // the Messaging add-on's page (docs/design/communication-interaction.md): the outbox and the inbox, what is waiting and what failed,
        // with a retry or a discard; administrators'. With the add-on off, not there.
        const messagingOn = (req, res) => {
            if (req.app.locals.addOnOn?.('messaging')) return true;
            res.status(404).send('The Messaging add-on is off (app-config.json: { "addOns": ["messaging"] })');
            return false;
        };
        // the outbox is the engine's (every server has one); the inbox, the Messaging add-on's
        router.get('/messages', this.isAdmin, handler(async (req, res) => {
            const status = typeof req.query.status === 'string' ? req.query.status : '';
            const inboxOn = !!req.app.locals.addOnOn?.('messaging');
            render(req, res, 'messages', {
                title: 'Messages', filter: { status }, message: req.query.message,
                counts: await outboxCounts(server), outbox: await listOutbox(server, { status: status || undefined, limit: 100 }),
                inbox: inboxOn ? await listInbox(server, { status: status || undefined, limit: 100 }) : [], inboxOn,
            });
        }));
        const messagesBack = (res, said: string) => res.redirect('/dashboard/messages?message=' + encodeURIComponent(said));
        router.post('/messages/outbox/:id/retry', this.isAdmin, handler(async (req, res) => {
            messagesBack(res, (await retryOutbox(server, req.params.id)) ? 'It will be delivered again on the next pass.' : 'Nothing to retry: it is not failed or dead, or no longer in its case (discarded).');
        }));
        router.post('/messages/outbox/:id/discard', this.isAdmin, handler(async (req, res) => {
            messagesBack(res, (await discardOutbox(server, req.params.id, `Discarded by ${req.user?.userName ?? 'an administrator'}`)) ? 'Discarded: it stays, as dead.' : 'Nothing to discard: it is not waiting or failed.');
        }));
        router.post('/messages/inbox/:id/retry', this.isAdmin, handler(async (req, res) => {
            if (!messagingOn(req, res)) return;
            messagesBack(res, (await retryInbox(server, req.params.id)) ? 'It will be applied again on the next pass.' : 'Nothing to retry: it is not failed or dead.');
        }));

        // a form field's choices (<owf:list>, <owf:lookup>), for the drawn forms' drop-downs and searches
        // (public/javascripts/formLookup.js): as the person, through API v3's operations; JSON
        const choicesAnswer = (fn) => async (req, res) => {
            try {
                res.json(await fn(await pageApi(req, server), req));
            }
            catch (error) {
                res.status(error?.status ?? 500).json({ error: { code: error?.code ?? 'ERROR', message: error?.message ?? String(error) } });
            }
        };
        router.post('/choices/task/:id/:field', choicesAnswer((api, req) => api.choices(req.params.id, req.params.field, req.body ?? {})));
        router.post('/choices/start/:processName/:field', choicesAnswer((api, req) => api.startChoices(req.params.processName, req.params.field, req.body ?? {})));

        // start a process at one of its start events, with the start form's fields
        router.post('/start', handler(async (req, res) => {
            const { processName, startNodeId } = req.body;
            const data = {};
            for (const [key, value] of Object.entries(req.body))
                if (key.startsWith('field.') && value !== '')
                    data[key.substring(6)] = value;
            const api = await pageApi(req, server);
            const started = await runProcess(server, { processName }, () =>
                api.start(processName, { data, startNodeId: startNodeId || undefined }));
            if (started.confirmation) req.flash('confirmation', markdownHtml(started.confirmation));
            res.redirect(afterWork(req.user, started.instance.id));
        }));

        // ---- design -----------------------------------------------------------------------------------------
        router.get('/design', this.isDesigner, handler(async (req, res) => {
            const dir = folder();
            const files = FS.existsSync(dir) ? FS.readdirSync(dir) : [];
            const models = [];
            for (const file of files.filter(f => f.endsWith('.bpmn'))) {
                const name = file.slice(0, -5);
                const mtime = FS.statSync(path.join(dir, file)).mtimeMs;
                let checked = this.verified.get(name);
                if (!checked || checked.mtime !== mtime) {
                    try {
                        const source = FS.readFileSync(path.join(dir, file), 'utf8');
                        const result = await verifyModel(source, server, name);
                        checked = { mtime, errors: result.errors, warnings: result.warnings, description: await modelDescription(source).catch(() => ''),
                            // the features it uses, and where (docs/features.yaml's markers): the Feature filter
                            features: modelFeatures(source, MODEL_FEATURES) };
                    }
                    catch {
                        checked = { mtime, errors: 1, warnings: 0, features: [] };
                    }
                    this.verified.set(name, checked);
                }
                models.push({ name, saved: new Date(mtime), fromNow: dateDiff(new Date(mtime)), ...checked });
            }
            const tests = new Map((await listScenarioSets()).map(s => [s.model, s]));
            for (const m of models) {
                m.tests = tests.get(m.name)?.count ?? 0;
                m.versions = (await server.definitions.history(m.name).catch(() => [])).length;
                if (m.tests)
                    m.coverage = await savedCoverage(server, FS.readFileSync(path.join(dir, m.name + '.bpmn'), 'utf8'), await withRuns(server, m.name, await loadScenarios(m.name)), m.saved).catch(() => null);
            }
            const decisionTests = new Map((await listDecisionTestSets()).map(s => [s.decision, s.count]));
            models.sort((a, b) => (b.errors - a.errors) || (b.warnings - a.warnings) || a.name.localeCompare(b.name));
            const decisions = files.filter(f => DMN_FILE.test(f)).map(f => {
                const name = f.replace(DMN_FILE, '');
                return { name, tests: decisionTests.get(name) ?? 0 };
            });
            const catalog = templatesOn() ? loadTemplateCatalog(this.webApp.application?.elementTemplatesPath, undefined) : { templates: [], rejected: [] };
            // the policies of the models folder, assignment, security and notification, each with the models that name it
            const sources = new Map(models.map(m => {
                try { return [m.name, FS.readFileSync(path.join(dir, m.name + '.bpmn'), 'utf8')]; } catch { return [m.name, '']; }
            }));
            const usedBy = (attribute: string, name: string) => models.filter(m =>
                new RegExp(`\\s(?:[\\w.-]+:)?${attribute}\\s*=\\s*"${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(sources.get(m.name) ?? '')).map(m => m.name);
            const security = new SecurityPolicy(dir);
            // each kind of policy its add-on's (docs/design/add-ons.md): one that is off has none here
            const on = (name: string) => req.app.locals.addOnOn?.(name) !== false;
            const policies = {
                // the policies since 3.8 (policies/<Name>.rules, owf:policy): what each decides, its problems, tests and models
                rules: !on('policies') ? [] : policySummaries(dir),
                assignment: !on('assignment') ? [] : policyNames(dir).map(name => ({ name, tests: decisionTests.get(`${name}.policy`) ?? 0, models: usedBy('assignmentPolicy', name) })),
                security: !on('security') ? [] : security.names().map(name => ({ name, tests: decisionTests.get(`${name}.security-policy`) ?? 0, models: usedBy('securityPolicy', name), isDefault: name === DEFAULT_SECURITY_POLICY })),
                notification: !on('notification') ? [] : notificationPolicyNames(dir).map(name => ({ name, tests: decisionTests.get(`${name}.notification-policy`) ?? 0, models: usedBy('notificationPolicy', name) })),
                securityOn: security.on,
            };
            // the features some model uses, with how many: the Feature filter's choices, by the catalog's order
            const featureUse = MODEL_FEATURES.map(f => ({ id: f.id, name: f.name, models: models.filter(m => m.features?.some(u => u.id === f.id)).length }))
                .filter(f => f.models > 0);
            render(req, res, 'design', {
                title: 'Design', models, decisions, policies, featureUse, runs: { models: {}, decisions: {}, policies: {}, ...(req.session?.testRuns ?? {}) },
                message: req.query.message,
                templates: catalog.templates ?? [], rejectedTemplates: catalog.rejected ?? [], templatesOn: templatesOn(),
                problems: { errors: models.filter(m => m.errors).length, warnings: models.filter(m => !m.errors && m.warnings).length },
            });
        }));

        // run the tests of a model (model), of a decision (decision), or every test (neither); the results are
        // kept in the session, by model and decision, and shown on the dashboard; a model's are its scenarios' last runs too
        router.post('/design/tests', this.isDesigner, handler(async (req, res) => {
            const { model, decision, policy } = req.body ?? {};
            const runs = req.session.testRuns ??= { models: {}, decisions: {} };
            runs.policies ??= {};
            // the tests' runs, one module for this dashboard and the Testing page (testing/suite.ts)
            const on = (name: string) => req.app.locals.addOnOn?.(name) !== false;
            const { ran, passed, failed } = await runSuite(server, folder(), { model: model ? String(model) : undefined, decision: decision ? String(decision) : undefined,
                policy: policy ? String(policy) : undefined }, req.user?.userName, req.session.suiteResults ??= {}, on);
            Object.assign(runs.models, ran.models); Object.assign(runs.decisions, ran.decisions); Object.assign(runs.policies, ran.policies);
            if (policy) {
                const results = runs.policies[String(policy)];
                const message = results ? `${policy}: ${results.passed} passed, ${results.failed} failed.` : `${policy}: no tests to run.`;
                return res.redirect('/dashboard/design?message=' + encodeURIComponent(message) + '#policies');
            }
            const what = model || decision ? `${model || decision}: ` : 'All tests: ';
            const message = passed + failed === 0 ? `${what}no tests to run.` : `${what}${passed} passed, ${failed} failed.`;
            res.redirect('/dashboard/design?message=' + encodeURIComponent(message) + '#tests');
        }));

        // ---- administration ---------------------------------------------------------------------------------
        router.get('/admin', this.isAdmin, handler(async (req, res) => {
            const counts = {};
            for (const status of ['running', 'end', 'terminated', 'error'])
                counts[status] = await server.dataStore.countInstances({ status });
            counts['waiting'] = await server.dataStore.countInstances({ 'items.status': 'wait' });
            const locks = await server.dataStore.locker.list();
            locks.forEach(l => l.fromNow = dateDiff(l.time));
            const hung = await server.dataStore.findItems({ 'items.status': 'start' });
            hung.forEach(i => i.fromNow = dateDiff(i.startedAt));
            // the users bpmn-web manages; none (null) when the application manages its own (IUserManager)
            const own = ownUsers(this.webApp.userManager);
            const users = own ? await own.listUsers() : null;
            const connectorList = await server.connectors.list();
            render(req, res, 'admin', {
                title: 'Administration', counts, locks, hung, users, connectors: connectorList, canEncrypt: await keysSettable(),
                roles: { ...await this.roles(folder(), users, rolesStore()), integrated: integrated() },
                serverInfo: {
                    bpmnWeb: this.webApp.packageJson?.version ?? packageVersion('bpmn-web'),
                    bpmnServer: packageVersion('bpmn-server'),
                    node: process.version,
                    uptime: dateDiff(new Date(Date.now() - process.uptime() * 1000)),
                    database: databaseName(),
                    models: folder(),
                    serverId: process.env.SERVER_ID || '',
                },
                supervisor: supervisor(),
                commands: CONSOLE_COMMANDS,
                message: req.query.message,
            });
        }));
        const back = (res, message: string) => res.redirect('/dashboard/admin?message=' + encodeURIComponent(message));

        router.post('/admin/users', this.isAdmin, handler(async (req, res) => {
            const userName = String(req.body.userName ?? '').trim(), email = String(req.body.email ?? '').trim();
            const password = String(req.body.password ?? '');
            const groups = toList(req.body.userGroups);
            if (!userName || !email || !password)
                return back(res, 'A new user needs a user name, an email and a password.');
            const problem = userNameProblem(userName)
                ?? (validator.isEmail(email) ? null : `'${email}' is not an email address.`)
                ?? (password.length >= 4 ? null : 'The password needs at least 4 characters.');
            if (problem)
                return back(res, problem);
            const users = ownUsers(this.webApp.userManager);
            if (!users)
                return back(res, 'The application manages its users: add them there.');
            if (await users.userNamed(userName) || await users.findUser({ email }))
                return back(res, `A user named '${userName}' or with the email '${email}' already exists.`);
            await users.addUser(userName, email, password, groups);
            back(res, `User '${userName}' added.`);
        }));

        // ---- the roles (docs/docs/assignment-policies.md#roles): the application's contract (app-contract.json),
        // where they belong since 3.7.5; the models folder's roles.json is read for an application that has not moved
        // them, and the editor writes whichever of the two the roles came from.
        const rolesBack = (res, message: string) => res.redirect('/dashboard/admin?message=' + encodeURIComponent(message) + '#roles');
        // the roles are the server's: always here, whichever add-ons are on
        router.post('/admin/roles', this.isAdmin, handler(async (req, res) => {
            const name = String(req.body.name ?? '').trim();
            const problem = roleNameProblem(name);
            if (problem)
                return rolesBack(res, problem + '.');
            let store: ReturnType<typeof rolesStore>;
            try { store = rolesStore(); }
            catch (exc) { return rolesBack(res, `The roles can not be read: ${exc.message}`); }
            if (!store.writable)
                return rolesBack(res, `The roles come from ${store.where}, which this page can not change: add '${name}' there.`);
            if (store.names.includes(name))
                return rolesBack(res, `'${name}' is a role already.`);
            writeRoles(store, [...store.roles, { name }]);
            rolesBack(res, `Role '${name}' added to ${store.where}.`);
        }));
        /**
         * What each role is allowed to do (the Security area's table): the ticked permissions, written to the
         * application's contract (app-contract.json). The group names this server matches on (ADMIN, SYSTEM,
         * DESIGNER) keep what they have whatever is sent, so nobody loses access by saving this page.
         */
        router.post('/settings/secure/permissions', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/roles?message=' + encodeURIComponent(message));   // the table is on Roles and permissions
            let store: ReturnType<typeof rolesStore>;
            try { store = rolesStore(); }
            catch (exc) { return back(`The roles can not be read: ${exc.message}`); }
            if (!store.writable || store.kind === 'legacy')
                return back(`The roles come from ${store.where}, which this page can not change.`);
            // name:permission for each ticked box
            const ticked = new Set(Object.keys(req.body ?? {})
                .filter(k => k.startsWith('may:') && req.body[k])
                .map(k => k.slice(4)));
            // every role gets a permissions list, so an unticked box is a decision and not a silence. The rows the
            // table always shows (PUBLIC, User, SYSTEM) are the server's own, and are saved beside the application's
            // so their ticks are not dropped.
            const of = (name: string) => ROLE_PERMISSIONS.filter(p => ticked.has(`${name}:${p}`));
            const named = new Set(store.roles.map((r: any) => r.name));
            const roles = [
                ...SERVER_ROLES.filter(n => !named.has(n)).map(name => ({ name, permissions: of(name) })),
                ...store.roles.map((role: any) => ({ ...role, permissions: of(role.name) })),
            ];
            // nobody could administer this server afterwards: refused, so this page cannot lock its administrator out.
            // SYSTEM is the server's own and is not a row here, so it is not an answer to this.
            if (!roles.some((r: any) => r.permissions.includes('administrator')))
                return back('Nothing saved: at least one role must be an administrator, or nobody could administer this server.');
            saveContractRoles(store.file!, roles);
            SecureUser.granted = new Map(roles.map((r: any) => [r.name, r.permissions]));
            back('Saved to ' + store.where + '. What each role is allowed to do applies now.');
        }));
        /**
         * The application to integrate (the contract card): its name and the address of its OpenAPI document. The document's path goes to
         * the contract as an API of that name; its host to `.env` as `<NAME>_URL` (an address is environment, not contract), and
         * applies now. The connector is made from it next, in the card.
         */
        router.post('/settings/contract/application', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/contract?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const described: any = (server.appDelegate as any)?.describe?.();
            if (described && !readAppContract(file).contract)
                return back("The contract comes from the delegate's describe(), which this page can not change.");
            const id = String(req.body?.name ?? '').trim();
            if (!/^[A-Za-z][A-Za-z0-9-]{0,30}$/.test(id))
                return back('Nothing saved. The name of the application is letters, digits and dashes, beginning with a letter (hr, erp).');
            let address: URL;
            // an address typed without its scheme (localhost:3005/hr/api/openapi.json) is http
            const typed = String(req.body?.document ?? '').trim();
            try { address = new URL(/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(typed) ? typed : 'http://' + typed); } catch { address = null as any; }
            if (!address || !/^https?:$/.test(address.protocol) || address.pathname === '/')
                return back('Nothing saved. Give the address of its OpenAPI document, such as http://localhost:5000/api/openapi.json (its Swagger address).');
            const envName = `${id.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_URL`;
            this.envFile().write({ [envName]: address.origin });
            process.env[envName] = address.origin;
            saveContractApi(file, { id, openapi: address.pathname + address.search });
            back(`Saved: the application ${id} is at ${address.origin} (${envName} in .env), its document ${address.pathname}. Make its connector next.`);
        }));
        /**
         * Runs one step's test (the contract card's steps) and keeps its evidence: `step` is where, api or key-out, for the
         * API named. The evidence is shown on the card; the answer here is only that it ran.
         */
        router.post('/settings/contract/step', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/contract?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const step = String(req.body?.step ?? '');
            if (step === 'case') {
                // a case end to end: this server is called as the application calls it (its service key, then the person's token)
                let data: any = {};
                if (String(req.body?.data ?? '').trim()) { try { data = JSON.parse(req.body.data); } catch (exc) { return back(`case: the data is not JSON (${exc.message})`); } }
                const done = await testCase('case', {
                    origin: `${req.protocol}://${req.get('host')}`, key: String(process.env.API_KEY ?? '').trim(),
                    model: String(req.body?.model ?? ''), userName: String(req.body?.userName ?? ''),
                    groups: String(req.body?.groups ?? '').split(',').map(g => g.trim()).filter(Boolean), data,
                });
                return back(`case: ${done.ok ? 'proved' : 'failed'}.`);
            }
            const api = (readAppContract(file).contract?.apis ?? []).find((a: any) => a.id === String(req.body?.api ?? ''));
            if (!api) return back('That application is not in the contract.');
            const host = String(process.env[`${api.id.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_URL`] ?? '').trim().replace(/\/+$/, '');
            const address = String(api.openapi).startsWith('/') ? (host ? host + api.openapi : '') : String(api.openapi);
            if (step !== 'key-out' && !address) return back(`Set its address first (${api.id.toUpperCase()}_URL in .env).`);
            const result = step === 'where' ? await testWhere(api.id, address)
                : step === 'api' ? await testDocument(api.id, address)
                : step === 'key-out' ? await testKeyOut(api.id, server)
                : null;
            if (!result) return back(`'${step}' has no test to run.`);
            back(`${step}: ${result.ok ? 'proved' : 'failed'}.`);
        }));
        /**
         * The models the application implements (the contract card of the Settings): the ticked ones, each with who draws its
         * forms, written to the application's contract (app-contract.json). Fields: `model:<name>` ticked, `forms:<name>`
         * application or owf.
         */
        router.post('/settings/contract/models', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/contract?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const described: any = (server.appDelegate as any)?.describe?.();
            if (described && !readAppContract(file).contract)
                return back("The contract comes from the delegate's describe(), which this page can not change.");
            const body = req.body ?? {};
            const models = Object.keys(body).filter(k => k.startsWith('model:') && body[k])
                .map(k => k.slice(6))
                .map(name => ({ name, forms: body['forms:' + name] === 'owf' ? 'owf' as const : 'application' as const }));
            const saved = saveContractModels(file, models);
            back(`Saved to ${APP_CONTRACT_FILE}: ${saved.length ? saved.map(m => m.name).join(', ') : 'no models'}.`);
        }));
        /**
         * The roles the application integrates (the contract card): the ticked ones are the contract's roles. A role that was
         * given permissions is kept whatever is sent (so nobody loses what they may do here); new ones are added by name.
         */
        router.post('/settings/contract/roles', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/contract?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const described: any = (server.appDelegate as any)?.describe?.();
            const existing: any[] = readAppContract(file).contract?.roles ?? [];
            if (described && !readAppContract(file).contract)
                return back("The contract comes from the delegate's describe(), which this page can not change.");
            const body = req.body ?? {};
            const ticked = new Set(Object.keys(body).filter(k => k.startsWith('role:') && body[k]).map(k => k.slice(5)));
            const kept = existing;                       // the application's roles stay: this form only adds
            const added = [...ticked].filter(name => !existing.some(r => r.name === name)).map(name => ({ name }));
            const bad = added.map(r => roleNameProblem(r.name)).find(Boolean);
            if (bad) return back('Nothing saved. ' + bad + '.');
            const saved = saveContractRoles(file, [...kept, ...added]);
            back(`Saved to ${APP_CONTRACT_FILE}: ${saved.length ? saved.join(', ') : 'no roles'}.`);
        }));
        /**
         * The flows the browser test must replay (the contract card): the ticked scenarios of the models' `.feature` files, written
         * to the application's contract as `tests`. Each ticked box is the field `test`, its value the JSON { model, scenario }.
         */
        router.post('/settings/contract/tests', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/contract?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const described: any = (server.appDelegate as any)?.describe?.();
            if (described && !readAppContract(file).contract)
                return back("The contract comes from the delegate's describe(), which this page can not change.");
            const sent = [].concat(req.body?.test ?? []);
            const tests = sent.map(v => { try { return JSON.parse(String(v)); } catch { return null; } })
                .filter(x => x && typeof x.model === 'string' && typeof x.scenario === 'string');
            const saved = saveContractTests(file, tests);
            back(`Saved to ${APP_CONTRACT_FILE}: ${saved.length} flow${saved.length === 1 ? '' : 's'} to replay in the browser.`);
        }));
        /**
         * Renames a group the models use to one of the application's roles (`HR` to `HR Administrator`): the models' lanes and
         * candidate groups follow, so the models speak the application's names. The policies that name it are listed, not changed.
         */
        router.post('/admin/roles/rename', this.isAdmin, handler(async (req, res) => {
            const from = String(req.body.name ?? '').trim();
            const to = String(req.body.to ?? '').trim();
            let store: ReturnType<typeof rolesStore>;
            try { store = rolesStore(); }
            catch (exc) { return rolesBack(res, `The roles can not be read: ${exc.message}`); }
            if (!from || !to || from === to) return rolesBack(res, 'Nothing renamed: choose the role it becomes.');
            if (!store.names.includes(to)) return rolesBack(res, `'${to}' is not a role: choose one of the application's.`);
            if (store.names.includes(from)) return rolesBack(res, `'${from}' is a role of ${store.where}: only a group the models use can be renamed.`);
            const uses = (await roleUses(folder())).get(from) ?? [];
            const done = renameRole(folder(), from, to);
            const policies = uses.filter(u => u.startsWith('policy '));
            rolesBack(res, done.models.length || policies.length
                ? `'${from}' is now '${to}' in ${done.models.length ? done.models.join(', ') : 'no model'}.` + (policies.length ? ` Still named by ${policies.join('; ')}: change it in the policy.` : '')
                : `'${from}' is not used by a model.`);
        }));
        router.post('/admin/roles/delete', this.isAdmin, handler(async (req, res) => {
            const name = String(req.body.name ?? '').trim();
            let store: ReturnType<typeof rolesStore>;
            try { store = rolesStore(); }
            catch (exc) { return rolesBack(res, `The roles can not be read: ${exc.message}`); }
            if (!store.writable)
                return rolesBack(res, `The roles come from ${store.where}, which this page can not change: remove '${name}' there.`);
            if (integrated())
                return rolesBack(res, `'${name}' stays: the roles of an integrated application are the application's. Remove it in ${store.where}.`);
            if (!store.names.includes(name))
                return rolesBack(res, `'${name}' is not a role.`);
            writeRoles(store, store.roles.filter(r => r.name !== name));
            const used = (await roleUses(folder())).get(name);
            rolesBack(res, `Role '${name}' removed from ${store.where}.` + (used?.length ? ` It is still used (${used.join('; ')}): the models' checks warn about it.` : ''));
        }));

        router.post('/admin/locks/release', this.isAdmin, handler(async (req, res) => {
            // the locks are the engine's: released there (docs/design/engine-isolation.md)
            try { await server.engine.releaseLocks(req.body.id || undefined); }
            catch (error) { return back(res, `${error.message}.`); }
            back(res, req.body.id ? `Lock ${req.body.id} released.` : 'All locks released.');
        }));

        router.post('/admin/recover', this.isAdmin, handler(async (req, res) => {
            const { itemId, instanceId } = req.body;
            // its lock released by the engine, whose it is; a lock manager that can not leaves the invoke to say
            await server.engine.releaseLocks(instanceId).catch(() => { });
            try {
                await server.engine.invoke({ 'items.id': itemId }, {}, req.user?.userName, { recover: true });
                back(res, `Item ${itemId} invoked again.`);
            }
            catch (exc) {
                back(res, `Item ${itemId}: ${exc.message}`);
            }
        }));

        // ---- connectors: REST APIs (OpenAPI) that service tasks call, added with their keys (docs/docs/connectors.md)
        /** Whether a key can be set: the engine says (SECRETS_KEY is its); no engine, none. */
        const keysSettable = () => server.engine.facts().then(facts => facts.connectorKeys === true, () => false);
        const connectors = () => server.connectors;
        const backToConnectors = (res, message: string, id?: string) =>
            res.redirect(`/dashboard/admin/connectors${id ? '/' + encodeURIComponent(id) : ''}?message=` + encodeURIComponent(message));
        /** Runs an administration action; its error goes back as the page's message. */
        const action = (fn: (req, res) => Promise<any>) => handler(async (req, res) => {
            try {
                await fn(req, res);
            }
            catch (exc) {
                backToConnectors(res, exc.message, req.params.id && req.path.endsWith('/delete') ? undefined : req.params.id);
            }
        });

        router.get('/admin/connectors', this.isAdmin, handler(async (req, res) => {
            const list = await connectors().list();
            const used = this.connectorUse();
            // the catalog: APIs to add in one step (an entry already added is marked); unreadable, the page says why
            let catalog = [], catalogError = null;
            try {
                const added = new Set(list.map(c => c.id));
                catalog = (await loadConnectorCatalog()).map(e => ({ ...e, added: added.has(e.id) }));
            }
            catch (exc) {
                catalogError = exc.message;
            }
            render(req, res, 'connectors', {
                title: 'Connectors', connectors: list.map(c => ({ ...c, models: used.get(c.id) ?? [] })),
                catalog, catalogError, catalogLocation: connectorCatalogLocation(),
                canEncrypt: await keysSettable(), message: req.query.message,
            });
        }));

        // a page of the Settings an action may send the person back to (the application's contract card), else none
        const settingsReturn = (to: unknown): string | null => /^\/dashboard\/settings(\/[a-z]+)?$/.test(String(to ?? '')) ? String(to) : null;
        router.post('/admin/connectors', this.isAdmin, action(async (req, res) => {
            const { id, name, source, document, baseUrl } = req.body;
            const back = settingsReturn(req.body.returnTo);
            // a key, with the header it goes in: the document is read with it, and it is then the connector's own key
            const key = String(req.body.key ?? '').trim();
            const keyHeader = String(req.body.keyHeader ?? '').trim() || 'x-api-key';
            let added;
            try {
                if (key && !/^[A-Za-z0-9-]{1,60}$/.test(keyHeader)) throw new Error('The header of the key is a name such as x-api-key');
                added = await connectors().add({
                    ...(key ? { documentKey: { name: keyHeader, key } } : {}),
                    id: String(id ?? '').trim(), name: name?.trim() || undefined, baseUrl: baseUrl?.trim() || undefined,
                    ...(document?.trim() ? { document } : { source: source?.trim() }),
                }, req.user?.userName);
            }
            catch (exc) {
                if (back) return res.redirect(`${back}?message=` + encodeURIComponent(exc.message));
                throw exc;
            }
            let said = `Connector '${added.id}' added: ${Object.keys(added.operations).length} operations.`;
            if (key) {
                // how it is sent, into the file (model access); the key to the engine, which encrypts it
                await connectors().setScheme(added.id, { type: 'apiKey', in: 'header', name: keyHeader } as any, key);
                const keyed = await server.engine.setConnectorKey(added.id, key, req.user?.userName);
                said += ` Its key is set (header ${keyHeader}, ending ${keyed.auth.last4}).`;
            }
            if (back) return res.redirect(`${back}?message=` + encodeURIComponent(said));
            backToConnectors(res, said, added.id);
        }));

        router.get('/admin/connectors/:id', this.isAdmin, handler(async (req, res) => {
            const connector = await connectors().get(req.params.id);
            if (!connector)
                return backToConnectors(res, `No connector '${req.params.id}'.`);
            const document = await connectors().document(connector.id);
            const schemes = Object.entries<any>(document.components?.securitySchemes ?? {})
                .map(([name, s]) => ({ name, text: `${name}: ${s.type}${s.scheme ? ' ' + s.scheme : ''}${s.in ? ` in ${s.in} ${s.name}` : ''}` }));
            render(req, res, 'connector', {
                title: `Connector: ${connector.name}`, connector, operations: await connectors().operations(connector.id),
                schemes, models: this.connectorUse().get(connector.id) ?? [], canEncrypt: await keysSettable(), message: req.query.message,
                // outside production (ConnectorTesting): whether this server answers as the connector's testing says
                testingOn: connectorsTesting(), appEnv: process.env.APP_ENV || '',
            });
        }));

        router.post('/admin/connectors/:id/settings', this.isAdmin, action(async (req, res) => {
            const { name, description, baseUrl, groups, timeout, retries, enabled } = req.body;
            const number = v => v === undefined || String(v).trim() === '' ? null : Number(v);
            await connectors().update(req.params.id, {
                name: name?.trim() || undefined, description: description ?? undefined, baseUrl: baseUrl?.trim() || undefined,
                groups: toList(groups), timeout: number(timeout), retries: number(retries), enabled: enabled === 'on' || enabled === 'true',
            });
            backToConnectors(res, 'Settings saved.', req.params.id);
        }));

        // what it answers outside production (APP_ENV development or test): bpmn-server's ConnectorTesting
        router.post('/admin/connectors/:id/testing', this.isAdmin, action(async (req, res) => {
            const { answer, baseUrl, answers } = req.body;
            let own;
            if (String(answers ?? '').trim()) {
                try { own = JSON.parse(answers); }
                catch (exc) { throw new Error(`Own answers: not JSON (${exc.message})`); }
            }
            await connectors().update(req.params.id, {
                testing: answer === 'real' && !own ? null : { answer, ...(String(baseUrl ?? '').trim() ? { baseUrl: String(baseUrl).trim() } : {}), ...(own ? { answers: own } : {}) },
            } as any);
            backToConnectors(res, 'Outside production: saved.', req.params.id);
        }));
        router.post('/admin/connectors/:id/enabled', this.isAdmin, action(async (req, res) => {
            const on = req.body.enabled === 'true';
            await connectors().update(req.params.id, { enabled: on });
            backToConnectors(res, `Connector '${req.params.id}' ${on ? 'enabled' : 'disabled'}.`, req.body.list ? undefined : req.params.id);
        }));

        router.post('/admin/connectors/:id/operations', this.isAdmin, action(async (req, res) => {
            const chosen = new Set(toList(req.body.operation));
            const all = await connectors().operations(req.params.id);
            await connectors().update(req.params.id, { operations: Object.fromEntries(all.map(op => [op.operationId, chosen.has(op.operationId)])) });
            backToConnectors(res, `${chosen.size} of ${all.length} operations enabled.`, req.params.id);
        }));

        router.post('/admin/connectors/:id/key', this.isAdmin, action(async (req, res) => {
            const { scheme, apiKeyName, apiKeyIn, key, clear } = req.body;
            if (clear) {
                // the scheme is the file's (model access); the key the engine's
                await connectors().clearScheme(req.params.id);
                await server.engine.clearConnectorKey(req.params.id);
                return backToConnectors(res, 'Key removed: calls go without authorization.', req.params.id);
            }
            const how = scheme === 'bearer' || scheme === 'basic' ? { type: scheme }
                : scheme === 'apiKey' ? { type: 'apiKey', in: apiKeyIn || 'header', name: String(apiKeyName ?? '').trim() }
                : scheme || undefined;
            // how it is sent, into the connector's file (model access); the key itself to the engine, which encrypts it
            await connectors().setScheme(req.params.id, how as any, String(key ?? ''));
            const updated = await server.engine.setConnectorKey(req.params.id, String(key ?? ''), req.user?.userName);
            backToConnectors(res, `Key set (${updated.auth.type}, ending ${updated.auth.last4}).`, req.params.id);
        }));

        router.post('/admin/connectors/:id/test', this.isAdmin, action(async (req, res) => {
            let input = {};
            if (String(req.body.input ?? '').trim()) {
                try {
                    input = JSON.parse(req.body.input);
                }
                catch (exc) {
                    return backToConnectors(res, `The inputs are not JSON: ${exc.message}`, req.params.id);
                }
            }
            const result = await server.engine.testConnector(req.params.id, req.body.operation || undefined, input);
            const said = `Test of ${req.params.id}/${result.operation}: ${result.ok ? 'OK' : 'failed'}, ${result.message}`;
            // from the application's contract card (Settings): back to it, with the answer; else the connector's own page
            if (settingsReturn(req.body.returnTo))
                return res.redirect(`${req.body.returnTo}?message=` + encodeURIComponent(said));
            backToConnectors(res, said.replace(`${req.params.id}/`, ''), req.params.id);
        }));

        router.post('/admin/connectors/:id/refresh', this.isAdmin, action(async (req, res) => {
            const changed = await connectors().refresh(req.params.id, req.body.document?.trim() ? req.body.document : undefined);
            backToConnectors(res, `Document read again: ${changed.added.length ? 'added ' + changed.added.join(', ') : 'no operation added'}; `
                + `${changed.removed.length ? 'removed ' + changed.removed.join(', ') : 'none removed'}.`, req.params.id);
        }));

        router.post('/admin/connectors/:id/delete', this.isAdmin, action(async (req, res) => {
            // its file (model access), then its key and test (the engine's)
            const removed = connectors().removeFile(req.params.id);
            await server.engine.connectorRemoved(req.params.id);
            const said = removed ? `Connector '${req.params.id}' deleted.` : `No connector '${req.params.id}'.`;
            const to = settingsReturn(req.body?.returnTo);
            if (to) return res.redirect(`${to}?message=` + encodeURIComponent(said));
            backToConnectors(res, said);
        }));

        router.get('/admin/backup', this.isAdmin, handler(async (req, res) => this.backup(res)));

        router.post('/admin/restart', this.isAdmin, handler(async (req, res) => {
            const by = supervisor();
            if (!by)
                return back(res, 'Nothing restarts this process when it stops (Docker, pm2, systemd, or RESTART_ON_EXIT=true), so it was not stopped.');
            res.send(`<p>Restarting (${by} starts the server again). <a href="/dashboard/admin">Back to the dashboard</a> in a few seconds.</p>`);
            setTimeout(() => process.kill(process.pid, 'SIGTERM'), 500);
        }));

        // ---- the Playground (designers, 3.9): an expression or a script on a copy of some data, a case's or an
        // item's; nothing applied (bpmn-server engine/Playground.ts). A case is read as its page reads it: only one
        // the person may see fully, its data as the policy lets them read it.
        const playgroundCase = async (req, id: string) => {
            const page: any = await (await pageApi(req, server)).instancePage(id);
            if (!page?.instance) throw Object.assign(new Error(`case ${id}: you may not read its data`), { status: 403 });
            return page.instance;
        };
        router.get('/playground', this.isDesigner, handler(async (req, res) => {
            const instanceId = typeof req.query.instance === 'string' ? req.query.instance : '';
            let instance = null, error = null;
            if (instanceId) {
                try { instance = await playgroundCase(req, instanceId); }
                catch (exc) { error = exc.message; }
            }
            const items = (instance?.items ?? []).filter(i => !/SequenceFlow$/.test(i.type))
                .map(i => ({ id: i.id, label: `${i.name || i.elementId} · ${String(i.type).replace('bpmn:', '')} · ${i.status}${i.itemKey ? ' · ' + i.itemKey : ''}` }));
            render(req, res, 'playground', {
                title: 'Playground', instanceId, instance: instance && { id: instance.id, name: instance.name, status: instance.status, data: instance.data },
                items, itemId: typeof req.query.item === 'string' ? req.query.item : '', error,
                expression: typeof req.query.expression === 'string' ? req.query.expression : '',
            });
        }));
        // the Modeler's Playground tab: this model's recent cases (test runs too, they are the designer's), and a case's steps
        router.get('/playground/cases', this.isDesigner, handler(async (req, res) => {
            const model = typeof req.query.model === 'string' ? req.query.model : '';
            const page: any = await (await pageApi(req, server) as any).instances(20, undefined, model ? { name: model } : undefined);
            res.json({ cases: (page.instances ?? []).map((c: any) => ({ id: c.id, label: c.label ?? null, status: c.status, startedAt: c.startedAt, test: !!c.test })) });
        }));
        router.get('/playground/case/:id', this.isDesigner, handler(async (req, res) => {
            try {
                const instance = await playgroundCase(req, req.params.id);
                // each step as the debugger shows it (its status, input, output, who has it, when), and the flows taken
                const detail = (i: any) => ({ seq: i.seq ?? null, status: i.status, input: i.input ?? null, output: i.output ?? null,
                    ...(i.vars && Object.keys(i.vars).length ? { vars: i.vars } : {}), assignee: i.assignee ?? null, candidateGroups: i.candidateGroups ?? null,
                    candidateUsers: i.candidateUsers ?? null, dueDate: i.dueDate ?? null, userName: i.userName ?? null, itemKey: i.itemKey ?? null,
                    startedAt: i.startedAt ?? null, endedAt: i.endedAt ?? null, ...(i.status === 'error' && i.statusDetails ? { statusDetails: i.statusDetails } : {}) });
                res.json({ id: instance.id, name: instance.name, status: instance.status, data: instance.data ?? {},
                    items: (instance.items ?? []).filter(i => !/SequenceFlow$/.test(i.type))
                        .map(i => ({ id: i.id, label: `${i.name || i.elementId} · ${String(i.type).replace('bpmn:', '')} · ${i.status}${i.itemKey ? ' · ' + i.itemKey : ''}`, elementId: i.elementId, detail: detail(i) })),
                    flows: (instance.items ?? []).filter(i => /SequenceFlow$/.test(i.type)).map(i => ({ elementId: i.elementId, seq: i.seq ?? null, status: i.status })) });
            }
            catch (exc) { res.status(exc?.status ?? 404).json({ error: exc.message }); }
        }));
        // a case's record, for the Playground (3.9): its save points (the data at each step, when they are kept), what it has
        // sent (its outbox: pending, and how each went) and what came in for it (the inbox). Read as its page reads it: the
        // data of each save point as the policy lets this person read it.
        router.get('/playground/case/:id/record', this.isDesigner, handler(async (req, res) => {
            try {
                const instance: any = await playgroundCase(req, req.params.id);
                const items = new Map((instance.items ?? []).map((i: any) => [i.id, i]));
                const savePoints = Object.values(instance.savePoints ?? {}).map((p: any, i) => {
                    // its step, from the case's items, else the save point's own copy of them
                    const at: any = items.get(p.id) ?? (p.items ?? []).find((x: any) => x.id === p.id);
                    return { id: p.id, seq: at?.seq ?? null, label: at ? `${at.seq ?? ''} ${at.name || at.elementId} · ${String(at.type).replace('bpmn:', '')}`.trim() : `Save point ${i + 1}`, data: p.data ?? {} };
                }).sort((a: any, b: any) => (a.seq ?? 0) - (b.seq ?? 0));
                const savePointsOn = (instance.flags?.savePoints ?? server.dataStore?.enableSavePoints) === true;
                const sent = await (server as any).outbox?.statusOf?.(instance.id) ?? [];
                let inbox = [];
                try { inbox = await listInbox(server, { instanceId: instance.id, limit: 100 }); } catch { /* no inbox kept: none */ }
                res.json({ id: instance.id, savePoints, savePointsOn, outbox: { pending: instance.outbox ?? [], sent }, inbox });
            }
            catch (exc) { res.status(exc?.status ?? 404).json({ error: exc.message }); }
        }));
        router.post('/playground', this.isDesigner, handler(async (req, res) => {
            const { expression, language, kind, data, instanceId, itemId } = req.body ?? {};
            if (typeof expression !== 'string' || !expression.trim())
                return res.status(400).json({ ok: false, error: 'Write an expression or a script.' });
            try {
                const instance = instanceId ? await playgroundCase(req, String(instanceId)) : undefined;
                // the data: with no case, all of it; with a case, a working copy of its data (what earlier scripts changed), its case the place
                const given = typeof data === 'string' ? (data.trim() ? JSON.parse(data) : undefined) : data ?? undefined;
                res.json(await evaluateInPlayground({ expression, language: language === 'feel' ? 'feel' : 'javascript', kind: kind === 'script' ? 'script' : 'expression',
                    data: given ?? (instance ? undefined : {}), instance, itemId: itemId || undefined }));
            }
            catch (exc) {
                res.status(exc?.status ?? 400).json({ ok: false, error: exc instanceof SyntaxError ? `The data is not JSON: ${exc.message}` : exc.message });
            }
        }));

        // ---- the model catalog (designers) ------------------------------------------------------------------
        router.get('/catalog', this.isDesigner, handler(async (req, res) => {
            let catalog = null, error = null;
            try {
                catalog = await loadCatalog();
            }
            catch (exc) {
                error = exc.message;
            }
            const existing = new Set((await server.definitions.getList({})).map(m => m.name));
            const entries = (catalog?.entries ?? []).map(e => ({ ...e, exists: existing.has(e.name) }));
            const tags = [...new Set(entries.flatMap(e => e.tags ?? []))].sort();
            render(req, res, 'catalog', {
                title: 'Model catalog', entries, tags, error, location: catalogLocation(), updated: catalog?.updated,
                message: req.query.message,
            });
        }));

        router.get('/catalog/svg/:id', this.isDesigner, handler(async (req, res) => {
            const entry = await findCatalogEntry(req.params.id);
            if (!entry.svg)
                return res.status(404).send('no diagram');
            res.type('image/svg+xml').send(await readCatalogFile(entry.svg));
        }));

        // import a catalog model into the models folder, under its name or one given
        router.post('/catalog/import', this.isDesigner, handler(async (req, res) => {
            const again = (message: string) => res.redirect('/dashboard/catalog?message=' + encodeURIComponent(message));
            let entry;
            try {
                entry = await findCatalogEntry(req.body.id);
            }
            catch (exc) {
                return again(exc.message);
            }
            const name = String(req.body.name || entry.name).trim();
            if (!isSafeModelName(name))
                return again(`'${name}' can not be a model name.`);
            if (FS.existsSync(path.join(folder(), name + '.bpmn')) && req.body.overwrite !== 'true')
                return again(`A model named '${name}' exists: import it under another name.`);
            const source = await readCatalogFile(entry.bpmn);
            if (entry.sha256 && crypto.createHash('sha256').update(source).digest('hex') !== entry.sha256)
                return again(`${entry.bpmn} is not the file the catalog describes (its checksum differs); nothing was imported.`);
            const svg = await bpmnToSvg(source).catch(() => null);
            await server.models.save(name, source, svg, req.user?.userName);
            this.verified.delete(name);
            res.redirect('/model/edit/' + encodeURIComponent(name));
        }));

        // ---- settings (routes/integration.ts): administrators and designers; each changes the settings that are theirs
        const integrationViewer = (req) => { const r = roles(req); return { isAdmin: r.isAdmin, isDesigner: r.isDesigner }; };
        const mayIntegrate = (req, res, next) => {
            // a guest (GUEST_ACCESS) never: the settings hold the connectors' keys; an administrator signs in
            if (req.user?.guest === true) return res.redirect('/login');
            const viewer = integrationViewer(req);
            if (viewer.isAdmin || viewer.isDesigner) return next();
            return res.status(403).send('Administrator or designer permission required');
        };
        const appHostSettings = () => !!this.webApp.application?.hostSettings;
        /**
         * The Settings page's areas for this viewer: the server's, then each add-on's (its manifest's settings, on or
         * off), each with what the page knows of it, its settings and its summary.
         */
        const integrationPoints = async (req) => {
            const viewer = integrationViewer(req);
            const dir = folder();
            const delegate = server.appDelegate;
            let services = [], servicesError = null;
            try { services = appServiceNames(await delegate?.getServicesProvider(null)); }
            catch (exc) { servicesError = exc.message; }    // a provider that needs a running execution
            const own = ownUsers(this.webApp.userManager);
            const users = own && viewer.isAdmin ? await own.listUsers() : null;
            const used = this.connectorUse();
            const notifications = await findNotifications(server, { limit: 1000 }).catch(() => []);
            const byStatus: Record<string, number> = {};
            for (const n of notifications) byStatus[n.status] = (byStatus[n.status] ?? 0) + 1;
            const security = new SecurityPolicy(dir);
            // the application's delegate is the engine's: it says its class and methods (none, an engine that does not run or is older)
            const facts: any = await server.engine.facts().catch(() => ({}));
            const methods: string[] = facts.delegate?.methods ?? [];
            // the application's contract, and how it stands here (routes/integration.ts: contractCard)
            let contract = null;
            try { contract = server.appDelegate?.describe?.() ?? null; } catch { contract = null; }
            // what each model needs (its source, read as text): the card shows it and checks it against the contract
            const modelNames: string[] = (await server.definitions.getList({})).map((m: any) => m.name);
            const needs: Record<string, any> = {};
            const scenarios: Record<string, string[]> = {};
            if (contract) for (const name of modelNames) {
                try {
                    const source = await server.definitions.getSource(name);
                    needs[name] = modelNeeds(source);
                    // the services its policies ask of the application (resource terms a service answers)
                    const attached = attachedInSource(source);
                    const asked = servicesNeeded(server.configuration.definitionsPath, [...attached.process, ...[...attached.task.values()].flat()]);
                    if (asked.length) needs[name].services = [...new Set([...needs[name].services, ...asked])].sort();
                }
                catch { /* no source: no needs shown */ }
                try { scenarios[name] = featureScenarios(FS.readFileSync(path.join(server.configuration.definitionsPath, name + '.feature'), 'utf8')); } catch { /* no .feature file: none to replay */ }
            }
            const connectorList = (await server.connectors.list()).map(c => ({ ...c, models: used.get(c.id) ?? [] }));
            const info: Record<string, any> = {
                contract: contractCard(contract, contract ? contractProblems(contract) : [], connectorList,
                    { hostUsers: !own, origin: `${req.protocol}://${req.get('host')}`, modelNames, needs, scenarios, folder: process.cwd() }),
                application: {
                    delegate: facts.delegate?.name ?? null, methods, services, servicesError,
                    hostUsers: !own, hostSettings: appHostSettings(),
                },
                connectors: {
                    list: connectorList,
                    canEncrypt: await keysSettable(),
                },
                api: { taskApi: !!hostSettingsOf(req).actingUserKey, hostSettings: appHostSettings() },
            };
            // the roles are the server's; each policy add-on's, while it is on: its policies (and the notifications they send)
            info.roles = { roles: await this.roles(dir, users, rolesStore()), permissions: rolePermissions(rolesStore().names, SecureUser.granted) };
            // the Security area: what each role may do on this server now, and the restrictions that take a right
            // from everyone (userAccess/roles.ts, docs/design/security-profiles.md)
            info.secure = rolePermissions(rolesStore().names, SecureUser.granted);
            // Policies (one add-on since 3.8): its policies (policies/*.rules), the decision tables of before, the notifications
            if (addOnsRunning.includes('policies'))
                info.policies = { policies: rulePolicyNames(dir), assignment: policyNames(dir), security: security.names(), securityOn: security.on,
                    notification: notificationPolicyNames(dir), byStatus, total: notifications.length, notify: methods.includes('notify') };
            // Model Options: its sections, Models and forms and Labels (routes/integration.ts, SECTION_OF)
            info.modeling = { formRules: String(process.env.FORM_RULES ?? '').trim().toLowerCase() !== 'false', labelsOn: addOnsRunning.includes('labels') };
            // Item sync: where it sends (the contract's itemSync), and whether Messaging, which delivers, is on
            {
                const said = contract?.itemSync ?? {};
                const to = said.to?.webhook ? { adapter: 'webhook', target: String(said.to.webhook) }
                    : said.to?.connector ? { adapter: 'connector', target: String(said.to.connector) }
                    : said.to?.queue ? { adapter: 'queue', target: String(said.to.queue) } : undefined;
                info.itemsync = { to, items: said.items ?? null, data: Array.isArray(said.data) ? said.data : [], messagingOn: addOnsRunning.includes('messaging'),
                    connectors: connectorList.map(c => c.id) };
            }
            if (addOnsRunning.includes('assignment')) info.assignment = { assignment: policyNames(dir) };
            if (addOnsRunning.includes('security')) info.security = { security: security.names(), securityOn: security.on };
            if (addOnsRunning.includes('notification'))
                info.notification = { notification: notificationPolicyNames(dir), byStatus, total: notifications.length, notify: methods.includes('notify') };
            const addOns = addOnsOf_();
            // an add-on that is another's option (Extended Forms, Model Options') has no area of its own
            // every .env setting under This environment: an add-on's on Add-ons here (routes/integration.ts, arrangeAreas)
            const arranged = arrangeAreas([...INTEGRATION_POINTS, ...addOns.filter(a => !a.partOf).map(a => addOnArea(a))]);
            // and All settings: every one of this environment on one page
            const areas = [...arranged, allSettingsArea(arranged)];
            return areas.map(p => {
                const settings = settingsOf(p, viewer, this.envFile(), appHostSettings());
                const addOn = p.addOn ? addOns.find(a => a.name === p.addOn) : undefined;
                // an add-on's .env settings, on its page too: saved through Add-ons here, which has them
                const envSettings = p.envSettings?.length ? settingsOf({ ...p, settings: p.envSettings }, viewer, this.envFile(), appHostSettings()) : [];
                return { ...p, settings, envSettings, info: info[p.id] ?? {}, summary: summaryOf(p.id, info[p.id] ?? {}, settings),
                    pending: settings.filter(s => s.pending).length, ...(addOn ? { addOnState: addOn } : {}) };
            });
        };
        // ---- the add-ons (engine/AddOns.ts): each with its manifest, on or off as app-config.json says; the models using it
        const appConfigFile = () => path.resolve(server.configuration?.appConfig ?? APP_CONFIG_FILE);
        const addOnsRunning = addOnsOf(server).map(a => a.name);       // as the server started: a change applies when it restarts
        const addOnsOf_ = () => {
            const manifests: IAddOnManifest[] = server.configuration?.addOnManifests?.() ?? [];
            let config = null, problem = null;
            try { config = readAppConfig(appConfigFile()); } catch (exc) { problem = exc.message; }
            const dir = folder();
            const models = (() => { try { return FS.readdirSync(dir).filter(f => f.endsWith('.bpmn')); } catch { return []; } })();
            const savedOn = addOnsOn(config?.addOns, manifests);
            return manifests.map(m => {
                const saved = savedOn.includes(m.name);
                const uses = models.filter(file => {
                    const xml = FS.readFileSync(path.join(dir, file), 'utf8');
                    return m.attributes.some(attr => xml.includes(` ${attr}=`) || xml.includes(` ${attr.replace(/^owf:/, 'camunda:')}=`));
                }).map(f => f.slice(0, -'.bpmn'.length));
                return { ...m, on: addOnsRunning.includes(m.name), saved, pending: saved !== addOnsRunning.includes(m.name), models: uses };
            }).map(a => ({ ...a, problem }));
        };
        const settingsPage = (req, res, points, point?) => render(req, res, 'integration', {
            title: point ? `Settings: ${point.title}` : 'Settings',
            points, groups: point ? [] : groupedPoints(points), point, envName: (process.env.APP_ENV_LABEL || process.env.APP_ENV || '').trim(), addOns: addOnsOf_(), appConfigFile: appConfigFile(),
            envFile: this.envFile().file, supervisor: supervisor(), separateEngine: !!process.env.ENGINE_AT,
            message: req.query.message, deliveryOf, sectionOf: SECTION_OF,
            navGroups: groupedPoints(points.filter(p => !SECTION_OF[p.id])), query: typeof req.query.q === 'string' ? req.query.q : '',
        });
        // what was /dashboard/integration before 3.7.5, and its areas now an add-on's or renamed
        // assignment, notification and security, three add-ons from 3.7.5, are parts of Policies since 3.8 (and the rules)
        const MOVED: Record<string, string> = { notifications: 'policies', assignment: 'policies', notification: 'policies', security: 'policies', rules: 'policies', forms: 'modeling', models: 'modeling', labels: 'modeling' };
        router.get(['/integration', '/integration/:point'], (req, res) => res.redirect(301, '/dashboard/settings' + (req.params.point ? '/' + (MOVED[String(req.params.point)] ?? req.params.point) : '')));
        // Policies' parts, each an add-on in 3.7.5; Notifications, its area before; Extended Forms, Model Options' now
        router.get(['/settings/notifications', '/settings/assignment', '/settings/notification', '/settings/security', '/settings/rules', '/settings/forms'],
            (req, res) => res.redirect(301, '/dashboard/settings/' + MOVED[req.path.split('/').pop()]));
        // Models and forms, and Labels, are sections of Model Options since 3.8 (a message, a save's, goes with them)
        router.get(['/settings/models', '/settings/labels'], (req, res) => {
            const from = req.path.split('/').pop();
            res.redirect(302, '/dashboard/settings/modeling' + (req.query.message ? '?message=' + encodeURIComponent(String(req.query.message)) : '') + '#' + from);
        });
        // Item sync: where it sends, written to the contract (itemSync.to); empty removes it
        router.post('/settings/itemsync/destination', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/itemsync?message=' + encodeURIComponent(message));
            const file = server.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
            const described: any = (server.appDelegate as any)?.describe?.();
            if (described && !readAppContract(file).contract)
                return back("The contract comes from the delegate's describe(), which this page can not change.");
            const kind = String(req.body?.kind ?? '');
            const target = String(req.body?.target ?? '').trim();
            if (!target) { saveContractItemSyncTo(file, null); return back(`Saved to ${APP_CONTRACT_FILE}: no destination. Nothing is sent.`); }
            if (!['webhook', 'connector', 'queue'].includes(kind)) return back('Nothing saved. Send to a webhook, a connector or a queue.');
            if (kind === 'webhook' && !/^https?:\/\/\S+$/i.test(target)) return back('Nothing saved. A webhook is an address: https://...');
            if (kind === 'connector' && !/^[\w-]+\/[\w-]+$/.test(target)) return back('Nothing saved. A connector is <connector>/<operation>, such as hr/saveTask.');
            saveContractItemSyncTo(file, { [kind]: target });
            back(`Saved to ${APP_CONTRACT_FILE}: items go to the ${kind} ${target}. It applies when the server restarts.`);
        }));
        // Email: one test email to the administrator, through the mail server as it is set now
        router.post('/settings/email/test', this.isAdmin, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings/email?message=' + encodeURIComponent(message));
            const to = String((req.user as any)?.email || process.env.ADMIN_EMAIL || '').trim();
            if (!to) return back('Nothing sent: your account has no email, and ADMIN_EMAIL is not set.');
            try {
                const { sendMail, mailServerName } = await import('../runtime/mailer.js');
                await sendMail({ to, subject: 'OWF: a test email', text: `This server sends email through ${mailServerName()}. It works.` });
                back(`Sent a test email to ${to}. Check that it arrived.`);
            }
            catch (exc) { back(`The test email was not sent: ${exc?.message ?? exc}`); }
        }));
        // the overview: each point, what it has in a few words, and the add-ons; and one point's page, its settings
        router.get('/settings', mayIntegrate, handler(async (req, res) => settingsPage(req, res, await integrationPoints(req))));
        // an administrator turns add-ons on and off: app-config.json, read when the server restarts
        router.post('/settings/add-ons', mayIntegrate, handler(async (req, res) => {
            const back = (message: string) => res.redirect('/dashboard/settings?message=' + encodeURIComponent(message) + '#add-ons');
            if (!integrationViewer(req).isAdmin) return back('Nothing saved. Only an administrator turns add-ons on and off.');
            const manifests: IAddOnManifest[] = server.configuration?.addOnManifests?.() ?? [];
            const on = manifests.map(m => m.name).filter(name => req.body?.[`addon:${name}`] === 'on');
            const file = appConfigFile();
            let config = {};
            try { config = readAppConfig(file) ?? {}; } catch (exc) { return back(`Nothing saved. ${exc.message}`); }
            // written as what differs from the defaults (addOnsSaid): a name to turn on, -name to turn off
            FS.writeFileSync(file, JSON.stringify({ ...config, addOns: addOnsSaid(on, manifests) }, null, 2) + '\n');
            back(`Saved to ${APP_CONFIG_FILE}: ${on.length ? on.join(', ') : 'no add-ons'} on. It applies when the server restarts.`);
        }));
        // one add-on on or off, from its card or its area: the others as app-config.json has them
        router.post('/settings/add-ons/:name', mayIntegrate, handler(async (req, res) => {
            const name = String(req.params.name);
            const back = (message: string) => res.redirect('/dashboard/settings?message=' + encodeURIComponent(message) + '#' + name);
            if (!integrationViewer(req).isAdmin) return back('Nothing saved. Only an administrator turns add-ons on and off.');
            const manifests: IAddOnManifest[] = server.configuration?.addOnManifests?.() ?? [];
            const known = manifests.map(m => m.name);
            if (!known.includes(name)) return res.status(404).send('No such add-on');
            const file = appConfigFile();
            let config: any = {};
            try { config = readAppConfig(file) ?? {}; } catch (exc) { return back(`Nothing saved. ${exc.message}`); }
            // as app-config.json has them now: the defaults, as it changes them (addOnsOn); `policies`, the three
            const before = addOnsOn(config.addOns, manifests);
            const on = req.body?.on === 'true' ? [...new Set([...before, name])] : before.filter(n => n !== name);
            FS.writeFileSync(file, JSON.stringify({ ...config, addOns: addOnsSaid(on, manifests) }, null, 2) + '\n');
            back(`Saved to ${APP_CONFIG_FILE}: ${name} ${on.includes(name) ? 'on' : 'off'}. It applies when the server restarts.`);
        }));
        router.get('/settings/:point', mayIntegrate, handler(async (req, res) => {
            const points = await integrationPoints(req);
            const point = points.find(p => p.id === req.params.point);
            if (!point) return res.status(404).send('No such settings page');
            settingsPage(req, res, points, point);
        }));
        router.post(['/integration/:point', '/settings/:point'], mayIntegrate, handler(async (req, res) => {
            const arranged = arrangeAreas([...INTEGRATION_POINTS, ...(server.configuration?.addOnManifests?.() ?? []).map(m => addOnArea(m))]);
            const areas = [...arranged, allSettingsArea(arranged)];
            const point = areas.find(p => p.id === req.params.point);
            if (!point) return res.status(404).send('No such settings page');
            // back to the page the form was on: an add-on's own page saves through Add-ons here
            const from = areas.find(p => p.id === String(req.body?._back ?? '')) ?? point;
            const back = (message: string) => res.redirect(`/dashboard/settings/${from.id}?message=` + encodeURIComponent(message));
            const { changes, problems } = changesFrom(point, req.body ?? {}, integrationViewer(req), this.envFile(), appHostSettings());
            if (problems.length) return back('Nothing saved. ' + problems.join('; ') + '.');
            const names = Object.keys(changes);
            if (!names.length) return back('Nothing changed.');
            this.envFile().write(changes);
            back(`Saved to .env: ${names.join(', ')}. ${names.length > 1 ? 'They apply' : 'It applies'} when the server restarts.`);
        }));

        return router;
    }

    /** The .env the Settings page writes: the application's (envFile), else the working folder's. */
    private env: EnvFile;
    envFile(): EnvFile {
        return this.env ??= new EnvFile(this.webApp.application?.envFile ?? path.resolve('.env'));
    }

    /** The models that call each connector (camunda:connectorId <connector>/<operation>), by connector id. */
    connectorUse(): Map<string, string[]> {
        const dir = this.webApp.bpmnServer.configuration.definitionsPath;
        const used = new Map<string, string[]>();
        for (const file of FS.existsSync(dir) ? FS.readdirSync(dir).filter(f => f.endsWith('.bpmn')) : []) {
            const xml = FS.readFileSync(path.join(dir, file), 'utf8');
            const ids = new Set([...xml.matchAll(/<(?:\w+:)?connectorId>\s*([^<\/\s]+)\//g)].map(m => m[1]));
            for (const id of ids)
                used.set(id, [...(used.get(id) ?? []), file.slice(0, -5)]);
        }
        return used;
    }

    /**
     * A backup to download: the models folder's files and, by collection, what each store keeps (the engine's
     * instances, archive, locks, models and events; the connectors, keys encrypted; the users), as one JSON document. The models'
     * tests are files of the models folder (*.feature).
     * The stores give their own documents, whatever database they are on; the sessions are never in it.
     */
    async backup(res) {
        const server = this.webApp.bpmnServer;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="bpmn-backup-${stamp}.json"`);
        res.write(`{"format":"bpmn-web-backup","version":2,"createdAt":${JSON.stringify(new Date())},`);
        res.write(`"bpmnServer":${JSON.stringify(packageVersion('bpmn-server'))},"bpmnWeb":${JSON.stringify(this.webApp.packageJson?.version ?? '')},`);

        const dir = server.configuration.definitionsPath;
        const files = (FS.existsSync(dir) ? FS.readdirSync(dir, { withFileTypes: true }) : []).filter(e => e.isFile());
        res.write('"files":[');
        files.forEach((e, i) => res.write((i ? ',' : '') + JSON.stringify({ name: e.name, content: FS.readFileSync(path.join(dir, e.name), 'utf8') })));
        res.write('],"collections":{');

        const stores = [
            () => server.dataStore.backup?.() ?? {},
            () => (server.definitions as any).backup?.() ?? {},
            () => server.connectors?.backup() ?? {},
            () => ownUsers(this.webApp.userManager)?.backup() ?? {},
        ];
        let first = true;
        for (const store of stores)
            for (const [name, docs] of Object.entries(await store())) {
                res.write(`${first ? '' : ','}${JSON.stringify(name)}:[`);
                (docs as any[]).forEach((doc, i) => res.write((i ? ',' : '') + JSON.stringify(doc)));
                res.write(']');
                first = false;
            }
        res.end('}}');
    }
}
