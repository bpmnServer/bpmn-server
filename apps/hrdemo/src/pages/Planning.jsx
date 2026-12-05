// Resource Planning (C:/bp/or-tools/design.md, section 14): who does how many hours of the open work, on which days.
// The work is OWF's open steps with their estimates; the people, skills and calendars are HR's; the plan is the
// OR-Tools service's (server/planning). Generate a plan, review it, approve it: the assignments are kept, and the next
// plan counts them; a locked assignment stays as it is when replanning.
import React, { useEffect, useMemo, useState } from 'react';

const short = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
  .then(async r => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? `(${r.status})`); return b; });

export default function Planning() {
  const [scope, setScope] = useState({ project: '', start: '', end: '', allowLate: false });
  const [data, setData] = useState(null);
  const [proposal, setProposal] = useState(null);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (s = scope) => {
    const q = new URLSearchParams(Object.entries({ project: s.project, start: s.start, end: s.end }).filter(([, v]) => v));
    return fetch('/api/hr/planning?' + q).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error); return b; })
      .then(d => { setData(d); setScope(x => ({ ...x, start: d.horizon.start, end: d.horizon.end })); })
      .catch(e => setSaid(e.message));
  };
  useEffect(() => { load(); }, []);

  async function generate() {
    setBusy(true); setSaid('');
    try { setProposal(await post('/api/hr/planning/plan', scope)); }
    catch (e) { setSaid(e.message); }
    finally { setBusy(false); }
  }
  async function apply() {
    setBusy(true);
    try {
      const r = await post('/api/hr/planning/approve', { planId: proposal.planId });
      setSaid(`Plan applied: ${r.added} assignments${r.cancelled ? `, ${r.cancelled} replaced` : ''}.`);
      setProposal(null); await load();
    } catch (e) { setSaid(e.message); setProposal(null); }
    finally { setBusy(false); }
  }
  async function toggleLock(a) {
    try { await post(`/api/hr/planning/assignments/${a.assignmentId}/lock`, { locked: !a.locked }); await load(); }
    catch (e) { setSaid(e.message); }
  }

  const dates = useMemo(() => data ? [...new Set(data.availability.map(r => r.date))].sort() : [], [data]);
  const people = useMemo(() => data ? data.resources : [], [data]);
  const stepOf = id => data?.steps.find(s => s.itemId === id);
  const skillName = id => data?.skills.find(s => s.skillId === id)?.name ?? id;
  const shown = proposal ? proposal.result.assignments : (data?.assignments ?? []);
  const cell = (employeeId, date) => {
    const row = data.availability.find(r => r.employeeId === employeeId && r.date === date);
    const hours = shown.filter(a => a.employeeId === employeeId && a.date === date);
    return { row, hours, total: hours.reduce((n, a) => n + a.hours, 0) };
  };

  if (!data) return <div className="page-body">{said || 'Reading the work and the people…'}</div>;
  const r = proposal?.result;
  return (
    <>
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h1>Resource Planning</h1>
            <p>Who does how many hours of the open work, on which days: the workflows' open steps, their estimates, HR's people, skills and calendars. Proposed by OR-Tools; nothing is kept until you approve it.</p>
          </div>
        </div>
      </div>
      <div className="page-body">
        <div className="card"><div className="card-body rp-controls">
          <label>Scope <select className="filter-select" value={scope.project} onChange={e => { const s = { ...scope, project: e.target.value }; setScope(s); setProposal(null); load(s); }}>
            <option value="">All projects</option>{data.projects.map(p => <option key={p.projectId} value={p.projectId}>{p.name}</option>)}</select></label>
          <label>From <input type="date" value={scope.start} onChange={e => setScope({ ...scope, start: e.target.value })} onBlur={() => load()} /></label>
          <label>To <input type="date" value={scope.end} onChange={e => setScope({ ...scope, end: e.target.value })} onBlur={() => load()} /></label>
          <label className="rp-check"><input type="checkbox" checked={scope.allowLate} onChange={e => setScope({ ...scope, allowLate: e.target.checked })} /> Allow work after its due date</label>
          <button className="btn btn-primary" disabled={busy} onClick={generate}>{data.assignments.length ? 'Reschedule' : 'Generate Plan'}</button>
          {proposal && <button className="btn btn-primary rp-apply" disabled={busy} onClick={apply}>Approve and Apply</button>}
          {proposal && <button className="btn" disabled={busy} onClick={() => setProposal(null)}>Discard</button>}
        </div></div>
        {said && <p className="rp-said" role="status">{said}</p>}

        {r && (
          <div className="wl-tiles" style={{ marginTop: 12 }}>
            <div className="wl-tile"><div className="wl-n">{r.summary.requiredHours}</div><div>hours of work</div></div>
            <div className="wl-tile"><div className="wl-n">{r.summary.allocatedHours}</div><div>hours planned</div></div>
            <div className={`wl-tile ${r.summary.unallocatedHours ? 'wl-overdue' : ''}`}><div className="wl-n">{r.summary.unallocatedHours}</div><div>hours unallocated</div></div>
            <div className="wl-tile"><div className="wl-n rp-status">{r.status}</div><div>{r.solver}</div></div>
          </div>
        )}

        <div className="card" style={{ marginTop: 12 }}>
          <div className="card-header">{proposal ? 'Proposed plan' : 'Resource calendar'}: hours each day ({proposal ? 'proposed' : 'committed'} / available)</div>
          <div className="card-body rp-scroll">
            <table className="data-table rp-grid">
              <thead><tr><th>Who</th><th>Skills</th>{dates.map(d => <th key={d}>{short(d)}</th>)}</tr></thead>
              <tbody>
                {people.map(p => (
                  <tr key={p.employeeId}>
                    <td>{data.names[p.employeeId]}</td>
                    <td className="rp-skills">{p.skills.map(skillName).join(', ')}</td>
                    {dates.map(d => {
                      const c = cell(p.employeeId, d);
                      const off = !c.row || c.row.capacityHours === 0;
                      return <td key={d} className={`rp-cell${off ? ' rp-off' : ''}${c.total ? ' rp-busy' : ''}`}
                        title={c.hours.map(a => `${a.hours}h ${skillName(a.skillId)} · ${stepOf(a.itemId)?.name ?? a.itemId}`).join('\n')}>
                        {off ? (c.row?.absenceHours ? 'away' : '') : `${c.total || ''}${c.total ? ' / ' : ''}${c.row.availableHours + (proposal ? 0 : 0)}`}
                      </td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="detail-grid" style={{ marginTop: 12 }}>
          <div className="card">
            <div className="card-header">Work to plan ({data.demand.reduce((n, d) => n + d.hours, 0)} hours)</div>
            <div className="card-body">
              {data.demand.length === 0 ? <p className="wl-none">No open step with an estimate here. Start work on a project (Projects › a part › Start work).</p> : (
                <table className="data-table">
                  <thead><tr><th>Step</th><th>Where</th><th>Skill</th><th>Hours</th><th>Due</th></tr></thead>
                  <tbody>{data.demand.map(d => { const s = stepOf(d.itemId); return (
                    <tr key={d.demandId}><td>{s?.name} <span className="pw-kind">{s?.processId}</span></td><td>{s?.where ?? '—'}</td>
                      <td>{skillName(d.skillId)}</td><td>{d.hours}</td><td>{d.dueDate ?? '—'}</td></tr>); })}</tbody>
                </table>
              )}
              {r?.unallocatedDemand?.length > 0 && (<>
                <div className="field-label" style={{ marginTop: 12 }}>Not allocated: no one with the skill has the hours</div>
                <table className="data-table"><tbody>{r.unallocatedDemand.map(u => (
                  <tr key={u.demandId} className="rp-unalloc"><td>{stepOf(u.itemId)?.name}</td><td>{skillName(u.skillId)}</td><td>{u.hours} h</td></tr>))}</tbody></table>
              </>)}
            </div>
          </div>
          <div className="card">
            <div className="card-header">{proposal ? 'Proposed assignments' : 'Committed assignments'}</div>
            <div className="card-body">
              {shown.length === 0 ? <p className="wl-none">{proposal ? 'Nothing could be planned.' : 'None yet: Generate Plan, then Approve and Apply.'}</p> : (
                <table className="data-table">
                  <thead><tr><th>Who</th><th>Step</th><th>Skill</th><th>Day</th><th>Hours</th>{!proposal && <th>Lock</th>}</tr></thead>
                  <tbody>{shown.map((a, i) => (
                    <tr key={a.assignmentId ?? i}><td>{data.names[a.employeeId]}</td><td>{stepOf(a.itemId)?.name ?? a.itemId}</td><td>{skillName(a.skillId)}</td>
                      <td>{short(a.date)}</td><td>{a.hours}</td>
                      {!proposal && <td><button className={`btn-icon${a.locked ? ' rp-locked' : ''}`} title={a.locked ? 'Locked: a replan keeps it' : 'Lock it'} onClick={() => toggleLock(a)}>{a.locked ? '🔒' : '🔓'}</button></td>}</tr>))}</tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
