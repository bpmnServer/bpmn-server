// Administration: the running system. Is it well, and what to do when not: the server, the cases by status, what
// failed (run it again), what hangs (invoke it again), the locks (release), the outbox's failures (send again,
// discard), the users and connectors. Its data: GET /ui/data/admin (fixtures/admin.json with ?fixture); its acts:
// POST /ui/data/admin/action. How the system is set up is Settings'.
import { esc, chip, load, post, ago, toast, fixtureMode } from '../lib.js';

export const title = 'Administration';
let data = null, main = null, busy = false;

export async function render(el) {
  main = el;
  data = await load('admin');
  if (data) draw();
}

const duration = s => s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;
// a case opens in the shell (#frame), its menu kept: not by itself, where its way back is lost
const caseLink = id => id ? `<a href="#frame?${new URLSearchParams({ to: '/instanceDetails?id=' + id, title: 'Case' })}">${esc(String(id).slice(0, 8))}</a>` : '';

function draw() {
  const c = data.counts, o = data.outbox;
  const problems = data.failed.length + data.hung.length + o.problems.length;
  const tile = (v, l, bad) => `<div class="tile"><div class="v" style="${bad ? 'color:var(--red)' : ''}">${esc(v)}</div><div class="l">${esc(l)}</div></div>`;
  const table = (title, rows, empty, head, row) => `<div class="panel" style="margin-bottom:16px"><h3>${esc(title)} <span class="muted">(${rows.length})</span></h3>
      ${rows.length ? `<table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(row).join('')}</table>` : `<div class="pad muted">${empty}</div>`}</div>`;
  main.innerHTML = `<div class="head"><h1>Administration</h1><span class="q">Is the running system well?</span>
      <span class="pattern">${['Dashboard', data.server.environment, data.server.bpmnWeb].filter(Boolean).map(esc).join(' · ')}</span></div>
    <div class="body">
      <div class="tiles">${tile(problems ? `${problems}` : 'Well', problems ? 'Need attention' : 'Nothing failed or hangs', problems > 0)}
        ${tile(c.running, 'Cases running')}${tile(c.waiting, 'Cases waiting on a step')}${tile(c.error, 'Cases failed', c.error > 0)}
        ${tile(data.locks.length, 'Instance locks held', false)}${tile(`${o.counts.pending ?? 0} / ${(o.counts.failed ?? 0) + (o.counts.dead ?? 0)}`, 'Outbox pending / failed', (o.counts.failed ?? 0) + (o.counts.dead ?? 0) > 0)}
        ${tile(duration(data.server.uptimeSeconds), `Up · Node ${data.server.node}`)}</div>
      ${table('Failed steps', data.failed, 'None: no step failed.', ['Case', 'Process', 'Step', 'Why', ''], i =>
        `<tr><td>${caseLink(i.instanceId)}</td><td>${esc(i.process)}</td><td>${esc(i.element)}</td><td class="small">${esc(i.error ?? '')}</td>
          <td><button class="btn" data-act="admin" data-do="retry" data-id="${esc(i.id)}" ${busy ? 'disabled' : ''}>Run again</button></td></tr>`)}
      ${table('Steps that hang', data.hung, 'None: no step was left started.', ['Case', 'Process', 'Step', 'Started', ''], i =>
        `<tr><td>${caseLink(i.instanceId)}</td><td>${esc(i.process)}</td><td>${esc(i.element)}</td><td class="small">${esc(ago(i.startedAt))}</td>
          <td><button class="btn" data-act="admin" data-do="recover" data-id="${esc(i.id)}" data-instance="${esc(i.instanceId)}" ${busy ? 'disabled' : ''}>Invoke again</button></td></tr>`)}
      ${table('Messages that failed (the outbox)', o.problems, 'None: every message went.', ['Kind', 'Case', 'Tries', 'Why', ''], e =>
        `<tr><td>${esc(e.kind)} ${chip('bad', e.status)}</td><td>${caseLink(e.instanceId)}</td><td>${e.attempts}</td><td class="small">${esc(e.error ?? '')}</td>
          <td style="white-space:nowrap"><button class="btn" data-act="admin" data-do="outboxRetry" data-id="${esc(e.key)}">Send again</button>
            <button class="btn" data-act="admin" data-do="outboxDiscard" data-id="${esc(e.key)}">Discard</button></td></tr>`)}
      ${table('Instance locks', data.locks, 'None held.', ['Case', 'Since', 'Server', ''], l =>
        `<tr><td>${caseLink(l.id)}</td><td class="small">${esc(ago(l.time))}</td><td class="small">${esc(l.server ?? '')}</td>
          <td><button class="btn" data-act="admin" data-do="release" data-id="${esc(l.id)}">Release</button></td></tr>`)}
      <div class="cols">
        <div class="panel"><h3>Users ${data.users ? `<span class="muted">(${data.users.length})</span>` : ''}</h3>
          ${data.users ? `<table>${data.users.slice(0, 30).map(u => `<tr><td>${esc(u.userName)}</td><td class="muted small">${esc(u.groups.join(', '))}</td></tr>`).join('')}</table>`
            : '<div class="pad muted">The application manages its users.</div>'}<div class="pad"><a class="btn" href="/dashboard/admin#users">Manage users ↗</a></div></div>
        <div class="panel"><h3>Connectors <span class="muted">(${data.connectors.length})</span></h3>
          ${data.connectors.length ? `<table>${data.connectors.map(k => `<tr><td><a href="/dashboard/connectors/${encodeURIComponent(k.id)}">${esc(k.name)} ↗</a></td><td>${k.enabled ? chip('ok', 'On') : chip('', 'Off')}</td></tr>`).join('')}</table>`
            : '<div class="pad muted">None.</div>'}</div></div>
      <p class="muted small" style="margin-top:12px">Operational: the running system. How it is set up is in <a href="/dashboard/settings">Settings ↗</a>. Logs, the console and restarting: <a href="/dashboard/admin">today's Administration ↗</a>.</p>
    </div>`;
}

export async function act(name, el) {
  if (name !== 'admin' || busy) return;
  const body = { act: el.dataset.do, id: el.dataset.id, instanceId: el.dataset.instance };
  if (body.act === 'outboxDiscard' && !confirm('Discard this message? It is kept, as dead, and not sent again.')) return;
  if (fixtureMode) { toast('Sample data: nothing is done'); return; }
  busy = true; draw();
  try { data = await post('admin/action', body); toast(data.done); }
  catch (error) { toast('Not done: ' + error.message); }
  busy = false; draw();
}
