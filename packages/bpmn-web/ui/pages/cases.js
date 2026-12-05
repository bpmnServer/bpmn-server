// Cases: what is happening with the business processes. The cases the person may see on the left (all, running,
// completed, failed; searched; test runs hidden unless asked), the one chosen on the right: its 3.8 page (/instanceDetails),
// framed (its diagram, timeline and rationale, data, tasks, actions). Its data: GET /ui/data/cases (fixtures/cases.json
// with ?fixture), a page at a time.
import { esc, chip, load, ago, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Cases';
const TABS = [['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed'], ['terminated', 'Ended early']];
const STATUS = { running: ['run', 'Running'], end: ['ok', 'Completed'], error: ['bad', 'Failed'], terminated: ['', 'Ended early'] };
let main = null, list = [], next = null, loadedFor = null, q = '', tests = false;

async function fetchPage(status, after) {
  if (fixtureMode) return load('cases');
  const res = await fetch(`data/cases?${new URLSearchParams({ ...(status !== 'all' ? { status } : {}), ...(after ? { after } : {}) })}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export async function render(el, params) {
  main = el;
  const status = TABS.some(t => t[0] === params.status) ? params.status : 'all';
  if (loadedFor !== status) {
    const page = await fetchPage(status);
    list = fixtureMode && status !== 'all' ? page.cases.filter(c => c.status === status) : page.cases;
    next = page.next; loadedFor = status;
  }
  draw(params, status);
}

function draw(params = route().params, status = loadedFor) {
  const shown = list.filter(c => (tests || !c.test) && (!q || `${c.name} ${c.label ?? ''} ${c.id}`.toLowerCase().includes(q.toLowerCase())));
  const sel = params.id && list.some(c => c.id === params.id) ? params.id : shown[0]?.id;
  const hidden = list.filter(c => c.test).length;
  main.innerHTML = `<div class="head"><h1>Cases</h1><span class="q">What is happening with the business processes?</span>
      <span class="pattern">Master-Detail</span></div>
    <div class="body" style="padding-bottom:0"><div class="row" style="margin-bottom:10px"><div class="tabs" style="margin:0;border:0">
        ${TABS.map(([k, l]) => `<button class="${status === k ? 'on' : ''}" data-act="status" data-id="${k}">${l}</button>`).join('')}</div>
      <input id="caseSearch" placeholder="Search name, label or id" value="${esc(q)}" style="margin-left:auto;width:240px;border:1px solid var(--line);border-radius:6px;padding:4px 8px">
      ${hidden ? `<label class="small muted"><input type="checkbox" data-act="tests" ${tests ? 'checked' : ''}> test runs (${hidden})</label>` : ''}
      <a class="btn primary" href="#frame?${new URLSearchParams({ to: '/dashboard', title: 'Start a case' })}">Start a case…</a></div>
    <div class="two" style="grid-template-columns:340px minmax(0,1fr)"><div class="panel" style="overflow:auto;max-height:calc(100vh - 150px)"><h3>${shown.length} case${shown.length === 1 ? '' : 's'}</h3>
        <ul class="list">${shown.map(c => `<li><button class="${c.id === sel ? 'on' : ''}" data-act="case" data-id="${esc(c.id)}">
          <div class="t">${esc(c.label || c.name)}</div><div class="s"><span>${esc(c.label ? c.name : String(c.id).slice(0, 8))}</span><span>${esc(ago(c.startedAt))}</span>${chip(...(STATUS[c.status] ?? ['', c.status]))}</div></button></li>`).join('')
          || '<li class="pad muted">None here.</li>'}</ul>
        ${next ? '<div class="pad"><button class="btn" data-act="more">More…</button></div>' : ''}</div>
      <div class="panel" style="overflow:hidden">${sel ? (fixtureMode ? `<div class="pad"><p class="note">Sample data: the case's page (its diagram, timeline, data and tasks) is shown here from the server.</p><p><b>${esc(list.find(c => c.id === sel)?.name)}</b> · ${esc(sel)}</p></div>`
        : `<iframe class="framed-page" style="height:calc(100vh - 150px)" src="/instanceDetails?id=${encodeURIComponent(sel)}" title="The case"></iframe>`) : '<div class="pad muted">Choose a case.</div>'}</div></div></div>`;
  const box = main.querySelector('#caseSearch');
  box.addEventListener('input', () => { q = box.value; const at = box.selectionStart; draw(route().params); const b = main.querySelector('#caseSearch'); b.focus(); b.setSelectionRange(at, at); });
}

export async function act(name, el) {
  const params = route().params;
  if (name === 'status') { loadedFor = null; return go('cases', { status: el.dataset.id === 'all' ? '' : el.dataset.id }); }
  if (name === 'case') return go('cases', { ...params, id: el.dataset.id });
  if (name === 'tests') { tests = el.checked; return draw(params); }
  if (name === 'more' && next) {
    const page = await fetchPage(loadedFor, next);
    list = [...list, ...page.cases]; next = page.next;
    draw(params);
  }
}
