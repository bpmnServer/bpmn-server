/**
 * The client of API v3 (`/api/v3`, since bpmn-web 3.7): every call acts as one user.
 *
 *   const service = new BPMNClient3({ url: 'https://bpmn.example.com', apiKey: process.env.API_KEY });
 *   const sam = service.as('sam', ['staff']);          // a token for sam, issued and renewed by the client
 *   const { instance, task } = await sam.processes.start('Leave Application', { days: 3 });
 *   await sam.tasks.complete(task.id, { reason: 'holiday' });
 *
 * Or with a token the application got itself: new BPMNClient3({ url, token }).
 * The operations, their inputs and answers are the API's document: GET /api/v3/openapi.json.
 */
export type TokenSource = string | (() => string | Promise<string>);
export interface BPMNClient3Options {
    /** The server, e.g. https://bpmn.example.com; /api/v3 is added unless given. */
    url: string;
    /** The service key (API_KEY): calls act as the service account; it also issues users' tokens (`as`). */
    apiKey?: string;
    /** A user's token, or a function that gives one: calls act as that user. */
    token?: TokenSource;
    /** Another fetch (tests, proxies). */
    fetch?: typeof fetch;
}
export interface Page<T = any> {
    items: T[];
    next?: string;
}
export interface PageOptions {
    limit?: number;
    cursor?: string;
}
/** A filter by label: a named value of the models' case labels that contains (or is) a value, or a search of them all. */
export interface LabelFilter {
    field?: string;
    op?: 'contains' | 'is';
    value?: string;
    search?: string;
}
/** A call the API refused: its status, and the error's code (`TASK_NOT_FOUND`, `TOKEN_INVALID`, ...). */
export declare class BPMNApiError extends Error {
    status: number;
    code: string;
    details: any;
    body: any;
    constructor(status: number, code: string, message: string, body?: any);
}
declare class BPMNClient3 {
    readonly base: string;
    private readonly apiKey?;
    private readonly token?;
    private readonly doFetch;
    /** The users' clients `as` made, by user and groups, each with its token. */
    private readonly users;
    private issued?;
    private issue?;
    readonly processes: Processes3;
    readonly tasks: Tasks3;
    readonly instances: Instances3;
    readonly models: Models3;
    readonly rules: Rules3;
    readonly policies: Policies3;
    readonly messages: Messages3;
    readonly signals: Signals3;
    readonly admin: Admin3;
    readonly tokens: Tokens3;
    readonly handoffs: Handoffs3;
    constructor(options: BPMNClient3Options);
    /**
     * A client acting as one of the application's users. Needs the service key: the client asks for the user's
     * token (POST /tokens) on its first call, keeps it, and asks again before it expires, or when the server no
     * longer knows it. The same user and groups give the same client.
     */
    as(userName: string, groups?: string[], options?: {
        minutes?: number;
    }): BPMNClient3;
    /** Revoke every token of a user (sign-out, a disabled user), and forget the clients `as` made for them. */
    signOut(userName: string): Promise<{
        revoked: number;
    }>;
    /** Who this client acts as: { userName, groups, credential, may: { start, design, administer } }. */
    me(): Promise<any>;
    /** The API's OpenAPI document. */
    openapi(): Promise<any>;
    /** Every item of a paged list, page after page. */
    each<T = any>(list: (page: PageOptions) => Promise<Page<T>>, options?: PageOptions): AsyncGenerator<T>;
    private credential;
    /** One call: method, path under /api/v3, query, JSON body. Answers the body; a refusal throws BPMNApiError. */
    call(method: string, path: string, options?: {
        query?: Record<string, any>;
        body?: any;
    }): Promise<any>;
    private send;
}
declare class Area3 {
    protected client: BPMNClient3;
    constructor(client: BPMNClient3);
}
/** The processes this user may start, and starting one. */
declare class Processes3 extends Area3 {
    /** The start events this user may use, with their forms: { items, next }. */
    startable(): Promise<Page>;
    /** Start a process as this user: { instance, task } (task: their first waiting task in it, or null). */
    start(name: string, data?: object, options?: {
        startNodeId?: string;
    }): Promise<{
        instance: any;
        task: any;
        confirmation?: string;
    }>;
}
/** This user's tasks. */
declare class Tasks3 extends Area3 {
    /** Waiting tasks this user has a part in (oldest first), or with status 'completed' the ones they completed. */
    /** Each with its `label` and its case's `caseLabel`; `model` and a LabelFilter narrow it. */
    list(options?: PageOptions & LabelFilter & {
        status?: 'waiting' | 'completed';
        model?: string;
    }): Promise<Page>;
    /** Every task of the list, page after page. */
    each(options?: LabelFilter & {
        status?: 'waiting' | 'completed';
        model?: string;
        limit?: number;
    }): AsyncGenerator<any, any, any>;
    /** One task, with its instance's data and its form: { ..., form: { fields, formKey } }. */
    get(id: string): Promise<any>;
    /** The task becomes this user's: { task }. */
    claim(id: string): Promise<{
        task: any;
    }>;
    /** Complete the task, recording this user: { task, instance, confirmation? } (confirmation: the model's ## Confirmation, Markdown, filled in; absent when it has none). */
    complete(id: string, data?: object): Promise<{
        task: any;
        instance: any;
        confirmation?: string;
    }>;
}
/** The instances this user may see. */
declare class Instances3 extends Area3 {
    /** Newest first: { items, next }, each with its `label`; `name` (the model) and a LabelFilter narrow it. */
    list(options?: PageOptions & LabelFilter & {
        status?: string;
        name?: string;
    }): Promise<Page>;
    each(options?: LabelFilter & {
        status?: string;
        name?: string;
        limit?: number;
    }): AsyncGenerator<any, any, any>;
    /** One instance, with its data and items. */
    get(id: string): Promise<any>;
    /** Why it went the way it did, step by step. */
    rationale(id: string): Promise<any>;
    /** The model's picture of the case: { id, name, svg }, each element with its `data-element-id`, to mark what ran on it. */
    diagram(id: string): Promise<{
        id: string;
        name: string;
        svg: string;
    }>;
    /** A start event of the running instance: { instance }. */
    startEvent(id: string, elementId: string, data?: object): Promise<{
        instance: any;
    }>;
    /** Run an item again, and the instance on from it: { instance }. */
    restart(id: string, itemId: string, data?: object): Promise<{
        instance: any;
    }>;
    /**
     * The running instances held at a join nothing can reach any more (the service key and administrators): each with
     * its waiting joins and since when. `name` (the model) narrows it. Not paged.
     */
    stuckJoins(options?: {
        name?: string;
    }): Promise<{
        items: {
            instanceId: string;
            name: string;
            joins: {
                elementId: string;
                name?: string;
                since?: string;
            }[];
        }[];
    }>;
    /** Delete it (administrators): { deleted }. */
    delete(id: string): Promise<{
        deleted: any;
    }>;
}
/** Models and their tests. Changing them is design: a designer's token, or the service key. */
declare class Models3 extends Area3 {
    list(): Promise<Page>;
    /** { name, source, feature, url }. */
    get(name: string): Promise<any>;
    /** Create or change a model; checked first, and refused with errors unless force. */
    save(name: string, source: string, options?: {
        force?: boolean;
    }): Promise<any>;
    delete(name: string): Promise<{
        deleted: any;
    }>;
    rename(name: string, newName: string): Promise<{
        name: string;
        renamedFrom: string;
    }>;
    /** Check a model without saving it: the source given, else the saved one. */
    verify(name: string, source?: string): Promise<any>;
    /** One element: its type, name, documentation, lane, assignment and form. */
    element(name: string, elementId: string): Promise<any>;
    /** The model's tests: { name, text }. */
    feature(name: string): Promise<{
        name: string;
        text: string;
    }>;
    /** Write the model's tests; with base, only over the text it came from. */
    saveFeature(name: string, text: string, options?: {
        base?: string;
    }): Promise<any>;
    /** Run the model's tests (its .feature, or the source given). */
    test(name: string, options?: {
        source?: string;
        raw?: boolean;
    }): Promise<any>;
}
/** rules: policies/<Name>.rules (since 3.8, the default); assignment, security, notification: the decision tables. */
export type PolicyKind = 'rules' | 'assignment' | 'security' | 'notification';
declare class Policies3 extends Area3 {
    /** Every policy, the .rules ones and the decision tables, with the models using each; or of one kind. */
    list(options?: {
        kind?: PolicyKind;
    }): Promise<{
        items: {
            name: string;
            kind: PolicyKind;
            models: string[];
        }[];
    }>;
    /** { name, kind, file, text and feature (.rules) or xml and tests (a decision table), models, problems }. */
    get(name: string, options?: {
        kind?: PolicyKind;
    }): Promise<any>;
    /**
     * Create or change a policy and, when given, its tests: { text, feature? } for .rules, { xml, tests? } for a decision
     * table; with base (the source as read), only over that.
     */
    save(name: string, policy: {
        text?: string;
        feature?: string;
        xml?: string;
        tests?: object[];
        base?: string;
    }, options?: {
        kind?: PolicyKind;
    }): Promise<any>;
    /** Check a policy without saving it: the text or xml given, else the saved one. */
    check(name: string, given?: {
        text?: string;
        xml?: string;
    }, options?: {
        kind?: PolicyKind;
    }): Promise<any>;
    /** Run a policy's tests, saved or given ({ text?, feature?, scenario? } for .rules, { tests? } for a decision table). */
    test(name: string, given?: {
        text?: string;
        feature?: string;
        scenario?: string;
        tests?: object[];
    }, options?: {
        kind?: PolicyKind;
    }): Promise<any>;
    /** Delete a policy and its tests; one a model uses is refused unless force. */
    delete(name: string, options?: {
        kind?: PolicyKind;
        force?: boolean;
    }): Promise<any>;
}
declare class Rules3 extends Area3 {
    /** Evaluate a decision table with the data given, as a business rule task does; nothing changes. */
    evaluate(name: string, data?: object): Promise<any>;
}
declare class Messages3 extends Area3 {
    /** A message, to what waits for it or starts on it (the system): { instance }. */
    throw(id: string, data?: object, matchingKey?: object): Promise<{
        instance: any;
    }>;
}
declare class Signals3 extends Area3 {
    /** A signal, to everything that waits for it (the system): { signalled }. */
    throw(id: string, data?: object, matchingKey?: object): Promise<{
        signalled: any;
    }>;
}
/** Users and settings: an administrator's. */
declare class Admin3 extends Area3 {
    users(): Promise<Page>;
    addUser(user: {
        userName: string;
        password: string;
        email?: string;
        groups?: string[];
    }): Promise<any>;
    deleteUser(userName: string): Promise<{
        deleted: any;
    }>;
    setGroups(userName: string, groups: string[]): Promise<any>;
    setPassword(userName: string, password: string): Promise<any>;
    settings(): Promise<{
        groups: any;
    }>;
    settingsSchema(): Promise<any>;
    /** database, engine, url or email: { check, ok, message }. */
    check(name: string): Promise<{
        check: string;
        ok: boolean;
        message: string;
    }>;
}
/** Users' tokens: the service key's. `as` and `signOut` use these. */
declare class Tokens3 extends Area3 {
    /** { token, expiresAt, userName, groups }; groups may not be SYSTEM, ADMIN or DESIGNER. */
    issue(userName: string, groups?: string[], minutes?: number): Promise<{
        token: string;
        expiresAt: string;
        userName: string;
        groups: string[];
    }>;
    /** Revoke every token of a user: { revoked }. */
    revoke(userName: string): Promise<{
        revoked: number;
    }>;
}
/** What a handoff opens: a task's form, a process's start form, or a case (POST /handoffs). */
type HandoffPage = {
    type: 'task';
    id: string;
} | {
    type: 'start';
    process: string;
    startNodeId?: string;
} | {
    type: 'instance';
    id: string;
};
interface HandoffOptions {
    returnTo?: string; /** the application's own stylesheet for the page: an http(s) address on the same site as returnTo; the page loads it after its own, so it has the application's look */
    stylesheet?: string; /** how long the link lasts: default 1, at most 5 */
    minutes?: number;
}
interface Handoff {
    handoff: string;
    url: string;
    expiresAt: string;
    userName: string;
    page: HandoffPage;
}
/**
 * Handoffs: a person the application has signed in, sent to one page of OWF with no second sign-in. The service key's
 * (docs/docs/handoffs.md). Send the person's browser to `url`: it is spent by its first visit.
 *
 *   const { url } = await service.handoffs.task('ann', ['Employee'], task.id, { returnTo: 'https://hr.example.com/hr/' });
 *   response.redirect(url);
 */
declare class Handoffs3 extends Area3 {
    /** A handoff for this person and page: { handoff, url, expiresAt, userName, page }; groups may not be SYSTEM, ADMIN or DESIGNER. */
    issue(userName: string, groups: string[], page: HandoffPage, options?: HandoffOptions): Promise<Handoff>;
    /** A handoff to a task's form, for this person. */
    task(userName: string, groups: string[], taskId: string, options?: HandoffOptions): Promise<Handoff>;
    /**
     * A handoff to a case, for this person: its page as OWF draws it (diagram, Simulate with its close-ups, the steps), read-only, with
     * no logs, tokens or actions, and its data as the case's policy lets them read it. For a frame: `returnTo`'s origin may frame it.
     */
    instance(userName: string, groups: string[], instanceId: string, options?: HandoffOptions): Promise<Handoff>;
    /** A handoff to a process's start form, for this person (`startNodeId`: its start event; none: the first they may use). */
    start(userName: string, groups: string[], process: string, options?: HandoffOptions & {
        startNodeId?: string;
    }): Promise<Handoff>;
}
export { BPMNClient3, Processes3, Tasks3, Instances3, Models3, Rules3, Messages3, Signals3, Admin3, Tokens3, Handoffs3 };
export type { HandoffPage, HandoffOptions, Handoff };
