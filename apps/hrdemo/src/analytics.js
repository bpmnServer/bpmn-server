/**
 * The Analytics page's figures (pages/Analytics.jsx), from the cases BPMN Server lets this user see (/api/v3/instances)
 * and, for the running ones, their waiting tasks (/api/v3/instances/:id). Computed here, in the HR application: the
 * workflow server answers cases, the application decides what to count. A test checks it (analytics.test.mjs).
 */

const DAY = 24 * 60 * 60 * 1000;

/** Who sees Analytics: HR Administrators and Managers, whose work it is to follow the cases. */
export const mayOpenAnalytics = user => user?.role === 'HR Administrator' || user?.role === 'Manager';

const ended = status => status === 'end';
const running = status => status === 'running';

/** A duration, short: 45 min, 5 h, 3 days. */
export function duration(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  if (ms < 60 * 60 * 1000) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (ms < DAY) return `${Math.round(ms / 3600000)} h`;
  const days = Math.round(ms / DAY);
  return `${days} day${days === 1 ? '' : 's'}`;
}

/**
 * The figures, for cases (each { id, name, status, startedAt, endedAt, data? }) and the running ones' waiting tasks
 * (each { name, instanceId, process, startedAt, candidateGroups?, assignee? }), as of `now`, over the last `days`.
 */
export function analyze(cases, waiting = [], { now = Date.now(), days = 14 } = {}) {
  const real = cases.filter(c => !c.test);
  const time = c => new Date(c.startedAt).getTime();
  const took = c => new Date(c.endedAt).getTime() - time(c);
  const done = real.filter(c => ended(c.status) && c.endedAt);

  // each process: how many running, done, stopped, and how long a done one took on average
  const byProcess = new Map();
  for (const c of real) {
    const p = byProcess.get(c.name) ?? { name: c.name, running: 0, done: 0, other: 0, total: 0, took: [] };
    p.total++;
    if (running(c.status)) p.running++;
    else if (ended(c.status)) { p.done++; if (c.endedAt) p.took.push(took(c)); }
    else p.other++;
    byProcess.set(c.name, p);
  }
  const processes = [...byProcess.values()]
    .map(({ took: t, ...p }) => ({ ...p, average: t.length ? t.reduce((a, b) => a + b, 0) / t.length : null }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  // started each day, the last `days` days, today last
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const perDay = Array.from({ length: days }, (_, i) => {
    const from = today.getTime() - (days - 1 - i) * DAY;
    return { day: new Date(from).toISOString().slice(0, 10), started: real.filter(c => time(c) >= from && time(c) < from + DAY).length };
  });

  // leave requests: approved, rejected, still open (Leave Application's approval: A or Reject)
  const leave = real.filter(c => c.name === 'Leave Application');
  const leaves = {
    total: leave.length,
    approved: leave.filter(c => ended(c.status) && c.data?.approval === 'A').length,
    rejected: leave.filter(c => ended(c.status) && c.data?.approval === 'Reject').length,
    open: leave.filter(c => running(c.status)).length,
  };

  // the waiting tasks: by task, how many and the oldest; the longest waiting, first
  const age = t => now - new Date(t.startedAt).getTime();
  const byTask = new Map();
  for (const t of waiting) {
    const key = `${t.process} · ${t.name}`;
    const g = byTask.get(key) ?? { task: t.name, process: t.process, count: 0, oldest: 0 };
    g.count++; g.oldest = Math.max(g.oldest, age(t));
    byTask.set(key, g);
  }
  const longest = [...waiting].sort((a, b) => age(b) - age(a)).slice(0, 5).map(t => ({ ...t, waited: age(t) }));

  const recent = real.filter(c => time(c) >= today.getTime() - (days - 1) * DAY);
  return {
    totals: {
      cases: real.length,
      running: real.filter(c => running(c.status)).length,
      done: done.length,
      startedRecently: recent.length,
      average: done.length ? done.reduce((a, c) => a + took(c), 0) / done.length : null,
      waiting: waiting.length,
      overdue: waiting.filter(t => age(t) > 2 * DAY).length,
    },
    processes, perDay, leaves,
    tasks: [...byTask.values()].sort((a, b) => b.oldest - a.oldest),
    longest,
  };
}
