/**
 * A case's timeline (docs/design/case-timeline.md §3): its steps over time, from its items (start, end) and its history
 * (the log's verbs: who had a task, from when; timers, reminders, denials) and the messages it sent (wf_notifications).
 * Plain data for the instance page to draw; nothing is stored.
 */
import { actionVerb } from '../addons/policies/rules/policies.js';   // not the entry: pages → performance → here would loop back through it

/** A stretch of a task's time: waiting (offered, no one has it) or working (someone has it), and who. */
export interface TimelineSegment { from: string; to: string; phase: 'waiting' | 'working'; who: string | null }
export interface TimelineBar {
    seq: number;
    itemId: string;
    elementId: string;
    name: string;
    type: string;
    status: string;
    from: string;
    to: string;
    /** still going: it runs to now */
    open: boolean;
    /** a user task: waiting and working; another step: its span alone */
    task: boolean;
    segments: TimelineSegment[];
    /** what the history said of it, in order: started, assigned, escalated, ended */
    said: { at: string; text: string }[];
}
export interface TimelineLane { key: string; label: string; bars: TimelineBar[] }
export interface TimelineMarker { at: string; verb: string; text: string; seq?: number; elementId?: string; why: string[]; status?: string }
export interface CaseTimeline { start: string; end: string; now: string; running: boolean; lanes: TimelineLane[]; markers: TimelineMarker[] }

/** The verbs that change who has a task. */
const HANDS = new Set(['assigned', 'offered', 'claimed', 'reassigned', 'escalated', 'taken back']);
/** The verbs that are a mark on the axis (the messages come from wf_notifications, with their fate). */
const MARKS = new Set(['timer set', 'timer fired', 'timer cancelled', 'timer dropped', 'escalated', 'due', 'late', 'denied', 'allowed', 'failed', 'not decided', 'hung']);

const iso = (d: any) => new Date(d).toISOString();
const ms = (d: any) => new Date(d).getTime();
const whyOf = (entry: any): string[] => (String(entry?.message ?? '').split('\nwhy:\n')[1] ?? '').split('\n').map(l => l.trim()).filter(Boolean);

/** Who a history line gives the task to, and whether that is someone working on it or an offer. */
function handTo(verb: string, rest: string): { phase: 'waiting' | 'working'; who: string | null } {
    const text = rest.trim();
    if (verb === 'offered') return { phase: 'waiting', who: text || null };
    if (verb === 'taken back') return { phase: 'waiting', who: null };
    if (verb === 'reassigned') {
        // reassigned: assigned to ed, and offered to Board, by mgr
        const whom = text.replace(/, by [^,]+$/, '');
        const person = /assigned to ([^,]+)/.exec(whom)?.[1];
        return person ? { phase: 'working', who: person.trim() } : { phase: 'waiting', who: /offered to (.+)$/.exec(whom)?.[1]?.trim() ?? null };
    }
    // assigned, claimed, escalated: the first name given
    return { phase: 'working', who: text.split(',')[0].trim() || null };
}

export function caseTimeline({ instance, items, logs, notifications = [], now = new Date() }:
    { instance: any; items: any[]; logs: any[]; notifications?: any[]; now?: Date }): CaseTimeline {
    const running = !instance?.endedAt && !['end', 'terminated', 'error'].includes(String(instance?.status ?? ''));
    const start = instance?.startedAt ?? items[0]?.startedAt ?? now;
    const lines = (logs ?? []).filter(l => l?.type === 'decision' && l.action).map(l => {
        const verb = actionVerb(l.action);
        return verb ? { at: l.date, seq: l.seq, verb, rest: String(l.action).slice(verb.length + 1), entry: l } : null;
    }).filter(Boolean) as { at: any; seq: number; verb: string; rest: string; entry: any }[];

    const lanes = new Map<string, TimelineLane>();
    let last = ms(start);
    // the steps, not the flows between them
    for (const item of [...items].filter(i => i.startedAt && i.type !== 'bpmn:SequenceFlow').sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))) {
        const open = !item.endedAt && running && ['wait', 'start'].includes(item.status);
        const from = ms(item.startedAt);
        const to = item.endedAt ? ms(item.endedAt) : open ? ms(now) : from;
        last = Math.max(last, to);
        const task = item.type === 'bpmn:UserTask';
        const said: { at: string; text: string }[] = [{ at: iso(from), text: 'started' }];
        const segments: TimelineSegment[] = [];
        if (task) {
            // who had it, from the history; a task assigned by its model (no line) is someone's from its start
            const hands = lines.filter(l => l.seq === item.seq && HANDS.has(l.verb) && ms(l.at) >= from - 1000 && ms(l.at) <= to + 1000)
                .sort((a, b) => ms(a.at) - ms(b.at));
            // a list, or a text (one name, or names with commas): a single group saved as "legal" is one name, not its letters
            const names = (v: any): string[] => v == null ? [] : Array.isArray(v) ? v.map(String) : String(v).split(',').map(n => n.trim()).filter(Boolean);
            const offered = [...names(item.candidateUsers), ...names(item.candidateGroups)].join(', ') || null;
            let phase: 'waiting' | 'working' = hands.length || !item.assignee ? 'waiting' : 'working';
            let who: string | null = phase === 'working' ? item.assignee : offered;
            let at = from;
            for (const h of hands) {
                const next = handTo(h.verb, h.rest);
                const t = Math.max(at, ms(h.at));
                if (t > at) segments.push({ from: iso(at), to: iso(t), phase, who });
                phase = next.phase; who = next.who ?? (next.phase === 'waiting' ? offered : who); at = t;
                said.push({ at: iso(t), text: `${h.verb}${h.rest ? `: ${h.rest.trim()}` : ''}` });
            }
            segments.push({ from: iso(at), to: iso(Math.max(at, to)), phase, who });
        }
        else segments.push({ from: iso(from), to: iso(to), phase: 'working', who: item.userName ?? null });
        if (item.endedAt) said.push({ at: iso(item.endedAt), text: `${item.status === 'end' ? 'ended' : item.status}${item.userName && task ? `, by ${item.userName}` : ''}` });
        const key = item.elementId;
        if (!lanes.has(key)) lanes.set(key, { key, label: item.name || item.elementId, bars: [] });
        lanes.get(key)!.bars.push({ seq: item.seq, itemId: item.id, elementId: item.elementId, name: item.name || item.elementId, type: item.type, status: item.status,
            from: iso(from), to: iso(to), open, task, segments, said });
    }

    const markers: TimelineMarker[] = lines.filter(l => MARKS.has(l.verb)).map(l => {
        const item = items.find(i => i.seq === l.seq);
        return { at: iso(l.at), verb: l.verb, text: `${l.verb}${l.rest ? `: ${l.rest.trim()}` : ''}`, seq: l.seq, elementId: item?.elementId, why: whyOf(l.entry) };
    });
    // the messages: reminders and notifications, with what became of each
    for (const n of notifications ?? []) {
        if (!n?.createdAt) continue;
        const verb = n.event === 'reminder' ? 'reminded' : 'notified';
        markers.push({ at: iso(n.createdAt), verb, text: `${verb}: ${(n.to ?? []).join(', ')}${n.subject ? ` (${n.subject})` : ''}`, elementId: n.elementId,
            why: [n.policy ? `policy ${n.policy}${n.rule ? `, rule "${n.rule}"` : ''}` : '', n.status === 'failed' ? `failed: ${n.error ?? ''}` : n.status === 'recorded' ? 'kept, not delivered' : 'delivered'].filter(Boolean),
            status: n.status });
    }
    markers.sort((a, b) => ms(a.at) - ms(b.at));
    for (const m of markers) last = Math.max(last, ms(m.at));

    const end = instance?.endedAt ? ms(instance.endedAt) : running ? Math.max(last, ms(now)) : last;
    return { start: iso(start), end: iso(Math.max(end, ms(start) + 1000)), now: iso(now), running, lanes: [...lanes.values()], markers };
}
