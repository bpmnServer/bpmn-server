/**
 * The policy vocabulary (docs/design/policy-language.md §7): every construct (`<…>`), resource term (`@…`) and case field
 * (`${data.…}`) a policy may use, with its kind, its place in the tree, what it takes and its owner.
 *
 *   Events, Times, Actions, Choosing one   OWF core and the Policies add-on (constructs)
 *   Resources (@)                         a field of the directory (resources()), or answered by the application's service
 *                                         (appServices.<service>(resource, value)), or requested by a designer
 *                                         (policies/vocabulary.json) for the application to implement
 *   Case data (${data.…})                 the fields of the models that attach the policy, the application's, the designer's
 *
 * The application declares its part in `app-contract.json` (`vocabulary`); a designer in `policies/vocabulary.json`. Anything
 * not here is an error on its line; the same registry is the editor's tree, its + menus and the viewer's hovers.
 */
import fs from 'node:fs';
import path from 'node:path';

export type ConstructKind = 'event' | 'request' | 'date' | 'calendar' | 'action' | 'criterion' | 'predicate';

export interface Construct {
    name: string;
    kind: ConstructKind;
    owner: string;
    /** what it means, in a few words (the tree's and the hover's) */
    help: string;
    /** its place in the vocabulary tree: `Events/Task` */
    group: string;
    /** an event's: what the rules hear (task: its what; case: its what); a request's action; a date's */
    task?: string; case?: string; request?: string; date?: 'due' | 'followUp';
    /** a calendar time's schedule */
    every?: string; weekday?: number;
    /** a predicate's (an application's of before): the attribute or the service; what it takes */
    attribute?: string; service?: string; takes?: string;
    example?: string;
}

/** A resource term (`@name`): where its answer comes from. */
export interface Property {
    name: string;
    owner: string;
    help: string;
    /** directory: a field of resources(); service: the application's appServices.<service>(resource, value) answers;
     *  requested: a designer's, for the application to implement as a service */
    source: 'directory' | 'service' | 'requested';
    /** the directory's field it reads (its name unless said) */
    field?: string;
    /** the service that answers it: a boolean for (resource, value) */
    service?: string;
    /** the type of a value it is compared with: State, Skill, a user */
    takes?: string;
    /** a lookup: a property whose value is resources (manager, deputy) */
    resources?: boolean;
}

/** A case field (`${data.name}`): where it was found. */
export interface CaseField { name: string; type?: string; owner: string; where: string[] }

/** An actor of the case: ${actors.<name>}; OWF's, or one a model designates (owf:actor on a step: who did it). */
export interface CaseActor { name: string; owner: string; help: string; where: string[] }
export interface Vocabulary { constructs: Map<string, Construct>; properties: Map<string, Property>; caseFields: Map<string, CaseField>; actors: Map<string, CaseActor> }

/** The actors OWF keeps for every case and task. */
export const CORE_ACTORS: CaseActor[] = [
    { name: 'initiator', owner: 'OWF core', help: 'who started the case', where: [] },
    { name: 'assignee', owner: 'OWF core', help: "who the waiting task is assigned to (the task's assignee)", where: [] },
    { name: 'candidate', owner: 'OWF core', help: "who the waiting task is offered to while no one has it: its candidateUsers and candidateGroups together", where: [] },
];

/**
 * The actors a model designates, as the engine reads them (basics/actors.ts): owf:actor on a user task (who completed
 * it) or a start event (who started the case there); on any other element it means nothing. Each with how it is set.
 */
export function modelActors(xml: string): Map<string, string[]> {
    const found = new Map<string, string[]>();
    for (const m of xml.matchAll(/<(?:[\w-]+:)?(userTask|startEvent)\b([^>]*?)\sowf:actor\s*=\s*"([^"]+)"([^>]*)>/g)) {
        const attrs = m[2] + m[4];
        const step = /\sname\s*=\s*"([^"]*)"/.exec(attrs)?.[1] || /\sid\s*=\s*"([^"]*)"/.exec(attrs)?.[1] || m[1];
        const how = m[1] === 'startEvent' ? `who started the case at "${step}"` : `who completed "${step}"`;
        const name = m[3].trim();
        if (!name) continue;
        const list = found.get(name) ?? [];
        if (!list.includes(how)) list.push(how);
        found.set(name, list);
    }
    return found;
}

const core = (name: string, kind: ConstructKind, group: string, help: string, more: Partial<Construct> = {}): Construct => ({ name, kind, owner: 'OWF core', group, help, ...more });
const addOn = (name: string, kind: ConstructKind, group: string, help: string, more: Partial<Construct> = {}): Construct => ({ name, kind, owner: 'Policies add-on', group, help, ...more });

const TASK_EVENTS: [string, string][] = [['task created', 'created'], ['task assigned', 'assigned'], ['task claimed', 'claimed'], ['task released', 'released'],
    ['task reassigned', 'reassigned'], ['task escalated', 'escalated'], ['task completed', 'completed'], ['task cancelled', 'cancelled']];
const CASE_EVENTS: [string, string][] = [['case started', 'starts'], ['case completed', 'completes'], ['case cancelled', 'cancelled'], ['case failed', 'fails'], ['case hung', 'stuck']];
const REQUESTS: [string, string][] = [['completion requested', 'complete'], ['claim requested', 'claim'], ['assignment requested', 'assign'],
    ['view requested', 'see'], ['data requested', 'data'], ['restart requested', 'restart'], ['events requested', 'events']];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** OWF core's and the Policies add-on's constructs. */
export const CORE_CONSTRUCTS: Construct[] = [
    ...TASK_EVENTS.map(([name, what]) => core(name, 'event', 'Events/Task', `the task is ${what}; its date: when it was`, { task: what, example: `on <${name}>` })),
    ...CASE_EVENTS.map(([name, what]) => core(name, 'event', 'Events/Case', name === 'case hung' ? 'a step started and did not finish (HUNG_AFTER_MINUTES); its date: when the step started' : `the case ${name.slice(5)}; its date: when it did`, { case: what, example: `on <${name}>` })),
    ...REQUESTS.map(([name, action]) => core(name, 'request', 'Events/Requests', `someone asks to ${action === 'see' ? 'see the case' : action === 'data' ? 'see its data' : action === 'events' ? 'fire its events' : action + ' the ' + (action === 'restart' ? 'case' : 'task')}: answered with <allow> or <deny>; \${user} is who asks`, { request: action, example: `on <${name}>` })),
    core('due date', 'date', 'Times/Dates', "the task's due date (a date, not an event)", { date: 'due', example: 'on 1 working day before <due date>' }),
    core('follow-up date', 'date', 'Times/Dates', "the task's follow-up date", { date: 'followUp' }),
    core('last working day of the month', 'calendar', 'Times/Calendar', 'each month, its last working day', { every: 'month-end', example: 'on <last working day of the month> at 17:00' }),
    core('first working day of the month', 'calendar', 'Times/Calendar', 'each month, its first working day', { every: 'month-start' }),
    core('every day', 'calendar', 'Times/Calendar', 'each day', { every: 'day' }),
    core('every working day', 'calendar', 'Times/Calendar', 'each working day (Monday to Friday)', { every: 'working day' }),
    ...WEEKDAYS.map((d, i) => core(`every ${d}`, 'calendar', 'Times/Calendar', `each ${d[0].toUpperCase() + d.slice(1)}`, { every: 'weekday', weekday: i })),
    addOn('assign', 'action', 'Actions/Work', 'who works on the task: to a user, the assignee; to a role or group, offered to its members', { example: '<assign> to role "HR"' }),
    addOn('escalate', 'action', 'Actions/Work', 'assigns it, and counts an escalation', { example: "<escalate> to the 'senior approver'" }),
    addOn('set due date', 'action', 'Actions/Dates', "the task's due date: a duration from now, or a date", { example: '<set due date> to 2 working days' }),
    addOn('set follow-up date', 'action', 'Actions/Dates', "the task's follow-up date", { example: '<set follow-up date> to 1 day' }),
    addOn('set priority', 'action', 'Actions/Dates', 'the task\'s priority: "urgent", "high", "normal", "low"', { example: '<set priority> to "high"' }),
    addOn('notify', 'action', 'Actions/Messages', 'tells resources, with a text: delivered by the application, kept, in the Rationale', { example: '<notify> role "HR" with "A leave waits"' }),
    addOn('remind', 'action', 'Actions/Messages', 'reminds resources of the task', { example: '<remind> ${actors.assignee}' }),
    addOn('set', 'action', 'Actions/Data', 'sets a case field', { example: '<set> ${data.charge} to 25' }),
    addOn('record', 'action', 'Actions/Data', 'writes a line in the Rationale', { example: '<record> "checked"' }),
    addOn('allow', 'action', 'Actions/Access', 'answers a request: allowed (a deny wins)', { example: 'then <allow>' }),
    addOn('deny', 'action', 'Actions/Access', 'answers a request: refused, 403', { example: 'then <deny>' }),
    addOn('prefer previous handler', 'criterion', 'Choosing one', 'of those who qualify: whoever handled the task last, first'),
    addOn('fewest open tasks', 'criterion', 'Choosing one', 'of those who qualify: the one with the fewest open tasks'),
    addOn('nearest to', 'criterion', 'Choosing one', 'of those who qualify: the nearest to a place ("lat,lng")', { takes: 'place', example: '<nearest to> ${data.site}' }),
];

/** The directory's resource terms every application has: fields of resources(). */
export const CORE_PROPERTIES: Property[] = [
    { name: 'manager', owner: 'the directory', help: "a resource's manager (resources().manager, or managerOf)", source: 'directory', resources: true, takes: 'user' },
    { name: 'deputy', owner: 'the directory', help: "a resource's deputy (resources().deputy, or deputyOf)", source: 'directory', resources: true, takes: 'user' },
    { name: 'groups', owner: 'the directory', help: "a resource's roles and groups", source: 'directory', takes: 'role' },
    { name: 'skills', owner: 'the directory', help: 'what a resource knows (resources().knows)', source: 'directory', field: 'knows', takes: 'Skill' },
    { name: 'licensedStates', owner: 'the directory', help: 'where a resource is licensed (resources().licensedIn)', source: 'directory', field: 'licensedIn', takes: 'State' },
    { name: 'languages', owner: 'the directory', help: 'the languages a resource speaks (resources().speaks)', source: 'directory', field: 'speaks', takes: 'Language' },
    { name: 'certifications', owner: 'the directory', help: 'what a resource is certified for (resources().certifiedFor)', source: 'directory', field: 'certifiedFor', takes: 'Model' },
    { name: 'areas', owner: 'the directory', help: 'the areas a resource covers; ranges like 75001-75099 (resources().covers)', source: 'directory', field: 'covers', takes: 'Area' },
    { name: 'admissions', owner: 'the directory', help: 'where a resource is admitted (resources().admittedTo)', source: 'directory', field: 'admittedTo', takes: 'Court' },
];

const cache = new Map<string, { stamp: string; vocabulary: Vocabulary }>();
const mtimeOf = (file: string | null) => { try { return file ? fs.statSync(file).mtimeMs : -1; } catch { return -1; } };

/** The application's contract, beside the models folder or one up (where an application keeps it). */
function contractFile(folder: string | null | undefined): string | null {
    if (!folder) return null;
    for (const file of [path.join(folder, 'app-contract.json'), path.join(folder, '..', 'app-contract.json')])
        if (fs.existsSync(file)) return file;
    return null;
}

/** The designer's terms: policies/vocabulary.json in the models folder. */
export const designerVocabularyFile = (folder: string) => path.join(folder, 'policies', 'vocabulary.json');

const readJson = (file: string | null) => { try { return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null; } catch { return null; } };

/** The models of a folder that attach a policy (owf:policy), with their XML. */
export function modelsAttaching(folder: string, policy: string): { model: string; xml: string }[] {
    let files: string[] = [];
    try { files = fs.readdirSync(folder).filter(f => f.endsWith('.bpmn')); } catch { return []; }
    const out: { model: string; xml: string }[] = [];
    for (const file of files) {
        let xml = '';
        try { xml = fs.readFileSync(path.join(folder, file), 'utf8'); } catch { continue; }
        if ([...xml.matchAll(/\sowf:policy\s*=\s*"([^"]*)"/g)].some(m => m[1].split(',').map(v => v.trim()).includes(policy)))
            out.push({ model: file.slice(0, -'.bpmn'.length), xml });
    }
    return out;
}

/** The case fields a model knows: its forms' fields, its data objects, the data its expressions read. */
export function modelDataFields(xml: string): Map<string, string> {
    const found = new Map<string, string>();
    for (const m of xml.matchAll(/<(?:[\w-]+:)?formField\b[^>]*\sid\s*=\s*"([^"]+)"/g)) found.set(m[1], 'a form field');
    for (const m of xml.matchAll(/<(?:[\w-]+:)?dataObject(?:Reference)?\b[^>]*\sname\s*=\s*"([^"]+)"/g)) if (/^\w+$/.test(m[1])) found.set(m[1], found.get(m[1]) ?? 'a data object');
    for (const m of xml.matchAll(/\bdata\.([A-Za-z_]\w*)/g)) found.set(m[1], found.get(m[1]) ?? 'read by an expression');
    return found;
}

/**
 * The vocabulary of a models folder: OWF's, the application's (`app-contract.json`, `vocabulary`), the designer's
 * (`policies/vocabulary.json`); with `policy`, the case fields of the models that attach it too.
 */
export function vocabularyOf(folder?: string | null, policy?: string | null): Vocabulary {
    const contract = contractFile(folder);
    const designer = folder ? designerVocabularyFile(folder) : null;
    const attaching = folder && policy ? modelsAttaching(folder, policy) : [];
    const stamp = [mtimeOf(contract), mtimeOf(designer), ...attaching.map(a => a.model + a.xml.length)].join('|');
    const key = `${contract ?? ''}|${designer ?? ''}|${policy ?? ''}`;
    const cached = cache.get(key);
    if (cached && cached.stamp === stamp) return cached.vocabulary;

    const constructs = new Map(CORE_CONSTRUCTS.map(c => [c.name, c]));
    const properties = new Map(CORE_PROPERTIES.map(p => [p.name, p]));
    const caseFields = new Map<string, CaseField>();
    const field = (name: string, owner: string, where: string, type?: string) => {
        const known = caseFields.get(name);
        if (known) { if (!known.where.includes(where)) known.where.push(where); known.type ??= type; }
        else caseFields.set(name, { name, owner, where: [where], ...(type ? { type } : {}) });
    };

    // what OWF gives the rules of a hung case
    field('hungStep', 'OWF core', 'a hung case: the step that hung');
    const declared = readJson(contract)?.vocabulary ?? {};
    for (const [name, def] of Object.entries<any>(declared.properties ?? {})) {
        const d = typeof def === 'string' ? { takes: def } : def ?? {};
        properties.set(name, { name, owner: 'the application', help: d.help ?? `a resource's ${name}`, source: d.service ? 'service' : 'directory', field: d.field, service: d.service, takes: d.takes, resources: !!d.resources });
    }
    // an application's predicates of before: resource terms answered by its service
    for (const [name, def] of Object.entries<any>(declared.predicates ?? {})) {
        const term = name.replace(/\s+(\w)/g, (_, c) => c.toUpperCase());
        properties.set(term, { name: term, owner: 'the application', help: def?.help ?? `answered by the application (${def?.service})`, source: def?.service ? 'service' : 'directory', service: def?.service, field: def?.attribute, takes: def?.takes });
    }
    for (const [name, type] of Object.entries<any>(declared.case ?? {})) field(name, 'the application', 'app-contract.json', String(type));

    // a designer's: requested, for the application to implement
    const asked = readJson(designer) ?? {};
    for (const [name, def] of Object.entries<any>(asked.properties ?? {}))
        if (!properties.has(name)) properties.set(name, { name, owner: 'requested by the designer', help: def?.help ?? `a resource's ${name}`, source: 'requested', service: def?.service ?? name, takes: def?.takes });
    for (const [name, def] of Object.entries<any>(asked.data ?? {})) field(name, 'requested by the designer', 'policies/vocabulary.json', def?.type);

    for (const { model, xml } of attaching)
        for (const [name, how] of modelDataFields(xml)) field(name, `the model ${model}`, `${model}: ${how}`);

    // the actors: OWF's, and those the attaching models designate
    const actors = new Map(CORE_ACTORS.map(a => [a.name, { ...a, where: [] as string[] }]));
    for (const { model, xml } of attaching)
        for (const [name, steps] of modelActors(xml)) {
            const known = actors.get(name) ?? { name, owner: `designated by ${model}`, help: `${steps.join(', or ')} (owf:actor)`, where: [] };
            known.where.push(...steps.map(s => `${model}: ${s}`));
            actors.set(name, known);
        }

    const vocabulary = { constructs, properties, caseFields, actors };
    cache.set(key, { stamp, vocabulary });
    return vocabulary;
}

/** A designer's term added to policies/vocabulary.json: a resource term (for the application to implement) or a case field. */
export function requestTerm(folder: string, term: { kind: 'property' | 'data'; name: string; takes?: string; type?: string; help?: string }) {
    if (!/^[A-Za-z_]\w*$/.test(term.name)) throw new Error('a term is a name of letters and digits: insuredFor');
    const file = designerVocabularyFile(folder);
    const current = readJson(file) ?? {};
    if (term.kind === 'property') (current.properties ??= {})[term.name] = { ...(term.takes ? { takes: term.takes } : {}), ...(term.help ? { help: term.help } : {}) };
    else (current.data ??= {})[term.name] = { ...(term.type ? { type: term.type } : {}), ...(term.help ? { help: term.help } : {}) };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n');
}

export interface TreeNode { label: string; owner?: string; help?: string; insert?: string; kind?: string; status?: 'implemented' | 'requested'; children?: TreeNode[] }

/**
 * The vocabulary as a tree, for the editor and the Design page. `services`: the application's services, to say whether a
 * requested resource term is implemented yet.
 */
export function vocabularyTree(vocabulary: Vocabulary, services: string[] = []): TreeNode[] {
    const byGroup = new Map<string, TreeNode>();
    const roots: TreeNode[] = [];
    const node = (groupPath: string): TreeNode => {
        if (byGroup.has(groupPath)) return byGroup.get(groupPath)!;
        const parts = groupPath.split('/');
        const made: TreeNode = { label: parts[parts.length - 1], children: [] };
        byGroup.set(groupPath, made);
        if (parts.length === 1) roots.push(made); else node(parts.slice(0, -1).join('/')).children!.push(made);
        return made;
    };
    for (const c of vocabulary.constructs.values())
        node(c.group).children!.push({ label: c.name, insert: c.kind === 'calendar' ? `<${c.name}> at 9:00` : `<${c.name}>`, kind: c.kind, owner: c.owner, help: c.help + (c.example ? `\n${c.example}` : '') });
    const resources = node('Resources');
    const sub = (label: string) => { let n = resources.children!.find(x => x.label === label); if (!n) resources.children!.push(n = { label, children: [] }); return n; };
    for (const p of vocabulary.properties.values()) {
        const where = p.source === 'directory' ? 'From the directory' : p.source === 'service' ? 'From the application' : 'Requested';
        const status = p.source === 'requested' ? (services.includes(p.service ?? p.name) ? 'implemented' : 'requested') : undefined;
        sub(where).children!.push({ label: '@' + p.name, insert: p.resources ? `@${p.name}-of ` : `@${p.name} includes `, kind: 'property', owner: p.owner,
            help: `${p.help}${p.service ? `\nanswered by appServices.${p.service}(resource, value)` : ''}${p.takes ? `\ntakes ${p.takes}` : ''}`, ...(status ? { status } : {}) });
    }
    sub('Typed').children!.push(...['user "…"', 'role "…"', 'group "…"', '${user}']
        .map(x => ({ label: x, insert: x.replace('…', ''), kind: 'resource', help: x === '${user}' ? 'the resource asking (requests only)' : 'a resource' })));
    const data = node('Case data');
    // the case's actors: OWF's, and those its models designate (owf:actor)
    const actorsNode: TreeNode = { label: 'Actors', children: [] };
    data.children!.push(actorsNode);
    const actorGroups = new Map<string, TreeNode>();
    for (const a of vocabulary.actors?.values() ?? []) {
        let g = actorGroups.get(a.owner);
        if (!g) { g = { label: a.owner, children: [] }; actorGroups.set(a.owner, g); actorsNode.children!.push(g); }
        g.children!.push({ label: '${actors.' + a.name + '}', insert: '${actors.' + a.name + '}', kind: 'actor', owner: a.owner, help: a.help + (a.where.length ? `\n${a.where.join('; ')}` : '') });
    }
    const groups = new Map<string, TreeNode>();
    for (const f of vocabulary.caseFields.values()) {
        const owner = f.owner;
        let g = groups.get(owner);
        if (!g) { g = { label: owner, children: [] }; groups.set(owner, g); data.children!.push(g); }
        g.children!.push({ label: '${data.' + f.name + '}', insert: '${data.' + f.name + '}', kind: 'data', owner, help: f.where.join('; ') + (f.type ? `\ntype ${f.type}` : '') });
    }
    if (!data.children!.length) data.children!.push({ label: '${data.<field>}', insert: '${data.}', kind: 'data', help: 'a field of the case' });
    return roots;
}
