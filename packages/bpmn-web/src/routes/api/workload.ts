/*
 * Workload (3.9, docs/design/workload.md): a person's or a team's open work, from what the tasks already have: who has
 * each (its assignee, or the users and groups it is offered to), when it is due (dueDate), how long it has waited
 * (startedAt). No effort: OWF does not know it. Counted over all of that person's or team's tasks (their tenant's): who
 * may ask is the application's to say: its user manager's mayViewWorkload (the host's: it signs people in, and it is there
 * when the engine runs apart), else its delegate's (an embedded engine); by default themselves, a group they are in (a
 * team), and administrators.
 *
 *   person: the tasks assigned to them (claimed), and those offered to them that no one has claimed (offered)
 *   team (a group, `team:web`): the tasks offered to it: claimed (by whom: byMember) and not yet claimed (unclaimed)
 *   bands: overdue, due this week (the next 7 days), due later, no date; the oldest waiting; started and completed a week
 *   at a time, the last 8 weeks
 */
import { isAdminGroups } from '../../userAccess/roles.js';

export class WorkloadError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

const DAY = 24 * 60 * 60 * 1000;
const WEEKS = 8;
const OLDEST = 10;
const time = (value: any): number | null => { const t = value ? new Date(value).getTime() : NaN; return Number.isFinite(t) ? t : null; };
const list = (value: any): string[] => Array.isArray(value) ? value.map(String) : typeof value === 'string' && value ? value.split(',').map(s => s.trim()).filter(Boolean) : [];
/** The Monday a time is in (UTC), as a date: the week's name. */
const weekOf = (t: number) => { const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10); };

export interface WorkloadAsker { userName: string; userGroups: string[]; tenantId?: string | null }
export interface Directory { users: { userName: string; userGroups?: string[] }[] }

export class WorkloadOperations {
    constructor(readonly server: any) { }

    /**
     * Whether `asker` may see this workload: the application says (its user manager's mayViewWorkload, else its delegate's),
     * else themselves, their groups, administrators. `userManager`: the host's, of the request.
     */
    async mayView(asker: WorkloadAsker, of: { user?: string; group?: string }, userManager?: any): Promise<boolean> {
        for (const rule of [userManager, this.server.appDelegate]) {
            if (typeof rule?.mayViewWorkload !== 'function') continue;
            const said = await rule.mayViewWorkload(asker, of);
            if (typeof said === 'boolean') return said;
        }
        if (isAdminGroups(asker.userGroups)) return true;
        if (of.user) return of.user === asker.userName;
        return !!of.group && asker.userGroups.includes(of.group);
    }

    async of(asker: WorkloadAsker, of: { user?: string; group?: string }, directory: Directory, { now = Date.now(), userManager }: { now?: number; userManager?: any } = {}) {
        const user = of.user ? String(of.user) : '';
        const group = of.group ? String(of.group) : '';
        if (!!user === !!group) throw new WorkloadError(400, 'BAD_WORKLOAD', 'Ask for one person (user=) or one team or group (group=)');
        if (!(await this.mayView(asker, { ...(user ? { user } : { group }) }, userManager)))
            throw new WorkloadError(403, 'NOT_YOURS', `You may not see ${user ? `${user}'s` : `${group}'s`} workload`);

        // the user tasks of the asker's tenant, waiting and done (the store's, not narrowed to the asker: counts of their work)
        const tenant = asker.tenantId ? { tenantId: asker.tenantId } : {};
        const items = (await this.server.dataStore.findItems({ 'items.type': 'bpmn:UserTask', ...tenant }, { lean: true }))
            .filter((i: any) => i.type === 'bpmn:UserTask');
        const groupsOf = (name: string) => directory.users.find(u => u.userName === name)?.userGroups ?? [];
        const members = group ? directory.users.filter(u => (u.userGroups ?? []).includes(group)).map(u => u.userName) : [];
        const personGroups = user ? groupsOf(user) : [];

        // which tasks are this workload's, and how each is held: claimed (assigned) or offered (no one has it yet)
        const mine = (i: any): 'claimed' | 'offered' | null => {
            if (user) {
                if (i.assignee === user) return 'claimed';
                if (!i.assignee && (list(i.candidateUsers).includes(user) || list(i.candidateGroups).some(g => personGroups.includes(g)))) return 'offered';
                return null;
            }
            if (!list(i.candidateGroups).includes(group)) return null;
            return i.assignee ? 'claimed' : 'offered';
        };
        const open = items.filter((i: any) => i.status === 'wait').map((i: any) => ({ item: i, held: mine(i) })).filter(x => x.held);

        const bands = { overdue: 0, thisWeek: 0, later: 0, noDate: 0 };
        for (const { item } of open) {
            const due = time(item.dueDate);
            if (due === null) bands.noDate++;
            else if (due < now) bands.overdue++;
            else if (due < now + 7 * DAY) bands.thisWeek++;
            else bands.later++;
        }
        const oldest = [...open].sort((a, b) => (time(a.item.startedAt) ?? now) - (time(b.item.startedAt) ?? now)).slice(0, OLDEST).map(({ item, held }) => ({
            id: item.id, name: item.name || item.elementId, processName: item.processName, instanceId: item.instanceId, held,
            assignee: item.assignee ?? null, startedAt: item.startedAt ?? null, dueDate: item.dueDate ?? null,
            waitingDays: Math.max(0, Math.floor((now - (time(item.startedAt) ?? now)) / DAY)),
        }));

        // the trend: the tasks of this workload started, and completed (a person: by them), a week at a time
        const weeks: { week: string; started: number; completed: number }[] = [];
        for (let w = WEEKS - 1; w >= 0; w--) weeks.push({ week: weekOf(now - w * 7 * DAY), started: 0, completed: 0 });
        const at = (week: string) => weeks.find(x => x.week === week);
        for (const i of items) {
            const ours = user ? (i.assignee === user || i.userName === user || mine(i) !== null) : list(i.candidateGroups).includes(group);
            if (!ours) continue;
            const started = time(i.startedAt);
            if (started !== null) { const w = at(weekOf(started)); if (w) w.started++; }
            const ended = time(i.endedAt);
            if (i.status === 'end' && ended !== null && (!user || i.userName === user)) { const w = at(weekOf(ended)); if (w) w.completed++; }
        }

        const byMember = group ? members.map(name => {
            const theirs = open.filter(x => x.item.assignee === name);
            return { userName: name, claimed: theirs.length, overdue: theirs.filter(x => { const d = time(x.item.dueDate); return d !== null && d < now; }).length };
        }) : undefined;
        return {
            ...(user ? { user } : { group, members }), at: new Date(now).toISOString(),
            open: open.length,
            claimed: open.filter(x => x.held === 'claimed').length,
            [user ? 'offered' : 'unclaimed']: open.filter(x => x.held === 'offered').length,
            bands, oldest, trend: weeks, ...(byMember ? { byMember } : {}),
        };
    }
}
