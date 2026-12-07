// Cases: what is happening with the business processes, as the Tasklist shows tasks. The filters across the top (the
// status as chips; a search, the process, when it started, mine, test runs; kept in the address); the cases the person
// may see as a list (its columns chosen, sorted by a heading, resized by its edge, hidden by itself while a case is
// read: auto-hide), only the list scrolling; the one chosen beside it, its 3.8 page (/instanceDetails) framed, at its
// whole height, the page scrolling. The status, the process and mine are asked of the server (GET /ui/data/cases,
// fixtures/cases.json with ?fixture), a page at a time; the search, the date and the order are this page's. The list's
// width, columns and auto-hide are the browser's.
import { esc, chip, load, ago, fixtureMode } from '../lib.js';
import { go, route } from '../route.js';

export const title = 'Cases';
const STATUSES = [['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed'], ['terminated', 'Ended early']];
const STATUS = { running: ['run', 'Running'], end: ['ok', 'Completed'], error: ['bad', 'Failed'], terminated: ['', 'Ended early'] };
const SINCE = [['', 'Any time'], ['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];
const span = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
/** The list's columns: its heading, what it shows, how it sorts. */
const COLUMNS = {
  case: { label: 'Case', cell: c => `<b>${esc(c.label || c.name)}</b>`, key: c => (c.label || c.name).toLowerCase(), fixed: true },
  process: { label: 'Process', cell: c => esc(c.name), key: c => c.name.toLowerCase() },
  status: { label: 'Status', cell: c => chip(...(STATUS[c.status] ?? ['', c.status])), key: c => c.status },
  started: { label: 'Started', cell: c => esc(ago(c.startedAt)), key: c => new Date(c.startedAt).getTime() },
  ended: { label: 'Ended', cell: c => esc(c.endedAt ? ago(c.endedAt) : ''), key: c => c.endedAt ? new Date(c.endedAt).getTime() : 0 },
  duration: { label: 'Took', cell: c => esc(c.endedAt ? span(new Date(c.endedAt) - new Date(c.startedAt)) : ''), key: c => c.endedAt ? new Date(c.endedAt) - new Date(c.startedAt) : -1 },
  id: { label: 'Id', cell: c => `<code>${esc(String(c.id).slice(0, 8))}</code>`, key: c => c.id },
};
const PREFS = 'owf-cases-list';
let prefs = (() => { try { return { width: 420, columns: ['case', 'status', 'started'], autohide: false, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return { width: 420, columns: ['case', 'status', 'started'], autohide: false }; } })();
const keep = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { } };
let main = null, list = [], next = null, processes = [], loadedFor = null, menu = false, peek = false;

/** The filters and the order, from the address. */
const filtersOf = p => ({ status: STATUSES.some(s => s[0] === p.status) ? p.status : 'all', process: p.process ?? '', mine: p.mine === '1',
  since: SINCE.some(s => s[0] === p.since) ? p.since : '', q: p.q ?? '', tests: p.tests === '1',
  sort: COLUMNS[p.sort] ? p.sort : 'started', order: p.order === 'asc' ? 'asc' : p.order === 'desc' ? 'desc' : (COLUMNS[p.sort] && !['started', 'ended', 'duration'].includes(p.sort) ? 'asc' : 'desc') });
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

/** What the list shows of what is loaded: test runs, the search, the date; in its order. */
function shownOf(f) {
  const since = f.since ? Date.now() - Number(f.since) * 864e5 : 0, q = f.q.toLowerCase(), key = COLUMNS[f.sort].key;
  return list.filter(c => (f.tests || !c.test) && (!since || new Date(c.startedAt).getTime() >= since)
      && (!q || `${c.name} ${c.label ?? ''} ${c.id}`.toLowerCase().includes(q)))
    .sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (f.order === 'asc' ? 1 : -1); });
}

function draw(params = route().params) {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const sel = params.id && list.some(c => c.id === params.id) ? params.id : shown[0]?.id;
  const testRuns = list.filter(c => c.test).length;
  const cols = ['case', ...prefs.columns.filter(c => c !== 'case' && COLUMNS[c])];
  const select = (name, options, value) => `<select data-filter="${name}" aria-label="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const any = f.q || f.process || f.mine || f.since || f.status !== 'all';
  const hidden = prefs.autohide && !!params.id && !peek;
  const head = c => `<th><button class="sort ${f.sort === c ? 'on' : ''}" data-act="sort" data-id="${c}" title="Sort by ${COLUMNS[c].label}">${COLUMNS[c].label}${f.sort === c ? (f.order === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>`;
  main.innerHTML = `<div class="head"><h1>Cases</h1><span class="q">What is happening with the business processes?</span>
      <span class="pattern">Master-Detail</span></div>
    <div class="body">
      <div class="panel case-filters"><div class="row">
          ${STATUSES.map(([k, l]) => `<button class="chip ${f.status === k ? 'on' : ''}" data-act="status" data-id="${k}">${l}</button>`).join('')}
          <a class="btn primary" style="margin-left:auto" href="#frame?${new URLSearchParams({ to: '/dashboard', title: 'Start a case' })}">Start a case…</a></div>
        <div class="row filter-fields">
          <label class="grow">Search<input data-filter="q" placeholder="Name, label or id" value="${esc(f.q)}"></label>
          <label>Process${select('process', [['', 'Any process'], ...processes.map(p => [p, p])], f.process)}</label>
          <label>Started${select('since', SINCE, f.since)}</label>
          <label class="check"><input type="checkbox" data-filter="mine" ${f.mine ? 'checked' : ''}> My cases</label>
          <label class="check"><input type="checkbox" data-filter="tests" ${f.tests ? 'checked' : ''}> Test runs${testRuns ? ` (${testRuns})` : ''}</label>
          ${any ? '<button class="btn" data-act="clear">Clear</button>' : ''}</div></div>
      <div class="cases-split ${hidden ? 'list-hidden' : ''} ${prefs.autohide && params.id && peek ? 'list-peek' : ''}" style="--list:${prefs.width}px">
        ${hidden ? `<button class="list-rail" data-act="peek" title="Show the cases (auto-hide is on)">Cases ›<span class="muted">${shown.length}</span></button>` : ''}
        <div class="panel case-list">
          <div class="list-head"><b>${shown.length} case${shown.length === 1 ? '' : 's'}</b>${next ? '<span class="muted small"> · more to load</span>' : ''}
            <span class="list-tools"><button class="btn small" data-act="columns" aria-expanded="${menu}">Columns ▾</button>
              <button class="btn small ${prefs.autohide ? 'on' : ''}" data-act="autohide" aria-pressed="${prefs.autohide}" title="Hide the list while a case is read; point at its edge to show it">${prefs.autohide ? '⇤ Auto-hide on' : '⇤ Auto-hide'}</button></span>
            ${menu ? `<div class="menu">${Object.entries(COLUMNS).map(([k, c]) => `<label><input type="checkbox" data-act="column" data-id="${k}" ${cols.includes(k) ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${c.label}</label>`).join('')}</div>` : ''}</div>
          <table class="case-table"><thead><tr>${cols.map(head).join('')}</tr></thead><tbody>
            ${shown.map(c => `<tr class="${c.id === sel ? 'on' : ''}" data-act="case" data-id="${esc(c.id)}">${cols.map(k => `<td>${COLUMNS[k].cell(c)}</td>`).join('')}</tr>`).join('')
              || `<tr><td colspan="${cols.length}" class="muted">None${any ? ' with these filters' : ' here'}.</td></tr>`}</tbody></table>
          ${next ? '<div class="pad"><button class="btn" data-act="more">More…</button></div>' : ''}
        </div>
        <div class="list-resizer" title="Drag to resize the list" aria-hidden="true"></div>
        <div class="panel case-detail">${sel ? (fixtureMode ? `<div class="pad"><p class="note">Sample data: the case's page (its diagram, timeline, data and tasks) is shown here from the server.</p><p><b>${esc(list.find(c => c.id === sel)?.name)}</b> · ${esc(sel)}</p></div>`
          : `<iframe class="case-page" src="/instanceDetails?id=${encodeURIComponent(sel)}" title="The case" scrolling="no"></iframe>`) : '<div class="pad muted">Choose a case.</div>'}</div>
      </div></div>`;

  // the filters: a change goes to the address (the search as you type, kept focused)
  main.querySelectorAll('[data-filter]').forEach(input => {
    const set = () => {
      const value = input.type === 'checkbox' ? (input.checked ? '1' : '') : input.value, at = input.selectionStart;
      go('cases', { ...route().params, [input.dataset.filter]: value, id: '' });
      if (input.dataset.filter === 'q') requestAnimationFrame(() => { const box = main.querySelector('[data-filter="q"]'); box?.focus(); box?.setSelectionRange(at, at); });
    };
    input.addEventListener(input.dataset.filter === 'q' ? 'input' : 'change', set);
  });
  // the case's page at its whole height: the page scrolls, not the frame
  const frame = main.querySelector('iframe.case-page');
  if (frame) frame.addEventListener('load', () => {
    const doc = frame.contentDocument; if (!doc) return;
    const fit = () => { frame.style.height = Math.max(400, doc.documentElement.scrollHeight) + 'px'; };
    fit(); new ResizeObserver(fit).observe(doc.body);
  });
  // the list's edge: dragged, its width; the browser keeps it
  const resizer = main.querySelector('.list-resizer'), split = main.querySelector('.cases-split');
  resizer?.addEventListener('pointerdown', down => {
    resizer.setPointerCapture(down.pointerId);
    const x0 = down.clientX, w0 = prefs.width;
    const move = e => { prefs.width = Math.min(900, Math.max(260, w0 + e.clientX - x0)); split.style.setProperty('--list', prefs.width + 'px'); };
    const up = () => { resizer.removeEventListener('pointermove', move); resizer.removeEventListener('pointerup', up); keep(); };
    resizer.addEventListener('pointermove', move); resizer.addEventListener('pointerup', up);
  });
  // auto-hide: the list shown over the case while the pointer is on it
  main.querySelector('.list-rail')?.addEventListener('pointerenter', () => { peek = true; draw(); });
  if (peek) main.querySelector('.case-list')?.addEventListener('pointerleave', () => { peek = false; draw(); });
}

export async function act(name, el) {
  const params = route().params;
  if (name === 'status') return go('cases', { ...params, status: el.dataset.id === 'all' ? '' : el.dataset.id, id: '' });
  if (name === 'case') { peek = false; return go('cases', { ...params, id: el.dataset.id }); }
  if (name === 'clear') return go('cases', { tests: params.tests, sort: params.sort, order: params.order });
  if (name === 'sort') {
    const f = filtersOf(params), k = el.dataset.id;
    return go('cases', { ...params, sort: k, order: f.sort === k ? (f.order === 'asc' ? 'desc' : 'asc') : (['started', 'ended', 'duration'].includes(k) ? 'desc' : 'asc') });
  }
  if (name === 'columns') { menu = !menu; return draw(params); }
  if (name === 'column') {
    const k = el.dataset.id;
    prefs.columns = prefs.columns.includes(k) ? prefs.columns.filter(c => c !== k) : [...prefs.columns, k].sort((a, b) => Object.keys(COLUMNS).indexOf(a) - Object.keys(COLUMNS).indexOf(b));
    keep(); return draw(params);
  }
  if (name === 'autohide') { prefs.autohide = !prefs.autohide; peek = false; keep(); return draw(params); }
  if (name === 'peek') { peek = true; return draw(params); }
  if (name === 'more' && next) {
    const page = await fetchPage(filtersOf(params), next);
    list = [...list, ...page.cases]; next = page.next;
    draw(params);
  }
}
