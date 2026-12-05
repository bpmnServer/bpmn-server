// A project's work (3.9, from the Project Work prototype): its breakdown, who is responsible for what on each part (set there,
// or inherited from a part above, or the project), and its work started there. The HR application's (server/projectWork.js);
// the workflows ask it who does each step (the policy ProjectRole), so the tasks go to whoever is responsible here.
import React, { useEffect, useState } from 'react';

const PROCESSES = [
  { name: 'Scope Approval', what: 'The Business Owner approves the scope; the Project Manager plans the work.' },
  { name: 'Deliver Work Package', what: 'The Delivery Team designs, builds and tests it; the Reviewer reviews; the Business Owner accepts.' },
];

function Tree({ node, chosen, onChoose, depth = 0 }) {
  return (
    <>
      <div className={`pw-node${chosen === node.partId ? ' pw-chosen' : ''}`} style={{ paddingLeft: 8 + depth * 16 }}
        onClick={() => onChoose(node.partId)} role="button" tabIndex={0} data-part={node.partId ?? ''}
        onKeyDown={e => { if (e.key === 'Enter') onChoose(node.partId); }}>
        {node.parts.length ? '▾ ' : '• '}{node.name}
      </div>
      {node.parts.map(child => <Tree key={child.partId} node={child} chosen={chosen} onChoose={onChoose} depth={depth + 1} />)}
    </>
  );
}

const find = (node, partId) => node.partId === partId ? node : node.parts.map(p => find(p, partId)).find(Boolean);
const whereFrom = (work, partId) => partId ? find(work.root, partId)?.name ?? partId : 'the project';

/** The shell's Task List on a part (none: the whole project), its Project work queue: #target=<projectId>/<partId>. */
export const tasksLink = (projectId, partId) =>
  '/ui/#frame?' + new URLSearchParams({ to: `/ui/tasks/#target=${projectId}/${partId ?? ''}`, title: 'Tasks' });

export default function ProjectWork({ projectId }) {
  const [work, setWork] = useState(null);
  const [teams, setTeams] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const [loads, setLoads] = useState({});

  useEffect(() => {
    fetch(`/api/hr/projects/${projectId}/work`).then(r => r.ok ? r.json() : null).then(setWork);
    fetch('/api/hr/teams').then(r => r.ok ? r.json() : []).then(list => {
      setTeams(list);
      // each team's open work (GET /api/v3/workload): its count beside it; none when this person may not see it
      for (const t of list)
        fetch(`/api/v3/workload?group=${encodeURIComponent(`team:${t.teamId}`)}`).then(r => r.ok ? r.json() : null)
          .then(w => w && setLoads(l => ({ ...l, [t.teamId]: w })));
    });
  }, [projectId, said]);

  if (!work) return null;
  const node = find(work.root, chosen) ?? work.root;

  async function start(process) {
    setBusy(true); setSaid('');
    try {
      const data = { projectId, partId: chosen ?? '', title: `${process} · ${node.name}` };
      const r = await fetch(`/api/v3/processes/${encodeURIComponent(process)}/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) });
      const answer = await r.json().catch(() => ({}));
      if (!r.ok) { setSaid(answer?.error?.message ?? `The workflow refused this (${r.status})`); return; }
      window.dispatchEvent(new Event('workflow-changed'));
      const first = node.responsible.find(x => x.role === (process === 'Scope Approval' ? 'Business Owner' : 'Delivery Team'));
      setSaid(`${process} started on ${node.name}: its first step goes to ${first?.name ?? 'any manager'}.`);
    } catch { setSaid('The workflow could not be reached.'); }
    finally { setBusy(false); }
  }

  const teamsHere = teams.filter(t => t.responsibleFor.some(r => r.projectId === projectId));
  return (
    <div className="card pw" style={{ marginTop: 16 }}>
      <div className="card-header">Project work</div>
      <div className="card-body pw-body">
        <div className="pw-tree" aria-label="The project's breakdown"><Tree node={work.root} chosen={chosen} onChoose={setChosen} /></div>
        <div className="pw-detail">
          <h3 className="pw-title">{node.name}</h3>
          {/* its tasks: OWF's Task List, in the shell, on this part and the parts below (ui-shell.json's scope: <projectId>/<partId>) */}
          <p className="pw-tasks"><a href={tasksLink(projectId, chosen)} target="_top">Open tasks on {node.name} →</a></p>
          <table className="data-table pw-roles">
            <thead><tr><th>Role</th><th>Responsible</th><th>Where it is set</th></tr></thead>
            <tbody>
              {node.responsible.map(r => (
                <tr key={r.role} data-role={r.role}>
                  <td>{r.role}</td>
                  <td>{r.kind ? <>{r.name} <span className="pw-kind">{r.kind === 'team' ? `team${r.lead ? `, lead ${r.lead}` : ''}` : r.kind}</span></> : <span className="pw-none">no one: any manager</span>}</td>
                  <td>{!r.kind ? '' : r.inherited ? `inherited from ${whereFrom(work, r.from)}` : 'set here'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pw-start">
            <div className="field-label">Start work on {node.name}</div>
            {PROCESSES.map(p => (
              <div key={p.name} className="pw-process">
                <button className="btn btn-primary" disabled={busy} onClick={() => start(p.name)}>Start {p.name}</button>
                <span className="pw-what">{p.what}</span>
              </div>
            ))}
            {said && <p className="pw-said" role="status">{said}</p>}
          </div>
        </div>
      </div>
      {teamsHere.length > 0 && (
        <div className="card-body pw-teams">
          <div className="field-label">Teams on this project</div>
          <table className="data-table">
            <thead><tr><th>Team</th><th>Lead</th><th>Members</th><th>Responsible for</th><th>Workload</th></tr></thead>
            <tbody>
              {teamsHere.map(t => (
                <tr key={t.teamId}>
                  <td>{t.name}</td><td>{t.lead}</td><td>{t.members.map(m => m.name).join(', ')}</td>
                  <td>{t.responsibleFor.filter(r => r.projectId === projectId).map(r => `${r.role}: ${r.path}`).join('; ')}</td>
                  <td>{loads[t.teamId] ? <a href={`/hr/workload?of=group:team:${t.teamId}`}>{loads[t.teamId].open} open, {loads[t.teamId].unclaimed} unclaimed{loads[t.teamId].bands.overdue ? `, ${loads[t.teamId].bands.overdue} overdue` : ''}</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
