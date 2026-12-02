import express from 'express';
import { registrationsOf } from 'bpmn-server';
import { answerMessage } from './common.js';
import { ViewHelper } from './ViewHelper.js';
import { runProcess, ProcessRunError } from './runErrors.js';
import { pageApi, ApiError } from './api/pageClient.js';
import { Endpoints, bodyLimitBytes, type EndpointRecord } from './api/endpoints.js';
import { tokenUser } from './api/tokens.js';
import { hasFormKey } from './formKey.js';
import { markdownHtml } from './markdown.js';
import { ruleAttributes } from './formAttributes.js';
import { formFieldLookup } from '../addons/forms/FormLookup.js';
import { labelInstances } from '../addons/labels/Labels.js';

/*
 * /e/<token>: interaction endpoints (docs/design/communication-interaction.md §5, docs/docs/endpoints.md). The token is the whole
 * credential, so nothing here sets a cookie or a session, nothing logs the token (the log says the endpoint's id), and every answer
 * says not to be cached or sent on as a referrer.
 *
 * GET changes nothing: it draws the form (a task's, a start's) from what the engine says now, or says what the address is for. POST
 * does the operation, as the person the endpoint names (a start, a completion) or as the system (a message, a signal, an event); the
 * engine says whether it is still valid, and its answer is the answer: a second submission of a completed task is its refusal.
 */
const FORM_ONLY = new Set(['itemId', '_csrf', 'returnTo', 'processName', 'startNodeId']);
const serverOf = req => req.app.get('bpmnServer');
const cache = new WeakMap<object, Endpoints>();
const endpointsOf = (req): Endpoints => { const server = serverOf(req); let e = cache.get(server); if (!e) cache.set(server, e = new Endpoints(server)); return e; };

/** A request per minute allowed for each token and address: enough for a person and a retrying sender, not for a guesser. */
const hits = new Map<string, { at: number; n: number }>();
const limited = (key: string, max: number) => {
    const now = Date.now();
    const hit = hits.get(key);
    if (!hit || now - hit.at > 60_000) { hits.set(key, { at: now, n: 1 }); if (hits.size > 5000) for (const [k, h] of hits) if (now - h.at > 60_000) hits.delete(k); return false; }
    return ++hit.n > max;
};

/** What the case is called, for the page's heading (the model's label, else <model> #<caseId>). */
async function caseLabelOf(server, instance): Promise<string | undefined> {
    try { const copy = { ...instance }; await labelInstances(server, [copy]); return copy.label?.text ?? (typeof copy.label === 'string' ? copy.label : undefined); }
    catch { return undefined; }
}

const wantsJson = req => /json/i.test(req.get('content-type') ?? '') || /json/i.test(req.get('accept') ?? '') && !/html/i.test(req.get('accept') ?? '');

export function endpointsRouter() {
    const router = express.Router();
    const notFound = (res) => res.status(404).type('text/plain').send('Not found');

    router.use((req, res, next) => {
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cache-Control', 'no-store');
        // the add-on off: there is no such address (the same answer as a token that is not one)
        if (!req.app.locals.addOnOn?.('endpoints')) return notFound(res);
        next();
    });

    /** The endpoint of the address, or the one answer for every kind of not-there. */
    const resolve = async (req, res): Promise<EndpointRecord | null> => {
        if (limited(`${req.params.token.slice(0, 12)}|${req.ip}`, req.method === 'GET' ? 120 : 60)) { res.status(429).type('text/plain').send('Too many requests'); return null; }
        const endpoint = await endpointsOf(req).resolve(req.params.token);
        if (!endpoint) { notFound(res); return null; }
        return endpoint;
    };
    /** The person the operation is done as, for the page operations (pageApi reads `req.embedUser`). */
    const actAs = (req, endpoint: EndpointRecord) => {
        req.embedUser = tokenUser({ userName: endpoint.actsAs!.userName, groups: endpoint.actsAs!.groups, issuedBy: 'endpoint', issuedAt: '', expiresAt: '' });
    };
    const refusal = (error): ApiError | null => error instanceof ApiError ? error : error instanceof ProcessRunError && error.cause instanceof ApiError ? error.cause : null;
    const said = (req, res, error) => {
        const refused = refusal(error);
        if (!refused || refused.status >= 500) return false;
        // 404 here is a task that is not there for this person (done, or not theirs): the engine's refusal, said plainly
        const status = refused.status === 404 ? 409 : refused.status;
        if (wantsJson(req)) res.status(status).json({ error: { code: (refused as any).code ?? 'REFUSED', message: refused.message, ...((req as any).correlation ? { correlationId: (req as any).correlation.id } : {}) } });
        else answerMessage(req, res, status, refused.status === 404 ? 'This is no longer open: it may be done, or not yours' : refused.message);
        return true;
    };

    // ---- opening it: nothing is changed
    router.get('/:token', async (req, res, next) => {
        try {
            const endpoint = await resolve(req, res);
            if (!endpoint) return;
            const op = endpoint.operation;
            const token = req.params.token;
            if (endpoint.presentation === 'form' && endpoint.actsAs && (op.type === 'complete' || op.type === 'start')) {
                actAs(req, endpoint);
                const api = await pageApi(req, serverOf(req));
                if (op.type === 'complete') {
                    let page;
                    try { page = await api.taskPage(op.task); }
                    catch (error) { if (said(req, res, error)) return; throw error; }
                    const { node, fields, instance, formKey } = page;
                    if (hasFormKey(formKey)) return answerMessage(req, res, 409, "This task has a form of the application's own: open it there");
                    const lookups = Object.fromEntries((fields ?? []).map(f => [f.id, formFieldLookup(f)]).filter(([, lookup]) => lookup));
                    const attrs = Object.fromEntries((fields ?? []).map(f => [f.id, ruleAttributes(f)]));
                    const caseLabel = await caseLabelOf(serverOf(req), instance);
                    return res.render('invokeItem', {
                        node, id: op.task, fields: fields ?? [], lookups, attrs, instance, vars: ViewHelper.formatData(instance.data || {}), instructionsHtml: markdownHtml(page.instructions),
                        processName: page.task.processName ?? instance.name, elementId: page.task.elementId, returnTo: undefined,
                        embed: true, caseLabel, taskName: page.task.name ?? node?.name,
                        formAction: `/e/${token}`, choicesBase: null,
                    });
                }
                let starts;
                try { starts = (await api.startable()).filter(s => s.processName === op.process); }
                catch (error) { if (said(req, res, error)) return; throw error; }
                const start = op.startNodeId ? starts.find(s => s.startNodeId === op.startNodeId) : starts[0];
                if (!start) return answerMessage(req, res, 403, `${op.process} is not one this link may start`);
                if (hasFormKey(start.form?.formKey)) return answerMessage(req, res, 409, "This process has a start form of the application's own: open it there");
                return res.render('embedStart', {
                    title: start.name || op.process, processName: op.process,
                    start: { processName: op.process, startNodeId: start.startNodeId, name: start.name, fields: start.form?.fields ?? [], instructionsHtml: markdownHtml(start.instructions) },
                    embed: true, formAction: `/e/${token}`, choicesBase: null,
                });
            }
            // no form: what this address is for, so a person or a tool can see (nothing about the case)
            res.json({ operation: op.type, ...(op.type === 'message' ? { message: op.messageId } : op.type === 'signal' ? { signal: op.signalId } : op.type === 'start' ? { process: op.process } : {}), accepts: 'POST', ...(endpoint.expiresAt ? { expiresAt: endpoint.expiresAt } : {}) });
        }
        catch (error) { next(error); }
    });

    // ---- submitting it: the operation, as the person or the system
    router.post('/:token', async (req, res, next) => {
        try {
            if (Number(req.get('content-length') ?? 0) > bodyLimitBytes()) return res.status(413).type('text/plain').send('Too large');
            const endpoint = await resolve(req, res);
            if (!endpoint) return;
            const server = serverOf(req);
            const op = endpoint.operation;
            const body = req.body ?? {};
            const note = `[endpoint ${endpoint.id}] ${op.type} ${(op as any).process ?? (op as any).task ?? (op as any).messageId ?? (op as any).signalId ?? (op as any).instance ?? ''}${(req as any).correlation ? ` correlation ${(req as any).correlation.id}` : ''}`;
            const answer = (status: number, json: any, page?: () => void) => {
                if (!wantsJson(req) && page) return page();
                res.status(status).json({ ...json, ...((req as any).correlation ? { correlationId: (req as any).correlation.id } : {}) });
            };
            // the data: JSON `data`, or the form's fields (the page's own: `field.<id>` for a start's, the rest for a task's)
            const formData = (): Record<string, any> => {
                if (body.data && typeof body.data === 'object') return body.data;
                const data: Record<string, any> = {};
                for (const [key, value] of Object.entries(body)) {
                    if (FORM_ONLY.has(key)) continue;
                    if (op.type === 'start') { if (key.startsWith('field.') && value !== '') data[key.substring(6)] = value; }
                    else data[key] = value;
                }
                return data;
            };
            let result: any;
            if (op.type === 'complete') {
                actAs(req, endpoint);
                try {
                    const api = await pageApi(req, server);
                    const completed = await runProcess(server, { itemId: op.task }, () => api.complete(op.task, formData()));
                    result = { ok: true, instanceId: completed?.instance?.id };
                }
                catch (error) { if (said(req, res, error)) return; throw error; }
            }
            else if (op.type === 'start') {
                actAs(req, endpoint);
                try {
                    const api = await pageApi(req, server);
                    const started = await runProcess(server, { processName: op.process }, () => api.start(op.process, { data: formData(), startNodeId: op.startNodeId }));
                    result = { ok: true, instanceId: started?.instance?.id };
                }
                catch (error) { if (said(req, res, error)) return; throw error; }
            }
            else {
                // a message, a signal, an event: from outside, so what it carries is data; kept first when the endpoint says so and something keeps
                const data = body.data && typeof body.data === 'object' ? body.data : body;
                const incoming = registrationsOf(server).incoming;
                const message = {
                    source: `endpoint:${endpoint.id}`, externalId: (req.get('idempotency-key') ?? req.get('x-owf-key') ?? undefined) || undefined,
                    type: op.type === 'message' ? 'message' as const : op.type === 'signal' ? 'signal' as const : 'event' as const,
                    target: op.type === 'message' ? op.messageId : op.type === 'signal' ? op.signalId : op.element,
                    payload: data, matchingKey: (op as any).matchingKey ?? {}, ...(op.type === 'event' ? { instanceId: op.instance } : {}),
                    correlationId: (req as any).correlation?.id,
                };
                if (endpoint.deferred && incoming) {
                    const receipt = await incoming(message);
                    server.logger?.log?.(`${note} kept${receipt.duplicate ? ' (a duplicate)' : ''}`);
                    await endpointsOf(req).used(endpoint.id);
                    return answer(202, { accepted: true, kept: true, ...(receipt.duplicate ? { duplicate: true } : {}) });
                }
                const engine = server.engine;
                let reached: any;
                if (op.type === 'message') reached = await engine.throwMessage(op.messageId, data, op.matchingKey ?? {});
                else if (op.type === 'signal') reached = await engine.throwSignal(op.signalId, data, op.matchingKey ?? {});
                else reached = await engine.startEvent(op.instance, op.element, data, null);
                const taken = Array.isArray(reached) ? reached.length > 0 : !!reached;
                // a message nobody waits for is not taken: the sender is told, and may try again (or use a deferred endpoint)
                if (!taken && op.type !== 'event') {
                    server.logger?.log?.(`${note} reached nothing`);
                    await endpointsOf(req).used(endpoint.id);
                    return answer(409, { accepted: false, error: { code: 'NO_RECEIVER', message: 'No process is waiting for it, and none starts on it' } });
                }
                result = { ok: true, accepted: true };
            }
            server.logger?.log?.(`${note} done`);
            await endpointsOf(req).used(endpoint.id);
            answer(200, result, () => answerMessage(req, res, 200, 'Done. You can close this page.'));
        }
        catch (error) { next(error); }
    });

    return router;
}
