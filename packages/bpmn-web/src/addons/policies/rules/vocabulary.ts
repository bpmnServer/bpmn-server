/**
 * The policy vocabulary (docs/design/policy-language.md §7): every construct (`<…>`) and property (`@…`) a policy may
 * use, with its kind, what it takes and its owner. OWF core registers the events, dates and context variables; the
 * Policies add-on its actions and selection criteria and the predicates it answers from the directory's people; an
 * application adds its own in `app-contract.json` (`vocabulary`: properties, predicates, case fields). Anything not
 * here is an error on its line; the same registry drives the editor's palette and the viewer's hovers.
 */
import fs from 'node:fs';
import path from 'node:path';

export type ConstructKind = 'event' | 'request' | 'date' | 'calendar' | 'action' | 'criterion' | 'predicate';

export interface Construct {
    name: string;
    kind: ConstructKind;
    owner: string;
    /** what it means, in a few words (the palette's and the hover's) */
    help: string;
    /** an event's: what the rules hear (task: its what; case: its what); a request's action; a date's */
    task?: string; case?: string; request?: string; date?: 'due' | 'followUp';
    /** a calendar time's schedule */
    every?: string; weekday?: number;
    /** a predicate's: the directory attribute it reads, or the application's service that answers it; what it takes */
    attribute?: string; service?: string; takes?: string;
    /** an example of its use */
    example?: string;
}

export interface Property { name: string; owner: string; help: string; type?: string }
export interface Vocabulary { constructs: Map<string, Construct>; properties: Map<string, Property>; caseFields: Map<string, string> }

const core = (name: string, kind: ConstructKind, help: string, more: Partial<Construct> = {}): Construct => ({ name, kind, owner: 'OWF core', help, ...more });
const addOn = (name: string, kind: ConstructKind, help: string, more: Partial<Construct> = {}): Construct => ({ name, kind, owner: 'Policies add-on', help, ...more });

const TASK_EVENTS: [string, string][] = [['task created', 'created'], ['task assigned', 'assigned'], ['task claimed', 'claimed'], ['task released', 'released'],
    ['task reassigned', 'reassigned'], ['task escalated', 'escalated'], ['task completed', 'completed'], ['task cancelled', 'cancelled']];
const CASE_EVENTS: [string, string][] = [['case started', 'starts'], ['case completed', 'completes'], ['case cancelled', 'cancelled'], ['case failed', 'fails'], ['case hung', 'stuck']];
const REQUESTS: [string, string][] = [['completion requested', 'complete'], ['claim requested', 'claim'], ['assignment requested', 'assign'],
    ['view requested', 'see'], ['data requested', 'data'], ['restart requested', 'restart'], ['events requested', 'events']];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** OWF core's and the Policies add-on's constructs. */
export const CORE_CONSTRUCTS: Construct[] = [
    ...TASK_EVENTS.map(([name, what]) => core(name, 'event', `the task is ${what}; its date: when it was`, { task: what, example: `When <${name}>` })),
    ...CASE_EVENTS.map(([name, what]) => core(name, 'event', name === 'case hung' ? 'a step started and did not finish (HUNG_AFTER_MINUTES); its date: when the step started' : `the case ${name.slice(5)}; its date: when it did`, { case: what, example: `When <${name}>` })),
    ...REQUESTS.map(([name, action]) => core(name, 'request', `someone asks to ${action === 'see' ? 'see the case' : action === 'data' ? 'see its data' : action === 'events' ? 'fire its events' : action + ' the ' + (action === 'restart' ? 'case' : 'task')}: answered with <allow> or <deny>; \${user} is who asks`, { request: action, example: `When <${name}>` })),
    core('due date', 'date', "the task's due date (a date, not an event)", { date: 'due', example: 'When 1 working day before <due date>' }),
    core('follow-up date', 'date', "the task's follow-up date", { date: 'followUp' }),
    core('last working day of the month', 'calendar', 'each month, its last working day', { every: 'month-end', example: 'When <last working day of the month> at 17:00' }),
    core('first working day of the month', 'calendar', 'each month, its first working day', { every: 'month-start' }),
    core('every day', 'calendar', 'each day', { every: 'day' }),
    core('every working day', 'calendar', 'each working day (Monday to Friday)', { every: 'working day' }),
    ...WEEKDAYS.map((d, i) => core(`every ${d}`, 'calendar', `each ${d[0].toUpperCase() + d.slice(1)}`, { every: 'weekday', weekday: i })),
    core('member of role', 'predicate', 'is in the role (group)', { attribute: 'groups', takes: 'role', example: '${user} <member of role> "HR"' }),
    addOn('assign', 'action', 'who works on the task: to a user, the assignee; to a role or group, offered to its members', { example: '<assign> to role "HR"' }),
    addOn('escalate', 'action', 'assigns it, and counts an escalation', { example: "<escalate> to the 'senior approver'" }),
    addOn('set due date', 'action', "the task's due date: a duration from now, or a date", { example: '<set due date> to 2 working days' }),
    addOn('set priority', 'action', 'the task\'s priority: "urgent", "high", "normal", "low"', { example: '<set priority> to "high"' }),
    addOn('set follow-up date', 'action', "the task's follow-up date", { example: '<set follow-up date> to 1 day' }),
    addOn('notify', 'action', 'tells people, with a text: delivered by the application, kept, in the Rationale', { example: '<notify> role "HR" with "A leave waits"' }),
    addOn('remind', 'action', 'reminds people of the task', { example: '<remind> ${task.assignee}' }),
    addOn('set', 'action', 'sets a case field', { example: '<set> ${case.charge} to 25' }),
    addOn('record', 'action', 'writes a line in the Rationale', { example: '<record> "checked"' }),
    addOn('allow', 'action', 'answers a request: allowed (a deny wins)', { example: 'Then <allow>' }),
    addOn('deny', 'action', 'answers a request: refused, 403', { example: 'Then <deny>' }),
    addOn('prefer previous handler', 'criterion', 'of those who qualify: whoever handled the task last, first'),
    addOn('fewest open tasks', 'criterion', 'of those who qualify: the one with the fewest open tasks'),
    addOn('nearest to', 'criterion', 'of those who qualify: the nearest to a place ("lat,lng")', { takes: 'place', example: '<nearest to> ${case.site}' }),
    // the directory's attributes a policy may ask about without the application registering a service
    addOn('has skill', 'predicate', 'knows the skill (the directory\'s knows)', { attribute: 'knows', takes: 'skill' }),
    addOn('licensed in', 'predicate', 'is licensed in the place (licensedIn)', { attribute: 'licensedIn', takes: 'state' }),
    addOn('speaks', 'predicate', 'speaks the language (speaks)', { attribute: 'speaks', takes: 'language' }),
    addOn('certified for', 'predicate', 'is certified for it (certifiedFor)', { attribute: 'certifiedFor', takes: 'model' }),
    addOn('admitted to', 'predicate', 'is admitted to it (admittedTo)', { attribute: 'admittedTo', takes: 'court' }),
    addOn('covering', 'predicate', 'covers the area (covers; ranges like 75001-75099)', { attribute: 'covers', takes: 'area' }),
    addOn('available on', 'predicate', 'is not away on the date', { attribute: 'away', takes: 'date' }),
];

/** The directory's properties every application has. */
export const CORE_PROPERTIES: Property[] = [
    { name: 'manager', owner: 'the directory (people(), managerOf)', help: "a person's manager", type: 'user' },
    { name: 'deputy', owner: 'the directory (people(), deputyOf)', help: "a person's deputy", type: 'user' },
    { name: 'groups', owner: 'the directory (people())', help: "a person's roles and groups", type: 'list of role' },
];

const cache = new Map<string, { mtime: number; vocabulary: Vocabulary }>();

/** The application's contract, beside the models folder or one up (where an application keeps it). */
function contractFile(folder: string | null | undefined): string | null {
    if (!folder) return null;
    for (const file of [path.join(folder, 'app-contract.json'), path.join(folder, '..', 'app-contract.json')])
        if (fs.existsSync(file)) return file;
    return null;
}

/** The vocabulary of a models folder: OWF's, and its application's (`app-contract.json`, `vocabulary`). */
export function vocabularyOf(folder?: string | null): Vocabulary {
    const file = contractFile(folder);
    let mtime = -1;
    try { if (file) mtime = fs.statSync(file).mtimeMs; } catch { /* none */ }
    const key = file ?? '';
    const cached = cache.get(key);
    if (cached && cached.mtime === mtime) return cached.vocabulary;
    const constructs = new Map(CORE_CONSTRUCTS.map(c => [c.name, c]));
    const properties = new Map(CORE_PROPERTIES.map(p => [p.name, p]));
    const caseFields = new Map<string, string>();
    if (file) {
        try {
            const declared = JSON.parse(fs.readFileSync(file, 'utf8'))?.vocabulary ?? {};
            for (const [name, type] of Object.entries(declared.properties ?? {}))
                properties.set(name, { name, owner: 'the application', help: `a person's ${name}`, type: String(type) });
            for (const [name, def] of Object.entries<any>(declared.predicates ?? {}))
                constructs.set(name, { name, kind: 'predicate', owner: 'the application', help: def?.help ?? `answered by the application (${def?.service ?? def?.attribute})`,
                    service: def?.service, attribute: def?.attribute, takes: def?.takes });
            for (const [name, type] of Object.entries(declared.case ?? {})) caseFields.set(name, String(type));
        }
        catch { /* a contract that cannot be read: OWF's vocabulary alone; the contract's own check says why */ }
    }
    const vocabulary = { constructs, properties, caseFields };
    cache.set(key, { mtime, vocabulary });
    return vocabulary;
}

/** The constructs of a kind, for the palette. */
export const constructsOf = (vocabulary: Vocabulary, kind: ConstructKind) => [...vocabulary.constructs.values()].filter(c => c.kind === kind);
