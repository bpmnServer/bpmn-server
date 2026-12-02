/**
 * Performance (docs/design/scheduling-performance.md §4): how long cases and their steps take, across all cases, over a
 * time range. Computed on request in the server from the cases that ended in the range and those running now (at most
 * `cap`; the report says when it was reached); a task's waiting and working time from its case's history, as the
 * case's timeline reads it (caseTimeline.ts). Nothing is stored.
 */
import { caseTimeline } from './caseTimeline.js';

export interface PerformanceQuery { from: Date; to?: Date; model?: string | null; includeTests?: boolean; cap?: number }
/** A duration's spread: how many, the median, the 90th percentile (milliseconds). */
export interface Spread { n: number; median: number | null; p90: number | null }
export interface ModelPerformance {
    model: string;
    started: number;
    finished: number;
    /** ended another way: cancelled, terminated, failed */
    stopped: number;
    running: number;
    duration: Spread;
    /** finished per period, oldest first */
    trend: number[];
}
export interface StepPerformance {
    model: string;
    elementId: string;
    name: string;
    type: string;
    done: number;
    /** a user task: before someone had it, while someone had it; else null */
    waiting: Spread | null;
    working: Spread | null;
    total: Spread;
    open: number;
    /** the oldest still open: how long it has waited (milliseconds) */
    oldest: number | null;
    /** of those done with a due date, how many by it */
    onTime: { due: number; met: number };
    escalated: number;
}
export interface PerformanceReport {
    from: string;
    to: string;
    model: string | null;
    cases: number;
    /** the cap was reached: the newest `cap` cases counted */
    capped: boolean;
    periods: { from: string; to: string }[];
    models: ModelPerformance[];
    steps: StepPerformance[];
}

const STEP_TYPES = new Set(['bpmn:UserTask', 'bpmn:ServiceTask', 'bpmn:ScriptTask', 'bpmn:SendTask', 'bpmn:ReceiveTask', 'bpmn:BusinessRuleTask', 'bpmn:ManualTask', 'bpmn:Task', 'bpmn:CallActivity', 'bpmn:SubProcess']);
const ms = (d: any) => new Date(d).getTime();

/** The median and the 90th percentile of some durations (nearest rank). */
export function spread(values: number[]): Spread {
    const v = values.filter(x => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
    const at = (p: number) => v.length ? v[Math.min(v.length - 1, Math.max(0, Math.ceil(p * v.length) - 1))] : null;
    return { n: v.length, median: at(0.5), p90: at(0.9) };
}

/** A test run's case (the Test tab's, a scenario's): left out unless asked for. */
const isTest = (instance: any) => String(instance?.id ?? '').startsWith('test-');

/** Periods for the trend: about ten, of whole days, over the range. */
function periodsOf(from: number, to: number): { from: number; to: number }[] {
    const day = 86400000;
    const days = Math.max(1, Math.ceil((to - from) / day));
    const size = days <= 14 ? day : days <= 98 ? 7 * day : Math.ceil(days / 10) * day;
    const out: { from: number; to: number }[] = [];
    for (let at = from; at < to; at += size) out.push({ from: at, to: Math.min(to, at + size) });
    return out;
}

export async function performanceReport(server: any, query: PerformanceQuery, now = new Date()): Promise<PerformanceReport> {
    const to = query.to ?? now, from = query.from;
    const cap = query.cap ?? 5000;
    const filter: any = { $or: [{ endedAt: { $gte: from, $lte: to } }, { status: 'running' }] };
    if (query.model) filter.name = query.model;
    const found = await server.dataStore.findInstances(filter, { projection: { source: 0, svg: 0, savePoints: 0 }, sort: { startedAt: -1 }, limit: cap + 1 });
    const capped = found.length > cap;
    const cases = found.slice(0, cap).filter((i: any) => query.includeTests || !isTest(i));

    const periods = periodsOf(ms(from), ms(to));
    const models = new Map<string, { started: number; finished: number; stopped: number; running: number; durations: number[]; trend: number[] }>();
    const steps = new Map<string, { model: string; elementId: string; name: string; type: string; waiting: number[]; working: number[]; total: number[];
        open: number; oldest: number | null; due: number; met: number; escalated: number }>();

    for (const instance of cases) {
        const name = instance.name ?? '(no name)';
        if (!models.has(name)) models.set(name, { started: 0, finished: 0, stopped: 0, running: 0, durations: [], trend: periods.map(() => 0) });
        const m = models.get(name)!;
        const running = instance.status === 'running';
        if (instance.startedAt && ms(instance.startedAt) >= ms(from)) m.started++;
        if (running) m.running++;
        else if (instance.endedAt && ms(instance.endedAt) >= ms(from) && ms(instance.endedAt) <= ms(to)) {
            if (instance.status === 'end') {
                m.finished++;
                if (instance.startedAt) m.durations.push(ms(instance.endedAt) - ms(instance.startedAt));
                const p = periods.findIndex(p => ms(instance.endedAt) >= p.from && ms(instance.endedAt) <= p.to);
                if (p >= 0) m.trend[p]++;
            }
            else m.stopped++;
        }

        // its steps: done in the range, or open now; a task's waiting and working from its history
        const items = (instance.items ?? []).filter((i: any) => STEP_TYPES.has(i.type) && i.startedAt);
        if (!items.length) continue;
        const timeline = caseTimeline({ instance, items, logs: instance.logs ?? [], now });
        const bars = new Map(timeline.lanes.flatMap(l => l.bars).map(b => [b.itemId, b]));
        for (const item of items) {
            const key = `${name}\u0000${item.elementId}`;
            if (!steps.has(key)) steps.set(key, { model: name, elementId: item.elementId, name: item.name || item.elementId, type: item.type,
                waiting: [], working: [], total: [], open: 0, oldest: null, due: 0, met: 0, escalated: 0 });
            const s = steps.get(key)!;
            const isOpen = running && ['wait', 'start'].includes(item.status) && !item.endedAt;
            if (isOpen) {
                s.open++;
                const age = ms(now) - ms(item.startedAt);
                s.oldest = Math.max(s.oldest ?? 0, age);
                continue;
            }
            if (!item.endedAt || ms(item.endedAt) < ms(from) || ms(item.endedAt) > ms(to)) continue;
            s.total.push(ms(item.endedAt) - ms(item.startedAt));
            const bar = bars.get(item.id);
            if (item.type === 'bpmn:UserTask' && bar) {
                // a task with no history of who had it counts in the total only
                const told = bar.said.some(l => /^(offered|assigned|claimed|reassigned|escalated)/.test(l.text));
                if (told || item.assignee) {
                    const sum = (phase: string) => bar.segments.filter(x => x.phase === phase).reduce((a, x) => a + ms(x.to) - ms(x.from), 0);
                    s.waiting.push(sum('waiting'));
                    s.working.push(sum('working'));
                }
                if (bar.said.some(l => /^escalated/.test(l.text))) s.escalated++;
            }
            if (item.dueDate) { s.due++; if (ms(item.endedAt) <= ms(item.dueDate)) s.met++; }
        }
    }

    return {
        from: new Date(from).toISOString(), to: new Date(to).toISOString(), model: query.model ?? null, cases: cases.length, capped,
        periods: periods.map(p => ({ from: new Date(p.from).toISOString(), to: new Date(p.to).toISOString() })),
        models: [...models.entries()].map(([model, m]) => ({ model, started: m.started, finished: m.finished, stopped: m.stopped, running: m.running, duration: spread(m.durations), trend: m.trend }))
            .sort((a, b) => (b.finished + b.running) - (a.finished + a.running) || a.model.localeCompare(b.model)),
        steps: [...steps.values()].map(s => ({ model: s.model, elementId: s.elementId, name: s.name, type: s.type, done: s.total.length,
            waiting: s.type === 'bpmn:UserTask' && s.waiting.length ? spread(s.waiting) : null, working: s.type === 'bpmn:UserTask' && s.working.length ? spread(s.working) : null,
            total: spread(s.total), open: s.open, oldest: s.oldest, onTime: { due: s.due, met: s.met }, escalated: s.escalated }))
            .sort((a, b) => a.model.localeCompare(b.model) || (b.total.median ?? 0) - (a.total.median ?? 0)),
    };
}
