/**
 * The security add-on: a process's security policy (`owf:securityPolicy`, else `default`) says what each user may do
 * with each case (SecurityPolicy.ts). The engine doesn't ask it: the API's events do. On `pre-query` it adds the
 * policies' condition of what the user may see (SecurityQuery.ts); on `pre-action` it refuses what a case's policy
 * doesn't allow (claim, complete, assign, restart, its start events: CaseAccess.ts). It adds its decision files to the
 * model checks. It depends on nothing else of ours.
 */
import fs from 'node:fs';
import path from 'node:path';
// part of the Policies add-on (../addon.json): its own manifest kept for what named it before 3.8
const manifest = {"name": "security", "title": "Access Control", "brief": "Who may see a case, and what they may do in it.", "description": "Who may see a case and what they may do in it (claim, complete, assign, restart): security policies, decision tables the API asks before each read and each action.", "docs": "add-ons/security/", "attributes": ["owf:securityPolicy"], "settings": [{"name": "SECURITY_POLICY", "label": "Security policies", "main": true}]};
import { registerPolicyBasics } from '../basics/index.js';
import type { IAddOnManifest } from 'bpmn-server';
import type { IAddOn, IAddOnDecisionFile, IModelCheck } from 'bpmn-server';
import { DMNEngine, DMNParser } from 'bpmn-server';
import { SECURITY_FOLDER, DEFAULT_SECURITY_POLICY, SECURITY_ACTIONS } from './SecurityPolicy.js';
import { CaseAccess, securityUser } from './CaseAccess.js';
import { requestAnswer, seeQueryOfRules, RequestDenied } from '../rules/requests.js';
import { movePolicyFolder } from '../basics/folders.js';

export * from './SecurityPolicy.js';
export * from './SecurityQuery.js';
export * from './CaseAccess.js';

/** A server's case access, made once. */
const accessOf = new WeakMap<object, CaseAccess>();
function caseAccess(server): CaseAccess {
    let access = accessOf.get(server);
    if (!access) accessOf.set(server, access = new CaseAccess(server));
    return access;
}

const ITEM_ACTIONS = ['claim', 'complete', 'assign'] as const;

/** What the model says, as text, for an input that reads a data field by name: its elements' ids and attributes. */
function sourceOf(def): string {
    let root = def;
    while (root?.$parent) root = root.$parent;
    const parts: string[] = [];
    const seen = new Set<any>();
    const walk = (el) => {
        if (!el || typeof el !== 'object' || seen.has(el)) return;
        seen.add(el);
        for (const [key, value] of Object.entries(el)) {
            if (key === '$parent' || key === '$descriptor' || key === '$model') continue;
            if (typeof value === 'string') parts.push(value);
            else if (value && typeof value === 'object') walk(value);
        }
    };
    walk(root);
    return parts.join('\n');
}

const named = (def): string | null => {
    const name = def?.$attrs?.['owf:securityPolicy'];
    return typeof name == 'string' && name.trim() ? name.trim() : null;
};

/** The values each action takes, as literals ("allow"); data takes paths too, so any. */
const ACTION_VALUES: Record<string, string[] | null> = {
    see: ['full', 'summary', 'none', 'deny'], data: null,
    claim: ['allow', 'deny', 'true', 'false'], complete: ['allow', 'deny', 'true', 'false'], assign: ['allow', 'deny', 'true', 'false'],
    restart: ['allow', 'deny', 'true', 'false'], events: ['allow', 'deny', 'true', 'false'],
};
/** The names a policy's inputs read (engine/DecisionContext.ts): the data's fields by name too. */
const CONTEXT_NAMES = ['actors', 'user', 'task', 'data', 'instance', 'item', 'this', 'decision', 'appServices'];

/** The user tasks of the process an element is in (its moddle element's $parent chain), sub-processes' included. */
function userTasksOf(def): Set<string> {
    let proc = def;
    while (proc && proc.$type !== 'bpmn:Process') proc = proc.$parent;
    const ids = new Set<string>();
    const walk = (el) => { for (const e of el?.flowElements ?? []) { if (e.$type === 'bpmn:UserTask') ids.add(e.id); walk(e); } };
    walk(proc);
    return ids;
}

/** A cell's literal text ("allow", true): lower-case, without its quotes; null for an expression, empty for none. */
function literal(cell: string): string | null {
    const text = (cell ?? '').trim();
    if (text === '' || text === '-') return '';
    const quoted = /^"([^"]*)"$/.exec(text);
    if (quoted) return quoted[1].trim().toLowerCase();
    if (/^(true|false)$/i.test(text)) return text.toLowerCase();
    return null;
}

/**
 * A security policy a model uses (docs/design/security-policies.md, Checks): there, readable, COLLECT, no $(...) in a
 * cell; its outputs actions with values they take; its inputs names a policy reads; the tasks its rules name, user tasks
 * of the process. `named`: the model names it (else it is the default, checked only when it is there).
 */
async function checkPolicy(check, name: string, def, named: boolean) {
    const folder = check.folder;
    if (!folder) return;
    const file = /[\\/]|\.\./.test(name) ? null : path.join(movePolicyFolder(folder, 'security'), `${name}.dmn.xml`);
    if (!file || !fs.existsSync(file)) {
        if (named) check.add('error', 'security-policy-not-found', `Security policy '${name}': there is no ${SECURITY_FOLDER}/${name}.dmn.xml.`, def);
        return;
    }
    let definitions;
    try { definitions = await DMNParser.loadFile(file); }
    catch (exc) {
        check.add('error', 'security-policy-invalid', `Security policy '${name}': ${exc.message}`, def);
        return;
    }
    for (const issue of DMNParser.check(definitions))
        check.add('error', 'security-policy-invalid', `Security policy '${name}': ${issue.message}`, def);
    const table = DMNEngine.topDecision(definitions)?.table;
    if (!table) {
        check.add('error', 'security-policy-invalid', `Security policy '${name}': it is not a decision table.`, def);
        return;
    }
    if (String(table.hitPolicy ?? '').toUpperCase() !== 'COLLECT')
        check.add('error', 'security-policy-invalid', `Security policy '${name}': its hit policy is ${table.hitPolicy || 'UNIQUE'}; a security policy is COLLECT (every rule that matches counts, a denial wins).`, def);
    for (const [r, rule] of table.rules.entries())
        for (const cell of [...rule.inputEntries, ...rule.outputEntries])
            if (/\$\(/.test(cell ?? '')) {
                check.add('error', 'security-policy-invalid', `Security policy '${name}', rule ${r + 1}: '${cell}' has $(...); a policy's cells are FEEL.`, def);
                break;
            }
    const actions: readonly string[] = SECURITY_ACTIONS;
    for (const [c, output] of table.outputs.entries()) {
        if (!actions.includes(output.name)) {
            check.add('warning', 'security-policy-output', `Security policy '${name}': output '${output.name}' is not an action (${SECURITY_ACTIONS.join(', ')}); it is not used.`, def);
            continue;
        }
        const takes = ACTION_VALUES[output.name];
        if (!takes) continue;
        for (const [r, rule] of table.rules.entries()) {
            const value = literal(rule.outputEntries[c]);
            if (value && !takes.includes(value))
                check.add('warning', 'security-policy-output', `Security policy '${name}', rule ${r + 1}: ${output.name} '${value}' is not one of ${takes.join(', ')}.`, def);
        }
    }
    let source: string | null = null;
    for (const input of table.inputs) {
        const root = /^\s*([A-Za-z_$][\w$]*)/.exec(input.expression ?? '')?.[1];
        if (!root || CONTEXT_NAMES.includes(root)) continue;
        // a data field by name: one the model names somewhere (a form field, an expression)
        if (new RegExp(`\\b${root}\\b`).test(source ??= sourceOf(def))) continue;
        check.add('warning', 'security-policy-input', `Security policy '${name}': input '${input.expression}' reads '${root}', which is not actors, user, task or the data (no field '${root}' in the model), unless the application's decisionContext gives it.`, def);
    }
    // the tasks its rules name: user tasks of the process (the default policy is every model's: not checked)
    const task = table.inputs.findIndex(i => (i.expression ?? '').trim() === 'task');
    if (!named || task < 0) return;
    const tasks = userTasksOf(def);
    for (const [r, rule] of table.rules.entries()) {
        const cell = (rule.inputEntries[task] ?? '').trim();
        for (const [, id] of cell.matchAll(/"([^"]*)"/g))
            if (id && !tasks.has(id))
                check.add('warning', 'security-policy-task', `Security policy '${name}', rule ${r + 1}: task '${id}' is not a user task of the process (${[...tasks].join(', ') || 'none'}).`, def);
    }
}

const modelCheck: IModelCheck = {
    name: 'security',
    async verifyNode(check, node, def) {
        const name = named(def);
        if (name) await checkPolicy(check, name, def, true);
    },
    async verifyProcess(check, proc, def) {
        const name = named(def);
        if (!name && proc?.parent) return;     // a sub-process's: its process's policy, checked there
        await checkPolicy(check, name ?? DEFAULT_SECURITY_POLICY, def, !!name);
    },
    decisionFiles(definition, folder) {
        movePolicyFolder(folder, 'security');
        const files: IAddOnDecisionFile[] = [];
        const add = (name: string, explicit: boolean) => {
            const file = path.join(folder, SECURITY_FOLDER, `${name}.dmn.xml`);
            if (!fs.existsSync(file)) return;
            const known = files.find(f => f.file === file);
            // named by the model: what it calls is checked too; the default, only the actors it reads
            if (known) known.calls ||= explicit;
            else files.push({ what: `security policy ${name}`, file, calls: explicit });
        };
        for (const node of definition.nodes.values()) {
            const name = named(node.def);
            if (name) add(name, true);
        }
        for (const proc of definition.processes.values()) {
            const name = named(proc.def || proc);
            add(name ?? DEFAULT_SECURITY_POLICY, !!name);
        }
        return files;
    },
};

/** The Access Control add-on's manifest (addon.json): what it reads of a model, its settings, its doc page. */
export const securityManifest: IAddOnManifest = manifest as IAddOnManifest;

export const securityAddOn: IAddOn = {
    name: manifest.name,

    register(server) {
        registerPolicyBasics(server);
        // what the user may see: the policies' condition, on the cases the API reads
        server.listener.on?.('pre-query', async (context) => {
            // the cases a user reads: its conditions are on a case (any of its items), not on each item a task list reads
            if (context?.source?.query !== 'instances') return;
            // the policies' see rules (allow, deny), as the store's condition
            const asker = securityUser(context.user);
            const byRules = seeQueryOfRules(server.configuration?.definitionsPath, asker);
            if (byRules) context.conditions.push(byRules);
            const access = caseAccess(server);
            if (!access.on) return;
            const condition = await access.seeQuery(context.user);
            if (condition) context.conditions.push(condition);
        });
        // what the user may do: a policy's rule denies (403) and wins; one that allows, allows unless a security table
        // denies; without either, the security tables' rules and today's hold
        server.listener.on?.('pre-action', async (context) => {
            const { action, user, item, instance } = context ?? {};
            if (!instance) return;
            const asker = securityUser(user);
            const answered = await requestAnswer(server, asker, instance, action, (ITEM_ACTIONS as readonly string[]).includes(action) ? item : null);
            if (answered?.answer === 'deny') throw new RequestDenied(action, answered);
            const access = caseAccess(server);
            if (!access.on) return;
            const allowed = (decided) => answered?.answer === 'allow' && decided[action] !== false ? { ...decided, [action]: true } : decided;
            if ((ITEM_ACTIONS as readonly string[]).includes(action) && item)
                CaseAccess.require(allowed(await access.decide(user, instance, { elementId: item.elementId, itemId: item.id })), action, true);
            else if (action === 'restart' || action === 'events')
                CaseAccess.require(allowed(await access.decide(user, instance)), action);
        });
        server.registrations.addModelCheck(modelCheck);
        server.registrations.addDecisionLookup((ref, folder) => {
            const name = /^(.+)\.security-policy$/.exec(ref)?.[1];
            return name ? { folder: path.join(folder, SECURITY_FOLDER), name } : null;
        });
    },
};
