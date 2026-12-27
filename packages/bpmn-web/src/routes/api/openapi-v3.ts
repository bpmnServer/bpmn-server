/*
 * API v3's OpenAPI document, served at /api/v3/openapi.json (no credential needed). Each route of v3.ts is here and
 * each path here is a route: test/web/api-v3-contract.test.mjs checks both ways.
 */
const error = { $ref: '#/components/schemas/Error' };
const answer = (description: string, schema?: object) => ({ description, ...(schema ? { content: { 'application/json': { schema } } } : {}) });
const errors = (...codes: number[]) => Object.fromEntries(codes.map(code => [String(code), answer({
    400: 'The input is not right', 401: 'No credential, or an unknown, expired or revoked token', 403: 'Not this user\'s to do',
    404: 'No such thing, or not this user\'s to see', 409: 'It is not waiting, or it is someone else\'s', 422: 'The engine refused it',
    502: 'A connector the call needs failed',
}[code] ?? 'An error', error)]));
const body = (schema: object, required = false) => ({ required, content: { 'application/json': { schema } } });
/** Performance's query: how many days back, a model, test runs too. */
const PERFORMANCE_QUERY = [
    { name: 'days', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 3650, default: 30 }, description: 'The cases that ended in the last so many days, and those running' },
    { name: 'model', in: 'query', schema: { type: 'string' }, description: 'One model; none: all' },
    { name: 'tests', in: 'query', schema: { type: 'boolean', default: false }, description: 'Test runs too' },
];
const PERFORMANCE_RANGE = { from: { type: 'string' }, to: { type: 'string' }, model: { type: 'string', nullable: true }, cases: { type: 'integer' }, capped: { type: 'boolean', description: 'More cases than the 5,000 counted, the newest' } };
const SPREAD = { type: 'object', properties: { n: { type: 'integer' }, median: { type: 'integer', nullable: true }, p90: { type: 'integer', nullable: true } } };
const id = (name: string, description: string) => ({ name, in: 'path', required: true, schema: { type: 'string' }, description });
const page = [
    { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
    { name: 'cursor', in: 'query', schema: { type: 'string' }, description: 'A page\'s `next`' },
];
/** The pages' filter by label (docs/design/labels.md): on the data paths the models' case labels name. */
const byLabel = [
    { name: 'field', in: 'query', schema: { type: 'string' }, description: 'A value the models\' case labels show: by its name (`Client: ${data.clientId}` is Client; `${data.caseId}` alone is caseId); or a field of the cases\' data (`data.amount`; with security policies, only one a label reads, else 400 FILTER_REFUSED); none: any of the labels\' values' },
    { name: 'op', in: 'query', schema: { enum: ['contains', 'is', 'gt', 'lt'], default: 'contains' }, description: 'contains: any case; is: exactly (a number also matches as a number); gt, lt: more, less than (a number as a number, else as text)' },
    { name: 'value', in: 'query', schema: { type: 'string' } },
    { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Contained in any named value' },
];
/** The person's columns and the sort (docs/docs/list-columns.md): `sorts`, the list's own sort keys. */
const byView = (sorts: string[], fallback: string) => [
    { name: 'columns', in: 'query', schema: { type: 'string' }, description: 'Comma-separated, at most 12: a value the labels name (`Client`) or a data path (`data.amount`). Each item answers `columns`, its values as text, from what this user may read of its case' },
    { name: 'sort', in: 'query', schema: { type: 'string' }, description: `${sorts.join(', ')}, or one of the columns (default ${fallback}); 400 BAD_SORT for another. With security policies, a data column no label reads is 400 SORT_REFUSED. A sorted list's cursor is its position` },
    { name: 'order', in: 'query', schema: { enum: ['asc', 'desc'] } },
];
const list = (item: object) => ({ type: 'object', required: ['items'], properties: { items: { type: 'array', items: item }, next: { type: 'string', description: 'Absent on the last page' } } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const data = { type: 'object', additionalProperties: true };
const model = { name: 'name', in: 'path', required: true, schema: { type: 'string' }, description: 'The model' };
const policy = { name: 'name', in: 'path', required: true, schema: { type: 'string' }, description: 'The policy' };
const POLICY_KINDS_ALL = ['rules', 'assignment', 'security', 'notification'];
const POLICY_KIND = { name: 'kind', in: 'query', schema: { enum: POLICY_KINDS_ALL, default: 'rules' }, description: 'rules: policies/<Name>.rules (since 3.8); assignment, security, notification: <kind>/<Name>.dmn.xml' };

export function openApiV3(origin: string) {
    return {
        openapi: '3.1.0',
        info: {
            title: 'BPMN Server API v3',
            version: '3',
            description: 'Every call acts as one user: a user\'s token (`Authorization: Bearer`), or the service key (`x-api-key`) for the service account. See docs/design/api-v3.md.',
        },
        servers: [{ url: `${origin}/api/v3` }],
        security: [{ token: [] }, { serviceKey: [] }],
        paths: {
            '/application': { get: { operationId: 'application', summary: 'The application\'s contract (app-contract.json): the functions (appServices) an expression may call, with their types; its roles, APIs and pages; and its problems', responses: { 200: answer('The contract', { type: 'object', properties: { name: { type: 'string' }, expressions: { type: 'array', items: { type: 'object' } }, types: { type: 'object' }, roles: { type: 'array', items: { type: 'object' } }, apis: { type: 'array', items: { type: 'object' } }, pages: { type: 'array', items: { type: 'object' } }, problems: { type: 'array', items: { type: 'string' } } } }), ...errors(401, 404) } } },
            '/me': { get: { operationId: 'me', summary: 'Who this call acts as, and what they may do', responses: { 200: answer('The user', ref('Me')), ...errors(401) } } },
            '/processes/startable': { get: { operationId: 'startableProcesses', summary: 'The start events this user may use, with their forms', responses: { 200: answer('A list', list(ref('Startable'))), ...errors(401) } } },
            '/processes/{name}/guide': { get: { operationId: 'processGuide', summary: 'A process explained, for whoever may start it or works in it: its steps (who does each, what its form asks, where it goes next), its policies, and its scenarios in plain words, each with its test case', parameters: [id('name', 'The model')], responses: { 200: answer('The guide', { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' }, steps: { type: 'array', items: { type: 'object' } }, policies: { type: 'object' }, examples: { type: 'object' } } }), ...errors(401, 404) } } },
            '/processes/{name}/start': { post: {
                operationId: 'startProcess', summary: 'Start a process as this user', parameters: [id('name', 'The model')],
                requestBody: body({ type: 'object', properties: { data, startNodeId: { type: 'string' } } }),
                responses: { 201: answer('The instance, and this user\'s first task in it', { type: 'object', properties: { instance: ref('Instance'), task: { oneOf: [ref('Task'), { type: 'null' }] }, confirmation: { type: 'string', description: 'The Confirmation of the start event (## Confirmation in its documentation), Markdown, filled in from the data of the case as this user may read it; absent when the model has none' } } }), ...errors(400, 401, 404) },
            } },
            '/processes/{name}/choices/{field}': { post: { operationId: 'startFormChoices', summary: 'A field of a start form with a list or a lookup (<owf:list>, <owf:lookup>): its choices, from the source the model names', parameters: [id('name', 'The model'), id('field', 'The form field')], requestBody: body({ type: 'object', properties: { text: { type: 'string', description: 'What the person typed: a lookup is searched by it; a list ignores it' }, data: { ...data, description: 'The form values as they are: a filter reads them, then the case data' }, startNodeId: { type: 'string', description: 'The start event; its first when not given' } } }), responses: { 200: answer('The choices: each key (saved as the value of the field; its label as <id>Display) and what is shown', list(ref('Choice'))), ...errors(400, 401, 404, 502) } } },
            '/workload': { get: { operationId: 'getWorkload', summary: "A person's or a team's open work: open tasks claimed and offered, by due band (overdue, this week, later, no date), the oldest waiting, started and completed a week at a time (8 weeks); a team's by member. No effort. Who may ask: the application (its user manager's, else its delegate's mayViewWorkload), else themselves, a group they are in, administrators", parameters: [{ name: 'user', in: 'query', schema: { type: 'string' }, description: 'A person (or group=)' }, { name: 'group', in: 'query', schema: { type: 'string' }, description: 'A team or group: team:web (or user=)' }], responses: { 200: answer('The workload', { type: 'object' }), ...errors(400, 401, 403) } } },
            '/tasks': { get: { operationId: 'listTasks', summary: 'The waiting tasks this user has a part in, oldest first; with status=completed, the ones they completed, newest first', parameters: [...page, { name: 'status', in: 'query', schema: { enum: ['waiting', 'completed'] }, description: 'completed: the latest this user completed (limit, default 10)' }, { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Only this model\'s tasks; its named values for field and search' }, ...byLabel, ...byView(['started', 'due', 'model', 'name', 'priority'], 'started, oldest first')], responses: { 200: answer('A page', list(ref('Task'))), ...errors(400, 401) } } },
            '/tasks/{id}': { get: { operationId: 'getTask', summary: 'One task, with its instance\'s data and its form', parameters: [id('id', 'The task')], responses: { 200: answer('The task', ref('TaskWithForm')), ...errors(401, 404) } } },
            '/tasks/{id}/choices/{field}': { post: { operationId: 'taskFormChoices', summary: 'A field of a task form with a list or a lookup (<owf:list>, <owf:lookup>): its choices, from the source the model names', parameters: [id('id', 'The task'), id('field', 'The form field')], requestBody: body({ type: 'object', properties: { text: { type: 'string', description: 'What the person typed: a lookup is searched by it; a list ignores it' }, data: { ...data, description: 'The form values as they are: a filter reads them, then the case data' } } }), responses: { 200: answer('The choices: each key (saved as the value of the field; its label as <id>Display) and what is shown', list(ref('Choice'))), ...errors(400, 401, 404, 502) } } },
            '/tasks/{id}/claim': { post: { operationId: 'claimTask', summary: 'The task becomes this user\'s', parameters: [id('id', 'The task')], responses: { 200: answer('The task', { type: 'object', properties: { task: ref('Task') } }), ...errors(401, 404, 409) } } },
            '/tasks/{id}/assign': { post: { operationId: 'assignTask', summary: 'Who has the task, or is offered it: a person (assignee); groups or people offered it with no one holding it (assignee null, candidateGroups, candidateUsers). The security policy of its case decides',
                parameters: [id('id', 'The task')],
                requestBody: body({ type: 'object', properties: { assignee: { type: ['string', 'null'], description: 'The user who has it; null: no one does' },
                    candidateGroups: { type: 'array', items: { type: 'string' }, description: 'The groups it is offered to' }, candidateUsers: { type: 'array', items: { type: 'string' }, description: 'The people it is offered to' } } }),
                responses: { 200: answer('The task as it is now', { type: 'object', properties: { task: ref('Task') } }), ...errors(400, 401, 403, 404, 409) } } },
            '/tasks/{id}/release': { post: { operationId: 'releaseTask', summary: 'No one has the task: back to those it is offered to', parameters: [id('id', 'The task')],
                responses: { 200: answer('The task as it is now', { type: 'object', properties: { task: ref('Task') } }), ...errors(401, 403, 404, 409) } } },
            '/tasks/{id}/complete': { post: {
                operationId: 'completeTask', summary: 'Complete the task, recording this user', parameters: [id('id', 'The task')],
                requestBody: body({ type: 'object', properties: { data } }),
                responses: { 200: answer('The task and its instance', { type: 'object', properties: { task: ref('Task'), instance: ref('Instance'), confirmation: { type: 'string', description: 'The Confirmation of the task (## Confirmation in its documentation), Markdown, filled in from the data after it was completed as this user may read it; absent when the model has none, and when completing failed' } } }), ...errors(400, 401, 403, 404, 409) },
            } },
            '/instances': { get: {
                operationId: 'listInstances', summary: 'The instances this user may see, newest first',
                parameters: [{ name: 'status', in: 'query', schema: { type: 'string' } }, { name: 'name', in: 'query', schema: { type: 'string' }, description: 'Only this model\'s instances; its named values for field and search' }, ...page, ...byLabel, ...byView(['started', 'ended', 'model', 'status'], 'started, newest first')],
                responses: { 200: answer('A page', list(ref('Instance'))), ...errors(400, 401) },
            } },
            '/instances/stuck-joins': { get: {
                operationId: 'listStuckJoins', summary: 'The running instances held at a join nothing can reach any more (administrators)',
                description: 'Every item still open in each is a join waiting, so no step, timer or event is left to bring a token: a parallel join that one branch bypassed waits for ever (BPMN 2.0.2, 13.4.1). An instance with anything else open is not listed. The service key and administrators; not paged.',
                parameters: [{ name: 'name', in: 'query', schema: { type: 'string' }, description: 'Only this model\'s instances' }],
                responses: { 200: answer('The instances and their joins', { type: 'object', required: ['items'], properties: { items: { type: 'array', items: { type: 'object', required: ['instanceId', 'name', 'joins'], properties: {
                    instanceId: { type: 'string' }, name: { type: 'string', description: 'The model' },
                    joins: { type: 'array', items: { type: 'object', required: ['elementId'], properties: { elementId: { type: 'string' }, name: { type: 'string' }, since: { type: 'string', format: 'date-time', description: 'When it started waiting' } } } },
                } } } } }), ...errors(400, 401, 403) },
            } },
            '/instances/{id}': {
                get: { operationId: 'getInstance', summary: 'One instance: its data and items', parameters: [id('id', 'The instance')], responses: { 200: answer('The instance', ref('InstanceWithItems')), ...errors(401, 404) } },
                delete: { operationId: 'deleteInstance', summary: 'Delete it (administrators)', parameters: [id('id', 'The instance')], responses: { 200: answer('Deleted', { type: 'object', properties: { deleted: { type: 'string' } } }), ...errors(401, 403, 404) } },
            },
            '/instances/{id}/access': { get: { operationId: 'getInstanceAccess', summary: 'Who was given its tasks, and who may do what with it (administrators)', description: 'Each user task: who it was offered to, its assignee, what decided it (a policy\'s rule, or who reassigned it), its assignment as the log tells it, who completed it. While security policies are on, the case\'s policy asked for each person and role: who may see it and its data, restart it, fire its start events, and claim, complete and assign each waiting task.', parameters: [id('id', 'The instance')], responses: { 200: answer('Its assignment and access', { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, on: { type: 'boolean', description: 'Whether security policies decide' }, cases: { type: 'array', items: { type: 'object' } }, tasks: { type: 'array', items: { type: 'object' } } } }), ...errors(401, 403, 404) } } },
            '/instances/{id}/notifications': { get: { operationId: 'getInstanceNotifications', summary: 'What its notification policies notified: whom, with what message, delivered or kept', parameters: [id('id', 'The instance')], responses: { 200: answer('Its notifications, oldest first', { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, status: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, event: { type: 'string' }, elementId: { type: 'string' }, policy: { type: 'string' }, rule: { type: 'integer' }, to: { type: 'array', items: { type: 'string' } }, template: { type: 'string' }, subject: { type: 'string' }, message: { type: 'string' }, channel: { type: 'string' }, status: { type: 'string', enum: ['recorded', 'sent', 'failed'] }, error: { type: 'string' }, test: { type: 'boolean' }, createdAt: { type: 'string' } } } } } }), ...errors(401, 404) } } },
            '/instances/{id}/rationale': { get: { operationId: 'getInstanceRationale', summary: 'Why it went the way it did, step by step', parameters: [id('id', 'The instance')], responses: { 200: answer('Its steps', { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, status: { type: 'string' }, data, steps: { type: 'array', items: { type: 'object' } } } }), ...errors(401, 404) } } },
            '/instances/{id}/diagram': { get: { operationId: 'getInstanceDiagram', summary: 'The model\'s picture of this case, to mark what ran on it', description: 'The SVG of the model, with each element carrying its `data-element-id` (the `elementId` of the case\'s items and of the Rationale\'s events), so an application can colour what ran and play the Rationale on it. The model\'s own colours, never a run\'s; no script or event handler in it. For whoever sees the case fully.', parameters: [id('id', 'The instance')], responses: { 200: answer('Its picture', { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, svg: { type: 'string', description: 'The SVG document, as text' } } }), ...errors(401, 404) } } },
            '/instances/{id}/events/{elementId}': { post: {
                operationId: 'startEvent', summary: 'A start event of the running instance', parameters: [id('id', 'The instance'), id('elementId', 'The start event')],
                requestBody: body({ type: 'object', properties: { data } }), responses: { 200: answer('The instance', { type: 'object', properties: { instance: ref('Instance') } }), ...errors(401, 404, 422) },
            } },
            '/instances/{id}/restart': { post: {
                operationId: 'restartInstance', summary: 'Run an item again, and the instance on from it', parameters: [id('id', 'The instance')],
                requestBody: body({ type: 'object', required: ['itemId'], properties: { itemId: { type: 'string' }, data } }, true), responses: { 200: answer('The instance', { type: 'object', properties: { instance: ref('Instance') } }), ...errors(400, 401, 404, 422) },
            } },
            '/instances/{id}/data': { post: {
                operationId: 'updateInstanceData', summary: 'Change the case\'s data without completing a task (the service key, administrators)',
                description: 'The fields given are merged into the case\'s data, and its conditional events are checked: one whose condition becomes true fires, as after any step. Refused with 403 ADMIN_REQUIRED for anyone else.',
                parameters: [id('id', 'The instance')],
                requestBody: body({ type: 'object', required: ['data'], properties: { data } }, true), responses: { 200: answer('The instance', { type: 'object', properties: { instance: ref('Instance') } }), ...errors(400, 401, 403, 404, 422) },
            } },
            '/performance/processes': { get: { operationId: 'getProcessPerformance', summary: 'How long each model\'s cases take: started, finished, stopped, running, the duration (median, 90th percentile, milliseconds), finished per period. For the service key, administrators, designers, the groups PERFORMANCE_GROUPS names',
                parameters: PERFORMANCE_QUERY, responses: { 200: answer('By model', { type: 'object', properties: { ...PERFORMANCE_RANGE, periods: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } } } },
                    items: { type: 'array', items: { type: 'object', properties: { model: { type: 'string' }, started: { type: 'integer' }, finished: { type: 'integer' }, stopped: { type: 'integer' }, running: { type: 'integer' }, duration: SPREAD, trend: { type: 'array', items: { type: 'integer' } } } } } } }), ...errors(401, 403) } } },
            '/performance/steps': { get: { operationId: 'getStepPerformance', summary: 'How long each step takes: done; a user task\'s waiting and working; total; open now and the oldest; on time; escalated (milliseconds)',
                parameters: [...PERFORMANCE_QUERY, { name: 'type', in: 'query', schema: { type: 'string' }, description: 'A step type: bpmn:UserTask, bpmn:ServiceTask …; none: every step' }],
                responses: { 200: answer('By step', { type: 'object', properties: { ...PERFORMANCE_RANGE, items: { type: 'array', items: { type: 'object', properties: { model: { type: 'string' }, elementId: { type: 'string' }, name: { type: 'string' }, type: { type: 'string' }, done: { type: 'integer' },
                    waiting: { ...SPREAD, nullable: true }, working: { ...SPREAD, nullable: true }, total: SPREAD, open: { type: 'integer' }, oldest: { type: 'integer', nullable: true }, onTime: { type: 'object', properties: { due: { type: 'integer' }, met: { type: 'integer' } } }, escalated: { type: 'integer' } } } } } }), ...errors(401, 403) } } },
            '/performance/people': { get: { operationId: 'getPeoplePerformance', summary: 'Each person\'s (tasks theirs at the end, their working time, theirs open) and each group\'s (tasks offered to it, how long they waited, offered now). Only with PERFORMANCE_BY_PERSON on',
                parameters: PERFORMANCE_QUERY, responses: { 200: answer('By person and group', { type: 'object', properties: { ...PERFORMANCE_RANGE, items: { type: 'array', items: { type: 'object', properties: { who: { type: 'string' }, kind: { enum: ['person', 'group'] }, done: { type: 'integer' }, time: SPREAD, open: { type: 'integer' } } } } } }), ...errors(401, 403, 404) } } },
            '/models': { get: { operationId: 'listModels', summary: 'The models, with where a person opens each', responses: { 200: answer('A list', list({ type: 'object', properties: { name: { type: 'string' }, url: { type: 'string' } } })), ...errors(401) } } },
            '/models/{name}': {
                get: { operationId: 'getModel', summary: 'A model: its BPMN XML, its .feature, where a person opens it', parameters: [model], responses: { 200: answer('The model', { type: 'object', properties: { name: { type: 'string' }, source: { type: 'string' }, feature: { type: ['string', 'null'] }, url: { type: 'string' } } }), ...errors(400, 401, 404) } },
                put: {
                    operationId: 'saveModel', summary: 'Create or change a model: checked first (with errors, refused unless force=true); laid out when it has no diagram (design)', parameters: [model, { name: 'force', in: 'query', schema: { type: 'boolean' } }],
                    requestBody: body({ type: 'object', required: ['source'], properties: { source: { type: 'string', description: 'The BPMN XML' } } }, true),
                    responses: { 200: answer('Changed', ref('ModelSaved')), 201: answer('Created', ref('ModelSaved')), ...errors(400, 401, 403, 404, 422) },
                },
                delete: { operationId: 'deleteModel', summary: 'Delete a model (design)', parameters: [model], responses: { 200: answer('Deleted', { type: 'object', properties: { deleted: { type: 'string' } } }), ...errors(401, 403, 404) } },
            },
            '/models/{name}/rename': { post: {
                operationId: 'renameModel', summary: 'Rename a model (design)', parameters: [model], requestBody: body({ type: 'object', required: ['newName'], properties: { newName: { type: 'string' } } }, true),
                responses: { 200: answer('Renamed', { type: 'object', properties: { name: { type: 'string' }, renamedFrom: { type: 'string' } } }), ...errors(400, 401, 403, 404, 409) },
            } },
            '/models/{name}/verify': { post: {
                operationId: 'verifyModel', summary: "Check a model without saving it, the source given, else the saved model: as the editor's Problems, bpmn-server's checks and the editor's modeling rules (bpmnlint/<rule>)", parameters: [model],
                requestBody: body({ type: 'object', properties: { source: { type: 'string' } } }), responses: { 200: answer('Its check', ref('Check')), ...errors(400, 401, 404) },
            } },
            '/models/{name}/elements/{elementId}': { get: {
                operationId: 'getModelElement', summary: 'One element: its type, name, documentation, lane, assignment and form', parameters: [model, id('elementId', 'The element')],
                responses: { 200: answer('The element', { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string' }, name: { type: ['string', 'null'] }, documentation: { type: 'string', description: 'What it is: the documentation before its Instructions and Confirmation' }, instructions: { type: 'string', description: 'Its Instructions as the model wrote them (a start event, a user task), placeholders unfilled' }, confirmation: { type: 'string', description: 'Its Confirmation as the model wrote it (a start event, a user task), placeholders unfilled' }, lane: { type: 'string' }, assignment: { type: 'object' }, form: ref('Form') } }), ...errors(400, 401, 404) },
            } },
            '/models/{name}/feature': {
                get: { operationId: 'getModelTests', summary: 'The tests of the model: its .feature', parameters: [model], responses: { 200: answer('The text', { type: 'object', properties: { name: { type: 'string' }, text: { type: ['string', 'null'] } } }), ...errors(400, 401) } },
                put: {
                    operationId: 'saveModelTests', summary: 'Write the tests of the model: a .feature that reads as tests; with base, only over the text it came from (design)', parameters: [model],
                    requestBody: body({ type: 'object', required: ['text'], properties: { text: { type: 'string' }, base: { type: 'string' } } }, true),
                    responses: { 200: answer('Saved', { type: 'object', properties: { name: { type: 'string' }, saved: { type: 'boolean' } } }), ...errors(400, 401, 403, 409) },
                },
            },
            '/models/{name}/test': { post: {
                operationId: 'runModelTests', summary: 'Run the tests of the model (its .feature, or the one given), in the engine; with model, on that XML instead of the saved model, nothing saved (design)', parameters: [model, { name: 'raw', in: 'query', schema: { type: 'boolean' } }],
                requestBody: body({ type: 'object', properties: {
                    source: { type: 'string', description: 'A .feature, not saved' },
                    model: { type: 'string', description: "The model's BPMN XML, tested in place of the saved one: for this run alone, not saved" },
                    models: { type: 'object', additionalProperties: { type: 'string' }, description: 'Other models it calls, by name: { name: BPMN XML }, for this run alone' },
                } }),
                responses: { 200: answer('Each scenario', ref('TestRun')), ...errors(400, 401, 403, 404, 422) },
            } },
            '/policies': { get: {
                operationId: 'listPolicies', summary: 'The policies: the .rules ones (since 3.8) and the decision tables (assignment, security, notification), each with the models using it; ?kind= one kind',
                parameters: [POLICY_KIND], responses: { 200: answer('A list', list({ type: 'object', properties: { name: { type: 'string' }, kind: { enum: POLICY_KINDS_ALL }, models: { type: 'array', items: { type: 'string' } } } })), ...errors(400, 401, 404) },
            } },
            '/policies/{name}': {
                get: { operationId: 'getPolicy', summary: 'A policy: its text (.rules) or xml (a decision table), its tests (feature, or tests), the models using it, its problems', parameters: [policy, POLICY_KIND],
                    responses: { 200: answer('The policy', ref('Policy')), ...errors(400, 401, 404) } },
                put: {
                    operationId: 'savePolicy', summary: 'Create or change a policy and, when given, its tests: { text, feature? } for .rules, { xml, tests? } for a decision table; with base (the source as read), only over that (design)', parameters: [policy, POLICY_KIND],
                    requestBody: body({ type: 'object', properties: { text: { type: 'string' }, feature: { type: 'string' }, xml: { type: 'string' }, tests: { type: 'array', items: { type: 'object' } }, base: { type: 'string' } } }, true),
                    responses: { 200: answer('Changed', ref('PolicySaved')), 201: answer('Created', ref('PolicySaved')), ...errors(400, 401, 403, 404, 409) },
                },
                delete: { operationId: 'deletePolicy', summary: 'Delete a policy and its tests; one a model uses is refused (409, POLICY_IN_USE) unless force=true (design)', parameters: [policy, POLICY_KIND, { name: 'force', in: 'query', schema: { type: 'boolean' } }],
                    responses: { 200: answer('Deleted', { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, deleted: { type: 'boolean' }, usedBy: { type: 'array', items: { type: 'string' } } } }), ...errors(400, 401, 403, 404, 409) } },
            },
            '/policies/{name}/check': { post: {
                operationId: 'checkPolicy', summary: 'Check a policy without saving it: the text or xml given, else the saved one', parameters: [policy, POLICY_KIND],
                requestBody: body({ type: 'object', properties: { text: { type: 'string' }, xml: { type: 'string' } } }),
                responses: { 200: answer('Its check', { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, valid: { type: 'boolean' }, problems: { type: 'array', items: ref('PolicyProblem') }, rules: { type: 'array', items: { type: 'string' } } } }), ...errors(400, 401, 404) },
            } },
            '/policies/{name}/test': { post: {
                operationId: 'testPolicy', summary: "Run a policy's tests, saved or given: a .rules' scenarios ({ text?, feature?, scenario? }), a decision table's tests ({ tests? }) (design)", parameters: [policy, POLICY_KIND],
                requestBody: body({ type: 'object', properties: { text: { type: 'string' }, feature: { type: 'string' }, scenario: { type: 'string' }, tests: { type: 'array', items: { type: 'object' } } } }),
                responses: { 200: answer('Each scenario or test', { type: 'object' }), ...errors(400, 401, 403, 404) },
            } },
            '/settings': { get: { operationId: 'listSettings', summary: 'Every setting by group: its value (secrets as ***), where it comes from (an administrator; an AI link at the administer level)', responses: { 200: answer('The settings', { type: 'object', properties: { groups: { type: 'object', additionalProperties: { type: 'array', items: { type: 'object' } } } } }), ...errors(401, 403) } } },
            '/settings/schema': { get: { operationId: 'getSettingsSchema', summary: 'The settings’ schema: each setting’s type, default, description, group, and whether it is a secret', responses: { 200: answer('The JSON Schema', { type: 'object' }), ...errors(401, 403) } } },
            '/settings/checks/{name}': { post: {
                operationId: 'checkSettings', summary: 'Run a check: database, engine, url (SITE_URL) or email', parameters: [id('name', 'The check')],
                responses: { 200: answer('Its result', { type: 'object', properties: { check: { type: 'string' }, ok: { type: 'boolean' }, message: { type: 'string' } } }), ...errors(401, 403, 404) },
            } },
            '/users': {
                get: { operationId: 'listUsers', summary: 'The users (an administrator; never an AI link)', responses: { 200: answer('A list', list(ref('User'))), ...errors(401, 403) } },
                post: {
                    operationId: 'addUser', summary: 'Add a user (an administrator)', requestBody: body({ type: 'object', required: ['userName', 'password'], properties: { userName: { type: 'string' }, email: { type: 'string' }, password: { type: 'string', minLength: 8 }, groups: { type: 'array', items: { type: 'string' } } } }, true),
                    responses: { 201: answer('The user', ref('User')), ...errors(400, 401, 403, 409) },
                },
            },
            '/users/{userName}': { delete: { operationId: 'deleteUser', summary: 'Delete a user, and end their tokens (an administrator; not themselves)', parameters: [id('userName', 'The user')], responses: { 200: answer('Deleted', { type: 'object', properties: { deleted: { type: 'string' } } }), ...errors(401, 403, 404, 409) } } },
            '/users/{userName}/groups': { put: {
                operationId: 'setUserGroups', summary: 'Set a user’s groups, and end their tokens (an administrator)', parameters: [id('userName', 'The user')],
                requestBody: body({ type: 'object', required: ['groups'], properties: { groups: { type: 'array', items: { type: 'string' } } } }, true), responses: { 200: answer('The user', ref('User')), ...errors(400, 401, 403, 404) },
            } },
            '/users/{userName}/password': { post: {
                operationId: 'setUserPassword', summary: 'Set a user’s password (an administrator)', parameters: [id('userName', 'The user')],
                requestBody: body({ type: 'object', required: ['password'], properties: { password: { type: 'string', minLength: 8 } } }, true), responses: { 200: answer('Set', { type: 'object', properties: { userName: { type: 'string' }, passwordSet: { type: 'boolean' } } }), ...errors(400, 401, 403, 404) },
            } },
            '/messages/{id}': { post: {
                operationId: 'throwMessage', summary: 'A message, to what waits for it or starts on it (the system)', parameters: [id('id', 'The message')],
                requestBody: body({ type: 'object', properties: { data, matchingKey: data } }), responses: { 200: answer('The instance it reached, or null', { type: 'object', properties: { instance: { oneOf: [ref('Instance'), { type: 'null' }] } } }), ...errors(401, 403, 422) },
            } },
            '/signals/{id}': { post: {
                operationId: 'throwSignal', summary: 'A signal, to everything that waits for it (the system)', parameters: [id('id', 'The signal')],
                requestBody: body({ type: 'object', properties: { data, matchingKey: data } }), responses: { 200: answer('Signalled', { type: 'object', properties: { signalled: { type: 'string' } } }), ...errors(401, 403) },
            } },
            '/conditions/evaluate': { post: {
                operationId: 'evaluateConditions', summary: 'Start each process whose own conditional start event holds for the data given (the service key, administrators)',
                description: 'Each model\'s process-level conditional start event is evaluated on the data; each that holds starts its model once, with that data. A condition that cannot be evaluated starts nothing. models narrows to those models. Refused with 403 ADMIN_REQUIRED for anyone else.',
                requestBody: body({ type: 'object', properties: { data, models: { type: 'array', items: { type: 'string' }, description: 'Only these models' } } }), responses: { 200: answer('The cases started, none when no condition holds', { type: 'object', properties: { instances: { type: 'array', items: ref('Instance') } } }), ...errors(400, 401, 403, 422) },
            } },
            '/rules/{name}': { post: {
                operationId: 'evaluateRule', summary: 'Evaluate a decision table of the models folder with the data given, as a business rule task does; nothing changes', parameters: [id('name', 'A file <name>.dmn.xml, or a decision\'s id')],
                requestBody: body({ type: 'object', properties: { data: { ...data, description: 'The decision\'s inputs, by name' } } }),
                responses: { 200: answer('What it decided', ref('RuleResult')), ...errors(400, 401, 404, 422) },
            } },
            '/handoffs': {
                post: {
                    operationId: 'issueHandoff', summary: 'A one-visit link that opens one page of this server for one of the application\'s users (the service key)', security: [{ serviceKey: [] }],
                    description: 'The person opens the link in their browser and is taken to the page, with no second sign-in. The link is spent by its first visit, lasts a minute unless asked for longer (at most 5), and opens that page and nothing else: a task\'s form, a process\'s start form, or a case (read-only, with its diagram and Simulate, no logs, tokens or actions, its data as the case\'s security policy lets that person read it), without this server\'s menu. When a form is done the person is sent to returnTo. A case is meant for a frame of the application: the origin of returnTo is the one allowed to frame it.',
                    requestBody: body({ type: 'object', required: ['userName', 'page'], properties: { userName: { type: 'string' }, groups: { type: 'array', items: { type: 'string' }, description: 'The groups the application gives the user: not SYSTEM, ADMIN or DESIGNER' }, page: { type: 'object', required: ['type'], description: "A task's form ({ type: 'task', id }), a process's start form ({ type: 'start', process, startNodeId }) or a case ({ type: 'instance', id })", properties: { type: { enum: ['task', 'start', 'instance'] }, id: { type: 'string', description: "The task's id (type task), or the case's (type instance)" }, process: { type: 'string', description: 'The process (type start)' }, startNodeId: { type: 'string', description: 'Its start event: the first the person may use when none (type start)' } } }, returnTo: { type: 'string', description: 'Where the person goes when done: an http or https address of the application, or a path' }, stylesheet: { type: 'string', description: "The application's own stylesheet for the page: an http or https address on the same site as returnTo (which then is an address). The page loads it after its own, so it has the application's look" }, minutes: { type: 'number', description: 'default 1, at most 5' } } }),
                    responses: { 201: answer('The handoff: give the url to the person\'s browser', { type: 'object', properties: { handoff: { type: 'string' }, url: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' }, userName: { type: 'string' }, page: { type: 'object', properties: { type: { type: 'string' }, id: { type: 'string' }, process: { type: 'string' }, startNodeId: { type: 'string' } } } } }), ...errors(400, 401, 403) },
                },
            },
            '/endpoints': {
                post: {
                    operationId: 'issueEndpoint', summary: 'An interaction endpoint: a secret address that does one operation, with no sign-in (the service key; the endpoints add-on)', security: [{ serviceKey: [] }],
                    description: 'The address opens the task\'s or the start\'s form (a GET changes nothing); submitting it does the operation, as the person named (a start, a completion) or as the system (a message, a signal, an event). The engine says whether the operation is still valid: a second submission of a completed task is refused. A link to a person ends (14 days unless `expiresIn` says otherwise); one to a system lasts until revoked. The token is in the `url`, given once.',
                    requestBody: body({ type: 'object', required: ['operation'], properties: {
                        operation: { type: 'object', description: '`{ type: \'start\', process, startNodeId? }`, `{ type: \'complete\', task }` (the item id), `{ type: \'message\', messageId, matchingKey? }`, `{ type: \'signal\', signalId, matchingKey? }` or `{ type: \'event\', instance, element }`' },
                        actsAs: { type: 'object', description: 'For a start and a completion: `{ userName, groups }`, the person it is done as (never ADMIN, SYSTEM or DESIGNER)', properties: { userName: { type: 'string' }, groups: { type: 'array', items: { type: 'string' } } } },
                        expiresIn: { type: 'number', description: 'Minutes until it ends' },
                        presentation: { type: 'string', enum: ['form', 'none'], description: 'Draw the form on opening it (the default for a start and a completion)' },
                        deferred: { type: 'boolean', description: 'Keep what comes in first (the messaging add-on\'s inbox) and answer that it was taken' },
                    } }, true),
                    responses: { 201: answer('The endpoint: give the url to its user, or to the sender', { type: 'object', properties: { id: { type: 'string' }, url: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' } } }), ...errors(400, 401, 403, 404) },
                },
                get: {
                    operationId: 'listEndpoints', summary: 'The endpoints that exist, with no token (the service key; the endpoints add-on)', security: [{ serviceKey: [] }],
                    parameters: ['task', 'instance', 'process', 'messageId'].map(name => ({ name, in: 'query', schema: { type: 'string' } })),
                    responses: { 200: answer('The endpoints, newest first', { type: 'object', properties: { items: { type: 'array', items: { type: 'object' } } } }), ...errors(401, 403, 404) },
                },
            },
            '/endpoints/{id}': {
                delete: {
                    operationId: 'revokeEndpoint', summary: 'Revoke an endpoint: its address answers not found from then on (the service key)', security: [{ serviceKey: [] }],
                    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { 200: answer('Whether it was revoked', { type: 'object', properties: { revoked: { type: 'boolean' } } }), ...errors(401, 403, 404) },
                },
            },
            '/tokens': {
                post: {
                    operationId: 'issueToken', summary: 'A token for one of the application\'s users (the service key)', security: [{ serviceKey: [] }],
                    requestBody: body({ type: 'object', required: ['userName'], properties: { userName: { type: 'string' }, groups: { type: 'array', items: { type: 'string' }, description: 'The groups the application gives the user: not SYSTEM, ADMIN or DESIGNER' }, minutes: { type: 'number', default: 15, maximum: 1440 } } }, true),
                    responses: { 201: answer('The token: keep it secret', { type: 'object', properties: { token: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' }, userName: { type: 'string' }, groups: { type: 'array', items: { type: 'string' } } } }), ...errors(400, 401, 403) },
                },
                delete: {
                    operationId: 'revokeTokens', summary: 'Revoke every token of a user (the service key)', security: [{ serviceKey: [] }],
                    parameters: [{ name: 'userName', in: 'query', required: true, schema: { type: 'string' } }],
                    responses: { 200: answer('How many went', { type: 'object', properties: { revoked: { type: 'integer' } } }), ...errors(400, 401, 403) },
                },
            },
        },
        components: {
            securitySchemes: {
                token: { type: 'http', scheme: 'bearer', description: 'A user\'s token, from POST /tokens' },
                serviceKey: { type: 'apiKey', in: 'header', name: 'x-api-key', description: 'The service key (API_KEY): the service account' },
            },
            schemas: {
                Error: { type: 'object', required: ['error'], properties: { error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' }, correlationId: { type: 'string', description: 'The request, as its X-Correlation-Id header says: quote it when reporting the error' } } } } },
                Me: { type: 'object', properties: { userName: { type: 'string' }, groups: { type: 'array', items: { type: 'string' } }, credential: { enum: ['token', 'service', 'host'] }, may: { type: 'object', properties: { start: { type: 'boolean' }, design: { type: 'boolean' }, administer: { type: 'boolean' }, aiLink: { type: 'boolean', description: 'May get a link for their AI agent (/ai/key): the AI Agents add-on is on, and a level is theirs' } } }, environment: { type: 'object', description: 'The environment of the server: APP_ENV (null when not set), its label, READ_ONLY, what runs differently here (Timers off, Service tasks off, Scripts in a sandbox), and whether pages show it', properties: { name: { enum: ['development', 'test', 'production', null] }, label: { type: ['string', 'null'] }, readOnly: { type: 'boolean' }, restrictions: { type: 'array', items: { type: 'string' } }, shown: { type: 'boolean' } } } } },
                Form: { type: 'object', properties: { fields: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' }, type: { type: 'string' }, defaultValue: {}, values: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } } }, validation: { type: 'array', items: { type: 'object' } }, list: ref('Choices'), lookup: ref('Choices') } } }, formKey: { type: 'string' } } },
                Startable: { type: 'object', properties: { processName: { type: 'string' }, startNodeId: { type: 'string' }, name: { type: 'string' }, documentation: { type: 'string', description: 'What the process is (the documentation before the Instructions), Markdown' }, instructions: { type: 'string', description: 'The Instructions (## Instructions), Markdown; placeholders read the person only (no case yet)' }, form: ref('Form') } },
                Task: { type: 'object', properties: { id: { type: 'string' }, instanceId: { type: 'string' }, processName: { type: 'string' }, elementId: { type: 'string' }, name: { type: 'string' }, status: { type: 'string' }, assignee: { type: 'string' }, candidateUsers: {}, candidateGroups: {}, startedAt: { type: 'string' }, endedAt: { type: 'string' }, dueDate: { type: 'string' }, followUpDate: { type: 'string' }, priority: {}, completedBy: { type: 'string' },
                    assignedBy: { type: 'object', description: 'What decided who works on it, when something did: its assignment policy and rule, or who reassigned it', properties: { policy: { type: 'string' }, rule: { type: 'integer' }, userName: { type: 'string' } } },
                    label: { type: 'string', description: 'Its own label, else its name and its case\'s; filled in when answered' }, labelValues: { type: 'array', items: ref('LabelValue') },
                    caseLabel: { type: 'string', description: 'Its case\'s label' }, caseLabelValues: { type: 'array', items: ref('LabelValue') },
                    columns: { type: 'object', additionalProperties: { type: 'string' }, description: 'The columns asked (?columns=), by key: their values as text, from its case' } } },
                LabelValue: { type: 'object', description: 'A named value of a label', properties: { name: { type: 'string' }, path: { type: 'string', description: 'The data path it reads' }, value: {} } },
                Choice: { type: 'object', properties: { key: { type: 'string', description: 'Saved as the value of the field' }, display: { type: 'string', description: 'Shown, and saved as <id>Display' } } },
                Choices: { type: 'object', description: 'Its choices come from a source: list, a drop-down; lookup, a search. POST .../choices/{field} answers them', properties: { source: { type: 'string', description: 'service:<name> or connector:<connector>/<operationId>' }, key: { type: 'string' }, display: { type: 'string' }, filter: { type: 'string', description: 'A data path, ${data.<field>}' } } },
                TaskWithForm: { allOf: [ref('Task'), { type: 'object', properties: { documentation: { type: 'string', description: 'What the task is (its documentation before its Instructions), Markdown' }, instructions: { type: 'string', description: 'Its Instructions (## Instructions in its documentation), Markdown, filled in from the data this user may read; absent when the model has none' }, data, form: ref('Form') } }] },
                Instance: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, status: { type: 'string' }, startedAt: { type: 'string' }, endedAt: { type: ['string', 'null'] }, data,
                    label: { type: 'string', description: 'Its label (the model\'s owf:label, the application\'s, else <model> #<caseId>): on the lists, one instance, a start and a completion' }, labelValues: { type: 'array', items: ref('LabelValue') },
                    columns: { type: 'object', additionalProperties: { type: 'string' }, description: 'On a list, the columns asked (?columns=), by key: their values as text' } } },
                User: { type: 'object', properties: { userName: { type: 'string' }, email: { type: ['string', 'null'] }, groups: { type: 'array', items: { type: 'string' } } } },
                Issue: { type: 'object', properties: { code: { type: 'string' }, element: { type: ['string', 'null'] }, message: { type: 'string' } } },
                Check: { type: 'object', properties: { name: { type: 'string' }, valid: { type: 'boolean' }, errors: { type: 'array', items: ref('Issue') }, warnings: { type: 'array', items: ref('Issue') } } },
                ModelSaved: { allOf: [ref('Check'), { type: 'object', properties: { created: { type: 'boolean' }, laidOut: { type: 'boolean' }, url: { type: 'string' } } }] },
                PolicyProblem: { type: 'object', properties: { line: { type: ['integer', 'null'] }, severity: { enum: ['error', 'warning'] }, message: { type: 'string' } } },
                Policy: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, file: { type: 'string' }, text: { type: 'string', description: '.rules' }, feature: { type: ['string', 'null'], description: '.rules: its tests' }, xml: { type: 'string', description: 'a decision table' }, tests: { type: 'array', items: { type: 'object' }, description: 'a decision table: its tests' },
                    models: { type: 'array', items: { type: 'object', properties: { model: { type: 'string' }, where: { type: 'array', items: { type: 'string' } } } } }, problems: { type: 'array', items: ref('PolicyProblem') } } },
                PolicySaved: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, file: { type: 'string' }, created: { type: 'boolean' }, problems: { type: 'array', items: ref('PolicyProblem') } } },
                TestRun: { type: 'object', properties: { name: { type: 'string' }, passed: { type: 'integer' }, failed: { type: 'integer' }, skipped: { type: 'integer' }, scenarios: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, status: { enum: ['passed', 'failed', 'skipped'] }, failedStep: { type: 'string' }, error: { type: 'string' }, instances: { type: 'array', items: { type: 'string' } } } } } } },
                RuleResult: { type: 'object', properties: { decision: { type: 'string', description: 'The decision\'s id' }, file: { type: 'string' }, result: { description: 'Its output: an object, or a list of them for a table with several hits' } } },
                InstanceWithItems:{ allOf: [ref('Instance'), { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { label: { type: 'string', description: 'When its element has a label' }, labelValues: { type: 'array', items: ref('LabelValue') } } } } } }] },
            },
        },
    };
}
