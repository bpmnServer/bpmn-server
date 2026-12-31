// OWF's tasks as a plugin of @omnibuilder/ui (its contract: docs/contract.md): a page, `tasks`, drawn from the host's
// `processes` service, its address the host's (#/tasks?show=&q=&model=&id=). The person's work: their open tasks (or
// those they completed), searched, narrowed to a process, newest first or by due date; the one chosen beside the list,
// its form (the task's `href`, as the host gives it) framed at its whole height. When the form is done (the frame
// leaves the form's address) the list is read again and the next task is chosen. It imports nothing.
// OWF's full Tasklist (/ui/tasks/: saved views, collaboration, a case's timeline) stays OWF's own page.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ago = (t) => {
  if (!t) return '';
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  const n = Math.abs(s), w = n < 60 ? 'moments' : n < 3600 ? `${Math.round(n / 60)} min` : n < 86400 ? `${Math.round(n / 3600)} h` : `${Math.round(n / 86400)} d`;
  return s >= 0 ? (n < 60 ? 'just now' : `${w} ago`) : `in ${w}`;
};
const SHOW = [['open', 'To do'], ['completed', 'Done']];
const ORDER = [['new', 'Newest first'], ['due', 'Due first']];

let processes = null, navigation = null;
let main = null, params = {}, tasks = [], loadedFor = null, problem = '';

const filtersOf = (p) => ({ show: p.show === 'completed' ? 'completed' : 'open', q: p.q ?? '', model: p.model ?? '', order: p.order === 'due' ? 'due' : 'new' });
const go = (p) => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== '' && v != null)).toString();
  navigation.go(`tasks${q ? `?${q}` : ''}`);
};

export function activate(host) {
  ({ processes, navigation } = host.services);
  const styles = document.createElement('link');
  styles.rel = 'stylesheet'; styles.href = new URL('./tasks.css', import.meta.url).href;
  document.head.append(styles);
  host.contribute('page', {
    id: 'tasks', label: 'Tasks', address: 'tasks', order: 5,
    async render(el, context) {
      main = el; params = context?.params ?? {};
      el.classList.add('owf-tasks');
      const stop = new AbortController();
      el.addEventListener('click', (e) => { const t = e.target.closest?.('[data-act]'); if (t && el.contains(t)) act(t.dataset.act, t); }, { signal: stop.signal });
      const f = filtersOf(params);
      if (loadedFor !== f.show) {
        if (!tasks.length) el.innerHTML = '<p class="muted pad">Reading your tasks…</p>';
        await read(f.show);
      }
      if (main !== el || stop.signal.aborted) return () => {};
      draw();
      return () => { stop.abort(); el.classList.remove('owf-tasks'); };
    },
  });
  return () => styles.remove();
}

async function read(show) {
  try { tasks = await processes.tasks(show === 'completed' ? { status: 'completed' } : {}); problem = ''; }
  catch (e) { tasks = []; problem = e?.message ?? String(e); }
  loadedFor = show;
}

/** What the list shows: the search (name, process, case), the process; in its order. */
function shownOf(f) {
  const q = f.q.toLowerCase();
  const time = (t) => new Date(t ?? 0).getTime();
  return tasks.filter((t) => (!f.model || t.processName === f.model) && (!q || `${t.name} ${t.processName ?? ''} ${t.caseId ?? ''}`.toLowerCase().includes(q)))
    .sort((a, b) => (f.order === 'due' && f.show === 'open'
      ? (a.dueDate ? time(a.dueDate) : Infinity) - (b.dueDate ? time(b.dueDate) : Infinity) || time(b.startedAt) - time(a.startedAt)
      : time(f.show === 'completed' ? b.endedAt : b.startedAt) - time(f.show === 'completed' ? a.endedAt : a.startedAt)));
}

function draw() {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const sel = params.id && tasks.some((t) => t.id === params.id) ? params.id : (f.show === 'open' ? shown[0]?.id : undefined);
  const chosen = tasks.find((t) => t.id === sel);
  const models = [...new Set(tasks.map((t) => t.processName).filter(Boolean))].sort();
  const select = (name, label, options, value) => `<select data-filter="${name}" aria-label="${label}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const due = (t) => (t.dueDate ? `<span class="task-due ${new Date(t.dueDate) < new Date() ? 'late' : ''}">due ${esc(ago(t.dueDate))}</span>` : '');
  main.innerHTML = `<div class="head"><h1>Tasks</h1><span class="q">${f.show === 'open' ? 'What is waiting for you?' : 'What you have done'}</span></div>
    <div class="body">
      <div class="panel task-filters"><div class="row">
          ${SHOW.map(([k, l]) => `<button class="chip ${f.show === k ? 'on' : ''}" data-act="show" data-id="${k}" aria-pressed="${f.show === k}">${l}</button>`).join('')}
          <label class="grow"><input data-filter="q" placeholder="Search tasks" aria-label="Search tasks" value="${esc(f.q)}"></label>
          ${select('model', 'Process', [['', 'Any process'], ...models.map((m) => [m, m])], f.model)}
          ${f.show === 'open' ? select('order', 'Order', ORDER, f.order) : ''}
          <button class="btn" data-act="refresh" title="Read your tasks again">Refresh</button></div></div>
      ${problem ? `<p class="task-problem" role="alert">Your tasks could not be read: ${esc(problem)}</p>` : ''}
      <div class="tasks-split">
        <div class="panel task-list" role="list" aria-label="Tasks">
          <div class="list-head"><b>${shown.length} task${shown.length === 1 ? '' : 's'}</b></div>
          ${shown.map((t) => `<button role="listitem" class="task-item ${t.id === sel ? 'on' : ''}" data-act="task" data-id="${esc(t.id)}">
              <b>${esc(t.name)}</b>${t.test ? ' <span class="chip">test</span>' : ''}
              <span class="muted small">${esc(t.processName ?? '')}${t.caseId ? ` · <code>${esc(String(t.caseId).slice(0, 8))}</code>` : ''}</span>
              <span class="muted small">${f.show === 'completed' ? `done ${esc(ago(t.endedAt))}` : `${t.assignee ? `${esc(t.assignee)} · ` : ''}since ${esc(ago(t.startedAt))}`} ${f.show === 'open' ? due(t) : ''}</span>
            </button>`).join('') || `<p class="pad muted">${f.show === 'open' ? 'Nothing waiting for you.' : 'Nothing done yet.'}</p>`}
        </div>
        <div class="panel task-detail">${chosen && f.show === 'open' && chosen.href
          ? `<iframe class="task-form" src="${esc(chosen.href)}" title="${esc(chosen.name)}"></iframe>`
          : chosen ? `<div class="pad"><p><b>${esc(chosen.name)}</b> · ${esc(chosen.processName ?? '')}</p><p class="muted">Done ${esc(ago(chosen.endedAt))}${chosen.completedBy ? ` by ${esc(chosen.completedBy)}` : ''}.</p></div>`
          : `<div class="pad muted">${f.show === 'open' ? 'Choose a task.' : 'Choose a task to see when it was done.'}</div>`}</div>
      </div></div>`;

  main.querySelectorAll('[data-filter]').forEach((input) => {
    input.addEventListener(input.dataset.filter === 'q' ? 'input' : 'change', () => {
      const at = input.selectionStart;
      go({ ...params, [input.dataset.filter]: input.value, id: '' });
      if (input.dataset.filter === 'q') requestAnimationFrame(() => { const box = main?.querySelector('[data-filter="q"]'); box?.focus(); box?.setSelectionRange(at, at); });
    });
  });
  // the form at its whole height; once it leaves the form's address (done, or gone elsewhere): the list read again
  const frame = main.querySelector('iframe.task-form');
  if (frame) {
    const formPath = new URL(frame.src, location.href).pathname;
    frame.addEventListener('load', async () => {
      let doc = null;
      try { doc = frame.contentDocument; } catch { /* another origin: its own height */ }
      if (doc && doc.location.pathname !== formPath) {
        await read('open');
        const rest = shownOf(filtersOf(params)).filter((t) => t.id !== sel);
        return go({ ...params, id: rest[0]?.id ?? '' });
      }
      if (!doc?.body) return;
      const fit = () => { frame.style.height = `${Math.max(480, doc.documentElement.scrollHeight)}px`; };
      fit(); new ResizeObserver(fit).observe(doc.body);
    });
  }
}

async function act(name, el) {
  if (name === 'show') return go({ show: el.dataset.id === 'open' ? '' : el.dataset.id });
  if (name === 'task') return go({ ...params, id: el.dataset.id });
  if (name === 'refresh') { await read(filtersOf(params).show); return draw(); }
  return undefined;
}
