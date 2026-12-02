/**
 * Security policies, as the API and the pages ask them (docs/design/security-policies.md, SecurityPolicy.ts): who sees
 * a case, which of its data, and whether they may claim, complete, assign, restart or fire its start events. Off (every
 * answer full, and today's rules hold) until the application has `policies/security/` or SECURITY_POLICY=default.
 * The Access Control add-on asks it on the API's events (pre-query, pre-action); the pages ask it what to show.
 */
import fs from 'node:fs';
import { SecurityPolicy, FULL_ACCESS } from './SecurityPolicy.js';
import type { IAccess, ISecurityUser } from './SecurityPolicy.js';
import { anyRequestRules, requestAnswer, seeAllowRules } from '../rules/requests.js';

type SecureUser = { userName?: string; userGroups?: string[]; isAdmin(): boolean };

/** How many cases a list's page decides at once (CaseAccess.decideAll). */
export const DECIDE_AT_ONCE = 16;

/** A refused action: 403, with the rule that denied it. */
export class PolicyDenied extends Error {
    readonly status = 403;
    readonly code = 'POLICY_DENIED';
    constructor(action: string, access: IAccess) {
        const denying = access.rules.find(r => /^deny$/i.test(String(r.outputs?.[action] ?? '')));
        super(denying ? `Not allowed to ${action}: policy ${denying.policy}, rule ${denying.rule}` : `Not allowed to ${action}: no policy rule allows it`);
    }
}

/** A user as a policy sees them: administrators, the system, and security turned off are not asked. */
export function securityUser(user: SecureUser): ISecurityUser {
    return { userName: user?.userName, userGroups: user?.userGroups ?? [], unrestricted: !user || user.isAdmin() };
}

export class CaseAccess {
    private _policy: SecurityPolicy;
    constructor(readonly server) { }
    /** The models folder's policies. */
    get policy(): SecurityPolicy {
        const folder = this.server.configuration.definitionsPath;
        // the application's delegate: its decisionContext hook adds its facts (engine/DecisionContext.ts)
        if (this._policy?.definitionsPath !== folder) this._policy = new SecurityPolicy(folder, this.server.appDelegate);
        return this._policy;
    }
    /** Whether security decides here: the security tables (security/), or a policy's request rules (allow, deny). */
    get on(): boolean { return this.policy.on || this.rulesOn; }
    /** Whether a policy of the models folder answers requests (Policies' rules: `When someone asks to ...`). */
    get rulesOn(): boolean { return anyRequestRules(this.server.configuration?.definitionsPath); }

    /**
     * What this user may do with the case, or with one of its tasks (`task.elementId`): the security tables' answer (or
     * full access without them); then the policies' see rules: a deny hides the case, an allow shows it, and where a
     * policy allows only some, the others do not see it (as the case list's query says).
     */
    async decide(user: SecureUser, instance, task?: { elementId: string; itemId?: string }): Promise<IAccess> {
        let access = FULL_ACCESS;
        if (this.policy.on) {
            const errors: string[] = [];
            access = await this.policy.decide(securityUser(user), instance, task, errors);
            for (const error of errors) this.server.logger?.log?.(`security policy: ${error}`);
        }
        if (!this.rulesOn || !instance) return access;
        const asker = securityUser(user);
        if (asker.unrestricted) return access;
        const answer = await requestAnswer(this.server, asker, instance, 'see');
        const sees = answer?.answer === 'deny' ? false : answer?.answer === 'allow' ? true
            : !seeAllowRules(this.server.configuration?.definitionsPath, instance);
        if (!sees) return { ...access, see: 'none' };
        if (answer?.answer === 'allow' && access.see === 'none') return { ...access, see: 'full' };
        return access;
    }

    /**
     * The store's condition for the cases this user may see, from the policies (SecurityPolicy.seeQuery): a superset,
     * so a list reads fewer cases before asking the policy for each; null when off, or any case may be seen.
     */
    async seeQuery(user: SecureUser): Promise<object | null> {
        if (!this.policy.on) return null;
        const dir = this.server.configuration?.definitionsPath;
        let models: string[] = [];
        try { models = fs.readdirSync(dir).filter(f => f.endsWith('.bpmn')).map(f => f.slice(0, -'.bpmn'.length)); } catch { /* none */ }
        try { return await this.policy.seeQuery(securityUser(user), models); }
        catch (error) { this.server.logger?.log?.(`security policy: no narrowing: ${error?.message ?? error}`); return null; }
    }

    /** The cases this user sees (`see` not none), as they were given: decided several at once (decideAll). */
    async seen<T>(user: SecureUser, instances: T[]): Promise<T[]> {
        if (!this.on) return instances;
        const decided = await this.decideAll(user, instances.map(instance => ({ instance })));
        return instances.filter((_, i) => decided[i].see !== 'none');
    }

    /**
     * Each case (and task) decided, DECIDE_AT_ONCE at a time, in their order: a list's page asks them together, so an
     * application's decisionContext hook that waits (it asks another system) waits for several at once
     * (docs/docs/performance.md#security-policies).
     */
    async decideAll(user: SecureUser, entries: { instance: any; task?: { elementId: string; itemId?: string } }[]): Promise<IAccess[]> {
        const out: IAccess[] = new Array(entries.length);
        for (let i = 0; i < entries.length; i += DECIDE_AT_ONCE)
            await Promise.all(entries.slice(i, i + DECIDE_AT_ONCE).map(async (e, k) => { out[i + k] = await this.decide(user, e.instance, e.task); }));
        return out;
    }

    /** The cases of these tasks, by id: what a policy decides on (their items, data and model). */
    async casesOf(items: any[]): Promise<Map<string, any>> {
        const ids = [...new Set(items.map(i => i.instanceId).filter(Boolean))];
        if (!ids.length) return new Map();
        const found = await this.server.dataStore.findInstances({ id: { $in: ids } }, { projection: { id: 1, name: 1, data: 1, items: 1, tokens: 1, userName: 1 } });
        return new Map(found.map(i => [i.id, i]));
    }

    /** The waiting tasks this user may complete, as their cases' policies say (a task they are refused is left out). */
    async tasksAllowed<T extends { id?: string; instanceId?: string; elementId?: string }>(user: SecureUser, items: T[]): Promise<T[]> {
        if (!this.on) return items;
        const cases = await this.casesOf(items);
        const decided = await this.decideAll(user, items.map(item => ({ instance: cases.get(item.instanceId), task: { elementId: item.elementId, itemId: item.id } })));
        return items.filter((_, i) => decided[i].complete !== false);
    }

    /** A case's data as this access lets them read it; for a task, its own form's fields too. */
    data(instance, access: IAccess, taskElementId?: string): Record<string, any> {
        return this.policy.data(instance, access, taskElementId);
    }

    /**
     * Assigning the tasks a query finds (`assignment`: their assignee, candidates, dates): a person taking a task as
     * its assignee and nothing else is claiming it; any other change of who works on it is `assign`. Throws
     * PolicyDenied when a case's policy refuses it; without a rule, today's rule holds (the engine's: a part in it).
     */
    async requireAssignment(user: SecureUser, query, assignment: Record<string, any> = {}) {
        if (!this.on || !query) return;
        const who = ['assignee', 'candidateUsers', 'candidateGroups'].filter(f => f in assignment);
        if (!who.length) return;        // its dates, its priority: not who works on it
        const claim = who.length === 1 && who[0] === 'assignee' && assignment.assignee === user?.userName;
        const items = (await this.server.dataStore.findItems(query)).filter(i => i.status === 'wait');
        const cases = await this.casesOf(items);
        for (const item of items)
            CaseAccess.require(await this.decide(user, cases.get(item.instanceId), { elementId: item.elementId, itemId: item.id }), claim ? 'claim' : 'assign', true);
    }

    /**
     * The instance page's Assignment and access, and API v3's GET /instances/{id}/access: for each of its user tasks,
     * after the fact, who it was offered to, its assignee, what decided it (a policy's rule, or who reassigned it),
     * its assignment as the log tells it (offered, claimed, reassigned) and who completed it; and, while security
     * policies are on, the reverse of the case's policy (SecurityPolicy.whoMay): who may see the case, its data, and
     * who may claim, complete and assign each waiting task. `directory`: the people and roles to ask about.
     */
    async instanceAccess(instance, directory: { users?: { userName: string; userGroups?: string[] }[]; roles?: string[]; admins?: string[] } = {}) {
        const items: any[] = instance?.items ?? [];
        const logs: any[] = instance?.logs ?? [];
        const list = value => (Array.isArray(value) ? value : value == null || value === '' ? [] : String(value).split(',')).map(v => String(v).trim()).filter(Boolean);
        const why = l => (String(l.message || '').split('\nwhy:\n')[1] || '').replace(/^ {4}/gm, '').replace(/\s+/g, ' ').trim();
        /** Its assignment, said plainly: whom, and by what; then what changed it (claimed, reassigned) or what a policy failed to do. */
        const said = item => {
            const candidates = [...list(item.candidateUsers), ...list(item.candidateGroups)];
            const whom = item.assignee ? `Assigned to ${item.assignee}` : candidates.length ? `Offered to ${candidates.join(', ')}` : 'Offered to anyone';
            const by = item.assignment?.policy ? `by policy ${item.assignment.policy}, rule ${item.assignment.rule}`
                : item.assignment?.userName ? `by ${item.assignment.userName}, by hand`
                : item.assignee || candidates.length ? 'by the task itself (its assignee, candidates or lane)' : '';
            const notes = logs.filter(l => l?.type === 'decision' && l.seq === item.seq).flatMap(l => {
                const action = String(l.action ?? '');
                // the history's verbs (claimed: X; reassigned: whom, by Y), and the lines of before (is claimed by X; is reassigned by Y: whom)
                let m: RegExpExecArray | null;
                if ((m = /^claimed: (.+)$/.exec(action)) || (m = /^is claimed by (.+)$/.exec(action))) return [`Claimed by ${m[1]}`];
                if ((m = /^reassigned: (.+), by ([^,]+)$/.exec(action))) return [`Reassigned by ${m[2]}: ${m[1]}${why(l) ? ` (${why(l)})` : ''}`];
                if (/^is reassigned by /.test(action)) return [`Reassigned by ${action.replace(/^is reassigned by /, '')}${why(l) ? ` (${why(l)})` : ''}`];
                if (/^is not assigned by its policy/.test(action) && !item.assignment?.policy) return [`Its assignment policy gave no one (${why(l)}): the task itself decided`];
                return [];
            });
            return { whom, by, notes };
        };
        const tasks = items.filter(i => i.type === 'bpmn:UserTask').sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map(item => ({
            seq: item.seq, elementId: item.elementId, name: item.name, status: item.status, said: said(item),
            assignee: item.assignee ?? null, candidateUsers: list(item.candidateUsers), candidateGroups: list(item.candidateGroups),
            decidedBy: item.assignment?.policy ? `policy ${item.assignment.policy}, rule ${item.assignment.rule}`
                : item.assignment?.userName ? `reassigned by ${item.assignment.userName}` : null,
            // the Rationale's entries on its assignment: offered, assigned, claimed, reassigned, not assigned by its policy
            history: logs.filter(l => l?.type === 'decision' && l.seq === item.seq && /^is (offered|assigned|claimed|reassigned|not assigned)/.test(l.action ?? ''))
                .map(l => ({ action: l.action, why: (String(l.message || '').split('\nwhy:\n')[1] || '').replace(/^ {4}/gm, '').trim() })),
            completedBy: item.status === 'end' ? item.userName ?? null : null,
            who: [] as any[],
        }));
        if (!this.policy.on) return { on: false, cases: [], tasks };
        const answers = await this.policy.whoMay(instance, { ...directory, users: (directory.users ?? []).map(u => ({ userName: u.userName, userGroups: u.userGroups ?? [] })) });
        const dataOf = (access: IAccess) => access.data.all ? 'all' : [access.data.forms ? 'what forms entered' : null, ...access.data.paths].filter(Boolean).join(', ') || 'none';
        const rulesOf = (rules: IAccess['rules']) => [...new Set(rules.map(r => `${r.policy} ${r.rule}`))].join('; ');
        const cases = answers.map(a => ({ who: a.who, see: a.access.see, data: a.access.see === 'none' ? '' : dataOf(a.access),
            restart: a.access.restart, events: a.access.events, rules: rulesOf(a.access.rules) }));
        for (const task of tasks) {
            if (task.status !== 'wait') continue;
            task.who = answers.map(a => ({ who: a.who, ...a.tasks.find(t => t.seq === task.seq) }))
                .map(t => ({ who: t.who, offered: t.offered, claim: t.claim, complete: t.complete, assign: t.assign, rules: rulesOf(t.rules ?? []) }));
        }
        return { on: true, cases, tasks };
    }

    /** Throws PolicyDenied unless the action is allowed; `byDefault`: what it is without a rule (claim, complete, assign). */
    static require(access: IAccess, action: 'claim' | 'complete' | 'assign' | 'restart' | 'events', byDefault = false) {
        // a task they may not complete is not theirs to take either, unless a rule allows claiming it
        if (action === 'claim' && access.complete === false && access.claim !== true) throw new PolicyDenied('complete', access);
        const allowed = access[action];
        if (allowed === false || (allowed !== true && !byDefault)) throw new PolicyDenied(action, access);
    }
}
