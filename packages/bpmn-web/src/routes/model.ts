/*
 * GET users listing.
 */
import express from 'express';
import { ModelerNoProp } from '../views/Modeler-noProp.js';
import { ModelerWProp } from '../views/Modeler-wProp.js';
import { ViewHelper } from './ViewHelper.js';

import FS from 'node:fs';
import path from 'node:path';
import { layoutModel } from './layout.js';
import { bpmnToSvg } from './bpmnToSvg.js';

import { attachingModels, notationLines } from './policyView.js';
import { vocabularyOf, vocabularyTree, requestTerm, completionsAt, compiledPolicy, CONNECTIVES } from '../index.js';
import { movePolicyFolder, rulePolicyNames, policyFileOf, testRules, compileRules, commonRules, POLICY_POOL } from '../index.js';
import type { PolicyKind } from '../index.js';
import { BPMNServer, BPMNAdminAPI, verifyModel, Definition, policyNames, evaluatePolicy, isExpression, POLICIES_FOLDER, POLICY_FIELDS, SecurityPolicy, SECURITY_FOLDER, decisionContext, actorsOf, NOTIFICATION_FOLDER, notificationPolicyNames } from '../index.js';
import { Common } from './common.js';
import { modelNameGuard, isSafeModelName, guardModelParams } from './middleware/modelName.js';
import { loadTemplateCatalog, templatesOn } from './elementTemplates.js';
import { zip, unzip, ZipError } from './zip.js';
import { listExportable, planExport, parseChoice, buildPackage, withoutSecrets, previewImport, writePackageFile } from './modelPackage.js';
import crypto from 'node:crypto';
import { loadDecisionTests, saveDecisionTests, checkDecisionTests, runDecisionTestsInEngine } from '../testing/decisionTests.js';
import { loadScenarios, saveScenarios, withRuns, saveRuns, loadFeatureText, saveFeatureText, checkScenarios, runScenarioInEngine, startTest, completeTest, findTest, summarize, expectChecks, checksAt, restartTest, withNotifications } from '../testing/scenarios.js';
import { withReached, idsByName } from '../testing/modelCoverage.js';
import { appServiceNames } from './integration.js';
import { catalogModelFile, catalogLocation } from './catalog.js';


const awaitHandlerFactory = (middleware) => {
    return async (req, res, next) => {
        try {
            await middleware(req, res, next)
        } catch (err) {
            next(err)
        }
    }
}

export class Model extends Common {
    config() {

        const bpmnServer = this.webApp.bpmnServer;

        const definitions = bpmnServer.definitions;
        // the host changes a model through model access, the engine told (docs/design/engine-isolation.md)
        const models = bpmnServer.models;
        // the designer reads and saves models: this app's own (a module variable was the last app started's, in a
        // process with two apps the list read a stopped one's store)
        const bpmnAPI = new BPMNAdminAPI(bpmnServer);


        var router = express.Router();


        guardModelParams(router);

        // Deny-by-default: model designer routes require a session, as a designer (or administrator).
        router.use(this.isAuthenticated, this.isDesigner, modelNameGuard);

        router.get('/list', awaitHandlerFactory(async (request, response) => {

            let procs=await ViewHelper.getProcs(bpmnAPI);
            let procsDocs=ViewHelper.getProcsDocs(procs);
            
            response.render('models/list', {procs,request, procsDocs: JSON.stringify(procsDocs)});

        }));

        router.get('/new', awaitHandlerFactory(async (request, response) => {

            response.render('models/add');

        }));
        router.post('/new', awaitHandlerFactory(async (request, response) => {

            let processName = request.body.processName;
            request.session.processName = processName;

            response.redirect('/model/add/' + processName);
        }));
        router.get('/addNoProp/:process', awaitHandlerFactory(async (request, response) => {

            let processName = request.params.process;

            console.log('adding ' + processName);

            let view = new ModelerNoProp(bpmnServer);

            view.displayNew(processName, request, response);

        }));
        router.get('/add/:process', awaitHandlerFactory(async (request, response) => {

            let processName = request.params.process;
            request.session.processName = processName;

            console.log('adding ' + processName);

            let view = new ModelerWProp(bpmnServer);

            view.displayNew(processName, request, response);

        }));
        const isAdminRequest = (request) => request.isAdmin === true || process.env.REQUIRE_AUTHENTICATION === 'false';
        const on = (value, otherwise = true) => value === undefined ? otherwise : value === true || value === 'on' || value === 'true';
        const listOf = (value): string[] => (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(String);
        const MAX_CHOICES = 500;

        router.get('/export', awaitHandlerFactory(async (request, response) => {
            let procs = await bpmnServer.definitions.getList();
            // each model's tests, when it has them
            const dir = bpmnServer.configuration.definitionsPath;
            const tests = Object.fromEntries(procs.map(proc => [proc.name,
                ['feature', 'engine.feature'].map(extension => `${proc.name}.${extension}`).filter(file => FS.existsSync(path.join(dir, file)))]));
            const listed = listExportable(bpmnServer);
            response.render('models/export', {
                procs, tests, decisions: listed.decisions,
                policies: listed.policies.filter(file => isAdminRequest(request) || !file.startsWith('security/')),
            });

        }));
        /** What a package of these choices would hold (the page's review): its files, why each is there, and what is missing. */
        router.post('/export/plan', awaitHandlerFactory(async (request, response) => {
            const choices = listOf(request.body?.items);
            if (!choices.length || choices.length > MAX_CHOICES) return response.status(400).send('Choose something to export.');
            const plan = await planExport(bpmnServer, choices, {
                dependencies: on(request.body?.dependencies), companions: on(request.body?.companions), cases: on(request.body?.cases), admin: isAdminRequest(request) });
            response.json(plan);
        }));
        /**
         * The package for the choices, less the files left out (`skip`): one .zip with a manifest; or, when one file is
         * all that is left, that file alone.
         */
        router.post('/export/package', awaitHandlerFactory(async (request, response) => {
            const choices = listOf(request.body?.items), skip = new Set(listOf(request.body?.skip));
            if (!choices.length || choices.length > MAX_CHOICES) return response.status(400).send('Choose something to export.');
            const plan = await planExport(bpmnServer, choices, {
                dependencies: on(request.body?.dependencies), companions: on(request.body?.companions), cases: on(request.body?.cases), admin: isAdminRequest(request) });
            plan.files = plan.files.filter(file => !skip.has(file.path));
            if (!plan.files.length) return response.status(400).send('Nothing is left to export.');
            if (plan.files.length === 1) {
                const [only] = plan.files;
                const data = FS.readFileSync(path.join(path.resolve(bpmnServer.configuration.definitionsPath), ...only.path.split('/')));
                return response.attachment(path.posix.basename(only.path)).send(only.kind === 'connector' ? Buffer.from(withoutSecrets(data.toString('utf8'))) : data);
            }
            const chosen = choices.filter(c => parseChoice(c));
            const name = chosen.length === 1 ? parseChoice(chosen[0]).name.replace(/^.*\//, '').replace(/\.dmn(\.xml)?$/, '') : 'models';
            response.attachment(`${name}.zip`).type('application/zip').send(buildPackage(bpmnServer, plan, chosen, request.user?.userName));
        }));
        /** Every model, diagram, decision and test file of the models folder as one .zip. */
        router.get('/download-all', awaitHandlerFactory(async (request, response) => {
            const dir = bpmnServer.configuration.definitionsPath;
            const files = FS.readdirSync(dir)
                .filter(file => /\.(bpmn|svg|feature)$|\.dmn(\.xml)?$/i.test(file) && FS.statSync(path.join(dir, file)).isFile())
                .map(file => ({ name: file, data: FS.readFileSync(path.join(dir, file)) }));
            response.attachment('models.zip').type('application/zip').send(zip(files));
        }));
        router.get('/download/:file', awaitHandlerFactory(async (request, response) => {
            // basename() defeats traversal via encoded separators in the param
            const safeFile = path.basename(request.params.file);
            const filePath = bpmnServer.configuration.definitionsPath + safeFile;

            response.download(filePath); // Set disposition and send it.

        }));

        router.get('/import', awaitHandlerFactory(async (request, response) => {
            response.render('models/import');

        }));

        // ---- a package, or a decision, is shown first: what is new, the same, different; the person chooses (docs/docs/export-import.md)
        const STAGED_MINUTES = 10;
        const IMPORT_BYTES = 50 * 1024 * 1024;
        const staged = new Map<string, { entries: { name: string; data: Buffer }[]; user: string; expires: number }>();
        const stage = (entries, user: string) => {
            for (const [key, value] of staged) if (value.expires < Date.now()) staged.delete(key);
            const token = crypto.randomBytes(16).toString('hex');
            staged.set(token, { entries, user, expires: Date.now() + STAGED_MINUTES * 60000 });
            return token;
        };

        /** A model saved as the importer saves it: laid out when it has no diagram, its diagram drawn when none came with it. */
        const saveImportedModel = async (name: string, source: string, svg: string | null, user?: string) => {
            if (!/<(\w+:)?BPMNDiagram[\s>]/.test(source)) {
                try { source = await layoutModel(source); }
                catch (exc) { console.log('auto-layout error:', exc); }
            }
            if (!svg) {
                try { svg = await bpmnToSvg(source); }
                catch (exc) { console.log('svg render error:', exc); }
            }
            await models.save(name, source, svg, user);
        };

        /** One of a model's files in the catalog (CATALOG_URL), or null. */
        const catalogFile = (name: string, ext: '.bpmn' | '.feature' | '.svg') =>
            !name || /[\/\\]|\.\./.test(name) ? Promise.resolve(null) : catalogModelFile(name, ext);
        /**
         * A model from the model catalog (the catalog site's Try): read from the catalog (CATALOG_URL), its tests and diagram
         * too, saved here (as the catalog has it), and opened in the model editor. A visitor not signed in
         * (GUEST_ACCESS=viewer) saves nothing: the editor opens the catalog's model unsaved (?from=catalog), and its Save asks
         * them to sign in.
         */
        router.get('/from-catalog', awaitHandlerFactory(async (req, res) => {
            const name = String(req.query.name ?? '').trim();
            if (!name || /[\/\\]|\.\./.test(name)) return res.status(400).send('Which model?');
            const get = (ext: '.bpmn' | '.feature' | '.svg') => catalogFile(name, ext);
            const source = await get('.bpmn');
            if (!source || !/<(\w+:)?definitions[\s>]/.test(source)) return res.status(404).send(`"${name}" is not in the catalog at ${catalogLocation()}`);
            if (req.user?.viewer === true) return res.redirect('/model/edit/' + encodeURIComponent(name) + '?from=catalog');
            const [feature, svg] = [await get('.feature'), await get('.svg')];
            await saveImportedModel(name, source, svg, req.user?.userName);
            if (feature) FS.writeFileSync(path.join(bpmnServer.configuration.definitionsPath, `${name}.feature`), feature);
            res.redirect('/model/edit/' + encodeURIComponent(name));
        }));

        /** The preview page for what a person sent, or the page saying why it can not be read. */
        const showPackage = (request, response, entries: { name: string; data: Buffer }[], title: string) => {
            const { rows, manifest, problem } = previewImport(bpmnServer, entries, isAdminRequest(request));
            if (problem || !rows.length) return response.render('models/import-package', { title, problem: problem ?? 'There is nothing in it to import.' });
            response.render('models/import-package', {
                title, manifest, token: stage(entries, request.user?.userName ?? ''),
                rows: rows.filter(row => row.kind !== 'diagram').map(row => ({ ...row, takeable: row.status !== 'refused' && row.status !== 'same' })),
            });
        };

        router.post('/import', awaitHandlerFactory(async (req, res) => {

            try
                {
                   req.pipe(req.busboy);
                }
                catch(exc)
                {
                    console.log(exc);
                }
            req.busboy.on('file', function (fileUploaded, file, filename) {
                console.log("Uploading: ",filename);

                // Strip any path components from the client-supplied filename to prevent
                // path traversal (e.g. "../../app.ts") writing outside the tmp folder.
                const safeName = path.basename(filename.filename);
                if (!isSafeModelName(safeName)) {
                    res.status(400).send('Invalid model name');
                    file.resume();
                    return;
                }
                // read the upload in memory: no temp folder (dist/tmp does not exist in a build)
                const chunks = [];
                let size = 0;
                file.on('data', chunk => { size += chunk.length; if (size <= IMPORT_BYTES) chunks.push(chunk); });
                file.on('end', async function () {
                    console.log("Upload Finished of " + safeName);
                    if (size > IMPORT_BYTES)
                        return res.status(413).render('models/import-package', { title: safeName, problem: `It is larger than ${IMPORT_BYTES / 1048576} MB.` });
                    const upload = Buffer.concat(chunks);

                    // a package: unpacked in memory, within limits, and shown before anything is written
                    if (/\.zip$/i.test(safeName)) {
                        try { return showPackage(req, res, unzip(upload), safeName); }
                        catch (exc) {
                            if (exc instanceof ZipError) return res.status(400).render('models/import-package', { title: safeName, problem: exc.message });
                            throw exc;
                        }
                    }
                    // a decision: the same preview, of one file
                    if (/\.dmn(\.xml)?$/i.test(safeName))
                        return showPackage(req, res, [{ name: safeName, data: upload }], safeName);

                    const name = safeName.replace(/\.(bpmn|xml)$/i, '');   // the model's name, not the file's: saved as <name>.bpmn
                    const source = upload.toString('utf8');
                    try {
                        await saveImportedModel(name, source, null, req.user?.userName);
                        req.session.processName = name;     // focus the imported model on the home page
                    }
                    catch(exc)
                    {
                        console.log('save error:',exc);
                    }

                    res.redirect('/');

                });
            });


        }));

        /** What was chosen on the preview, written: a model saved as the designer saves it (its history kept), the rest beside the others. */
        router.post('/import/apply', awaitHandlerFactory(async (req, res) => {
            const user = req.user?.userName ?? '';
            const held = staged.get(String(req.body?.token));
            if (!held || held.user !== user || held.expires < Date.now())
                return res.render('models/import-package', { title: 'package', problem: `What was sent is not kept any longer (${STAGED_MINUTES} minutes): choose it again.` });
            staged.delete(String(req.body.token));
            const take = new Set(listOf(req.body.take)), replace = new Set(listOf(req.body.overwrite));
            const data = new Map(held.entries.map(e => [e.name, e.data]));
            // seen again now: the folder may have changed since the preview, and what is refused stays refused
            const { rows } = previewImport(bpmnServer, held.entries, isAdminRequest(req));
            const result: { path: string; outcome: string; why?: string }[] = [];
            for (const row of rows) {
                if (row.kind === 'diagram') continue;       // it goes with its model
                if (row.status === 'refused') { result.push({ path: row.path, outcome: 'refused', why: row.why }); continue; }
                if (!take.has(row.path)) { result.push({ path: row.path, outcome: 'not taken' }); continue; }
                if (row.status === 'same') { result.push({ path: row.path, outcome: 'already here' }); continue; }
                if (row.status === 'different' && !replace.has(row.path)) { result.push({ path: row.path, outcome: 'left as it is', why: 'Replace was not ticked' }); continue; }
                try {
                    if (row.kind === 'process') {
                        const name = row.path.slice(0, -'.bpmn'.length);
                        await saveImportedModel(name, data.get(row.path).toString('utf8'), data.get(`${name}.svg`)?.toString('utf8') ?? null, user);
                        req.session.processName = name;
                    }
                    else writePackageFile(bpmnServer, row.path, row.kind === 'connector' ? Buffer.from(withoutSecrets(data.get(row.path).toString('utf8'))) : data.get(row.path));
                    result.push({ path: row.path, outcome: row.status === 'new' ? 'imported' : 'replaced' });
                }
                catch (exc) { result.push({ path: row.path, outcome: 'failed', why: exc?.message ?? String(exc) }); }
            }
            res.render('models/import-package', { title: 'done', result });
        }));


        router.get('/delete/:process', awaitHandlerFactory(async (request, response) => {
            response.render('models/delete', { processName: request.params.process });

        }));
        router.post('/delete', awaitHandlerFactory(async (request, response) => {

            let process = request.body.processName;
            await models.remove(process);
            console.log('deleting ' + process);
            response.redirect('/');

        }));
        router.post('/rename', awaitHandlerFactory(async (request, response) => {

            let process = request.body.processName;
            let newName = request.body.newName;
            await models.rename(process, newName);
            console.log('renamed ' + process + " to " + newName);
            response.redirect('/');

        }));
        router.get('/rename/:process', awaitHandlerFactory(async (request, response) => {

            response.render('models/rename', { processName: request.params.process });

        }));
        router.get('/editNoProp/:process', awaitHandlerFactory(async (request, response) => {
            let output = [];

            console.log('model.ts/:process ');
            let xml, base_url, title, processName;

            processName = request.params.process;
            xml = await definitions.getSource(processName);
            title = processName;

            let view = new ModelerNoProp(bpmnServer);

            view.display(processName, request, response);

        }));
        router.get('/edit/:process', awaitHandlerFactory(async (request, response) => {
            let output = [];

            console.log('model.ts/:process ');
            let xml, base_url, title, processName;

            processName = request.params.process;
            // a model's name is without its extension: /edit/<name>.bpmn is the model <name> (its tests were saved as <name>.bpmn.feature)
            if (/\.bpmn$/i.test(processName)) return response.redirect(301, '/model/edit/' + encodeURIComponent(processName.replace(/\.bpmn$/i, '')));
            request.session.processName = processName;
            // the catalog's model, not saved here (a visitor's, from-catalog): shown as the catalog has it
            const fromCatalog = request.query.from === 'catalog' ? await catalogFile(processName, '.bpmn') : null;
            try {
                xml = fromCatalog ?? await definitions.getSource(processName);
                // a model without diagram information (written by hand or by another tool) is laid out to be
                // drawn; it is saved with the layout only when the designer saves it
                if (!/<(\w+:)?BPMNDiagram[\s>]/.test(xml)) {
                    try {
                        xml = await layoutModel(xml);
                    } catch (exc) {
                        console.log('auto-layout error:', exc);
                    }
                }
            } catch (exc) {
                xml = `
                    <?xml version="1.0" encoding="UTF-8"?>
                    <bpmn2:definitions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="sample-diagram" targetNamespace="http://bpmn.io/schema/bpmn" xsi:schemaLocation="http://www.omg.org/spec/BPMN/20100524/MODEL BPMN20.xsd">
                      <bpmn2:process id="Process_1" isExecutable="false">
                        <bpmn2:startEvent id="StartEvent_1" />
                      </bpmn2:process>
                      <bpmndi:BPMNDiagram id="BPMNDiagram_1">
                        <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">
                          <bpmndi:BPMNShape id="_BPMNShape_StartEvent_2" bpmnElement="StartEvent_1">
                            <dc:Bounds x="412" y="240" width="36" height="36" />
                          </bpmndi:BPMNShape>
                        </bpmndi:BPMNPlane>
                      </bpmndi:BPMNDiagram>
                    </bpmn2:definitions>
                `;
            }
            title = processName;

            let view = new ModelerWProp(bpmnServer);

            response.setHeader('Content-Security-Policy', `frame-ancestors 'self'${process.env.ITSM_HOST ? ' ' + process.env.ITSM_HOST : ''}`);
            view.display(processName,xml, request, response);

        }));
        router.post('/addNoProp{/:process}', awaitHandlerFactory(async (request, response) => {

            let body = request.body;

            let name = body.processId;
            let bpmn = body.bpmn;
            let svg = body.svg;

            await models.save(name, bpmn, svg, request.user?.userName);
            console.log(" save completed");

            //        console.log(request);
            response.status(200).send("");
        }));
        router.post('/add{/:process}', awaitHandlerFactory(async (request, response) => {

            let body = request.body;

            let name = body.processId;
            request.session.processName = name;
            let bpmn = body.bpmn;
            let svg = body.svg;

            await models.save(name, bpmn, svg, request.user?.userName);
            console.log(" save completed");

            //        console.log(request);
            response.status(200).send("");
        }));


        router.post('/editNoProp/:process', awaitHandlerFactory(async (request, response) => {

            let body = request.body;

            let name = body.processId;
            let bpmn = body.bpmn;
            let svg = body.svg;

            await models.save(name, bpmn, svg, request.user?.userName);
            console.log(" save completed");

            //        console.log(request);
            response.status(200).send("");
        }));
        router.post('/edit/:process', awaitHandlerFactory(async (request, response) => {

            console.log('edit/process request.body', request.params, request.query)
            let body = request.body;

            let name = body.processId;
            request.session.processName = name;
            let bpmn = body.bpmn;
            let svg = body.svg;

            await models.save(name, bpmn, svg, request.user?.userName);
            console.log(" save completed");

            //        console.log(request);
            response.status(200).send("");
        }));


        router.get('/getSvg/:process', awaitHandlerFactory(async (request, response) => {

            let processName = request.params.process;

            let svg = await definitions.getSVG(processName);
            if (!svg) {     // models saved without a preview, e.g. imported before previews were generated
                try {
                    svg = await bpmnToSvg(await definitions.getSource(processName));
                }
                catch (exc) {
                    console.log('svg render error:', exc);
                }
            }

            response.header("Content-Type", "image/svg+xml");
            response.send(svg);

        }));
        // the models' names, for the editor's model drop-down
        router.get('/names', awaitHandlerFactory(async (request, response) => {
            const names = (await bpmnServer.definitions.getList({})).map(m => m.name ?? m).sort((a, b) => String(a).localeCompare(String(b)));
            response.json({ names });
        }));
        // the editor's element templates; read on each request, so a template added to the folder shows on reload
        router.get('/templates', awaitHandlerFactory(async (request, response) => {
            let services;
            try {
                services = await bpmnServer.appDelegate.getServicesProvider(null);
            }
            catch (exc) {
                services = undefined;   // a provider that needs a running execution: service names are not checked
            }
            // off (ELEMENT_TEMPLATES): none offered
            if (!templatesOn()) return response.json({ templates: [], rejected: [], warnings: [], off: true });
            const catalog = loadTemplateCatalog(this.webApp.application?.elementTemplatesPath, services);
            for (const rejected of catalog.rejected)
                console.log(`element template ${rejected.file} ${rejected.id ?? ''} left out: ${rejected.problems.join('; ')}`);
            response.json(catalog);
        }));

        /**
         * How bpmn-server reads each element of a model, as the instance page's Model documentation shows it
         * (Definition.getJson): id -> [label, value] lines from the elements' and their behaviours' describe().
         * Empty when the model does not load (verifyModel says why).
         */
        async function describeModel(name: string, source: string) {
            const descriptions: Record<string, string[][]> = {};
            const text = value => String(value ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
            const add = (id, lines) => {
                const clean = (lines || []).filter(Array.isArray).map(([label, value]) => [text(label), text(value)]).filter(([, value]) => value);
                if (id && clean.length)
                    descriptions[id] = [...(descriptions[id] || []), ...clean];
            };
            try {
                // only read: what a definition asks of a server, none of it the engine
                const definition = new Definition(name, source, { logger: bpmnServer.logger, appDelegate: bpmnServer.appDelegate, listener: { emit: async () => { } } } as any);
                await definition.load();
                definition.processes.forEach(proc => add(proc.id, proc.describe()));
                definition.nodes.forEach(node => {
                    add(node.id, node.describe());
                    node.behaviours.forEach(behaviour => add(node.id, behaviour.describe()));
                });
                definition.flows.forEach(flow => add(flow.id, flow.describe()));
            }
            catch (exc) {
                return {};
            }
            return descriptions;
        }

        /**
         * The names of the application's services, for completion in the editor's scripts (appServices.…):
         * functions and properties of the services provider, its classes included, and one level into objects.
         */
        // ---- modeling rules (bpmnlint): the team's changes to the editor's rules, `bpmnlint.json` in the models
        // folder: { rules: { '<rule>': 'off' | 'info' | 'warn' | 'error' } }. The same for every designer, and
        // `npm run lint:models` applies them too.
        const LINT_FILE = 'bpmnlint.json';
        const LINT_LEVELS = ['off', 'info', 'warn', 'error'];
        const lintFile = () => path.join(bpmnServer.configuration.definitionsPath, LINT_FILE);

        router.get('/lint-rules', awaitHandlerFactory(async (request, response) => {
            let rules = {};
            try {
                rules = JSON.parse(FS.readFileSync(lintFile(), 'utf8')).rules || {};
            } catch {
                rules = {};     // none changed, or a file that can not be read: the editor's defaults
            }
            response.json({ rules });
        }));

        router.put('/lint-rules', awaitHandlerFactory(async (request, response) => {
            const rules = request.body && request.body.rules;
            if (!rules || typeof rules !== 'object' || Array.isArray(rules))
                return response.status(400).json({ errors: "Send { rules: { '<rule>': 'off' | 'info' | 'warn' | 'error' } }" });
            for (const [name, level] of Object.entries(rules))
                if (!/^[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)?$/.test(name) || !LINT_LEVELS.includes(level as string))
                    return response.status(400).json({ errors: `Rule '${name}': '${level}' is not one of ${LINT_LEVELS.join(', ')}` });
            FS.writeFileSync(lintFile(), JSON.stringify({ rules }, null, 2) + '\n');
            response.json({ rules });
        }));

        // ---- decisions (DMN): files `<name>.dmn.xml` in the models folder, as business rule tasks name them
        const DMN_FILE = /\.dmn(\.xml)?$/i;
        const decisionFiles = () => {
            try {
                return FS.readdirSync(bpmnServer.configuration.definitionsPath).filter(f => DMN_FILE.test(f));
            } catch {
                return [];
            }
        };
        /** The file of decision `name`: the existing one (either extension), else `<name>.dmn.xml`. */
        const decisionFile = (name: string) =>
            decisionFiles().find(f => f.replace(DMN_FILE, '') === name) || `${name}.dmn.xml`;

        router.get('/decisions', awaitHandlerFactory(async (request, response) => {
            // the files and their XML: the editor reads their decisions, inputs and outputs
            const folder = bpmnServer.configuration.definitionsPath;
            const decisions = decisionFiles().map(file => ({
                name: file.replace(DMN_FILE, ''), file,
                xml: FS.readFileSync(path.join(folder, file), 'utf8')
            }));
            // and the policies, assignment and security: the Report shows a task's and a process's tables
            const policy = (subfolder: string) => (name: string) => {
                const file = `${subfolder}/${name}.dmn.xml`;
                try { return { name, file, xml: FS.readFileSync(path.join(folder, file), 'utf8') }; }
                catch { return null; }
            };
            const security = new SecurityPolicy(folder);
            response.json({ decisions, policies: {
                assignment: policyNames(folder).map(policy(POLICIES_FOLDER)).filter(Boolean),
                security: security.names().map(policy(SECURITY_FOLDER)).filter(Boolean),
                securityOn: security.on,
            } });
        }));

        router.get('/decision/:decision', awaitHandlerFactory(async (request, response) => {
            const name = request.params.decision;
            if (!isSafeModelName(name))
                return response.status(400).send('Invalid decision name');
            const file = path.join(bpmnServer.configuration.definitionsPath, decisionFile(name));
            const exists = FS.existsSync(file);
            const xml = exists ? FS.readFileSync(file, 'utf8') : newDecision(name);
            response.render('decision', {
                name, exists,
                modelJson: JSON.stringify(xml).replace(/</g, '\\u003c'),
                cspHost: process.env.ITSM_HOST,
            });
        }));

        router.post('/decision/:decision', awaitHandlerFactory(async (request, response) => {
            const name = request.params.decision;
            const xml = request.body && request.body.xml;
            if (!isSafeModelName(name))
                return response.status(400).json({ errors: 'Invalid decision name' });
            if (typeof xml !== 'string' || !/<(\w+:)?definitions[\s>]/.test(xml))
                return response.status(400).json({ errors: 'Not a DMN file' });
            FS.writeFileSync(path.join(bpmnServer.configuration.definitionsPath, decisionFile(name)), xml);
            response.json({ saved: decisionFile(name) });
        }));

        // ---- assignment policies (docs/docs/assignment-policies.md): decision tables `assignment/<name>.dmn.xml` of the
        // models folder, edited in the decision editor; their tests kept as a decision's, under `<name>.policy`
        // the Assignment add-on's folder; one from before 3.7.5 (policies/assignment) moved there first
        const policiesFolder = () => movePolicyFolder(bpmnServer.configuration.definitionsPath, 'assignment');
        const policyPath = (name: string) => path.join(policiesFolder(), `${name}.dmn.xml`);
        const policyTests = (name: string) => `${name}.policy`;

        // each kind of policy is its add-on's (docs/design/add-ons.md: assignment, security, notification): off, its pages
        // and calls are not there
        router.use(['/policies', '/policy', '/rules-policy', ...Object.keys(OTHER_POLICIES).map(kind => `/${kind}-policy`)], (request, response, next) => {
            const kind = /\/policies\b/.test(request.originalUrl) ? String(request.query.kind ?? 'assignment')
                : /\/(\w+)-policy\b/.exec(request.originalUrl)?.[1] ?? 'assignment';
            return request.app.locals.addOnOn?.(kind) === false ? response.status(404).send(`The ${kind} add-on is off (app-config.json)`) : next();
        });

        /** A kind's policies, with their XML: ?kind=assignment (the default), security or notification. */
        router.get('/policies', awaitHandlerFactory(async (request, response) => {
            const folder = bpmnServer.configuration.definitionsPath;
            const kind = String(request.query.kind ?? 'assignment');
            // the policies since 3.8: policies/<Name>.rules (owf:policy), each with its text
            if (kind === 'rules')
                return response.json({ kind, policies: rulePolicyNames(folder).map(name => ({ name, text: FS.readFileSync(policyFileOf(folder, name), 'utf8') })) });
            if (kind !== 'assignment') {
                const other = OTHER_POLICIES[kind];
                if (!other) return response.status(400).json({ error: `kind is assignment, ${Object.keys(OTHER_POLICIES).join(' or ')}` });
                const names = other.names(folder);
                return response.json({ kind, policies: names.map(name => ({ name, xml: FS.readFileSync(path.join(folder, other.folder, `${name}.dmn.xml`), 'utf8') })) });
            }
            response.json({ policies: policyNames(folder).map(name => ({ name, xml: FS.readFileSync(policyPath(name), 'utf8') })) });
        }));

        // ---- security and notification policies: their own folders, edited and tested in the decision editor as an
        // assignment policy is (/model/security-policy/<name>, /model/notification-policy/<name>); their tests as a
        // decision's, under `<name>.<kind>-policy`
        for (const [kind, other] of Object.entries(OTHER_POLICIES)) {
            const fileOf = (name: string) => path.join(movePolicyFolder(bpmnServer.configuration.definitionsPath, kind as PolicyKind), `${name}.dmn.xml`);
            const testsOf = (name: string) => `${name}.${kind}-policy`;
            const base = `/${kind}-policy/:policy`;
            router.get(base, awaitHandlerFactory(async (request, response) => {
                const name = request.params.policy;
                if (!isSafeModelName(name)) return response.status(400).send('Invalid policy name');
                const exists = FS.existsSync(fileOf(name));
                const xml = exists ? FS.readFileSync(fileOf(name), 'utf8') : other.starter(name);
                response.render('decision', {
                    name, exists, file: `${other.folder}/${name}.dmn.xml`, kind: other.title,
                    modelJson: JSON.stringify(xml).replace(/</g, '\\u003c'),
                    cspHost: process.env.ITSM_HOST,
                });
            }));
            router.post(base, awaitHandlerFactory(async (request, response) => {
                const name = request.params.policy;
                const xml = request.body && request.body.xml;
                if (!isSafeModelName(name)) return response.status(400).json({ errors: 'Invalid policy name' });
                if (typeof xml !== 'string' || !/<(\w+:)?definitions[\s>]/.test(xml)) return response.status(400).json({ errors: 'Not a DMN file' });
                FS.mkdirSync(path.dirname(fileOf(name)), { recursive: true });
                FS.writeFileSync(fileOf(name), xml);
                response.json({ saved: `${other.folder}/${name}.dmn.xml` });
            }));
            router.get(`${base}/tests`, awaitHandlerFactory(async (request, response) => {
                if (!isSafeModelName(request.params.policy)) return response.status(400).json({ error: 'Invalid policy name' });
                response.json({ tests: await loadDecisionTests(testsOf(request.params.policy)) });
            }));
            router.put(`${base}/tests`, awaitHandlerFactory(async (request, response) => {
                const tests = request.body?.tests;
                const problems = isSafeModelName(request.params.policy) ? checkDecisionTests(tests) : ['Invalid policy name'];
                if (problems.length) return response.status(400).json({ error: problems.join('; ') });
                await saveDecisionTests(testsOf(request.params.policy), tests, request.user?.userName);
                response.json({ saved: tests.length });
            }));
            router.post(`${base}/tests/run`, awaitHandlerFactory(async (request, response) => {
                const name = request.params.policy;
                if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
                if (!FS.existsSync(fileOf(name))) return response.status(404).json({ error: `No ${other.folder}/${name}.dmn.xml: save the policy first` });
                const tests = request.body?.tests ?? await loadDecisionTests(testsOf(name));
                const problems = checkDecisionTests(tests);
                if (problems.length) return response.status(400).json({ error: problems.join('; ') });
                response.json({ results: await runDecisionTestsInEngine(bpmnServer, `${other.folder}/${name}.dmn.xml`, tests) });
            }));
        }

        // ---- the policies since 3.8 (docs/design/work-rules-syntax.md): policies/<Name>.rules and its tests
        // (<Name>.rules.feature), edited as text on their own page; Save checks it, Test runs its scenarios
        const featureFileOf = (name: string) => policyFileOf(bpmnServer.configuration.definitionsPath, name).replace(/\.rules$/, '.rules.feature');
        const starterPolicy = (name: string) => `Policy: ${name}

Rule: Who does it
  on <task created>
  then <assign> to @manager-of \${actors.initiator}
    or to role "Managers" if there is none
  and <set due date> to 2 working days
`;
        const starterFeature = (name: string) => `Feature: ${name}
  Background:
    Given the resources:
      | name | groups   | manager |
      | Ann  | Staff    | Bob     |
      | Bob  | Managers |         |

  Scenario: It goes to the initiator's manager
    Given a task with "actors.initiator" = "Ann"
    When the task is created
    Then it is assigned to "Bob"
`;
        router.get('/rules-policy/:policy', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).send('Invalid policy name');
            const file = policyFileOf(bpmnServer.configuration.definitionsPath, name);
            const exists = FS.existsSync(file);
            response.render('rules-policy', {
                name, exists, file: `${POLICY_POOL}/${name}.rules`,
                text: exists ? FS.readFileSync(file, 'utf8') : starterPolicy(name),
                feature: FS.existsSync(featureFileOf(name)) ? FS.readFileSync(featureFileOf(name), 'utf8') : starterFeature(name),
                models: attachingModels(bpmnServer.configuration.definitionsPath, name),
            });
        }));
        /** Saves the policy and its tests: { text, feature }; answers its problems (a line, a message). */
        router.post('/rules-policy/:policy', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
            const { text, feature } = request.body ?? {};
            if (typeof text !== 'string') return response.status(400).json({ error: 'text: the policy' });
            const folder = bpmnServer.configuration.definitionsPath;
            FS.mkdirSync(path.join(folder, POLICY_POOL), { recursive: true });
            FS.writeFileSync(policyFileOf(folder, name), text);
            if (typeof feature === 'string') FS.writeFileSync(featureFileOf(name), feature);
            response.json({ saved: `${POLICY_POOL}/${name}.rules`, problems: compileRules(text, name, commonRules(folder), folder).problems });
        }));
        /** Runs the policy's tests: what it has saved, or { text, feature } given. */
        // the editor's help (docs/design/policy-language.md §9): the vocabulary to insert from, and a policy checked as it is
        // typed: its problems by line, and how a reader sees it
        /** The application's services, by name: whether a requested resource term is implemented yet. */
        const serviceNames = async (): Promise<string[]> => {
            try {
                const services = await bpmnServer.appDelegate?.getServicesProvider?.();
                const names = new Set<string>();
                for (let o = services; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
                    for (const n of Object.getOwnPropertyNames(o)) if (n !== 'constructor' && typeof services[n] === 'function') names.add(n);
                return [...names];
            }
            catch { return []; }
        };
        router.get('/rules-policy-vocabulary', awaitHandlerFactory(async (request, response) => {
            const policy = typeof request.query.policy === 'string' && isSafeModelName(request.query.policy) ? request.query.policy : null;
            const vocabulary = vocabularyOf(bpmnServer.configuration.definitionsPath, policy);
            const constructs = [...vocabulary.constructs.values()].map(c => ({ name: c.name, kind: c.kind, owner: c.owner, help: c.help, example: c.example ?? null }));
            response.json({
                constructs,
                properties: [...vocabulary.properties.values()].map(p => ({ name: p.name, owner: p.owner, help: p.help })),
                variables: ['${data.<field>}', '${actors.initiator}', '${actors.<name>}', '${actors.assignee}', '${actors.candidate}', '${task.priority}', '${task.dueDate}', '${case.id}', '${user}'],
                caseFields: [...vocabulary.caseFields.values()],
                actors: [...vocabulary.actors.values()],
                connectives: [...CONNECTIVES].sort(),
                tree: vocabularyTree(vocabulary, await serviceNames()),
            });
        }));
        /** A designer's term: a resource term (for the application to implement, as a service) or a case field. */
        router.post('/rules-policy-vocabulary/term', awaitHandlerFactory(async (request, response) => {
            const { kind, name, takes, type, help } = request.body ?? {};
            if (kind !== 'property' && kind !== 'data') return response.status(400).json({ error: 'kind: property or data' });
            try { requestTerm(bpmnServer.configuration.definitionsPath, { kind, name: String(name ?? ''), takes, type, help }); }
            catch (error) { return response.status(400).json({ error: error.message }); }
            response.json({ saved: kind === 'property' ? `@${name}` : `\${data.${name}}`,
                implement: kind === 'property' ? `appServices.${name}(resource, value): boolean` : null });
        }));
        router.post('/rules-policy/:policy/check', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
            const text = typeof request.body?.text === 'string' ? request.body.text : '';
            const folder = bpmnServer.configuration.definitionsPath;
            const set = compileRules(text, name, commonRules(folder), folder);
            response.json({ problems: set.problems, rules: set.rules.map(r => r.name), lines: notationLines(text, vocabularyOf(folder, name)) });
        }));
        /** What may come next at a place of the policy: { text, offset }; the options the grammar allows there (complete.ts). */
        /** The saved policy compiled, as versioned JSON (docs/design/policy-json.md): what runs, for a provider or an engine to read. */
        router.get('/rules-policy/:policy/compiled', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
            const folder = bpmnServer.configuration.definitionsPath;
            const file = policyFileOf(folder, name);
            if (!FS.existsSync(file)) return response.status(404).json({ error: `No ${POLICY_POOL}/${name}.rules` });
            response.json(compiledPolicy(compileRules(FS.readFileSync(file, 'utf8'), name, commonRules(folder), folder)));
        }));
        router.post('/rules-policy/:policy/complete', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
            const text = typeof request.body?.text === 'string' ? request.body.text : '';
            const offset = Math.max(0, Math.min(text.length, Number(request.body?.offset ?? text.length) || 0));
            const folder = bpmnServer.configuration.definitionsPath;
            let set = null;
            try { set = compileRules(text, name, commonRules(folder), folder); } catch { /* a policy half typed: no concepts */ }
            response.json(completionsAt(text, offset, vocabularyOf(folder, name), set));
        }));
        router.post('/rules-policy/:policy/test', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name)) return response.status(400).json({ error: 'Invalid policy name' });
            const folder = bpmnServer.configuration.definitionsPath;
            const file = policyFileOf(folder, name);
            const text = typeof request.body?.text === 'string' ? request.body.text : FS.existsSync(file) ? FS.readFileSync(file, 'utf8') : null;
            const feature = typeof request.body?.feature === 'string' ? request.body.feature : FS.existsSync(featureFileOf(name)) ? FS.readFileSync(featureFileOf(name), 'utf8') : null;
            if (text == null || feature == null) return response.status(404).json({ error: `No ${POLICY_POOL}/${name}.rules or its .rules.feature` });
            const commonFile = path.join(folder, 'common.rules');
            // { scenario }: that one only (an outline's: each of its examples)
            const only = typeof request.body?.scenario === 'string' && request.body.scenario.trim() ? request.body.scenario.trim() : null;
            const result = await testRules({ rules: text, feature, file: name, decisionsFolder: folder, only, common: FS.existsSync(commonFile) ? FS.readFileSync(commonFile, 'utf8') : null });
            if (only && !result.scenarios.length) return response.status(404).json({ error: `No scenario "${only}" in its tests` });
            response.json(result);
        }));

        router.get('/policy/:policy', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name))
                return response.status(400).send('Invalid policy name');
            const exists = FS.existsSync(policyPath(name));
            const xml = exists ? FS.readFileSync(policyPath(name), 'utf8') : newPolicy(name);
            response.render('decision', {
                name, exists, file: `${POLICIES_FOLDER}/${name}.dmn.xml`, kind: 'Assignment policy',
                modelJson: JSON.stringify(xml).replace(/</g, '\\u003c'),
                cspHost: process.env.ITSM_HOST,
            });
        }));

        router.post('/policy/:policy', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            const xml = request.body && request.body.xml;
            if (!isSafeModelName(name))
                return response.status(400).json({ errors: 'Invalid policy name' });
            if (typeof xml !== 'string' || !/<(\w+:)?definitions[\s>]/.test(xml))
                return response.status(400).json({ errors: 'Not a DMN file' });
            FS.mkdirSync(policiesFolder(), { recursive: true });
            FS.writeFileSync(policyPath(name), xml);
            response.json({ saved: `${POLICIES_FOLDER}/${name}.dmn.xml` });
        }));

        /** Who a policy gives a task to, with this data: { rule, outputs } (a $(...) output as written: it runs in a task). */
        router.post('/policy/:policy/preview', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name))
                return response.status(400).json({ error: 'Invalid policy name' });
            if (!FS.existsSync(policyPath(name)))
                return response.status(404).json({ error: `No ${POLICIES_FOLDER}/${name}.dmn.xml` });
            const data = request.body?.data;
            try {
                // what the task's policy reads: the one decision context (engine/DecisionContext.ts), of this data
                const context = await decisionContext({ kind: 'assignment', name, data: data && typeof data === 'object' ? data : {}, names: { actors: actorsOf({}) }, appDelegate: bpmnServer.appDelegate });
                const { rule, outputs } = await evaluatePolicy(policyPath(name), context);
                const fields = outputs ? Object.fromEntries(POLICY_FIELDS.filter(f => outputs[f] != null && outputs[f] !== '')
                    .map(f => [f, outputs[f]])) : null;
                response.json({ rule: rule ?? null, outputs: fields, expressions: fields ? Object.keys(fields).filter(f => isExpression(fields[f])) : [] });
            }
            catch (exc) {
                response.json({ error: exc?.message ?? String(exc) });
            }
        }));

        router.get('/policy/:policy/tests', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.policy))
                return response.status(400).json({ error: 'Invalid policy name' });
            response.json({ tests: await loadDecisionTests(policyTests(request.params.policy)) });
        }));
        router.put('/policy/:policy/tests', awaitHandlerFactory(async (request, response) => {
            const tests = request.body?.tests;
            const problems = isSafeModelName(request.params.policy) ? checkDecisionTests(tests) : ['Invalid policy name'];
            if (problems.length)
                return response.status(400).json({ error: problems.join('; ') });
            await saveDecisionTests(policyTests(request.params.policy), tests, request.user?.userName);
            response.json({ saved: tests.length });
        }));
        router.post('/policy/:policy/tests/run', awaitHandlerFactory(async (request, response) => {
            const name = request.params.policy;
            if (!isSafeModelName(name))
                return response.status(400).json({ error: 'Invalid policy name' });
            if (!FS.existsSync(policyPath(name)))
                return response.status(404).json({ error: `No ${POLICIES_FOLDER}/${name}.dmn.xml: save the policy first` });
            const tests = request.body?.tests ?? await loadDecisionTests(policyTests(name));
            const problems = checkDecisionTests(tests);
            if (problems.length)
                return response.status(400).json({ error: problems.join('; ') });
            response.json({ results: await runDecisionTestsInEngine(bpmnServer, `${POLICIES_FOLDER}/${name}.dmn.xml`, tests) });
        }));

        // ---- the connectors a designer may use (enabled, for the designer's groups), with their enabled operations:
        // what a service task's Connector fields offer (docs/docs/connectors.md)
        router.get('/connectors', awaitHandlerFactory(async (request, response) => {
            const connectors = bpmnServer.connectors;
            if (!connectors)
                return response.json({ connectors: [] });
            const groups: string[] = request.user?.userGroups ?? [];
            const everyone = process.env.REQUIRE_AUTHENTICATION === 'false';
            const allowed = c => c.enabled && (everyone || !c.groups?.length || c.groups.some(g => groups.includes(g)));
            const fields = schema => {
                const object = schema?.type === 'array' ? schema.items : schema;
                return object?.properties ? Object.keys(object.properties) : [];
            };
            const list = [];
            for (const c of (await connectors.list()).filter(allowed)) {
                // a connector whose document can not be read is left out (and said in the log), not the whole list
                let enabled;
                try {
                    enabled = (await connectors.operations(c.id)).filter(op => op.enabled);
                }
                catch (exc) {
                    console.error(`connector '${c.id}' left out of the designer's list: ${exc.message}`);
                    continue;
                }
                const operations = enabled.map(op => {
                    const success: any = Object.entries<any>(op.responses).find(([status]) => /^2/.test(status))?.[1];
                    return {
                        operationId: op.operationId, method: op.method, path: op.path, summary: op.summary,
                        parameters: op.parameters.map(p => ({ name: p.name, in: p.in, required: p.required, description: p.description,
                            type: p.schema?.type, enum: p.schema?.enum })),
                        body: op.body ? { required: op.body.required, fields: fields(op.body.schema), requiredFields: op.body.schema?.required ?? [] } : null,
                        outputs: fields(success?.schema),
                        errors: Object.entries<any>(op.responses).filter(([status]) => /^[45]/.test(status)).map(([status, r]) => ({ status, description: r.description })),
                    };
                });
                list.push({ id: c.id, name: c.name, description: c.description, operations });
            }
            response.json({ connectors: list });
        }));

        // ---- a decision's tests (the decision editor's Tests panel), run on the saved file

        router.get('/decision/:decision/tests', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.decision))
                return response.status(400).json({ error: 'Invalid decision name' });
            response.json({ tests: await loadDecisionTests(request.params.decision) });
        }));
        router.put('/decision/:decision/tests', awaitHandlerFactory(async (request, response) => {
            const tests = request.body?.tests;
            const problems = isSafeModelName(request.params.decision) ? checkDecisionTests(tests) : ['Invalid decision name'];
            if (problems.length)
                return response.status(400).json({ error: problems.join('; ') });
            await saveDecisionTests(request.params.decision, tests, request.user?.userName);
            response.json({ saved: tests.length });
        }));
        /** Run the tests given in the body, or the saved ones. */
        router.post('/decision/:decision/tests/run', awaitHandlerFactory(async (request, response) => {
            const name = request.params.decision;
            if (!isSafeModelName(name))
                return response.status(400).json({ error: 'Invalid decision name' });
            const file = path.join(bpmnServer.configuration.definitionsPath, decisionFile(name));
            if (!FS.existsSync(file))
                return response.status(404).json({ error: `No decision file ${decisionFile(name)}: save the decision first` });
            const tests = request.body?.tests ?? await loadDecisionTests(name);
            const problems = checkDecisionTests(tests);
            if (problems.length)
                return response.status(400).json({ error: problems.join('; ') });
            response.json({ results: await runDecisionTestsInEngine(bpmnServer, decisionFile(name), tests) });
        }));

        router.get('/services', awaitHandlerFactory(async (request, response) => {
            let provider;
            try {
                provider = await bpmnServer.appDelegate.getServicesProvider(null);
            }
            catch (exc) {
                provider = null;    // a provider that needs a running execution
            }
            const services: { name: string; kind: string; description?: string }[] = appServiceNames(provider);
            // the application's contract (app-contract.json): its functions' descriptions, those the provider doesn't
            // list (made as it runs)
            let contract = null;
            try { contract = bpmnServer.appDelegate?.describe?.() ?? null; } catch { contract = null; }
            for (const e of (contract?.expressions ?? []).filter(e => e.kind === 'function')) {
                const listed = services.find(s => s.name === e.name);
                const description = [e.params ? `(${e.params.map(p => p.name).join(', ')})` : '', e.description ?? ''].filter(Boolean).join(' ');
                if (listed) listed.description = description || undefined;
                else services.push({ name: e.name, kind: 'function', ...(description ? { description } : {}) });
            }
            response.json({ services });
        }));

        // ---- the editor's History tab: every save of a model (ModelHistory: files in the models folder's .history)

        router.get('/history/:process', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.process))
                return response.status(400).json({ error: 'Invalid model name' });
            response.json({ versions: await definitions.history?.(request.params.process) ?? [] });
        }));
        router.get('/history/:process/:version', awaitHandlerFactory(async (request, response) => {
            const version = Number(request.params.version);
            if (!isSafeModelName(request.params.process) || !Number.isInteger(version) || version < 1)
                return response.status(400).json({ error: 'Invalid model name or version' });
            const source = await definitions.historySource?.(request.params.process, version);
            if (source == null)
                return response.status(404).json({ error: `'${request.params.process}' has no version ${version}` });
            response.type('application/xml').send(source);
        }));
        router.delete('/history/:process/:version', awaitHandlerFactory(async (request, response) => {
            const version = Number(request.params.version);
            if (!isSafeModelName(request.params.process) || !Number.isInteger(version) || version < 1)
                return response.status(400).json({ error: 'Invalid model name or version' });
            if (!await models.deleteVersion(request.params.process, version))
                return response.status(404).json({ error: `'${request.params.process}' has no version ${version}` });
            response.json({ deleted: version });
        }));
        router.delete('/history/:process', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.process))
                return response.status(400).json({ error: 'Invalid model name' });
            response.json({ purged: await definitions.purgeHistory?.(request.params.process) ?? 0 });
        }));

        // ---- the editor's Test tab: scenarios per model, run on the saved model

        /**
         * A save under a model's file name (<name>.bpmn: a tab opened before /model/edit/<name>.bpmn went to <name>) is refused:
         * it would write over <name>'s own tests with what that tab had. Reading is harmless.
         */
        const byFileName = (request, response) => {
            if (!/\.bpmn$/i.test(String(request.params.process))) return false;
            response.status(409).json({ error: `Open the model as ${String(request.params.process).replace(/\.bpmn$/i, '')}, not ${request.params.process}: reload the editor, then save its tests` });
            return true;
        };

        router.get('/scenarios/:process', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.process))
                return response.status(400).json({ error: 'Invalid model name' });
            response.json({ scenarios: await withRuns(bpmnServer, request.params.process, await loadScenarios(request.params.process)) });
        }));
        router.put('/scenarios/:process', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.process))
                return response.status(400).json({ error: 'Invalid model name' });
            if (byFileName(request, response)) return;
            const scenarios = request.body?.scenarios;
            const problems = checkScenarios(scenarios);
            if (problems.length) {
                response.status(400).json({ error: problems.join('; ') });
                return;
            }
            await withReached(bpmnServer, request.params.process, scenarios);
            await saveScenarios(request.params.process, scenarios, request.user?.userName, await idsByName(bpmnServer, request.params.process));
            await saveRuns(bpmnServer, request.params.process, scenarios);
            response.json({ saved: scenarios.length });
        }));
        /** The model's .feature as text: Edit as text. */
        router.get('/scenarios/:process/feature', awaitHandlerFactory(async (request, response) => {
            if (!isSafeModelName(request.params.process))
                return response.status(400).json({ error: 'Invalid model name' });
            response.json({ text: await loadFeatureText(request.params.process) });
        }));
        router.put('/scenarios/:process/feature', awaitHandlerFactory(async (request, response) => {
            const { text, base } = request.body ?? {};
            if (!isSafeModelName(request.params.process) || typeof text !== 'string' || typeof base !== 'string')
                return response.status(400).json({ error: 'A model name, text and base are required' });
            if (byFileName(request, response)) return;
            const stopped = await saveFeatureText(request.params.process, text, base);
            if (stopped)
                return response.status(stopped.status).json({ error: stopped.error });
            response.json({ saved: true });
        }));
        /** Run a scenario given in the body, or every saved scenario of the model (all: true). */
        router.post('/test/run', awaitHandlerFactory(async (request, response) => {
            const { processName, scenario, all } = request.body ?? {};
            const scenarios = all ? await loadScenarios(processName) : [scenario];
            const problems = checkScenarios(scenarios);
            if (!processName || problems.length) {
                response.status(400).json({ error: processName ? problems.join('; ') : 'processName is required' });
                return;
            }
            const results = [];
            for (const one of scenarios)      // one after another: they may share application state
                results.push(await runScenarioInEngine(bpmnServer, processName, one, request.user?.userName));
            response.json({ results });
        }));
        /** A feature, given in the body or the model's <processName>.feature: all of it in the engine; Cucumber's JSON back. */
        router.post('/test/feature', awaitHandlerFactory(async (request, response) => {
            const { processName, source } = request.body ?? {};
            const file = processName && path.join(bpmnServer.configuration.definitionsPath, `${processName}.feature`);
            if (typeof source !== 'string' && !file) {
                response.status(400).json({ error: 'source, or processName, is required' });
                return;
            }
            if (typeof source !== 'string' && !FS.existsSync(file)) {
                response.status(404).json({ error: `no ${processName}.feature` });
                return;
            }
            try {
                response.json({ results: await bpmnServer.engine.call('runFeature', source ?? FS.readFileSync(file, 'utf8'), processName ? `${processName}.feature` : undefined) });
            } catch (exc) {
                response.status(422).json({ error: String(exc?.message ?? exc) });
            }
        }));
        /** Recording: start, then complete waiting items one at a time. */
        router.post('/test/start', awaitHandlerFactory(async (request, response) => {
            // user: who starts it, else the tester (a test instance: a designer may act as anyone in it)
            // role: the starter's one group; stubs: the scenario's, for this instance (and what it calls) while it is recorded
            const { processName, startNodeId, data, only, user, role, stubs } = request.body ?? {};
            try {
                const as = [String(user || '').trim() || request.user?.userName, only === true, String(role || '').trim() || undefined] as const;
                // with stubs: started in the engine, where its stubs are kept (the engine may be another process)
                const instance = Array.isArray(stubs) && stubs.length
                    ? await bpmnServer.engine.call('startTest', processName, startNodeId, data ?? {}, ...as, stubs)
                    : await startTest(bpmnServer, processName, startNodeId, data ?? {}, ...as);
                response.json({ instance: summarize(instance) });
            } catch (exc) {
                response.status(422).json({ error: String(exc?.message ?? exc) });
            }
        }));
        router.post('/test/invoke', awaitHandlerFactory(async (request, response) => {
            const { instanceId, itemId, data, user, role } = request.body ?? {};
            if (!String(instanceId || '').startsWith('test-')) {
                response.status(400).json({ error: 'only test instances are completed here' });
                return;
            }
            try {
                // user, role: who completes it (a role: only an item offered to them), else the tester
                const who = String(user || '').trim();
                response.json({ instance: summarize(await completeTest(bpmnServer, instanceId, itemId, data ?? {}, who || request.user?.userName, (who && String(role || '').trim()) || undefined)) });
            } catch (exc) {
                response.status(422).json({ error: String(exc?.message ?? exc), instance: summarize(await findTest(bpmnServer, instanceId).catch(() => null)) });
            }
        }));

        /** A test instance, as the Test tab shows it: a scenario's earlier run. */
        router.get('/test/instance/:id', awaitHandlerFactory(async (request, response) => {
            const id = request.params.id;
            const instance = id.startsWith('test-') ? await findTest(bpmnServer, id) : null;
            if (!instance) {
                response.status(404).json({ error: 'no such test instance' });
                return;
            }
            response.json({ instance: summarize(instance) });
        }));
        /** A run deleted: its test instance removed from the database (test instances only). */
        router.delete('/test/instance/:id', awaitHandlerFactory(async (request, response) => {
            const id = request.params.id;
            if (!id.startsWith('test-')) {
                response.status(400).json({ error: 'only test instances are deleted here' });
                return;
            }
            await bpmnServer.engine.deleteInstances({ id });
            response.json({ deleted: id });
        }));

        /**
         * A scenario's checks on a test instance run step by step: at the end (the default), or after a step
         * (after: { element, name }): those of `checks` (and the older `expect`) due then.
         */
        router.post('/test/check', awaitHandlerFactory(async (request, response) => {
            const { instanceId, expect, checks, after, at } = request.body ?? {};
            const instance = String(instanceId || '').startsWith('test-') ? await findTest(bpmnServer, instanceId) : null;
            if (!instance) {
                response.status(404).json({ error: 'no such test instance' });
                return;
            }
            const all = [...expectChecks(expect), ...(Array.isArray(checks) ? checks : [])];
            response.json({ checks: checksAt(all, after?.element ? after : at === 'start' ? 'start' : 'end', await withNotifications(bpmnServer, instance, all)), instance: summarize(instance) });
        }));

        /** The debugger: a test instance's data replaced (the next steps run with it). */
        router.post('/test/data', awaitHandlerFactory(async (request, response) => {
            const { instanceId, data } = request.body ?? {};
            if (!String(instanceId || '').startsWith('test-')) {
                response.status(400).json({ error: 'only test instances are changed here' });
                return;
            }
            try {
                await bpmnServer.engine.call('setTestData', instanceId, data);
                response.json({ instance: summarize(await findTest(bpmnServer, instanceId)) });
            } catch (exc) {
                response.status(422).json({ error: String(exc?.message ?? exc) });
            }
        }));

        /** The debugger's Restart here: the test instance back at an item, with the variables given (data). */
        router.post('/test/restart', awaitHandlerFactory(async (request, response) => {
            const { instanceId, itemId, data } = request.body ?? {};
            if (!String(instanceId || '').startsWith('test-')) {
                response.status(400).json({ error: 'only test instances are restarted here' });
                return;
            }
            try {
                response.json({ instance: summarize(await restartTest(bpmnServer, instanceId, itemId, data, request.user?.userName)) });
            } catch (exc) {
                response.status(422).json({ error: String(exc?.message ?? exc), instance: summarize(await findTest(bpmnServer, instanceId).catch(() => null)) });
            }
        }));

        // the editor's Problems list: checks the model being edited, as sent, without saving it
        router.post('/verify', awaitHandlerFactory(async (request, response) => {
            const { bpmn, processName } = request.body ?? {};
            if (typeof bpmn !== 'string') {
                response.status(400).json({ error: 'bpmn (the model XML) is required' });
                return;
            }
            const name = processName || 'model';
            const [result, descriptions] = await Promise.all([verifyModel(bpmn, bpmnServer, name), describeModel(name, bpmn)]);
            response.json({ ...result, descriptions });
        }));
        return router;
    }
}

/** A new policy's table: its hit policy, its inputs (label, expression), its outputs (name, label). */
function starterTable(name: string, hitPolicy: string, inputs: [string, string][], outputs: [string, string][]): string {
    const id = /^[A-Za-z_]/.test(name) ? name.replace(/[^\w.-]/g, '_') : 'policy_' + name.replace(/[^\w.-]/g, '_');
    const label = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20191111/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" id="${id}_definitions" name="${label}" namespace="http://bpmn-server/dmn">
  <decision id="${id}" name="${label}">
    <decisionTable id="${id}_table" hitPolicy="${hitPolicy}">
${inputs.map(([inputLabel, expression], i) => `      <input id="${id}_input${i + 1}" label="${inputLabel}">
        <inputExpression id="${id}_inputExpression${i + 1}" typeRef="string">
          <text>${expression}</text>
        </inputExpression>
      </input>`).join('\n')}
${outputs.map(([output, outputLabel]) => `      <output id="${id}_${output}" label="${outputLabel}" name="${output}" typeRef="string" />`).join('\n')}
    </decisionTable>
  </decision>
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="${id}_diagram">
      <dmndi:DMNShape id="${id}_shape" dmnElementRef="${id}">
        <dc:Bounds height="80" width="180" x="160" y="100" />
      </dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`;
}

/** The policies besides assignment's: their folders, names, the decision editor's title, a new one's table. */
const OTHER_POLICIES: Record<string, { folder: string; title: string; names: (folder: string) => string[]; starter: (name: string) => string }> = {
    security: {
        folder: SECURITY_FOLDER, title: 'Security policy', names: folder => new SecurityPolicy(folder).names(),
        // every rule that matches counts, a denial wins: who the user is, the task asked about
        starter: name => starterTable(name, 'COLLECT', [['Initiator', 'actors.initiator'], ['Groups', 'user.userGroups'], ['Task', 'task']],
            [['see', 'See'], ['data', 'Data'], ['claim', 'Claim'], ['complete', 'Complete'], ['assign', 'Assign'], ['restart', 'Restart']]),
    },
    notification: {
        folder: NOTIFICATION_FOLDER, title: 'Notification policy', names: folder => notificationPolicyNames(folder),
        // every rule that matches notifies: at which event, about which task
        starter: name => starterTable(name, 'COLLECT', [['Event', 'event'], ['Task', 'task']],
            [['notify', 'Notify'], ['template', 'Template'], ['channel', 'Channel']]),
    },
};

/** A new policy: a FIRST table on one input, its outputs the assignment's fields. */
function newPolicy(name: string): string {
    const id = /^[A-Za-z_]/.test(name) ? name.replace(/[^\w.-]/g, '_') : 'policy_' + name.replace(/[^\w.-]/g, '_');
    const label = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20191111/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" id="${id}_definitions" name="${label}" namespace="http://bpmn-server/dmn">
  <decision id="${id}" name="${label}">
    <decisionTable id="${id}_table" hitPolicy="FIRST">
      <input id="${id}_input1" label="Input">
        <inputExpression id="${id}_inputExpression1" typeRef="string">
          <text></text>
        </inputExpression>
      </input>
      <output id="${id}_assignee" label="Assignee" name="assignee" typeRef="string" />
      <output id="${id}_candidateGroups" label="Candidate groups" name="candidateGroups" typeRef="string" />
    </decisionTable>
  </decision>
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="${id}_diagram">
      <dmndi:DMNShape id="${id}_shape" dmnElementRef="${id}">
        <dc:Bounds height="80" width="180" x="160" y="100" />
      </dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`;
}

/** A new decision file: one decision table, named for the file, with an input, an output and a rule to start from. */
function newDecision(name: string): string {
    const id = /^[A-Za-z_]/.test(name) ? name.replace(/[^\w.-]/g, '_') : 'decision_' + name.replace(/[^\w.-]/g, '_');
    const label = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20191111/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" id="${id}_definitions" name="${label}" namespace="http://bpmn-server/dmn">
  <decision id="${id}" name="${label}">
    <decisionTable id="${id}_table" hitPolicy="FIRST">
      <input id="${id}_input1" label="Input">
        <inputExpression id="${id}_inputExpression1" typeRef="string">
          <text>input1</text>
        </inputExpression>
      </input>
      <output id="${id}_output1" label="Output" name="output1" typeRef="string" />
      <rule id="${id}_rule1">
        <inputEntry id="${id}_rule1_in1"><text>-</text></inputEntry>
        <outputEntry id="${id}_rule1_out1"><text>"value"</text></outputEntry>
      </rule>
    </decisionTable>
  </decision>
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="${id}_diagram">
      <dmndi:DMNShape id="${id}_shape" dmnElementRef="${id}">
        <dc:Bounds height="80" width="180" x="160" y="100" />
      </dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>
`;
}
