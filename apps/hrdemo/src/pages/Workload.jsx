// Workload (docs/design/workload.md): a person's or a team's open work, as BPMN Server counts it (GET /api/v3/workload):
// the tasks they have and those offered to them, by when they are due (overdue, this week, later, no date), the oldest
// waiting, started and completed a week at a time; a team's, by member. No effort: the workflows do not know it. For HR
// Administrators and Managers (the delegate's mayViewWorkload lets them see anyone's).
import React, { useEffect, useState } from 'react';

const BANDS = [['overdue', 'Overdue'], ['thisWeek', 'Due this week'], ['later', 'Due later'], ['noDate', 'No date']];
const nameOf = e => `${e.firstName} ${e.lastName}`;
const userNameOf = e => String(e.email ?? '').split('@')[0];

export default function Workload() {
  const [people, setPeople] = useState([]);
  const [teams, setTeams] = useState([]);
  const [who, setWho] = useState(() => new URLSearchParams(location.search).get('of') ?? 'all');
  const [all, setAll] = useState(null);
  const [load, setLoad] = useState(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    fetch('/api/hr/employees').then(r => r.ok ? r.json() : []).then(list => setPeople(list.filter(e => e.status !== 'Terminated')));
    fetch('/api/hr/teams').then(r => r.ok ? r.json() : []).then(setTeams);
  }, []);
  // every team at once: a row each (one workload call a team)
  useEffect(() => {
    if (who !== 'all' || !teams.length) return;
    setAll(null); setProblem('');
    Promise.all(teams.map(t => fetch(`/api/v3/workload?group=${encodeURIComponent(`team:${t.teamId}`)}`)
      .then(r => r.ok ? r.json() : null).then(w => ({ team: t, w }))))
      .then(rows => setAll(rows.filter(r => r.w)));
  }, [who, teams]);
  useEffect(() => {
    setLoad(null); setProblem('');
    if (who === 'all') return;
    const [kind, ...rest] = who.split(':');
    const value = rest.join(':');
    fetch(`/api/v3/workload?${kind === 'user' ? 'user' : 'group'}=${encodeURIComponent(value)}`)
      .then(async r => { const body = await r.json().catch(() => ({})); if (!r.ok) throw new Error(body?.error?.message ?? `(${r.status})`); return body; })
      .then(setLoad).catch(e => setProblem(e.message));
  }, [who]);

  const team = load?.group && teams.find(t => `team:${t.teamId}` === load.group);
  const label = load?.user ? (people.find(p => userNameOf(p) === load.user) ? nameOf(people.find(p => userNameOf(p) === load.user)) : load.user)
    : team ? team.name : load?.group;
  const maxWeek = Math.max(1, ...(load?.trend ?? []).flatMap(w => [w.started, w.completed]));
  const memberName = userName => team?.members.find(m => m.userName === userName)?.name ?? userName;

  return (
    <>
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <h1>Workload</h1>
            <p>A person's or a team's open work in the workflows: what they have, what is offered to them, by when it is due. The workflows do not know effort, so it is counted in tasks.</p>
          </div>
          <select className="filter-select wl-who" value={who} onChange={e => setWho(e.target.value)} aria-label="Whose workload">
            <option value="all">All teams</option>
            <optgroup label="Teams">{teams.map(t => <option key={t.teamId} value={`group:team:${t.teamId}`}>{t.name}</option>)}</optgroup>
            <optgroup label="Groups">{['Manager', 'HR', 'Employee'].map(g => <option key={g} value={`group:${g}`}>{g}</option>)}</optgroup>
            <optgroup label="People">{people.map(p => <option key={p.employeeId} value={`user:${userNameOf(p)}`}>{nameOf(p)}</option>)}</optgroup>
          </select>
        </div>
      </div>
      <div className="page-body">
        {problem && <div className="card"><div className="card-body">{problem}</div></div>}
        {who === 'all' && (
          <div className="card">
            <div className="card-header">All teams</div>
            <div className="card-body">
              {!all ? <p>Counting…</p> : (
                <table className="data-table wl-all">
                  <thead><tr><th>Team</th><th>Lead</th><th>Open</th><th>Claimed</th><th>Not claimed</th><th>Overdue</th><th>Due this week</th><th>Due later</th><th>No date</th><th>Waiting longest</th></tr></thead>
                  <tbody>
                    {all.map(({ team, w }) => (
                      <tr key={team.teamId} className="wl-row" onClick={() => setWho(`group:team:${team.teamId}`)} title={`${team.name}'s workload`}>
                        <td><a href={`?of=group:team:${team.teamId}`} onClick={e => { e.preventDefault(); setWho(`group:team:${team.teamId}`); }}>{team.name}</a></td>
                        <td>{team.lead}</td>
                        <td><b>{w.open}</b></td><td>{w.claimed}</td><td>{w.unclaimed}</td>
                        <td className={w.bands.overdue ? 'wl-red' : ''}>{w.bands.overdue}</td>
                        <td className={w.bands.thisWeek ? 'wl-amber' : ''}>{w.bands.thisWeek}</td>
                        <td>{w.bands.later}</td><td>{w.bands.noDate}</td>
                        <td>{w.oldest[0] ? `${w.oldest[0].name} · ${w.oldest[0].waitingDays === 0 ? 'today' : `${w.oldest[0].waitingDays} days`}` : '—'}</td>
                      </tr>
                    ))}
                    <tr className="wl-total">
                      <td>All teams</td><td />
                      {['open', 'claimed', 'unclaimed'].map(k => <td key={k}><b>{all.reduce((n, r) => n + r.w[k], 0)}</b></td>)}
                      {['overdue', 'thisWeek', 'later', 'noDate'].map(k => <td key={k}>{all.reduce((n, r) => n + r.w.bands[k], 0)}</td>)}
                      <td />
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
        {who !== 'all' && !load && !problem && <p>Counting…</p>}
        {load && (
          <>
            <div className="wl-tiles">
              <div className="wl-tile"><div className="wl-n">{load.open}</div><div>open tasks · {label}</div></div>
              <div className="wl-tile"><div className="wl-n">{load.claimed}</div><div>{load.user ? 'assigned to them' : 'claimed by a member'}</div></div>
              <div className="wl-tile"><div className="wl-n">{load.user ? load.offered : load.unclaimed}</div><div>{load.user ? 'offered to them, not claimed' : 'not claimed yet'}</div></div>
              {BANDS.map(([key, text]) => (
                <div key={key} className={`wl-tile wl-${key}`}><div className="wl-n">{load.bands[key]}</div><div>{text}</div></div>
              ))}
            </div>
            <div className="detail-grid" style={{ marginTop: 16 }}>
              <div className="card">
                <div className="card-header">Waiting longest</div>
                <div className="card-body">
                  {load.oldest.length === 0 ? <p className="wl-none">Nothing waiting.</p> : (
                    <table className="data-table">
                      <thead><tr><th>Task</th><th>Workflow</th><th>{load.user ? 'How' : 'Who'}</th><th>Waiting</th><th>Due</th></tr></thead>
                      <tbody>
                        {load.oldest.map(t => (
                          <tr key={t.id}>
                            <td><a href={`/hr/workflow/ui/page/case-viewer?case=${encodeURIComponent(t.instanceId)}`}>{t.name}</a></td>
                            <td>{t.processName}</td>
                            <td>{t.held === 'claimed' ? (load.user ? 'assigned' : memberName(t.assignee)) : 'offered'}</td>
                            <td>{t.waitingDays === 0 ? 'today' : `${t.waitingDays} days`}</td>
                            <td>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
              <div className="card">
                <div className="card-header">Started and completed, by week</div>
                <div className="card-body">
                  <div className="wl-trend" role="img" aria-label="Tasks started and completed each of the last eight weeks">
                    {load.trend.map(w => (
                      <div key={w.week} className="wl-week" title={`week of ${w.week}: ${w.started} started, ${w.completed} completed`}>
                        <div className="wl-bars">
                          <div className="wl-bar wl-started" style={{ height: `${(w.started / maxWeek) * 100}%` }} />
                          <div className="wl-bar wl-completed" style={{ height: `${(w.completed / maxWeek) * 100}%` }} />
                        </div>
                        <div className="wl-wk">{w.week.slice(5)}</div>
                      </div>
                    ))}
                  </div>
                  <p className="wl-legend"><span className="wl-dot wl-started" /> started <span className="wl-dot wl-completed" /> completed</p>
                  {load.byMember && (
                    <table className="data-table" style={{ marginTop: 12 }}>
                      <thead><tr><th>Member</th><th>Claimed</th><th>Overdue</th></tr></thead>
                      <tbody>{load.byMember.map(m => <tr key={m.userName}><td>{memberName(m.userName)}</td><td>{m.claimed}</td><td>{m.overdue}</td></tr>)}</tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
