// OWF's Cases as a plugin of @omnibuilder/ui (its contract: docs/contract.md): a page, `cases`, drawn from the host's
// `processes` service, its address the host's (#/cases?status=&model=&mine=&since=&q=&tests=&sort=&order=&id=). What
// is happening with the business processes: the filters across the top (the status as chips; a search, the process,
// when it started, mine, test runs; kept in the address); the cases the person may see as a list (its columns chosen,
// sorted by a heading, resized by its edge); the one chosen beside it, its page (the case's `href`, as the host gives
// it) framed at its whole height. Start a case: a process the person may start, started by the service, then shown.
// The status, the process and mine are asked of the service; the search, the date and the order are this page's.
// The list's width and columns are the browser's. It imports nothing. It was OWF's shell page ui/pages/cases.js.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const chip = (cls, text) => `<span class="chip ${cls}">${esc(text)}</span>`;
const ago = (t) => {
  if (!t) return '';
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};
const span = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };

const STATUSES = [['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed'], ['terminated', 'Ended early']];
const STATUS = { running: ['run', 'Running'], end: ['ok', 'Completed'], error: ['bad', 'Failed'], terminated: ['', 'Ended early'] };
const SINCE = [['', 'Any time'], ['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];
const LIMIT = 200;
/** The list's columns: its heading, what it shows, how it sorts. */
const COLUMNS = {
  case: { label: 'Case', cell: (c) => `<b>${esc(c.label || c.model || c.name)}</b>`, key: (c) => String(c.label || c.model || c.name || '').toLowerCase(), fixed: true },
  process: { label: 'Process', cell: (c) => esc(c.model ?? c.name), key: (c) => String(c.model ?? c.name ?? '').toLowerCase() },
  status: { label: 'Status', cell: (c) => chip(...(STATUS[c.status] ?? ['', c.status])), key: (c) => c.status },
  started: { label: 'Started', cell: (c) => esc(ago(c.startedAt)), key: (c) => new Date(c.startedAt ?? 0).getTime() },
  ended: { label: 'Ended', cell: (c) => esc(c.endedAt ? ago(c.endedAt) : ''), key: (c) => (c.endedAt ? new Date(c.endedAt).getTime() : 0) },
  duration: { label: 'Took', cell: (c) => esc(c.endedAt ? span(new Date(c.endedAt) - new Date(c.startedAt)) : ''), key: (c) => (c.endedAt ? new Date(c.endedAt) - new Date(c.startedAt) : -1) },
  id: { label: 'Id', cell: (c) => `<code>${esc(String(c.id).slice(0, 8))}</code>`, key: (c) => c.id },
};
const PREFS = 'owf-cases-list';
const DEFAULTS = { width: 420, columns: ['case', 'status', 'started'] };
let prefs = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return { ...DEFAULTS }; } })();
const keep = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* not kept */ } };

let processes = null, navigation = null;
let main = null, params = {}, list = [], startable = [], loadedFor = null, menu = false, problem = '';

/** The filters and the order, from the address. */
const filtersOf = (p) => ({ status: STATUSES.some((s) => s[0] === p.status) ? p.status : 'all', model: p.model ?? '', mine: p.mine === '1',
  since: SINCE.some((s) => s[0] === p.since) ? p.since : '', q: p.q ?? '', tests: p.tests === '1',
  sort: COLUMNS[p.sort] ? p.sort : 'started',
  order: p.order === 'asc' ? 'asc' : p.order === 'desc' ? 'desc' : (COLUMNS[p.sort] && !['started', 'ended', 'duration'].includes(p.sort) ? 'asc' : 'desc') });
const serverKey = (f) => JSON.stringify([f.status, f.model, f.mine]);
/** The address with these params: empty ones left out. */
const go = (p) => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== '' && v != null && v !== false)).toString();
  navigation.go(`cases${q ? `?${q}` : ''}`);
};

export function activate(host) {
  ({ processes, navigation } = host.services);
  const styles = document.createElement('link');
  styles.rel = 'stylesheet'; styles.href = new URL('./cases.css', import.meta.url).href;
  document.head.append(styles);
  host.contribute('page', {
    id: 'cases', label: 'Cases', address: 'cases', order: 7,
    async render(el, context) {
      main = el; params = context?.params ?? {};
      el.classList.add('owf-cases');
      const stop = new AbortController();
      el.addEventListener('click', (e) => { const t = e.target.closest?.('[data-act]'); if (t && el.contains(t) && t.tagName !== 'INPUT') act(t.dataset.act, t); }, { signal: stop.signal });
      el.addEventListener('change', (e) => { const t = e.target; if (t?.tagName === 'INPUT' && t.dataset.act) act(t.dataset.act, t); }, { signal: stop.signal });
      const f = filtersOf(params);
      if (loadedFor !== serverKey(f)) {
        if (!list.length) el.innerHTML = '<p class="muted pad">Reading the cases…</p>';
        try {
          list = await processes.cases({ ...(f.status !== 'all' ? { status: f.status } : {}), ...(f.model ? { model: f.model } : {}), ...(f.mine ? { mine: '1' } : {}), limit: String(LIMIT) });
          problem = '';
        } catch (e) { list = []; problem = e?.message ?? String(e); }
        loadedFor = serverKey(f);
      }
      if (!startable.length) startable = await processes.models().catch(() => []);
      if (main !== el || stop.signal.aborted) return () => {};
      draw();
      return () => { stop.abort(); el.classList.remove('owf-cases'); };
    },
  });
  return () => styles.remove();
}

/** What the list shows of what is loaded: test runs, the search, the date; in its order. */
function shownOf(f) {
  const since = f.since ? Date.now() - Number(f.since) * 864e5 : 0, q = f.q.toLowerCase(), key = COLUMNS[f.sort].key;
  return list.filter((c) => (f.tests || !c.test) && (!since || new Date(c.startedAt).getTime() >= since)
      && (!q || `${c.model ?? c.name} ${c.label ?? ''} ${c.id}`.toLowerCase().includes(q)))
    .sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (f.order === 'asc' ? 1 : -1); });
}

function draw() {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const sel = params.id && list.some((c) => c.id === params.id) ? params.id : shown[0]?.id;
  const chosen = list.find((c) => c.id === sel);
  const models = [...new Set([...list.map((c) => c.model ?? c.name), ...startable.map((m) => m.name)].filter(Boolean))].sort();
  const testRuns = list.filter((c) => c.test).length;
  const cols = ['case', ...prefs.columns.filter((c) => c !== 'case' && COLUMNS[c])];
  const select = (name, label, options, value) => `<select data-filter="${name}" aria-label="${label}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const any = f.q || f.model || f.mine || f.since || f.status !== 'all';
  const head = (c) => `<th><button class="sort ${f.sort === c ? 'on' : ''}" data-act="sort" data-id="${c}" title="Sort by ${COLUMNS[c].label}">${COLUMNS[c].label}${f.sort === c ? (f.order === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>`;
  main.innerHTML = `<div class="head"><h1>Cases</h1><span class="q">What is happening with the business processes?</span></div>
    <div class="body">
      <div class="panel case-filters"><div class="row">
          ${STATUSES.map(([k, l]) => `<button class="chip ${f.status === k ? 'on' : ''}" data-act="status" data-id="${k}" aria-pressed="${f.status === k}">${l}</button>`).join('')}
          ${startable.length ? `<span class="case-start">${select('start', 'Process to start', [['', 'Start a case…'], ...startable.map((m) => [m.name, m.title ?? m.name])], '')}</span>` : ''}</div>
        <div class="row filter-fields">
          <label class="grow">Search<input data-filter="q" placeholder="Name, label or id" value="${esc(f.q)}"></label>
          <label>Process${select('model', 'Process', [['', 'Any process'], ...models.map((p) => [p, p])], f.model)}</label>
          <label>Started${select('since', 'Started', SINCE, f.since)}</label>
          <label class="check"><input type="checkbox" data-filter="mine" ${f.mine ? 'checked' : ''}> My cases</label>
          <label class="check"><input type="checkbox" data-filter="tests" ${f.tests ? 'checked' : ''}> Test runs${testRuns ? ` (${testRuns})` : ''}</label>
          ${any ? '<button class="btn" data-act="clear">Clear</button>' : ''}</div></div>
      ${problem ? `<p class="case-problem" role="alert">The cases could not be read: ${esc(problem)}</p>` : ''}
      <div class="cases-split" style="--list:${prefs.width}px">
        <div class="panel case-list">
          <div class="list-head"><b>${shown.length} case${shown.length === 1 ? '' : 's'}</b>${list.length >= LIMIT ? `<span class="muted small"> · the newest ${LIMIT}</span>` : ''}
            <span class="list-tools"><button class="btn small" data-act="columns" aria-expanded="${menu}">Columns ▾</button></span>
            ${menu ? `<div class="menu">${Object.entries(COLUMNS).map(([k, c]) => `<label><input type="checkbox" data-act="column" data-id="${k}" ${cols.includes(k) ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${c.label}</label>`).join('')}</div>` : ''}</div>
          <table class="case-table"><thead><tr>${cols.map(head).join('')}</tr></thead><tbody>
            ${shown.map((c) => `<tr class="${c.id === sel ? 'on' : ''}" data-act="case" data-id="${esc(c.id)}">${cols.map((k) => `<td>${COLUMNS[k].cell(c)}</td>`).join('')}</tr>`).join('')
              || `<tr><td colspan="${cols.length}" class="muted">None${any ? ' with these filters' : ' here'}.</td></tr>`}</tbody></table>
        </div>
        <div class="list-resizer" title="Drag to resize the list" aria-hidden="true"></div>
        <div class="panel case-detail">${chosen ? (chosen.href
          ? `<iframe class="case-page" src="${esc(chosen.href)}" title="The case" scrolling="no"></iframe>`
          : `<div class="pad"><p><b>${esc(chosen.model ?? chosen.name)}</b> · <code>${esc(chosen.id)}</code></p><pre class="case-data">${esc(JSON.stringify(chosen.data ?? {}, null, 2))}</pre></div>`)
          : '<div class="pad muted">Choose a case.</div>'}</div>
      </div></div>`;

  // the filters: a change goes to the address (the search as you type, kept focused)
  main.querySelectorAll('[data-filter]').forEach((input) => {
    const set = async () => {
      if (input.dataset.filter === 'start') return start(input.value);
      const value = input.type === 'checkbox' ? (input.checked ? '1' : '') : input.value, at = input.selectionStart;
      go({ ...params, [input.dataset.filter]: value, id: '' });
      if (input.dataset.filter === 'q') requestAnimationFrame(() => { const box = main?.querySelector('[data-filter="q"]'); box?.focus(); box?.setSelectionRange(at, at); });
    };
    input.addEventListener(input.dataset.filter === 'q' ? 'input' : 'change', set);
  });
  // the case's page at its whole height: the page scrolls, not the frame
  const frame = main.querySelector('iframe.case-page');
  frame?.addEventListener('load', () => {
    let doc = null;
    try { doc = frame.contentDocument; } catch { /* another origin: its own height */ }
    if (!doc?.body) return;
    const fit = () => { frame.style.height = `${Math.max(400, doc.documentElement.scrollHeight)}px`; };
    fit(); new ResizeObserver(fit).observe(doc.body);
  });
  // the list's edge: dragged, its width; the browser keeps it
  const resizer = main.querySelector('.list-resizer'), split = main.querySelector('.cases-split');
  resizer?.addEventListener('pointerdown', (down) => {
    resizer.setPointerCapture(down.pointerId);
    const x0 = down.clientX, w0 = prefs.width;
    const move = (e) => { prefs.width = Math.min(900, Math.max(260, w0 + e.clientX - x0)); split.style.setProperty('--list', `${prefs.width}px`); };
    const up = () => { resizer.removeEventListener('pointermove', move); resizer.removeEventListener('pointerup', up); keep(); };
    resizer.addEventListener('pointermove', move); resizer.addEventListener('pointerup', up);
  });
}

/** A process started by the service, as the person; its case shown. */
async function start(model) {
  if (!model) return;
  try {
    const started = await processes.start(model, {});
    loadedFor = null;
    go({ id: started.id });
  } catch (e) { problem = `${model} could not be started: ${e?.message ?? e}`; draw(); }
}

function act(name, el) {
  if (name === 'status') return go({ ...params, status: el.dataset.id === 'all' ? '' : el.dataset.id, id: '' });
  if (name === 'case') return go({ ...params, id: el.dataset.id });
  if (name === 'clear') return go({ tests: params.tests, sort: params.sort, order: params.order });
  if (name === 'sort') {
    const f = filtersOf(params), k = el.dataset.id;
    return go({ ...params, sort: k, order: f.sort === k ? (f.order === 'asc' ? 'desc' : 'asc') : (['started', 'ended', 'duration'].includes(k) ? 'desc' : 'asc') });
  }
  if (name === 'columns') { menu = !menu; return draw(); }
  if (name === 'column') {
    const k = el.dataset.id;
    prefs.columns = prefs.columns.includes(k) ? prefs.columns.filter((c) => c !== k) : [...prefs.columns, k].sort((a, b) => Object.keys(COLUMNS).indexOf(a) - Object.keys(COLUMNS).indexOf(b));
    keep(); return draw();
  }
  return undefined;
}
