import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyze, duration } from '../analytics';

const PAGES = 5;          // at most 5 pages of 200 cases
const DETAILS = 100;      // the cases read one by one (details), at most

/** The cases this user may see, a page at a time (BPMN Server's /api/v3/instances). */
async function allCases() {
  const cases = [];
  let cursor;
  for (let page = 0; page < PAGES; page++) {
    const r = await fetch(`/api/v3/instances?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r.ok) throw new Error(`The workflow server answered ${r.status}`);
    const { items, next } = await r.json();
    cases.push(...items);
    if (!next) break;
    cursor = next;
  }
  return cases;
}

/**
 * The cases' details (/api/v3/instances/:id), for what the list does not carry: the running ones' waiting tasks, and
 * the leave requests' outcome (their data). At most DETAILS of them, the running first.
 */
async function details(cases) {
  const wanted = cases.filter(c => !c.test && (c.status === 'running' || c.name === 'Leave Application'))
    .sort((a, b) => (a.status === 'running' ? 0 : 1) - (b.status === 'running' ? 0 : 1)).slice(0, DETAILS);
  const read = await Promise.all(wanted.map(c => fetch(`/api/v3/instances/${encodeURIComponent(c.id)}`).then(r => (r.ok ? r.json() : null), () => null)));
  const byId = new Map(read.filter(Boolean).map(d => [d.id, d]));
  const waiting = [...byId.values()].filter(d => d.status === 'running').flatMap(d => (d.items ?? [])
    .filter(i => i.status === 'wait' && i.type === 'bpmn:UserTask')
    .map(i => ({ name: i.name || i.elementId, process: d.name, instanceId: d.id, startedAt: i.startedAt, assignee: i.assignee, candidateGroups: i.candidateGroups })));
  return { cases: cases.map(c => (byId.get(c.id)?.data ? { ...c, data: byId.get(c.id).data } : c)), waiting };
}

const caseLink = id => `/workflow/instanceDetails?id=${encodeURIComponent(id)}`;

function Bar({ value, of, color = 'var(--color-primary)' }) {
  return (
    <div style={{ width: 140, height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${of ? (value / of) * 100 : 0}%`, background: color, borderRadius: 4 }} />
    </div>
  );
}

/**
 * Analytics: how the workflows are doing, for HR Administrators and Managers. The cases BPMN Server lets them see, as
 * its API answers them; the figures computed here (src/analytics.js).
 */
export default function Analytics() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    (async () => {
      const { cases, waiting } = await details(await allCases());
      if (current) setResult(analyze(cases, waiting));
    })().catch(e => current && setError(e.message));
    return () => { current = false; };
  }, []);

  const header = (
    <div className="page-header">
      <h1>Analytics</h1>
      <p>How the workflows are doing: the cases you may see, and the tasks waiting in them</p>
    </div>
  );
  if (error) return <>{header}<div className="page-body"><div className="card"><div className="card-body">Not available: {error}</div></div></div></>;
  if (!result) return <>{header}<div className="page-body">Loading...</div></>;

  const { totals, processes, perDay, leaves, tasks, longest } = result;
  const most = Math.max(1, ...perDay.map(d => d.started));
  const biggest = Math.max(1, ...processes.map(p => p.total));
  const decided = leaves.approved + leaves.rejected;

  return (
    <>
      {header}
      <div className="page-body">
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="stat-label">Cases</div>
            <div className="stat-value">{totals.cases}</div>
            <div className="stat-sub">{totals.startedRecently} started in the last {perDay.length} days</div>
          </div>
          <div className="stat-card info">
            <div className="stat-label">Running</div>
            <div className="stat-value">{totals.running}</div>
            <div className="stat-sub">{totals.done} completed</div>
          </div>
          <div className="stat-card success">
            <div className="stat-label">Average Time</div>
            <div className="stat-value">{duration(totals.average)}</div>
            <div className="stat-sub">from start to done</div>
          </div>
          <div className="stat-card warning">
            <div className="stat-label">Tasks Waiting</div>
            <div className="stat-value">{totals.waiting}</div>
            <div className="stat-sub">{totals.overdue} waiting over 2 days</div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">Cases by Process</div>
            <div className="card-body">
              {processes.length === 0 && <span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>No cases yet.</span>}
              {processes.map(p => (
                <div key={p.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <span style={{ fontSize: 14 }}>
                    {p.name}
                    <small style={{ display: 'block', color: 'var(--color-text-secondary)' }}>
                      {p.running} running · {p.done} done{p.other ? ` · ${p.other} stopped` : ''}{p.average != null ? ` · ${duration(p.average)} on average` : ''}
                    </small>
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Bar value={p.total} of={biggest} />
                    <span style={{ fontSize: 14, fontWeight: 600, minWidth: 24, textAlign: 'right' }}>{p.total}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">Cases Started, Last {perDay.length} Days</div>
            <div className="card-body">
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140 }} role="img"
                aria-label={perDay.map(d => `${d.day}: ${d.started}`).join(', ')}>
                {perDay.map(d => (
                  <div key={d.day} title={`${d.day}: ${d.started}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                    <div style={{ height: `${(d.started / most) * 100}%`, minHeight: d.started ? 4 : 1, background: d.started ? 'var(--color-primary)' : '#e2e8f0', borderRadius: '3px 3px 0 0' }} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 6 }}>
                <span>{perDay[0]?.day}</span><span>today</span>
              </div>

              <div style={{ marginTop: 20, fontSize: 14, fontWeight: 600 }}>Leave Requests</div>
              {[['Approved', leaves.approved, 'var(--color-success)'], ['Rejected', leaves.rejected, 'var(--color-danger, #dc2626)'], ['Open', leaves.open, 'var(--color-warning)']].map(([label, n, color]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0' }}>
                  <span style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />{label}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Bar value={n} of={Math.max(1, leaves.total)} color={color} />
                    <span style={{ fontSize: 14, fontWeight: 600, minWidth: 24, textAlign: 'right' }}>{n}</span>
                  </div>
                </div>
              ))}
              {decided > 0 && <small style={{ color: 'var(--color-text-secondary)' }}>{Math.round((leaves.approved / decided) * 100)}% of the decided requests approved</small>}
            </div>
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 24 }}>
          <div className="card">
            <div className="card-header">Waiting Tasks</div>
            <div className="card-body" style={{ padding: 0 }}>
              <table className="data-table">
                <thead><tr><th>Task</th><th>Process</th><th>Waiting</th><th>Longest</th></tr></thead>
                <tbody>
                  {tasks.length === 0 && <tr><td colSpan={4}>No task is waiting.</td></tr>}
                  {tasks.map(t => (
                    <tr key={`${t.process}·${t.task}`}><td>{t.task}</td><td>{t.process}</td><td>{t.count}</td><td>{duration(t.oldest)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">Waiting Longest</div>
            <div className="card-body" style={{ padding: 0 }}>
              <table className="data-table">
                <thead><tr><th>Task</th><th>For</th><th>Waiting</th></tr></thead>
                <tbody>
                  {longest.length === 0 && <tr><td colSpan={3}>No task is waiting.</td></tr>}
                  {longest.map(t => (
                    <tr key={`${t.instanceId}·${t.name}`}>
                      <td><Link to={caseLink(t.instanceId)}>{t.name}</Link><small style={{ display: 'block', color: 'var(--color-text-secondary)' }}>{t.process}</small></td>
                      <td>{t.assignee || (t.candidateGroups ?? []).join(', ') || 'anyone'}</td>
                      <td>{duration(t.waited)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
