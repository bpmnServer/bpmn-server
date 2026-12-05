// Cases: what is happening with the business processes. As the Tasklist: the filters across the top (the status as
// chips; a search, the process, when it started, mine, test runs, the order), the cases the person may see on the
// left, the one chosen on the right: its 3.8 page (/instanceDetails), framed (its diagram, timeline and rationale, data,
// tasks, actions). The status, the process and mine are asked of the server (GET /ui/data/cases, fixtures/cases.json
// with ?fixture), a page at a time; the search, the date and the order are this page's, over what is loaded. The filters
// are in the address: a link, a reload keep them.
import { esc, chip, load, ago, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Cases';
const STATUSES = [['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed'], ['terminated', 'Ended early']];
const STATUS = { running: ['run', 'Running'], end: ['ok', 'Completed'], error: ['bad', 'Failed'], terminated: ['', 'Ended early'] };
const SINCE = [['', 'Any time'], ['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];
const SORTS = [['new', 'Newest first'], ['old', 'Oldest first'], ['process', 'Process'], ['status', 'Status']];
let main = null, list = [], next = null, processes = [], loadedFor = null;

/** The filters, from the address. */
const filtersOf = p => ({ status: STATUSES.some(s => s[0] === p.status) ? p.status : 'all', process: p.process ?? '', mine: p.mine === '1',
  since: SINCE.some(s => s[0] === p.since) ? p.since : '', sort: SORTS.some(s => s[0] === p.sort) ? p.sort : 'new', q: p.q ?? '', tests: p.tests === '1' });
const serverKey = f => JSON.stringify([f.status, f.process, f.mine]);

async function fetchPage(f, after) {
  if (fixtureMode) {
    const page = await load('cases');
    page.cases = page.cases.filter(c => (f.status === 'all' || c.status === f.status) && (!f.process || c.name === f.process));
    return page;
  }
  const q = { ...(f.status !== 'all' ? { status: f.status } : {}), ...(f.process ? { process: f.process } : {}), ...(f.mine ? { mine: '1' } : {}), ...(after ? { after } : {}) };
  const res = await fetch(`data/cases?${new URLSearchParams(q)}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export async function render(el, params) {
  main = el;
  const f = filtersOf(params);
  if (loadedFor !== serverKey(f)) {
    const page = await fetchPage(f);
    list = page.cases; next = page.next; processes = page.processes ?? processes; loadedFor = serverKey(f);
  }
  draw(params);
}

/** What the page shows of what is loaded: test runs, the search, the date; in the order chosen. */
function shownOf(f) {
  const since = f.since ? Date.now() - Number(f.since) * 864e5 : 0;
  const q = f.q.toLowerCase();
  const xs = list.filter(c => (f.tests || !c.test) && (!since || new Date(c.startedAt).getTime() >= since)
    && (!q || `${c.name} ${c.label ?? ''} ${c.id}`.toLowerCase().includes(q)));
  const by = { new: (a, b) => new Date(b.startedAt) - new Date(a.startedAt), old: (a, b) => new Date(a.startedAt) - new Date(b.startedAt),
    process: (a, b) => a.name.localeCompare(b.name) || new Date(b.startedAt) - new Date(a.startedAt),
    status: (a, b) => a.status.localeCompare(b.status) || new Date(b.startedAt) - new Date(a.startedAt) }[f.sort];
  return xs.sort(by);
}

function draw(params = route().params) {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const sel = params.id && list.some(c => c.id === params.id) ? params.id : shown[0]?.id;
  const testRuns = list.filter(c => c.test).length;
  const select = (name, options, value) => `<select data-filter="${name}" aria-label="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const any = f.q || f.process || f.mine || f.since || f.status !== 'all';
  main.innerHTML = `<div class="head"><h1>Cases</h1><span class="q">What is happening with the business processes?</span>
      <span class="pattern">Master-Detail</span></div>
    <div class="body" style="padding-bottom:0">
      <div class="panel case-filters"><div class="row">
          ${STATUSES.map(([k, l]) => `<button class="chip ${f.status === k ? 'on' : ''}" data-act="status" data-id="${k}">${l}</button>`).join('')}
          <a class="btn primary" style="margin-left:auto" href="#frame?${new URLSearchParams({ to: '/dashboard', title: 'Start a case' })}">Start a case…</a></div>
        <div class="row filter-fields">
          <label class="grow">Search<input data-filter="q" placeholder="Name, label or id" value="${esc(f.q)}"></label>
          <label>Process${select('process', [['', 'Any process'], ...processes.map(p => [p, p])], f.process)}</label>
          <label>Started${select('since', SINCE, f.since)}</label>
          <label>Order${select('sort', SORTS, f.sort)}</label>
          <label class="check"><input type="checkbox" data-filter="mine" ${f.mine ? 'checked' : ''}> My cases</label>
          <label class="check"><input type="checkbox" data-filter="tests" ${f.tests ? 'checked' : ''}> Test runs${testRuns ? ` (${testRuns})` : ''}</label>
          ${any ? '<button class="btn" data-act="clear">Clear</button>' : ''}</div></div>
    <div class="two" style="grid-template-columns:340px minmax(0,1fr)"><div class="panel" style="overflow:auto;max-height:calc(100vh - 230px)"><h3>${shown.length} case${shown.length === 1 ? '' : 's'}${next ? ' <span class="muted small">(more to load)</span>' : ''}</h3>
        <ul class="list">${shown.map(c => `<li><button class="${c.id === sel ? 'on' : ''}" data-act="case" data-id="${esc(c.id)}">
          <div class="t">${esc(c.label || c.name)}</div><div class="s"><span>${esc(c.label ? c.name : String(c.id).slice(0, 8))}</span><span>${esc(ago(c.startedAt))}</span>${chip(...(STATUS[c.status] ?? ['', c.status]))}</div></button></li>`).join('')
          || `<li class="pad muted">None${any ? ' with these filters' : ' here'}.</li>`}</ul>
        ${next ? '<div class="pad"><button class="btn" data-act="more">More…</button></div>' : ''}</div>
      <div class="panel" style="overflow:hidden">${sel ? (fixtureMode ? `<div class="pad"><p class="note">Sample data: the case's page (its diagram, timeline, data and tasks) is shown here from the server.</p><p><b>${esc(list.find(c => c.id === sel)?.name)}</b> · ${esc(sel)}</p></div>`
        : `<iframe class="framed-page" style="height:calc(100vh - 230px)" src="/instanceDetails?id=${encodeURIComponent(sel)}" title="The case"></iframe>`) : '<div class="pad muted">Choose a case.</div>'}</div></div></div>`;

  // the filters: a change goes to the address (the search as you type, kept focused)
  main.querySelectorAll('[data-filter]').forEach(input => {
    const set = () => {
      const value = input.type === 'checkbox' ? (input.checked ? '1' : '') : input.value;
      const at = input.selectionStart;
      go('cases', { ...route().params, [input.dataset.filter]: value, id: '' });
      if (input.dataset.filter === 'q') requestAnimationFrame(() => { const box = main.querySelector('[data-filter="q"]'); box?.focus(); box?.setSelectionRange(at, at); });
    };
    input.addEventListener(input.dataset.filter === 'q' ? 'input' : 'change', set);
  });
}

export async function act(name, el) {
  const params = route().params;
  if (name === 'status') return go('cases', { ...params, status: el.dataset.id === 'all' ? '' : el.dataset.id, id: '' });
  if (name === 'case') return go('cases', { ...params, id: el.dataset.id });
  if (name === 'clear') return go('cases', { tests: params.tests });
  if (name === 'more' && next) {
    const page = await fetchPage(filtersOf(params), next);
    list = [...list, ...page.cases]; next = page.next;
    draw(params);
  }
}
