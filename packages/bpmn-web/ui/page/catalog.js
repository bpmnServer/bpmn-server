import { drawBlocks } from './blocks.js';
// the one form and the one assignment (pages-decisions T24, T25), as pop-ups on a server case's waiting tasks
import { openFormPopup } from '../form.js';
import { openAssignPopup } from '../assign.js';
// the small panels any page may have (pages-decisions B33): To do, Start…
import { WIDGETS } from './widgets.js';
// The catalog prototype: the one catalog's processes as the agreed Model View, from one file (data/catalog.json, made by
// scripts/generate.mjs from the catalog repository's one-catalog branch). No server: each scenario's run was recorded
// when the data was made, and is played here. Filters: search, industry, subject, tag. A process: its summary (its
// business objects first), its diagram (a click on an element: its details; a run selected: numbers and colours), and
// its tabs: Runs (its scenarios, Simulate with details and the step in view), Report (a view of the XML), History.
// Kept in the address: #p=<process>&tab=&run=&q=&industry=&subject=&tag=

const app = document.getElementById('app');
/** The pages' JSON (their blocks), by name. */
const PAGES = {};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let data, viewer = null, shownXml = null, sim = null;

// what the page shows, from its hash; a case by the address's query too (/ui/page/case-viewer?case=<id>, as HRDemo and the
// docs link to it), the hash's winning
const params = () => {
    const h = Object.fromEntries(new URLSearchParams(location.hash.slice(1))), q = new URLSearchParams(location.search).get('case');
    return q && !('case' in h) ? { case: q, ...h } : h;
};
const go = changes => { location.hash = new URLSearchParams(Object.entries({ ...params(), ...changes }).filter(([, v]) => v !== '' && v != null)).toString(); };
const subjectOf = p => data.concepts[p.objects[0]]?.subject ?? 'unplaced';
const nice = s => String(s ?? '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

// the page asked for (?page=<name>: an application's own page of this kind, B29), else the kind's own
// the page served by its own address (/ui/page/<name>): its JSON in it (routes/pages.ts), so its name and kind from it
const SERVED = (() => { try { return JSON.parse(document.getElementById('page-json')?.textContent ?? 'null'); } catch { return null; } })();
const PAGE_ASKED = (() => { const n = new URLSearchParams(location.search).get('page') ?? (SERVED ? decodeURIComponent(location.pathname.split('/').pop()) : null); return n && /^[a-z][a-z0-9-]{0,40}$/.test(n) ? n : null; })();
const pageName = () => PAGE_ASKED ?? (SW.cases ? 'cases' : SW.single ? 'case-viewer' : EDIT ? 'editor' : 'catalog');
async function start() {
    if (EDIT) for (const href of ['https://unpkg.com/bpmn-js@17.11.1/dist/assets/diagram-js.css', 'https://unpkg.com/bpmn-js@17.11.1/dist/assets/bpmn-js.css',
        'https://unpkg.com/bpmn-js@17.11.1/dist/assets/bpmn-font/css/bpmn-embedded.css', 'vendor/properties-panel.css'])
        document.head.insertBefore(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }), document.head.querySelector('link[href="catalog.css"]'));
    // the catalog's file is made by scripts/generate.mjs and not kept in the repository: without it, an empty catalog. The
    // Cases and Instance Details pages show the server's cases (SERVER), and do not ask for it
    const none = { processes: [], industries: {}, concepts: {} };
    data = SW.cases || SW.single ? none : await fetch('data/catalog.json').then(r => r.ok ? r.json() : null).catch(() => null) ?? none;
    if (SW.cases || SW.single) await loadServerCases();
    // the pages laid out as blocks (pages/<name>.page.json, an application's over it): read once
    for (const name of new Set(['cases', 'case-viewer', 'catalog', 'editor', pageName()])) PAGES[name] = await fetch(`${name}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
    // what was edited and saved in this browser (edit.html), over the catalog's (both pages show it)
    for (const p of data.processes) if (savedEdits()[p.name]) Object.assign(p, savedEdits()[p.name], { edited: true });
    for (const i of Object.values(data.industries)) i.title = i.title.replace(/ (Model )?Pattern$/, '').replace(/ Concepts$/, '');
    // the BPMN features a process uses (a stand-in, read from its XML here; the real catalog has its feature catalog)
    for (const p of data.processes) p.features = FEATURES.filter(([, re]) => re.test(p.xml)).map(([name]) => name);
    window.addEventListener('hashchange', draw);
    draw();
}

function shown(f) {
    const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return data.processes.filter(p => (!f.topic || (p.category || 'Other') === f.topic) && (!f.feature || p.features.includes(f.feature))
        && words.every(w => `${p.title} ${p.description} ${p.tags.join(' ')} ${p.objects.map(o => data.concepts[o]?.title).join(' ')}`.toLowerCase().includes(w)));
}

function chips(kind, values, on, label = v => v) {
    return values.map(([v, n]) => `<button class="chip ${on === v ? 'on' : ''}" data-f="${kind}" data-v="${esc(v)}">${esc(label(v))} <span class="n">${n}</span></button>`).join('');
}
const counts = (list, key) => [...list.reduce((m, p) => { for (const k of [].concat(key(p))) m.set(k, (m.get(k) ?? 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0]));

/** The run open on the Catalog (a scenario chosen, its Scenarios tab) or the Editor (a scenario, its Run view): its
 * pieces are blocks of their own, as on Cases and Instance Details (B24). { s: the run, at: for the Playground link } */
function openRun(p, f) {
    if (!p || !SW.simulate) return null;
    if (EDIT) {
        const { blocks } = splitFeature(p.feature);
        const sel = f.sc === 'all' ? 'all' : Math.min(Number(f.sc ?? 0) || 0, Math.max(0, blocks.length - 1));
        const run = typeof sel === 'number' && blocks[sel] ? p.scenarios.find(x => x.name === blocks[sel].name) : null;
        const sv = run ? (['run', 'play', 'checks', 'inspect', 'text'].includes(f.sv) ? f.sv : 'run') : 'text';
        return run && sv === 'run' ? { s: run, at: null } : null;
    }
    const n = Number(f.run), s = p.scenarios[n];
    return (f.tab ?? 'runs') === 'runs' && s ? { s, at: { p, n } } : null;
}
/** A run's panels (the same as Cases' and Instance Details'), on the Catalog and the Editor: nothing (false) with no run. */
const RUN_PANELS = {
    instanceInfo: ({ run }) => run ? { html: infoCard(run.s, true) } : false,
    instanceData: ({ run }) => run ? { html: dataCard(run.s, true) } : false,
    diagramActions: ({ run }) => run ? { html: RUN.actions(run.s, run.at, true), cls: 'run' } : false,
    runFilter: ({ run }) => run ? { html: filterBar(run.s), cls: 'run' } : false,
    timeline: ({ run }) => run ? { html: RUN.timeline(run.s, true), cls: 'run' } : false,
    items: ({ run }) => run ? { html: RUN.items(run.s, true), cls: 'run', count: run.s.items.filter(i => !/Flow/.test(i.type)).length } : false,
};
/** The Catalog page's panels, by their names (panels.json), each its markup as it was on the page. A tab's `tab`: its label. */
const CATALOG_PANELS = {
    pageHeader: () => ({ html: `<header class="top "><h1>${skinTitle()}</h1>${skinSwitch()}</header>` }),
    modelFilters: ({ f }) => ({ html: `<section class="filters  ${off('filters')}">
      <div class="searchline"><input type="search" id="q" placeholder="Search: name, purpose, tag, business object…" value="${esc(f.q ?? '')}"></div>
      <div class="row"><span class="lbl">Topic</span>${chips('topic', counts(data.processes, x => x.category || 'Other'), f.topic)}
        <label class="feat"><span class="lbl">BPMN feature</span><select id="feature"><option value="">Any feature</option>${counts(data.processes, x => x.features).sort((a, b) => a[0].localeCompare(b[0])).map(([v, n]) => `<option value="${esc(v)}" ${f.feature === v ? 'selected' : ''}>${esc(v)} (${n})</option>`).join('')}</select></label></div>
    </section>` }),
    modelList: ({ list, p }) => ({ count: list.length, html: `<nav class="list">
        <div id="list">${listHtml(list, p)}</div></nav>` }),
    modelSummary: ({ p }) => p && { html: summaryHtml(p) },
    modelDiagram: ({ p }) => p && { html: diagramHtml() },
    scenarios: ({ p, f }) => p && { html: runs(p, f), tab: `Scenarios <span class="n">${p.scenarios.length}</span>` },
    report: ({ p }) => p && { html: report(p), tab: 'Report' },
    history: ({ p }) => p && { html: history(p), tab: `History <span class="n">${p.history.length}</span>` },
    ...RUN_PANELS,
};
/** The Editor page's panels, by their names (panels.json), each its markup as it was on the page. */
const EDITOR_PANELS = {
    pageHeader: ({ f, p }) => ({ html: `<header class="top fixedtop"><h1>${skinTitle()}</h1><span class="editbadge">Editing</span><a class="small" href="${skinHref('catalog')}">Open in the catalog ↗</a>${skinSwitch()}${viewMenu()}</header>${p ? editToolsHtml(p, f) : ''}` }),
    modelFilters: c => CATALOG_PANELS.modelFilters(c),
    modelList: c => CATALOG_PANELS.modelList(c),
    modelSummary: ({ p }) => p && { html: editSummaryHtml(p) },
    modeler: ({ p }) => p && { html: modelerHtml() },
    scenarios: ({ p, f }) => p && { html: scenEditor(p, f), tab: `Scenarios <span class="n">${(p.feature.match(/^\s*Scenario/gm) ?? []).length}</span>` },
    report: ({ p }) => p && { html: report(p), tab: 'Report' },
    history: ({ p }) => p && { html: history(p), tab: `History <span class="n">${p.history.length}</span>` },
    ...RUN_PANELS,
};
/** A tab's panel and the address's tab (the Catalog's own names: runs, report, history). */
const TAB_OF = { scenarios: 'runs', report: 'report', history: 'history' };
function draw() {
    // the browser's tab: the page's own title (its page file's)
    if (PAGES[pageName()]?.title) document.title = PAGES[pageName()].title;
    const f = params();
    if (SW.cases) return drawCases(f);
    if (SW.single) return drawInstance(f);
    const list = shown(f);
    const p = data.processes.find(x => x.name === f.p) ?? list[0];
    {
        const page = PAGES[pageName()], panels = EDIT ? EDITOR_PANELS : CATALOG_PANELS;
        if (!page?.blocks) { app.innerHTML = `<p class="note">This page has no layout (pages/${EDIT ? 'editor' : 'catalog'}.page.json: blocks).</p>`; return; }
        const at = Object.keys(TAB_OF).find(k => TAB_OF[k] === (f.tab ?? 'runs')) ?? 'scenarios';
        const ctx = { f, list, p, run: openRun(p, f) };
        drawBlocks(app, page, name => name === 'pageHeader' || !panels[name] ? null : panels[name](ctx) || false,
            { header: panels.pageHeader({ f, list, p }).html, tab: names => names.includes(at) ? at : names[0], onTab: name => go({ tab: TAB_OF[name] ?? name }) });
    }
    const q = document.getElementById('q');
    // typing narrows the list only (a moment after the last key): the search keeps its focus, the process stays open
    let wait = null;
    q.oninput = () => {
        clearTimeout(wait);
        wait = setTimeout(() => {
            const now = { ...params(), q: q.value };
            window.history.replaceState(null, '', '#' + new URLSearchParams(Object.entries(now).filter(([, v]) => v)).toString());
            const found = shown(now);
            document.getElementById('list').innerHTML = listHtml(found, p);
            const n = document.querySelector('.blk[data-panel="modelList"] .pcount'); if (n) n.textContent = found.length;
            wireList();
        }, 150);
    };
    app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => go({ [b.dataset.f]: f[b.dataset.f] === b.dataset.v ? '' : b.dataset.v, p: '' }));
    document.getElementById('feature').onchange = e => go({ feature: e.target.value, p: '' });
    wireList();
    if (p) wire(p, f);
}

/** One instance's details, the whole page (the Instance Details skin): the address names it, #p=<process>&run=<scenario,
 * by its number or its name>; no catalog around it (search, list, summary, tabs, the other scenarios). */
/** The Instance Details page's panels, by their names (panels.json), each its markup as it was on the page. */
const INSTANCE_PANELS = {
    instanceHead: ({ f, p, s }) => ({ html: `<header class="top fixedtop instance"><h1>${esc(SKINS.instance.title)}</h1>
      ${s ? `<span class="st ${s.status === 'end' ? 'end' : 'wait'}">${esc(s.status ?? '—')}</span>${s.label ? `<b>${esc(s.label)}</b>` : ''}<span class="muted">${esc(s.name)} · ${esc(p.title)}</span>` : ''}${skinSwitch()}</header>
      ${s ? '' : `<p class="note">${p ? `No instance “${esc(f.run ?? '')}” of ${esc(p.title)}.` : `No process “${esc(f.p ?? '')}”.`} The address names one: <code>?skin=instance#p=&lt;process&gt;&amp;run=&lt;scenario&gt;</code></p>`}` }),
    diagram: ({ s }) => s ? { html: diagramHtml() } : false,
    instanceInfo: ({ s }) => s ? { html: infoCard(s, true) } : false,
    instanceData: ({ s }) => s ? { html: dataCard(s, true) } : false,
    diagramActions: ({ p, n, s }) => s ? { html: RUN.actions(s, { p, n }, true), cls: 'run' } : false,
    runFilter: ({ s }) => s ? { html: filterBar(s), cls: 'run' } : false,
    timeline: ({ s }) => s ? { html: RUN.timeline(s, true), cls: 'run' } : false,
    items: ({ s }) => s ? { html: RUN.items(s, true), cls: 'run', count: s.items.filter(i => !/Flow/.test(i.type)).length } : false,
};
/** The Instance Details page: its page JSON's blocks (pages/case-viewer.page.json, an application's over it). */
function drawInstance(f) {
    // a server case (#case=<id>, B28), else a recorded run (#p=<process>&run=<scenario>)
    const one = SERVER.on && f.case ? serverCase(f.case) : null;
    if (SERVER.on && f.case && !one) { app.innerHTML = '<p class="muted pad">Reading the case…</p>'; return; }
    if (one?.error) { app.innerHTML = `<p class="note">${esc(one.error)}</p>`; return; }
    const p = one ? one.p : data.processes.find(x => x.name === f.p);
    const n = one ? null : p ? (/^\d+$/.test(f.run ?? '') ? Number(f.run) : p.scenarios.findIndex(x => x.name === f.run)) : -1;
    const s = one ? one.s : p?.scenarios[n];
    const page = PAGES[pageName()];
    if (!page?.blocks) { app.innerHTML = '<p class="note">Instance Details has no layout (pages/case-viewer.page.json: blocks).</p>'; return; }
    drawBlocks(app, page, name => !INSTANCE_PANELS[name] ? null : INSTANCE_PANELS[name]({ f, p, n, s }));
    if (s) wire(p, one ? { ...f, tab: 'runs', serverRun: s, svg: one.svg } : { ...f, run: String(n), tab: 'runs' });
}
/** The Cases page (the shell's, ui/pages/cases.js): the filters across the top (the status as chips, a search, the
 * process), the cases as a list (its columns chosen, sorted by a heading, resized by its edge; its width dragged), the
 * one chosen beside it, its Instance Details. Here each scenario's run is a case. */
const CASE_STATUS = [['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed']];
const caseStatus = s => !s.ok ? 'error' : s.status === 'end' ? 'end' : 'running';
const CASE_COLS = {
    case: { label: 'Case', cell: c => `<b>${esc(c.s.name)}</b>`, key: c => c.s.name.toLowerCase(), w: 260, fixed: true },
    process: { label: 'Process', cell: c => esc(c.p.title), key: c => c.p.title.toLowerCase(), w: 160 },
    status: { label: 'Status', cell: c => `<span class="st ${caseStatus(c.s) === 'end' ? 'end' : caseStatus(c.s) === 'error' ? 'cancelled' : 'wait'}">${esc(CASE_STATUS.find(x => x[0] === caseStatus(c.s))[1])}</span>`, key: c => caseStatus(c.s), w: 100 },
    started: { label: 'Started', cell: c => when(c.s.startedAt), key: c => c.s.startedAt ?? '', w: 130 },
    ended: { label: 'Ended', cell: c => when(c.s.endedAt), key: c => c.s.endedAt ?? '', w: 130 },
    steps: { label: 'Steps', cell: c => c.server ? '' : String(c.s.items.filter(i => !/Flow/.test(i.type)).length), key: c => c.s.items.length, w: 60 },
    id: { label: 'Id', cell: c => `<code>${esc(c.id)}</code>`, key: c => c.id, w: 160 },
};
/** A panel's options in this page's JSON (`panels`, an application's page file over the product's: routes/pages.ts). */
const panelOptions = name => { const o = PAGES[pageName()]?.panels?.[name]; return o && typeof o === 'object' ? o : {}; };
/** A panel's `columns` in the page's JSON, those `known` has: the columns it starts with, before a person chooses. */
const pageColumns = (name, known) => Array.isArray(panelOptions(name).columns) ? panelOptions(name).columns.filter(k => known[k]) : null;
function casePrefs() {
    let v = {}; try { v = JSON.parse(localStorage.getItem('catalog.cases') || '{}'); } catch { }
    const columns = Array.isArray(v.columns) ? v.columns.filter(k => CASE_COLS[k]) : pageColumns('caseList', CASE_COLS) ?? ['case', 'process', 'status', 'started'];
    // the columns in the order chosen (a heading dragged moves it); the case's own always among them
    return { width: v.width ?? 520, columns: columns.includes('case') ? columns : ['case', ...columns], widths: v.widths ?? {} };
}
const saveCasePrefs = v => { try { localStorage.setItem('catalog.cases', JSON.stringify(v)); } catch { } };
/**
 * The server's cases (B28): the Cases and Instance Details pages read them through the server, as the person may see
 * them (GET /ui/data/cases: the list; GET /ui/page/data/case/:id: one, its steps, their stories, its diagram; API v3
 * underneath), in the pages' shape: { id, p: its process, s: its run (status, steps, data, stories) }. Where no server
 * answers (the prototype's own files), the recorded runs, as before.
 */
const SERVER = { on: false, list: [], processes: [], cases: {}, loading: {} };
async function loadServerCases() {
    try {
        const res = await fetch('/ui/data/cases', { credentials: 'same-origin' });
        if (!res.ok || !/json/.test(res.headers.get('content-type') ?? '')) return;
        const answer = await res.json();
        SERVER.on = true; SERVER.processes = answer.processes ?? [];
        SERVER.me ??= await fetch('data/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : {}).then(m => m.user ?? null).catch(() => null);
        SERVER.list = (answer.cases ?? []).map(c => ({ id: c.id, server: true, p: { name: c.name, title: c.name, scenarios: [] },
            s: { name: c.label || c.name, label: c.label, status: c.status, ok: c.status !== 'error', startedAt: c.startedAt, endedAt: c.endedAt, items: [] } }));
    } catch { }
}
// work done from a small panel (widgets.js: a case started, a task taken or completed): the cases read again
window.addEventListener('owf:work', async () => { if (!SERVER.on) return; await loadServerCases(); SERVER.cases = {}; SERVER.loading = {}; draw(); });
/** One server case, read once: null while it is being read (the page drawn again when it is), or { error }. */
function serverCase(id) {
    if (SERVER.cases[id]) return SERVER.cases[id];
    SERVER.loading[id] ??= fetch(`data/case/${encodeURIComponent(id)}`, { credentials: 'same-origin' }).then(r => r.json())
        .then(d => { SERVER.cases[id] = fromServer(d); }).catch(e => { SERVER.cases[id] = { error: e.message }; }).then(() => draw());
    return null;
}
/** A case as the server gives it (routes/pages.ts), in the pages' shape: a step's element its id, its user its user. */
function fromServer(d) {
    if (!d?.instance) return { error: d?.error ?? (d?.summaryOnly ? 'Only a summary of this case is yours to see' : 'The case could not be read') };
    const i = d.instance;
    return { id: i.id, server: true, svg: d.svg ?? null, p: { name: i.name, title: i.name, scenarios: [], xml: d.source ?? '' },
        s: { name: i.label || i.name, label: i.label, status: i.status, ok: i.status !== 'error', startedAt: i.startedAt, endedAt: i.endedAt,
            data: i.data ?? {}, stories: d.stories ?? {}, timeline: d.timeline ?? null, items: (d.items ?? []).map(x => ({ ...x, itemId: x.id, id: x.elementId, user: x.userName ?? null })) } };
}
/**
 * What one may do on a step of a server case (B27: only where it applies): a waiting user task's Complete… (it is the
 * person's: the form, as a pop-up) and Assign… (the assignment, as a pop-up; the server decides who may). After either,
 * the case is read again.
 */
function itemActions(i) {
    if (!i.itemId || i.status !== 'wait' || !/UserTask/.test(i.type ?? '')) return '';
    const mine = SERVER.me && i.assignee === SERVER.me;
    return `${mine ? `<button class="small iact" data-iact="complete" data-item="${esc(i.itemId)}" data-name="${esc(i.name || i.id)}">Complete…</button>` : ''}
        <button class="small iact" data-iact="assign" data-item="${esc(i.itemId)}" data-name="${esc(i.name || i.id)}">Assign…</button>`;
}
document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-iact]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.item, title = b.dataset.name;
    const again = () => { SERVER.cases = {}; SERVER.loading = {}; loadServerCases().then(draw); };
    if (b.dataset.iact === 'assign') return openAssignPopup({ tasks: [{ id, label: title }], onDone: again });
    const res = await fetch(`/ui/tasks/data/tasks/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    const task = await res.json().catch(() => ({}));
    if (!res.ok) return alert(`The task's form could not be read: ${task.error ?? res.status}`);
    openFormPopup({ task: id, title, instructions: task.instructions, fields: task.fields ?? [], onDone: again });
}, true);
const allCases = () => SERVER.on ? SERVER.list : data.processes.flatMap(p => p.scenarios.map((s, n) => ({ p, s, n, id: `${p.name}#${n + 1}` })));
function shownCases(f) {
    const q = (f.q ?? '').toLowerCase(), key = CASE_COLS[f.sort]?.key ?? CASE_COLS.started.key, sign = f.order === 'asc' ? 1 : -1;
    return allCases().filter(c => (!f.status || f.status === 'all' || caseStatus(c.s) === f.status) && (!f.process || c.p.name === f.process)
        && (!q || `${c.s.name} ${c.p.title} ${c.id}`.toLowerCase().includes(q)))
        .sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * sign; });
}
function caseRows(list, sel, v) {
    const cols = v.columns;
    return list.map(c => `<tr class="${c.id === sel?.id ? 'on' : ''}" data-case="${esc(c.id)}">${cols.map(k => `<td>${CASE_COLS[k].cell(c)}</td>`).join('')}</tr>`).join('')
        || `<tr><td colspan="${cols.length}" class="muted pad">No cases match.</td></tr>`;
}
/** The Cases page's context: what its panels draw from (the cases, the one chosen, the list's columns and order). */
function casesContext(f) {
    const v = casePrefs(), all = allCases(), list = shownCases(f);
    const selRow = all.find(c => c.id === f.case) ?? list[0];
    const read = selRow?.server ? serverCase(selRow.id) : selRow;
    const sel = read && !read.error ? read : null, note = selRow?.server && !read ? 'Reading the case…' : read?.error ?? null;
    const cols = v.columns;
    const sortBy = f.sort && CASE_COLS[f.sort] ? f.sort : 'started', order = f.order === 'asc' ? 'asc' : 'desc';
    const count = st => st === 'all' ? all.length : all.filter(c => caseStatus(c.s) === st).length;
    const tableW = cols.reduce((n, k) => n + (v.widths[k] ?? CASE_COLS[k].w), 0);
    return { f, v, all, list, sel, selRow, note, cols, sortBy, order, count, tableW };
}
/** The Cases page's panels, by their names (panels.json), each its markup as it was on the page: drawn from the context. */
const CASE_PANELS = {
    pageHeader: ({ }) => ({ html: `<header class="top fixedtop cases-head"><h1>${skinTitle()}</h1><span class="muted">What is happening with the business processes?</span>${skinSwitch()}</header>` }),
    caseFilters: ({ f, count }) => ({ html: `<section class="cpanel casefilters">
      <div class="row">${CASE_STATUS.concat([['terminated', 'Ended early']]).map(([k, l]) => `<button class="chip ${(f.status || 'all') === k ? 'on' : ''}" data-cstatus="${k}">${l}${k === 'terminated' ? '' : ` <span class="n">${count(k)}</span>`}</button>`).join('')}
        <button class="primary startcase" title="A prototype: nothing starts here">Start a case…</button></div>
      <div class="row fields">
        <label class="fld grow"><span>Search</span><input type="search" id="cq" placeholder="Name, label or id" value="${esc(f.q ?? '')}"></label>
        <label class="fld"><span>Process</span><select id="cproc"><option value="">Any process</option>${(SERVER.on ? SERVER.processes.map(n => ({ name: n, title: n })) : data.processes).map(p => `<option value="${esc(p.name)}" ${f.process === p.name ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></label>
        <label class="fld"><span>Started</span><select><option>Any time</option><option>Today</option><option>Last 7 days</option><option>Last 30 days</option><option>Last 90 days</option></select></label>
        <label class="opt"><input type="checkbox"> My cases</label><label class="opt"><input type="checkbox" checked> Test runs</label>
        ${f.q || f.process || (f.status && f.status !== 'all') ? '<button class="small" id="cclear">Clear</button>' : ''}
      </div></section>` }),
    caseList: ({ list, selRow: sel, v, cols, sortBy, order, tableW }) => ({ html: `<div class="cpanel caselist">
        <div class="list-head">
          <span class="list-tools"><details class="viewmenu colsmenu"><summary>Columns ▾</summary><div class="vm">${Object.entries(CASE_COLS).map(([k, c]) => `<label><input type="checkbox" data-casecol="${k}" ${cols.includes(k) ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${esc(c.label)}</label>`).join('')}</div></details>
</span></div>
        <table class="items cases" style="width:${tableW}px"><colgroup>${cols.map(k => `<col data-ccol="${k}" style="width:${v.widths[k] ?? CASE_COLS[k].w}px">`).join('')}</colgroup>
        <thead><tr>${cols.map(k => `<th draggable="true" data-csort="${k}" title="Click to sort by ${esc(CASE_COLS[k].label)}; drag to move it; drag its right edge to resize it"><span class="thl">${esc(CASE_COLS[k].label)}${sortBy === k ? (order === 'asc' ? ' ▲' : ' ▼') : ''}</span><span class="th-resize" draggable="false" data-ccolresize="${k}"></span></th>`).join('')}</tr></thead>
        <tbody id="caserows">${caseRows(list, sel, v)}</tbody></table></div>`, count: list.length }),
    instanceHead: ({ sel, note }) => ({ html: sel ? `<div class="idhead"><h2>Instance Details</h2><div class="small"><a href="?skin=catalog#p=${esc(sel.p.name)}">${esc(sel.p.title)}</a></div><div class="small"><a href="?skin=catalog#p=${esc(sel.p.name)}&tab=report">How this process goes</a></div><div class="idid muted small">ID: ${esc(sel.id)}</div></div>` : `<p class="muted pad">${esc(note ?? 'Choose a case.')}</p>` }),
    instanceInfo: ({ sel }) => sel ? { html: infoCard(sel.s, true) } : false,
    instanceData: ({ sel }) => sel ? { html: dataCard(sel.s, true) } : false,
    diagram: ({ sel }) => sel ? { html: `<section class="cpanel diagpanel">${diagramHtml()}</section>` } : false,
    diagramActions: ({ sel }) => sel ? { html: RUN.actions(sel.s, sel, true), cls: 'run' } : false,
    runFilter: ({ sel }) => sel ? { html: filterBar(sel.s), cls: 'run' } : false,
    timeline: ({ sel }) => sel ? { html: RUN.timeline(sel.s, true), cls: 'run' } : false,
    items: ({ sel }) => sel ? { html: RUN.items(sel.s, true), cls: 'run', count: sel.s.items.filter(i => !/Flow/.test(i.type)).length } : false,
};
// every kind of page may have the small panels (B33)
for (const panels of [CATALOG_PANELS, EDITOR_PANELS, CASE_PANELS, INSTANCE_PANELS]) Object.assign(panels, WIDGETS);
/** The Cases page: its page JSON's blocks (pages/cases.page.json, an application's over it), each a panel above. */
function drawCases(f) {
    const c = casesContext(f), { v, list, sel, sortBy, order } = c;
    if (!PAGES[pageName()]?.blocks) { app.innerHTML = `<p class="note">This page has no layout (pages/${esc(pageName())}.page.json: blocks).</p>`; return; }
    drawBlocks(app, PAGES[pageName()], name => name === 'pageHeader' || !CASE_PANELS[name] ? null : CASE_PANELS[name](c), { header: CASE_PANELS.pageHeader(c).html });
    // the search narrows the list only (its focus kept), as the catalog's
    const q = document.getElementById('cq'); let wait = null;
    q.oninput = () => { clearTimeout(wait); wait = setTimeout(() => {
        const now = { ...params(), q: q.value };
        window.history.replaceState(null, '', '#' + new URLSearchParams(Object.entries(now).filter(([, x]) => x)).toString());
        const found = shownCases(now);
        document.getElementById('caserows').innerHTML = caseRows(found, c.selRow, casePrefs()); wireCaseRows();
        const n = document.querySelector('.blk[data-panel="caseList"] .pcount'); if (n) n.textContent = found.length;
    }, 150); };
    app.querySelectorAll('[data-cstatus]').forEach(b => b.onclick = () => go({ status: b.dataset.cstatus === 'all' ? '' : b.dataset.cstatus }));
    document.getElementById('cproc').onchange = e => go({ process: e.target.value });
    document.getElementById('cclear')?.addEventListener('click', () => go({ q: '', process: '', status: '' }));
    // a heading's click sorts; the click that ends a resize (its mouseup on the heading) does not
    let resized = 0;
    app.querySelectorAll('[data-csort]').forEach(th => th.onclick = () => Date.now() - resized < 300 ? null : go({ sort: th.dataset.csort, order: sortBy === th.dataset.csort && order === 'desc' ? 'asc' : sortBy === th.dataset.csort ? 'desc' : (['started', 'ended', 'steps'].includes(th.dataset.csort) ? 'desc' : 'asc') }));
    app.querySelectorAll('[data-casecol]').forEach(c => c.onchange = () => {
        const p = casePrefs(), k = c.dataset.casecol;
        p.columns = c.checked ? [...p.columns.filter(x => x !== k), k] : p.columns.filter(x => x !== k);
        saveCasePrefs(p); draw();
    });
    // a heading dragged onto another moves it there, before or after it by its half (as the items' table); remembered
    let dragged = null;
    const heads = () => app.querySelectorAll('th[data-csort]');
    heads().forEach(th => {
        th.ondragstart = e => { dragged = th.dataset.csort; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragged); th.classList.add('dragging'); };
        th.ondragend = () => { dragged = null; resized = Date.now(); heads().forEach(x => x.classList.remove('dragging', 'drop-before', 'drop-after')); };
        th.ondragover = e => {
            if (!dragged || dragged === th.dataset.csort) return;
            e.preventDefault();
            const after = e.clientX > th.getBoundingClientRect().left + th.offsetWidth / 2;
            heads().forEach(x => x.classList.remove('drop-before', 'drop-after'));
            th.classList.add(after ? 'drop-after' : 'drop-before');
        };
        th.ondrop = e => {
            e.preventDefault();
            if (!dragged || dragged === th.dataset.csort) return;
            const after = e.clientX > th.getBoundingClientRect().left + th.offsetWidth / 2;
            const p = casePrefs(), cols = p.columns.filter(k => k !== dragged);
            cols.splice(cols.indexOf(th.dataset.csort) + (after ? 1 : 0), 0, dragged);
            p.columns = cols; saveCasePrefs(p); resized = Date.now(); draw();
        };
    });
    // a heading's edge: its width; the list's edge: the list's width
    app.querySelectorAll('[data-ccolresize]').forEach(h => {
        h.onclick = e => e.stopPropagation();
        h.onmousedown = e => {
            e.preventDefault(); e.stopPropagation();
            const k = h.dataset.ccolresize, table = h.closest('table'), col = table.querySelector(`col[data-ccol="${k}"]`);
            const x0 = e.clientX, w0 = col.getBoundingClientRect().width || parseInt(col.style.width), t0 = table.getBoundingClientRect().width;
            document.body.classList.add('resizing');
            const move = ev => { const w = Math.max(40, Math.round(w0 + ev.clientX - x0)); col.style.width = `${w}px`; table.style.width = `${t0 + w - w0}px`; };
            const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing'); resized = Date.now(); const p = casePrefs(); p.widths[k] = parseInt(col.style.width); saveCasePrefs(p); };
            document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
        };
    });
    wireCaseRows();
    if (sel) wire(sel.p, sel.server ? { ...f, tab: 'runs', serverRun: sel.s, svg: sel.svg } : { ...f, run: String(sel.n), tab: 'runs' });
}
function wireCaseRows() { app.querySelectorAll('tr[data-case]').forEach(r => r.onclick = () => { stopSim(); go({ case: r.dataset.case }); }); }

const diagramHtml = () => `<div class="diagram"><div class="zoom"><button data-zoom="-1" title="Smaller">−</button><button data-zoom="0" title="Fit">Fit</button><button data-zoom="1" title="Larger">+</button></div>
      <div id="canvas" data-theme="light"></div><div id="details" class="details" hidden></div></div>`;

/** BPMN features, each found in a model's XML by a pattern (a stand-in for OWF's feature catalog). */
const FEATURES = [
    ['User task', /:userTask\b/], ['Service task', /:serviceTask\b/], ['Script task', /:scriptTask\b/], ['Business rule task', /:businessRuleTask\b/],
    ['Send task', /:sendTask\b/], ['Receive task', /:receiveTask\b/], ['Call activity', /:callActivity\b/], ['Sub-process', /:subProcess\b/],
    ['Transaction', /:transaction\b/], ['Ad-hoc sub-process', /:adHocSubProcess\b/], ['Multi-instance', /multiInstanceLoopCharacteristics/],
    ['Exclusive gateway', /:exclusiveGateway\b/], ['Parallel gateway', /:parallelGateway\b/], ['Inclusive gateway', /:inclusiveGateway\b/],
    ['Event-based gateway', /:eventBasedGateway\b/], ['Timer event', /timerEventDefinition/], ['Message event', /messageEventDefinition/],
    ['Signal event', /signalEventDefinition/], ['Error event', /errorEventDefinition/], ['Escalation event', /escalationEventDefinition/],
    ['Compensation', /compensateEventDefinition/], ['Boundary event', /:boundaryEvent\b/], ['Lanes', /:laneSet\b/], ['Pools', /:participant\b/],
    ['Forms', /formField/], ['Policies', /owf:policy=/],
];

/** The list's width: dragged at its right edge (180 to 640 px); this browser remembers it. */
function listWidth() { try { const w = Number(localStorage.getItem('catalog.listWidth')); return w >= 180 && w <= 640 ? w : 300; } catch { return 300; } }
document.addEventListener('mousedown', e => {
    if (!e.target.classList?.contains('resizer')) return;
    e.preventDefault();
    const split = e.target.closest('.split'), x0 = e.clientX, w0 = listWidth();
    let w = w0;
    const move = m => { w = Math.max(180, Math.min(640, w0 + m.clientX - x0)); split.style.setProperty('--listw', `${w}px`); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        try { localStorage.setItem('catalog.listWidth', String(w)); } catch { } };
    document.body.classList.add('resizing');
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
});

function listHtml(list, p) {
    return list.map(x => `<button class="item ${x === p ? 'on' : ''}" data-p="${x.name}"><b>${esc(x.title)}</b><span class="muted small">${esc(data.industries[x.industry]?.title ?? x.industry)} · ${esc(nice(subjectOf(x)))}</span></button>`).join('') || '<p class="muted pad">Nothing matches.</p>';
}
function wireList() { app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { stopSim(); go({ p: b.dataset.p, run: '', tab: '' }); }); }

// ---- the Model View
/** A model's summary (the Catalog's modelSummary panel). */
function summaryHtml(p) {
    return `<div class="summary panel "><div class="sumline"><b>${esc(p.title)}</b> <span class="muted small">· ${esc(p.category || 'no topic')} · ${p.objects.length} business object${p.objects.length === 1 ? '' : 's'}</span></div><div class="sumbody">
      <h2>${esc(p.title)}</h2>
      <p>${esc(p.purpose || p.description)}</p>
      <div class="row"><span class="lbl">Business objects</span>${p.objects.map((o, i) => `<button class="chip obj ${i ? '' : 'primary'}" data-o="${esc(o)}" title="${esc(data.concepts[o]?.description)}">${esc(data.concepts[o]?.title ?? o)}</button>`).join('')}
        ${p.objectsMissing.length ? `<span class="muted small">not in the model yet: ${esc(p.objectsMissing.join(', '))}</span>` : ''}</div>
      <div id="concept" class="concept" hidden></div>
    </div></div>`;
}
function view(p, f) {
    if (EDIT) return editView(p, f);
    const tab = f.tab ?? 'runs';
    const ind = data.industries[p.industry];
    return `
    ${summaryHtml(p)}
    ${diagramHtml()}
    <div class="tabs">${[['runs', `Scenarios <span class="n">${p.scenarios.length}</span>`], ['report', 'Report'], ['history', `History <span class="n">${p.history.length}</span>`]]
        .map(([t, l]) => `<button class="${tab === t ? 'on' : ''}" data-tab="${t}">${l}</button>`).join('')}</div>
    <div class="tab">${tab === 'report' ? report(p) : tab === 'history' ? history(p) : runs(p, f)}</div>`;
}

function runs(p, f) {
    const sel = SW.simulate ? p.scenarios[Number(f.run)] : null;
    return `<div class="runs">
      <ol class="scen">${p.scenarios.map((s, i) => `<li><button class="${sel === s ? 'on' : ''}" data-run="${i}"><span class="mark ${s.ok ? 'ok' : 'bad'}" title="${s.ok ? 'passes' : 'fails'}">${s.ok ? '✓' : '✗'}</span> ${esc(s.name)}</button></li>`).join('') || '<li class="muted">No scenarios.</li>'}</ol>
      <div class="run">${sel ? '' : '<p class="muted pad">Choose a scenario to see its run on the diagram.</p>'}</div></div>`;
}
/** A scenario's recorded run: Simulate (its controls, details, close-up), the filter, the timeline, its information and
 * data, its items with their Rationale. Both skins show it. */
/** A run's pieces, each a panel's (panels.json): Diagram Actions (Simulate, and the Playground where there is a case or
 * run to open there: `at`, its process and its number; not in the editor, where the Playground is a panel of its own),
 * the timeline, the items. */
const RUN = {
    actions: (sel, at = null, bare = false) => {
        const pg = at && !EDIT && at.n != null ? `<a class="small btnlink pglink" href="?skin=editor#p=${esc(at.p.name)}&tab=runs&sc=${at.n}&sv=play&case=${at.n + 1}" title="Open this case in the editor's Playground: go on with it a step at a time">⚗ Playground</a>` : '';
        // as the Task List's Case tab has it (tasklist.js): its head, ⟲ ◀ Play ▶, where the replay is; this page's options under it
        return `<section class="sim-box">${bare ? '' : '<b class="dahead">Diagram Actions</b>'}
          <div class="sim-head"><b>Simulate</b><span class="muted small">Replays the case on the diagram, one step at a time.</span>${pg}</div>
          <div class="sim">
            <button type="button" class="tool" data-sim="restart" aria-label="Replay from the start" title="From the start">⟲</button>
            <button type="button" class="tool" data-sim="back" aria-label="Step back" title="Step back">◀</button>
            <button type="button" class="btn primary" data-sim="play" id="simplay">▶ Play</button>
            <button type="button" class="tool" data-sim="step" aria-label="Step forward" title="Step forward">▶</button>
            <input type="range" id="simpos" min="0" max="${sel.items.length}" value="0" aria-label="Where the replay is">
            <span id="simtext" class="small muted"></span>
          </div>
          <div class="sim-opts"><span class="speed" title="Speed"><button data-speed="-1" title="Slower">«</button><span id="speedv">${speed}×</span><button data-speed="1" title="Faster">»</button></span>
            <label class="opt"><input type="checkbox" id="optauto" ${autoStart() ? 'checked' : ''}> Auto-start</label>
            <label class="opt"><input type="checkbox" id="optdetails" checked> Show details</label><label class="opt"><input type="checkbox" id="optcloseup" checked> Show close-up</label></div>
        </section>
        <ul id="simwhy" class="simwhy"></ul>
        ${sel.error ? `<p class="note">${esc(sel.error)}</p>` : ''}`;
    },
    timeline: (sel, bare = false) => bare ? timeline(sel) : `<details open><summary>Timeline</summary>${timeline(sel)}</details>`,
    items: (sel, bare = false) => bare ? `<p class="muted small">Each step in order; ▸ opens what happened to it and why: who acted and with what, the decisions made there with the values they read.</p>
          <div class="itemswrap">${itemsTable(sel)}</div>` : `<details open><summary>Items and their Rationale (${sel.items.filter(i => !/Flow/.test(i.type)).length})</summary>
          <p class="muted small">Each step in order; ▸ opens what happened to it and why: who acted and with what, the decisions made there with the values they read.</p>
          <div class="itemswrap">${itemsTable(sel)}</div></details>`,
};
/** A run's details, its pieces together (the catalog's runs, the editor's, an instance's). */
function runDetail(sel, at = null) {
    return `        <div class="cards">${infoCard(sel)}${dataCard(sel)}</div>
        ${RUN.actions(sel, at)}
        ${filterBar(sel)}
        ${RUN.timeline(sel)}
        ${RUN.items(sel)}`;
}

/** The case page's filters: a type of element, then an element of it; the timeline and the items show only their rows. */
function filterBar(s) {
    const steps = s.items.filter(i => !/Flow/.test(i.type));
    const types = [...new Set(steps.map(i => i.type))].sort();
    const els = [...new Map(steps.map(i => [i.id, i])).values()];
    return `<div class="ifilter"><label>Type <select id="ftype"><option value="">All types</option>${types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label>Element <select id="fel"><option value="">All elements</option>${els.map(i => `<option value="${esc(i.id)}" data-type="${esc(i.type)}">${esc(i.name ? `${i.name} (${i.id})` : i.id)}</option>`).join('')}</select></label>
      <button id="fclear">Clear</button><span id="fcount" class="muted small"></span></div>`;
}
function applyFilter(s) {
    const type = document.getElementById('ftype')?.value ?? '', el = document.getElementById('fel');
    if (!el) return;
    [...el.options].forEach(o => { o.hidden = !!(o.value && type && o.dataset.type !== type); });
    if (el.value && type && el.selectedOptions[0]?.dataset.type !== type) el.value = '';
    const keep = i => (!type || i.type === type) && (!el.value || i.id === el.value);
    const byId = new Map(s.items.map(i => [i.id, i]));
    let shownN = 0, all = 0;
    app.querySelectorAll('.items tr[data-el]').forEach(r => {
        const i = s.items.find(x => x.id === r.dataset.el && String(x.seq) === r.children[1]?.textContent);
        const ok = keep(i ?? byId.get(r.dataset.el)); r.hidden = !ok; all++; if (ok) shownN++;
        const why = r.nextElementSibling?.classList.contains('why') ? r.nextElementSibling : null;
        if (why && !ok) why.hidden = true;
    });
    document.dispatchEvent(new CustomEvent('instance-filter', { detail: { ids: type || el.value ? s.items.filter(keep).map(i => i.id) : null } }));
    document.getElementById('fcount').textContent = type || el.value ? `${shownN} of ${all} items` : '';
}

/** A run's timeline: the case page's (/modeler/timeline.js, as the Task List draws it), a server case's from the server,
 * a recorded run's from its items. A scenario runs in milliseconds, so its moments are spread on a made-up clock (one
 * every 45 minutes from its start): a picture only. */
const TL_GAP = 45 * 60e3;
function tlModel(s) {
    const moments = [...new Set(s.items.flatMap(i => [i.startedAt, i.endedAt]).filter(Boolean))].sort();
    const t0 = new Date(s.startedAt ?? moments[0] ?? Date.now()).getTime();
    const at = t => t ? t0 + Math.max(0, moments.indexOf(t)) * TL_GAP : null;
    const end = s.status === 'end' ? at(moments.at(-1)) : t0 + moments.length * TL_GAP;
    const who = i => i.user ?? i.assignee ?? [].concat(i.candidateGroups ?? []).join(', ') ?? '';
    const steps = s.items.filter(i => !/Flow/.test(i.type)).map(i => {
        const a = at(i.startedAt) ?? t0, z = i.endedAt ? at(i.endedAt) : end;
        const task = /Task$/.test(i.type) && !/Service|Script|Send|BusinessRule/.test(i.type);
        const instant = z - a < 1 && !task;
        return { i, a, z, instant, who: who(i), kind: i.status === 'cancelled' ? 'cancelled' : task ? (i.status === 'wait' ? 'waiting' : 'working') : 'other' };
    });
    const timers = steps.filter(x => /BoundaryEvent|IntermediateCatchEvent/.test(x.i.type) && /day|hour|minute|week|month|timer|lapse|remind|escalat/i.test(x.i.name ?? ''));
    return { t0, end: Math.max(end, t0 + TL_GAP), steps, timers, now: s.status !== 'end' };
}
function timeline(s) {
    if (!s.items.length) return '<p class="muted small">No times recorded.</p>';
    return '<div id="tl" class="tlbox case-timeline"></div>';
}
/** A recorded run's timeline in the case page's shape (routes/caseTimeline.ts CaseTimeline), from tlModel: a lane per step. */
function tlData(s) {
    const m = tlModel(s), iso = t => new Date(t).toISOString();
    return { start: iso(m.t0), end: iso(m.end), now: iso(m.end), running: m.now, markers: [],
        lanes: m.steps.map(x => ({ key: `${x.i.id}#${x.i.seq}`, label: x.i.name || x.i.id, bars: [{ seq: x.i.seq, itemId: x.i.itemId ?? x.i.id, elementId: x.i.id,
            name: x.i.name || x.i.id, type: x.i.type, status: x.i.status, from: iso(x.a), to: iso(x.z), open: x.i.status === 'wait', task: x.kind === 'waiting' || x.kind === 'working',
            segments: [{ from: iso(x.a), to: iso(x.z), phase: x.kind === 'waiting' ? 'waiting' : 'working', who: x.who || null }], said: [] }] })) };
}
// drawn once a run, the same element put back at each draw (its zoom and orientation stay), as the Task List does
const timelines = new WeakMap();
function wireTl(s) {
    const box = document.getElementById('tl'); if (!box) return;
    let node = timelines.get(s);
    if (!node) {
        node = document.createElement('div');
        const d = s.timeline ?? tlData(s);
        if (window.OWF?.drawTimeline) window.OWF.drawTimeline(node, d);
        if (!node.childNodes.length) node.innerHTML = '<p class="muted small">Nothing on its timeline yet.</p>';
        timelines.set(s, node);
    }
    box.replaceChildren(node);
}
function redrawTl(s) { wireTl(s); applyFilter(s); }
/** A card that folds (its header a click), open or closed as it was left. */
const cardOpen = k => { try { return localStorage.getItem(`catalog.card.${k}`) !== '0'; } catch { return true; } };
document.addEventListener('toggle', e => { const k = e.target.dataset?.card; if (k) try { localStorage.setItem(`catalog.card.${k}`, e.target.open ? '1' : '0'); } catch { } }, true);
const card = (k, title, body, bare = false) => bare ? `<div class="card" data-card="${k}">${body}</div>` : `<details class="card" data-card="${k}" ${cardOpen(k) ? 'open' : ''}><summary><h4>${title}</h4></summary>${body}</details>`;
function infoCard(s, bare = false) {
    const steps = s.items.filter(i => !/Flow/.test(i.type)), lastItem = steps[steps.length - 1];
    const fmt = t => t ? new Date(t).toLocaleString() : '—';
    const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    return card('info', 'Instance information', `<dl>${row('Status', `<span class="st ${s.status === 'end' ? 'end' : 'wait'}">${esc(s.status ?? '—')}</span>`)}${row('Label', esc(s.label ?? '—'))}${row('Scenario', esc(s.name))}${row('Started', fmt(s.startedAt))}${row('Ended', fmt(s.endedAt))}${row('Last step', esc(lastItem ? (lastItem.name || lastItem.id) : '—'))}</dl>`, bare);
}
function dataCard(s, bare = false) {
    const entries = Object.entries(s.data ?? {});
    return card('data', 'Instance data', `${entries.length ? `<dl>${entries.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</dd></div>`).join('')}</dl>` : '<p class="muted small">No data.</p>'}`, bare);
}
/** An item's row, and under it (opened by ▸) its what and why: the Rationale's rows of it, as the case page shows them. */
/** The items' columns, as the tasklist's: which are shown (Columns ▾) and how wide (a header's right edge), remembered. */
const list = v => esc([].concat(v ?? []).join(', '));
const when = t => t ? esc(new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })) : '';
const ITEM_COLS = {      // the case page's, in its order (InstanceDetails.pug); its Action on a server case's waiting tasks (B28)
    action: { name: 'Action', w: 170, cell: i => itemActions(i) },
    seq: { name: 'Seq #', w: 56, cell: i => String(i.seq) },
    id: { name: 'Element', w: 150, cell: i => `<span class="muted small">${esc(i.id)}</span>` },
    name: { name: 'Name', w: 220, cell: i => `${esc(i.name)}${i.itemKey ? ` <span class="muted small">[${esc(i.itemKey)}]</span>` : ''}${i.label ? `<div class="item-label">${esc(i.label)}</div>` : ''}` },
    started: { name: 'Started', w: 100, cell: i => `<span class="small">${clock(i.startedAt)}</span>` },
    ended: { name: 'Ended', w: 100, cell: i => `<span class="small">${clock(i.endedAt)}</span>` },
    status: { name: 'Status', w: 90, cell: i => `<span class="st ${i.status}">${esc(i.status)}</span>${i.error ? `<div class="item-error">${esc(i.error)}</div>` : ''}` },
    type: { name: 'Type', w: 130, cell: i => esc(i.type) },
    user: { name: 'User', w: 90, cell: i => esc(i.user ?? '') },
    assignee: { name: 'Assignee', w: 100, cell: i => esc(i.assignee ?? '') },
    candidateUsers: { name: 'Candidate users', w: 130, cell: i => list(i.candidateUsers) },
    candidateGroups: { name: 'Candidate groups', w: 130, cell: i => list(i.candidateGroups) },
    dueDate: { name: 'Due date', w: 120, cell: i => when(i.dueDate) },
    followUpDate: { name: 'Follow-up date', w: 120, cell: i => when(i.followUpDate) },
    priority: { name: 'Priority', w: 70, cell: i => esc(i.priority ?? '') },
};
function itemCols() {
    // the hidden ones kept (a column added later is shown)
    let v = {}; try { v = JSON.parse(localStorage.getItem('catalog.itemCols') || '{}'); } catch { }
    // none chosen yet: the page's (its items panel's `columns`), in their order, the others hidden
    const given = pageColumns('items', ITEM_COLS);
    if (given?.length && !Array.isArray(v.hidden) && !Array.isArray(v.order))
        v = { ...v, order: given, hidden: Object.keys(ITEM_COLS).filter(k => !given.includes(k)) };
    // their order (moved by dragging a header): the kept one, a column it does not know at the end
    const hidden = Array.isArray(v.hidden) ? v.hidden : [];
    const kept = Array.isArray(v.order) ? v.order.filter(k => ITEM_COLS[k]) : [];
    const order = [...kept, ...Object.keys(ITEM_COLS).filter(k => !kept.includes(k))];
    const shown = order.filter(k => !hidden.includes(k));
    return { order, shown: shown.length ? shown : ['name'], widths: v.widths ?? {} };
}
const saveItemCols = v => { try { localStorage.setItem('catalog.itemCols', JSON.stringify(v.shown ? { hidden: Object.keys(ITEM_COLS).filter(k => !v.shown.includes(k)), order: v.order, widths: v.widths } : v)); } catch { } };
const colW = (v, k) => v.widths[k] ?? ITEM_COLS[k].w;
function itemsTable(s) {
    const v = itemCols();
    return `<div class="itemsbox"><div class="itemtools"><span class="muted small">${v.shown.length} of ${Object.keys(ITEM_COLS).length} columns · drag a header to move it, its edge to resize it</span><details class="viewmenu colsmenu"><summary>Columns ▾</summary><div class="vm"><b>Columns</b>
        ${v.order.map(k => [k, ITEM_COLS[k]]).map(([k, c]) => `<label><input type="checkbox" data-itemcol="${k}" ${v.shown.includes(k) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}
        <button class="scen-add" data-itemcols="reset">Default columns and widths</button></div></details></div>
      <table class="items" style="width:${28 + v.shown.reduce((n, k) => n + colW(v, k), 0)}px"><colgroup><col style="width:28px">${v.shown.map(k => `<col data-col="${k}" style="width:${colW(v, k)}px">`).join('')}</colgroup>
      <thead><tr><th></th>${v.shown.map(k => `<th draggable="true" data-coldrag="${k}" title="Drag to move it; drag its right edge to resize it"><span class="thl">${esc(ITEM_COLS[k].name)}</span><span class="th-resize" draggable="false" data-colresize="${k}" title="Drag to resize; double-click for its default width"></span></th>`).join('')}</tr></thead><tbody>
      ${s.items.filter(i => !/Flow/.test(i.type)).map(i => itemRows(s, i)).join('')}</tbody></table></div>`;
}
/** The table drawn again in place (a column shown or hidden): its rows wired again, the filter applied again. */
function redrawItems(s) {
    const box = app.querySelector('.itemswrap'); if (!box) return;
    const open = box.querySelector('.colsmenu')?.open;
    box.innerHTML = itemsTable(s);
    if (open) box.querySelector('.colsmenu').open = true;
    wireItems(s); applyFilter(s);
}
function wireItems(s) {
    const box = app.querySelector('.itemswrap'); if (!box) return;
    box.querySelectorAll('[data-tog]').forEach(b => b.onclick = e => {
        e.stopPropagation();
        const r = app.querySelector(`tr[data-why="${b.dataset.tog}"]`);
        r.hidden = !r.hidden; b.textContent = r.hidden ? '▸' : '▾';
    });
    box.querySelectorAll('tr[data-el]').forEach(r => r.onclick = () => { focus(r.dataset.el); svgEl(r.dataset.el)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
    box.querySelectorAll('[data-itemcol]').forEach(c => c.onchange = () => {
        const v = itemCols();
        v.shown = v.order.filter(k => k === c.dataset.itemcol ? c.checked : v.shown.includes(k));
        saveItemCols(v); redrawItems(s);
    });
    box.querySelector('[data-itemcols="reset"]').onclick = () => { saveItemCols({}); redrawItems(s); };
    // a header dragged onto another: moved before it (or after it, dropped on its right half)
    let dragged = null;
    box.querySelectorAll('th[data-coldrag]').forEach(th => {
        th.ondragstart = e => { dragged = th.dataset.coldrag; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragged); th.classList.add('dragging'); };
        th.ondragend = () => { dragged = null; box.querySelectorAll('th').forEach(x => x.classList.remove('dragging', 'drop-before', 'drop-after')); };
        th.ondragover = e => {
            if (!dragged || dragged === th.dataset.coldrag) return;
            e.preventDefault();
            const after = e.clientX > th.getBoundingClientRect().left + th.offsetWidth / 2;
            box.querySelectorAll('th').forEach(x => x.classList.remove('drop-before', 'drop-after'));
            th.classList.add(after ? 'drop-after' : 'drop-before');
        };
        th.ondrop = e => {
            e.preventDefault();
            if (!dragged || dragged === th.dataset.coldrag) return;
            const after = e.clientX > th.getBoundingClientRect().left + th.offsetWidth / 2;
            const v = itemCols(), order = v.order.filter(k => k !== dragged);
            order.splice(order.indexOf(th.dataset.coldrag) + (after ? 1 : 0), 0, dragged);
            v.order = order; v.shown = order.filter(k => v.shown.includes(k));
            saveItemCols(v); redrawItems(s);
        };
    });
    box.querySelectorAll('[data-colresize]').forEach(h => {
        const k = h.dataset.colresize;
        h.onclick = e => e.stopPropagation();
        h.ondblclick = () => { const v = itemCols(); delete v.widths[k]; saveItemCols(v); redrawItems(s); };
        h.onmousedown = e => {
            e.preventDefault();
            const col = box.querySelector(`col[data-col="${k}"]`), table = box.querySelector('table.items');
            const x0 = e.clientX, w0 = col.getBoundingClientRect().width || colW(itemCols(), k), t0 = table.getBoundingClientRect().width;
            document.body.classList.add('resizing');
            const move = ev => { const w = Math.max(36, Math.round(w0 + ev.clientX - x0)); col.style.width = `${w}px`; table.style.width = `${t0 + w - w0}px`; };
            const up = () => {
                document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing');
                const v = itemCols(); v.widths[k] = parseInt(col.style.width); saveItemCols(v);
            };
            document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
        };
    });
}
const clock = t => t ? esc(new Date(t).toLocaleTimeString()) : '';
function itemRows(s, i) {
    const story = s.stories?.[i.seq] ?? { events: [], by: [] };
    const has = story.events.length || story.by.length;
    const why = has ? `<tr class="why" data-why="${i.seq}" hidden><td></td><td colspan="${itemCols().shown.length + 1}"><ul>
        ${story.by.map(b => `<li class="by"><span class="at">${esc(b.at)}</span> <b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}</li>`).join('')}
        ${story.events.map(e => `<li class="${e.decisions?.length ? 'dec' : ''}"><span class="at">${esc(e.at)}</span> ${e.raw === 'decision' && e.id && e.id !== i.id ? `${esc(e.name ? `${e.name} (${e.id})` : e.id)}:` : esc(e.word)}${(e.decisions ?? []).map(d => `${d.action ? ` <span class="${d.not ? 'not' : 'act'}">${esc(d.action)}</span>` : ''}${d.why ? `<div class="reason">${esc(d.why)}</div>` : ''}`).join('')}</li>`).join('')}</ul></td></tr>` : '';
    return `<tr data-el="${esc(i.id)}"><td>${has ? `<button class="tog" data-tog="${i.seq}" title="What happened and why">▸</button>` : ''}</td>${itemCols().shown.map(k => `<td>${ITEM_COLS[k].cell(i)}</td>`).join('')}</tr>${why}`;
}

/** The Report: a view of the XML (the process and each element, with its description, and the conditions on its flows). */
function report(p) {
    const doc = new DOMParser().parseFromString(p.xml, 'application/xml');
    const all = [...doc.getElementsByTagName('*')];
    const local = e => e.localName;
    const docOf = e => [...e.children].find(c => local(c) === 'documentation')?.textContent?.trim() ?? '';
    const flows = all.filter(e => local(e) === 'sequenceFlow');
    const nodes = all.filter(e => /Task$|Event$|Gateway$|^subProcess$|^transaction$|^adHocSubProcess$|^callActivity$/.test(local(e)) && e.getAttribute('id'));
    const named = id => { const n = nodes.find(x => x.getAttribute('id') === id); return n?.getAttribute('name') || id; };
    return `<article class="report">${nodes.map(n => {
        const out = flows.filter(fl => fl.getAttribute('sourceRef') === n.getAttribute('id'));
        const attrs = [...n.attributes].filter(a => /^(camunda|owf):/.test(a.name)).map(a => `<code>${esc(a.name)}="${esc(a.value)}"</code>`).join(' ');
        return `<section data-el="${esc(n.getAttribute('id'))}"><h4>${esc(n.getAttribute('name') || n.getAttribute('id'))} <span class="muted small">${esc(nice(local(n)))}</span></h4>
          ${docOf(n) ? `<p>${esc(docOf(n))}</p>` : ''}${attrs ? `<p class="small">${attrs}</p>` : ''}
          ${out.length > 1 ? `<ul class="small">${out.map(fl => { const c = [...fl.children].find(x => local(x) === 'conditionExpression')?.textContent?.trim(); return `<li>→ ${esc(named(fl.getAttribute('targetRef')))}${fl.getAttribute('name') ? ` (${esc(fl.getAttribute('name'))})` : ''}${c ? `: <code>${esc(c)}</code>` : n.getAttribute('default') === fl.getAttribute('id') ? ': otherwise' : ''}</li>`; }).join('')}</ul>` : ''}</section>`;
    }).join('')}</article>`;
}

function history(p) {
    return p.history.length ? `<table class="items"><thead><tr><th>Date</th><th>Who</th><th>Change</th></tr></thead><tbody>${p.history.map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.author)}</td><td>${esc(h.subject)} <span class="muted small">${esc(h.sha)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted pad">No history.</p>';
}

// ---- the diagram, its details, the run on it
async function wire(p, f) {
    if (EDIT) return wireEdit(p, f);
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go({ tab: b.dataset.tab }));
    app.querySelectorAll('[data-run]').forEach(b => b.onclick = () => { stopSim(); go({ run: f.run === b.dataset.run ? '' : b.dataset.run, tab: 'runs' }); });
    app.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
        const c = data.concepts[b.dataset.o], box = document.getElementById('concept');
        box.hidden = !box.hidden && box.dataset.o === b.dataset.o; box.dataset.o = b.dataset.o;
        box.innerHTML = `<b>${esc(c?.title)}</b> <span class="muted small">${esc(nice(c?.subject))}${c?.group ? ' / ' + esc(nice(c.group)) : ''} · ${esc(b.dataset.o)}</span><p>${esc(c?.description)}</p>`;
    });
    app.querySelectorAll('tr[data-el], .report section[data-el]').forEach(r => r.onclick = () => focus(r.dataset.el));
    const canvas = document.getElementById('canvas');
    // a page laid out without a diagram (its blocks): nothing to draw it in
    if (!canvas) { const s0 = f.serverRun ?? (SW.simulate ? p.scenarios[Number(f.run)] : null); if (s0 && (f.tab ?? 'runs') === 'runs' && document.getElementById('simtext')) wireRun(s0); return; }
    // the diagram: a picture drawn when the data was made (data/diagrams/<name>.svg): read only, no viewer
    // a server case's own diagram (B28), else the picture drawn when the data was made
    const res = f.svg ? null : await fetch(`data/diagrams/${encodeURIComponent(p.name)}.svg`).catch(() => null);
    canvas.innerHTML = f.svg ? f.svg : res?.ok ? await res.text() : '<p class="muted pad">No diagram.</p>';
    viewer = canvas.querySelector('svg');
    // its size: fitted to the panel (which the reader can resize), then − Fit +
    if (viewer) {
        const vb = (viewer.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
        const w = vb[2] || viewer.width.baseVal.value || 800, h = vb[3] || viewer.height.baseVal.value || 400;
        viewer.removeAttribute('width'); viewer.removeAttribute('height');
        let scale = 1;
        const size = () => { viewer.style.width = `${Math.round(w * scale)}px`; viewer.style.height = `${Math.round(h * scale)}px`; };
        const fit = () => { scale = Math.min((canvas.clientWidth - 20) / w, (canvas.clientHeight - 20) / h, 1); size(); };
        fit();
        app.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => { const z = Number(b.dataset.zoom); if (!z) fit(); else { scale = Math.max(0.2, Math.min(3, scale * (z > 0 ? 1.25 : 0.8))); size(); } });
    }
    canvas.onclick = e => { const g = e.target.closest?.('.djs-element[data-element-id]'); details(p, f, g?.getAttribute('data-element-id')); };
    const s = f.serverRun ?? (SW.simulate ? p.scenarios[Number(f.run)] : null);
    if (s && (f.tab ?? 'runs') === 'runs') wireRun(s);
}

/** A run's panel wired (runDetail): the filter, the items' what and why, Simulate on the diagram shown (the picture, or
 * the editor's canvas: both have their elements by data-element-id). */
function wireRun(s) {
    document.getElementById('ftype')?.addEventListener('change', () => applyFilter(s));
    document.getElementById('fel')?.addEventListener('change', () => applyFilter(s));
    document.getElementById('fclear')?.addEventListener('click', () => { document.getElementById('ftype').value = ''; document.getElementById('fel').value = ''; applyFilter(s); });
    wireItems(s); wireTl(s);
    {
        sim = { s, at: 0, timer: null };
        app.querySelectorAll('[data-sim]').forEach(b => b.onclick = () => ({ back, step: () => { stop(); step(); }, play, restart: () => { stop(); sim.at = 0; paintAll(); simShown(); } })[b.dataset.sim]());
        // the slider: the replay at that step
        const pos = document.getElementById('simpos');
        if (pos) pos.oninput = () => { const n = Number(pos.value); stop(); sim.at = n; if (sim.at) paintTo(sim.at); else paintAll(); simShown(); };
        paintAll(); simShown();
        document.getElementById('optauto').onchange = e => { try { localStorage.setItem('catalog.autoStart', e.target.checked ? '1' : '0'); } catch { } };
        app.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => {
            const k = Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + Number(b.dataset.speed)));
            speed = SPEEDS[k]; document.getElementById('speedv').textContent = `${speed}×`;
            try { localStorage.setItem('catalog.speed', String(speed)); } catch { }
        });
        if (autoStart()) play();
    }
}

/** An element's details: what it is, its description, and in the run selected what happened to it. */
/** What the XML says of each element: its kind, name, description, a flow's condition (by id; read once per process). */
const infos = new Map();
function infoOf(p, id) {
    if (!infos.has(p.name)) {
        const m = new Map();
        for (const e of new DOMParser().parseFromString(p.xml, 'application/xml').getElementsByTagName('*')) {
            const eid = e.getAttribute('id');
            if (!eid) continue;
            const kid = name => [...e.children].find(c => c.localName === name)?.textContent?.trim() ?? '';
            const fields = [...e.getElementsByTagName('*')].filter(x => x.localName === 'formField')
                .map(x => ({ id: x.getAttribute('id'), label: x.getAttribute('label') || x.getAttribute('id'), type: x.getAttribute('type') || 'string' }));
            m.set(eid, { type: e.localName, name: e.getAttribute('name') ?? '', doc: kid('documentation'), condition: kid('conditionExpression'), fields });
        }
        infos.set(p.name, m);
    }
    return infos.get(p.name).get(id);
}
const svgEl = id => { try { return viewer?.querySelector(`.djs-element[data-element-id="${CSS.escape(id)}"]`); } catch { return null; } };

function details(p, f, id) {
    const box = document.getElementById('details');
    if (!box) return;
    const info = id && infoOf(p, id);
    if (!info || /^(process|collaboration|participant|lane)$/.test(info.type)) { box.hidden = true; return; }
    // the run shown: a server case's, else the scenario's chosen; what happened to this element in it, item by item (who,
    // when, its status, and the Rationale's story of it), as the Items panel tells it
    const s = f.serverRun ?? p.scenarios[Number(f.run)];
    const mine = s ? s.items.filter(i => i.id === id) : [];
    const when = t => t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    const story = i => { const st = s?.stories?.[i.seq]; if (!st) return '';
        const lines = [...(st.by ?? []).map(b => `<b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}`),
            ...(st.events ?? []).map(e => `${esc(e.word)}${(e.decisions ?? []).map(d => `${d.action ? ` <span class="${d.not ? 'not' : 'act'}">${esc(d.action)}</span>` : ''}${d.why ? ` <span class="muted">${esc(d.why)}</span>` : ''}`).join('')}`)];
        return lines.length ? `<ul class="dstory">${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''; };
    box.hidden = false;
    box.innerHTML = `<button class="x" title="Close">✕</button><b>${esc(info.name || id)}</b> <span class="muted small">${esc(nice(info.type.replace(/([a-z])([A-Z])/g, '$1 $2')))}</span>
      ${info.doc ? `<p>${esc(info.doc)}</p>` : '<p class="muted small">No description.</p>'}
      ${info.condition ? `<p class="small">Condition: <code>${esc(info.condition)}</code></p>` : ''}
      ${s ? (mine.length ? `<div class="ditems"><b class="small">In this ${f.serverRun ? 'case' : 'run'}</b>${mine.map(i => `<div class="ditem">
          <div><b>#${esc(i.seq)}</b> <span class="st ${esc(i.status)}">${esc(i.status)}</span> ${i.startedAt ? `<span class="muted small">${esc(when(i.startedAt))}${i.endedAt ? ` → ${esc(when(i.endedAt))}` : ''}</span>` : ''}</div>
          ${i.user || i.assignee ? `<div class="small">${i.user ? `by ${esc(i.user)}` : ''}${i.assignee ? ` · assigned to ${esc(i.assignee)}` : ''}</div>` : ''}${story(i)}</div>`).join('')}</div>`
        : `<p class="small"><b>In this ${f.serverRun ? 'case' : 'run'}:</b> not reached</p>`) : ''}`;
    box.querySelector('.x').onclick = () => { box.hidden = true; };
}

function focus(id) {
    const g = svgEl(id);
    if (g) g.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    const f = params(), p = data.processes.find(x => x.name === f.p) ?? shown(f)[0];
    details(p, f, id);
}

// Simulate: the run's items in order; each step marked (blue now, green done, orange waiting), numbered, in view, its details
const SVGNS = 'http://www.w3.org/2000/svg';
function clearMarks() {
    if (!viewer) return;
    viewer.querySelectorAll('.run-now, .run-done, .run-wait').forEach(e => e.classList.remove('run-now', 'run-done', 'run-wait'));
    viewer.querySelectorAll('.seqb').forEach(e => e.remove());
}
function mark(i, current) {
    const g = svgEl(i.id);
    if (!g) return;
    g.classList.remove('run-now', 'run-done', 'run-wait');
    g.classList.add(current ? 'run-now' : i.status === 'wait' ? 'run-wait' : 'run-done');
    if (/Flow/.test(i.type)) return;
    // its number at its top left (the element's group is drawn from there)
    const b = document.createElementNS(SVGNS, 'g'); b.setAttribute('class', 'seqb');
    const c = document.createElementNS(SVGNS, 'circle'); c.setAttribute('cx', '0'); c.setAttribute('cy', '0'); c.setAttribute('r', '9');
    const t = document.createElementNS(SVGNS, 'text'); t.setAttribute('x', '0'); t.setAttribute('y', '3.5'); t.setAttribute('text-anchor', 'middle'); t.textContent = i.seq;
    b.append(c, t); g.append(b);
}
function paintAll() { if (!sim) return; clearMarks(); sim.s.items.forEach(i => mark(i, false)); text(`${sim.s.items.length} changes: green done, orange still waiting`); }
function paintTo(n) {
    clearMarks();
    sim.s.items.slice(0, n).forEach((i, k) => mark(i, k === n - 1));
    const cur = sim.s.items[n - 1];
    if (!cur) return;
    text(`${n} of ${sim.s.items.length}: ${cur.name || cur.id} (${cur.type}) ${cur.status === 'wait' ? 'waits' : 'done'}`);
    const d = document.getElementById('simdetail');
    const fp = params(), p = data.processes.find(x => x.name === fp.p) ?? shown(fp)[0];
    if (d && !/Flow/.test(cur.type)) d.innerHTML = `<b>#${cur.seq} ${esc(cur.name || cur.id)}</b> <span class="muted small">${esc(cur.type)}</span> ${esc(infoOf(p, cur.id)?.doc ?? '')}`;
    const g = svgEl(cur.id);
    if (g && !/Flow/.test(cur.type)) g.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    // Show details: what the Rationale says of this change; Show close-up: a card beside the element
    const story = sim.s.stories?.[cur.seq] ?? { events: [], by: [] };
    const lines = [...story.by.map(b => `<b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}`),
        ...story.events.map(e => `${esc(e.word)}${(e.decisions ?? []).map(dd => `${dd.action ? ` <span class="${dd.not ? 'not' : 'act'}">${esc(dd.action)}</span>` : ''}${dd.why ? ` <span class="muted">${esc(dd.why)}</span>` : ''}`).join('')}`)];
    if (/Flow/.test(cur.type)) return;     // a flow taken: the step before stays shown
    const why = document.getElementById('simwhy');
    if (why) { why.hidden = !document.getElementById('optdetails')?.checked; why.innerHTML = `<li class="head">#${cur.seq} ${esc(cur.name || cur.id)} · ${cur.status === 'wait' ? 'waits' : 'done'}</li>` + (lines.map(l => `<li>${l}</li>`).join('') || '<li class="muted">Nothing more in the Rationale about this change.</li>'); }
    closeUp(p, cur, g, lines);
    app.querySelectorAll('tr[data-el]').forEach(r => r.classList.toggle('now', r.dataset.el === cur.id));
}
const text = t => { const e = document.getElementById('simtext'); if (e) e.textContent = t; simShown(); };
/** The slider at the replay's step, Play's label as the Task List has it (Pause while playing, Replay at the end). */
function simShown() {
    if (!sim) return;
    const pos = document.getElementById('simpos'), b = document.getElementById('simplay');
    if (pos) { pos.max = sim.s.items.length; pos.value = sim.at; }
    if (b) b.textContent = sim.timer ? '❚❚ Pause' : sim.at >= sim.s.items.length && sim.at ? '⟲ Replay' : '▶ Play';
}
function step() { if (!sim) return false; if (sim.at >= sim.s.items.length) { stop(); finish(); return false; } sim.at++; paintTo(sim.at); return true; }
/** The close-up: a card beside the element the change is about: what it is, its description, what happened there. */
function closeUp(p, cur, g, lines) {
    const box = document.querySelector('.diagram');
    let card = document.getElementById('closeup');
    if (!card && box) { card = document.createElement('div'); card.id = 'closeup'; card.className = 'closeup'; box.append(card); }
    if (!card) return;
    if (!document.getElementById('optcloseup')?.checked || !g || /Flow/.test(cur.type)) { card.hidden = true; return; }
    const info = infoOf(p, cur.id) ?? {};
    // its form, filled in as the scenario did: what was given at this step (else what the case holds)
    const story = sim?.s.stories?.[cur.seq] ?? { by: [] };
    const given = Object.assign({}, ...story.by.map(b => b.data ?? {}));
    const fields = (info.fields ?? []).map(fl => ({ ...fl, value: fl.id in given ? given[fl.id] : (sim?.s.data ?? {})[fl.id] }));
    const form = fields.length ? `<div class="cu-form">${fields.map(fl => `<label><span>${esc(fl.label)}</span>${fl.type === 'boolean'
        ? `<input type="checkbox" disabled ${fl.value === true || fl.value === 'true' ? 'data-check' : ''}>`
        : `<input type="text" readonly data-type-in="${esc(fl.value == null ? '' : typeof fl.value === 'object' ? JSON.stringify(fl.value) : fl.value)}">`}</label>`).join('')}</div>` : '';
    card.innerHTML = `<div class="cu-head"><b>${esc(cur.name || cur.id)}</b> <span class="muted small">${esc(cur.type)}</span></div>
      ${info.doc ? `<p>${esc(info.doc)}</p>` : ''}${form}${lines.length && !fields.length ? `<ul>${lines.slice(0, 4).map(l => `<li>${l}</li>`).join('')}</ul>` : ''}`;
    card.hidden = false;
    // typed in, field after field; a check box ticked when its turn comes
    let wait = 0;
    card.querySelectorAll('input').forEach(input => {
        if (input.type === 'checkbox') { if (input.hasAttribute('data-check')) setTimeout(() => { input.checked = true; }, wait += 150 / speed); return; }
        const text = input.dataset.typeIn ?? '';
        [...text].forEach((_, k) => setTimeout(() => { input.value = text.slice(0, k + 1); }, wait += 35 / speed));
        wait += 120 / speed;
    });
    // beside the element: right of it, else left; inside the diagram's panel
    requestAnimationFrame(() => {
        const r = g.getBoundingClientRect(), b = box.getBoundingClientRect();
        let left = r.right - b.left + 12, top = Math.max(8, r.top - b.top - 10);
        if (left + card.offsetWidth > b.width - 8) left = Math.max(8, r.left - b.left - card.offsetWidth - 12);
        card.style.left = `${left}px`; card.style.top = `${Math.min(top, b.height - card.offsetHeight - 8)}px`;
    });
}

/** The end of the run: every step as it ended (green done, orange still waiting), no step current. */
function finish() { const cu = document.getElementById('closeup'); if (cu) cu.hidden = true; const w = document.getElementById('simwhy'); if (w) w.hidden = true; paintAll(); app.querySelectorAll('tr.now').forEach(r => r.classList.remove('now')); text(`End of the run: ${sim.s.items.filter(i => !/Flow/.test(i.type)).length} steps; green done, orange still waiting`); }
function back() { if (!sim || sim.at <= 1) return; stop(); sim.at--; paintTo(sim.at); }
/** How long a change stays: a flow briefly; a step long enough to read its close-up, its form typed in first. */
function dwell(cur) {
    if (!cur || /Flow/.test(cur.type)) return 250 / speed;
    if (!document.getElementById('optcloseup')?.checked) return 900 / speed;
    const typing = [...(document.querySelectorAll('#closeup input[type=text]') ?? [])].reduce((t, i) => t + (i.dataset.typeIn ?? '').length * 35 + 120, 0)
        + document.querySelectorAll('#closeup input[type=checkbox]').length * 150;
    return (1600 + typing) / speed;
}
// Simulate's speed (« »: ½× to 3×) and whether choosing a scenario plays it at once (Auto-start); this browser remembers them
const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];
let speed = (() => { try { const v = Number(localStorage.getItem('catalog.speed')); return SPEEDS.includes(v) ? v : 1; } catch { return 1; } })();
// off by default: a scenario chosen waits for Play, unless this person turned Auto-start on (S4, 2026-12-07)
function autoStart() { try { return localStorage.getItem('catalog.autoStart') === '1'; } catch { return false; } }
function play() { if (!sim) return; if (sim.timer) { stop(); return; } if (sim.at >= sim.s.items.length) sim.at = 0; const tick = () => { if (step()) { sim.timer = setTimeout(tick, dwell(sim.s.items[sim.at - 1])); simShown(); } }; tick(); }
function stop() { if (sim?.timer) clearTimeout(sim.timer); if (sim) sim.timer = null; simShown(); }
function stopSim() { stop(); sim = null; }

// ---- edit mode (edit.html, for whoever may change the catalog): the same page, its parts editable. The summary as
// fields; the diagram as the model editor (bpmn-js), in place; a click on an element edits its name and description;
// Scenarios as the Gherkin text. Changes stay in this page as they are made; Save keeps them in this browser (no
// server in the prototype); Discard drops them.
/** One page, its switches: what it does, how it looks. A skin is a named set of switches, chosen on the address
 * (?skin=editor; the Catalog without one); a single switch is set there too, over the skin's (?skin=cases&pins=1,
 * ?edit=1&workbench=0): 1 on, 0 off. Nothing on the page changes them. */
const SWITCHES = ['cases', 'single', 'edit', 'workbench', 'simulate', 'pins'];
const SKINS = {
    catalog: { title: 'Business Knowledge Catalog', switches: { cases: false, single: false, edit: false, workbench: false, simulate: true, pins: true } },
    editor: { title: 'Business Knowledge Editor', switches: { cases: false, single: false, edit: true, workbench: true, simulate: true, pins: true } },
    // the shell's Cases page (ui/pages/cases.js, as hrdemo runs it): every scenario's run a case
    cases: { title: 'Cases', switches: { cases: true, single: false, edit: false, workbench: false, simulate: true, pins: false } },
    // one instance, by the address (#p=<process>&run=<scenario>): what the Modeller and the Catalog embed
    instance: { title: 'Instance Details', switches: { cases: false, single: true, edit: false, workbench: false, simulate: true, pins: false } },
};
const QS = new URLSearchParams(location.search);
const SKIN = SKINS[QS.get('skin')] ? QS.get('skin') : SKINS[SERVED?.skin] ? SERVED.skin : 'catalog';
const SW = { ...SKINS[SKIN].switches, ...Object.fromEntries(SWITCHES.filter(k => QS.has(k)).map(k => [k, !['0', 'false', 'off'].includes(QS.get(k))])) };
const EDIT = SW.edit && !SW.single && !SW.cases;
document.body.dataset.skin = SW.workbench ? 'editor' : 'catalog';
document.body.classList.toggle('nopins', !SW.pins);
// the page's heading: its page file's title (the page list names it so: Model catalog, Model editor; an application's own
// page its own title), else its kind's; the browser's tab says it too
const skinTitle = () => { const t = PAGES?.[pageName()]?.title ?? (EDIT ? SKINS.editor.title : SKINS.catalog.title); document.title = t; return esc(t); };
const skinHref = skin => `?skin=${skin}${location.hash}`;
const skinSwitch = () => '';
function savedEdits() { try { return JSON.parse(localStorage.getItem('catalog.edits') || '{}'); } catch { return {}; } }
let modeler = null;

/** The editor's toolbar: the process, Save, Discard (E5). */
function editToolsHtml(p, f) {
    const v = vw();
    return `<div class="edittools">
      ${v.list === 'dropdown' ? `<select id="pick" title="The process to edit">${shown(f).map(x => `<option value="${esc(x.name)}" ${x === p ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>` : `<b>${esc(p.title)}</b>`}
      <button id="save" class="primary">Save</button><button id="discard">Discard changes</button><span id="savemsg" class="muted small">${p.edited ? 'Has changes saved in this browser' : ''}</span>
    </div>`;
}
/** A model's summary as fields (the Editor's modelSummary panel). */
function editSummaryHtml(p) {
    const topics = [...new Set(data.processes.map(x => x.category).filter(Boolean))].sort();
    const concepts = Object.entries(data.concepts).sort((a, b) => a[1].title.localeCompare(b[1].title));
    return `<div class="summary edit panel  ${off('summary')}"><div class="sumline"><b>${esc(p.title)}</b> <span class="muted small">· ${esc(p.category || 'no topic')} · ${p.objects.length} business object${p.objects.length === 1 ? '' : 's'}</span></div><div class="sumbody">
      <label class="fld"><span>Title</span><input id="e-title" value="${esc(p.title)}"></label>
      <label class="fld"><span>Purpose</span><textarea id="e-purpose" rows="3">${esc(p.purpose || p.description)}</textarea></label>
      <div class="fld-row"><label class="fld"><span>Topic</span><input id="e-topic" list="topics" value="${esc(p.category)}"></label>
        <datalist id="topics">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
        <label class="fld"><span>Tags</span><input id="e-tags" value="${esc(p.tags.join(', '))}" placeholder="comma separated"></label></div>
      <div class="row"><span class="lbl">Business objects</span><span id="e-objs">${objChips(p.objects)}</span>
        <select id="e-addobj"><option value="">+ add a business object…</option>${concepts.map(([k, c]) => `<option value="${esc(k)}">${esc(c.title)} (${esc(nice(c.subject))})</option>`).join('')}</select></div>
    </div></div>`;
}
/** The model editor with its properties (the Editor's modeler panel; modelProperties inside it). */
function modelerHtml() {
    const v = vw();
    return `<div class="diagram editor"><div class="editcols ${v.propsAt === 'below' ? 'below' : ''} "><div id="canvas" data-theme="light"></div><div id="props" class="props"></div></div><div id="details" class="details" hidden></div></div>`;
}
function editView(p, f) {
    const tab = f.tab ?? 'runs';
    const topics = [...new Set(data.processes.map(x => x.category).filter(Boolean))].sort();
    const concepts = Object.entries(data.concepts).sort((a, b) => a[1].title.localeCompare(b[1].title));
    const v = vw();
    return `
    <div class="edittools">
      ${v.list === 'dropdown' ? `<select id="pick" title="The process to edit">${shown(f).map(x => `<option value="${esc(x.name)}" ${x === p ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>` : `<b>${esc(p.title)}</b>`}
      <button id="save" class="primary">Save</button><button id="discard">Discard changes</button><span id="savemsg" class="muted small">${p.edited ? 'Has changes saved in this browser' : ''}</span>
    </div>
    ${arrange({
    summary: `<div class="summary edit panel  ${off('summary')}"><div class="sumline"><b>${esc(p.title)}</b> <span class="muted small">· ${esc(p.category || 'no topic')} · ${p.objects.length} business object${p.objects.length === 1 ? '' : 's'}</span></div><div class="sumbody">
      <label class="fld"><span>Title</span><input id="e-title" value="${esc(p.title)}"></label>
      <label class="fld"><span>Purpose</span><textarea id="e-purpose" rows="3">${esc(p.purpose || p.description)}</textarea></label>
      <div class="fld-row"><label class="fld"><span>Topic</span><input id="e-topic" list="topics" value="${esc(p.category)}"></label>
        <datalist id="topics">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
        <label class="fld"><span>Tags</span><input id="e-tags" value="${esc(p.tags.join(', '))}" placeholder="comma separated"></label></div>
      <div class="row"><span class="lbl">Business objects</span><span id="e-objs">${objChips(p.objects)}</span>
        <select id="e-addobj"><option value="">+ add a business object…</option>${concepts.map(([k, c]) => `<option value="${esc(k)}">${esc(c.title)} (${esc(nice(c.subject))})</option>`).join('')}</select></div>
    </div></div>`,
    editor: `<div class="diagram editor"><div class="editcols ${v.propsAt === 'below' ? 'below' : ''} "><div id="canvas" data-theme="light"></div><div id="props" class="props"></div></div><div id="details" class="details" hidden></div></div>`,
    tabs: v.tabs === false ? '' : `<div class="tabs">${[['runs', `Scenarios <span class="n">${(p.feature.match(/^\s*Scenario/gm) ?? []).length}</span>`], ['report', 'Report'], ['history', `History <span class="n">${p.history.length}</span>`]]
        .map(([t, l]) => `<button class="${tab === t ? 'on' : ''}" data-tab="${t}">${l}</button>`).join('')}</div>
    <div class="tab">${tab === 'report' ? report(p) : tab === 'history' ? history(p) : scenEditor(p, f)}</div>`,
    })}`;
}
/** Edit mode's View menu, in the top line (which is always shown): the panels, the list, the properties, Reset. */
function viewMenu() {
    const v = vw();
    const check = (k, label) => `<label><input type="checkbox" data-vw="${k}" ${v[k] !== false ? 'checked' : ''}> ${label}</label>`;
    const radio = (k, val, label) => `<label><input type="radio" name="vw-${k}" data-vw="${k}" value="${val}" ${v[k] === val ? 'checked' : ''}> ${label}</label>`;
    return `
      <details class="viewmenu" ${vmOpen ? 'open' : ''}><summary>View ▾</summary><div class="vm">
        <div class="pview"></div>
        <b>Properties</b>${radio('propsAt', 'beside', 'Beside the editor')}${radio('propsAt', 'below', 'Below the editor')}
        <button id="vm-reset" class="scen-add">Reset layout</button>
      </div></details>
`;
}

/** The panels in the order chosen (a panel's ⠿ dragged onto another puts it there); this browser remembers it. */
const PANELS = ['summary', 'editor', 'tabs'];
function panelOrder() { const o = vw().order; return Array.isArray(o) && o.length === PANELS.length && PANELS.every(k => o.includes(k)) ? o : PANELS; }
function arrange(parts) {
    return panelOrder().map(k => parts[k] ? `<section class="mv-panel" data-panel="${k}"><span class="grip" draggable="true" data-grip="${k}" title="Drag onto another panel to move it there">⠿</span>${parts[k]}</section>` : '').join('');
}
/** A feature file as its header (Feature:, its description, a Background) and its scenarios, each its own text. */
function splitFeature(text) {
    const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
    const starts = lines.map((l, i) => /^\s*Scenario( Outline)?:/.test(l) ? i : -1).filter(i => i >= 0);
    const head = lines.slice(0, starts[0] ?? lines.length).join('\n');
    const blocks = starts.map((at, k) => {
        const body = lines.slice(at, starts[k + 1] ?? lines.length).join('\n').replace(/\s+$/, '');
        return { name: lines[at].replace(/^\s*Scenario( Outline)?:\s*/, '').trim(), text: body };
    });
    return { head, blocks };
}
const joinFeature = ({ head, blocks }) => [head.replace(/\s+$/, ''), ...blocks.map(b => b.text)].join('\n\n') + '\n';

/** Edit mode's Scenarios: the list (each with its ✓ from its recorded run), the chosen one's Gherkin to edit; or the
 * whole file. */
/** The model editor's Test panel, as it was: the scenarios (Run all, a new one, the whole file), the coverage under them
 * (nodes and flows tested, shown on the diagram, what no scenario reaches, with Fill and Explore); a scenario's summary,
 * Run and Debug, and its views: its run (Simulate, the case's details), its checks, Inspect (data, items, log), its
 * Gherkin. A prototype: the runs are the recorded ones; Run, Debug, Fill and Explore only show where they act. */
let covOn = false, testNote = '';
/** The Playground (the model editor's Debug): the case run live, a step at a time. What waits now (a task with its form,
 * prefilled; an event); Step, Continue (to the next task), Stop, Restart; the variables, changed by hand; the steps
 * done, each "Restart here". A prototype: it walks the scenario's recorded run, the form's values only shown. */
let pg = null;
const pgSteps = s => s.items.filter(i => !/Flow/.test(i.type));
const pgWaits = i => /UserTask|ManualTask|ReceiveTask|IntermediateCatchEvent|BoundaryEvent/.test(i.type) || i.status === 'wait';
function playground(p, scen) {
    // a new case (the scenario's run), or an existing one picked up where it waits (#case=<n> from the Cases page)
    if (!pg || pg.scen !== scen) {
        pg = { scen, s: scen, at: 0, vars: JSON.parse(JSON.stringify(scen.data ?? {})), started: false, log: [] };
        const want = Number(params().case); if (want >= 1 && p.scenarios[want - 1]) pgOpen(p, p.scenarios[want - 1]);
    }
    const s = pg.s;
    const steps = pgSteps(s), cur = steps[pg.at], done = steps.slice(0, pg.at);
    const info = cur ? infoOf(p, cur.id) ?? {} : {};
    const fields = (info.fields ?? []).map(fl => ({ ...fl, value: pg.vars[fl.id] ?? '' }));
    const field = fl => `<label><span>${esc(fl.label)}</span>${fl.type === 'boolean' ? `<input type="checkbox" data-pgf="${esc(fl.id)}" ${fl.value === true || fl.value === 'true' ? 'checked' : ''}>`
        : `<input data-pgf="${esc(fl.id)}" value="${esc(typeof fl.value === 'object' ? JSON.stringify(fl.value) : fl.value)}">`}</label>`;
    const waiting = !pg.started ? `<p class="muted">Not started. <b>▶ Start</b> a new case of ${esc(p.title)}${(info.fields ?? []).length ? ', with the start form' : ''}, or open one there is.</p>`
        : !cur ? `<p class="covnote ok">The case ${s.status === 'end' ? 'ended' : 'waits: nothing more in this run'}. ⟲ Restart to play it again.</p>`
        : `<div class="pg-wait"><div><b>${esc(cur.name || cur.id)}</b> <span class="muted small">${esc(cur.type)}${cur.user ? ` · ${esc(cur.user)}` : ''}${cur.assignee ? ` · assigned to ${esc(cur.assignee)}` : ''}${[].concat(cur.candidateGroups ?? []).length ? ` · offered to ${esc([].concat(cur.candidateGroups).join(', '))}` : ''}</span></div>
            ${info.doc ? `<p class="small">${esc(info.doc)}</p>` : ''}
            ${fields.length ? `<div class="cu-form pg-form">${fields.map(field).join('')}</div>` : ''}
            <div class="pg-acts">${pgWaits(cur) ? `<button class="primary-btn" data-pg="complete">${/Event/.test(cur.type) ? 'Fire it' : 'Complete'}</button>` : `<button class="primary-btn" data-pg="step">Run it</button>`}</div></div>`;
    return `<div class="playground">
      <div class="pg-bar"><b>Playground</b>
        ${pg.started ? `<button data-pg="step" ${cur ? '' : 'disabled'}>↷ Step</button><button data-pg="continue" ${cur ? '' : 'disabled'} title="Run on to the next task that waits">⏭ Continue</button><button data-pg="stop">■ Stop</button>` : '<button class="primary-btn" data-pg="start">▶ Start</button>'}
        <button data-pg="restart" title="Start it again from the beginning">⟲ Restart</button>
        <label class="pg-open">or a case there is <select id="pg-case"><option value="">Choose…</option>${p.scenarios.map((x, k) => { const w = pgSteps(x).findIndex(i => i.status === 'wait'); return `<option value="${k}" ${pg.from === k ? 'selected' : ''}>${esc(p.name)}#${k + 1} · ${esc(x.name)} · ${w < 0 ? 'ended' : 'waits at ' + esc(pgSteps(x)[w].name || pgSteps(x)[w].id)}</option>`; }).join('')}</select></label>
        <span class="muted small">${pg.started ? `${pg.from != null ? `case ${esc(p.name)}#${pg.from + 1} · ` : 'a new case · '}${done.length} of ${steps.length} steps done` : ''}</span></div>
      <div class="pg-cols">
        <div><h5>Waiting now</h5>${waiting}
          <h5>Done</h5><ol class="pg-done">${done.map((i, k) => `<li data-el="${esc(i.id)}"><span>${esc(i.name || i.id)} <span class="muted small">${esc(i.type)}</span></span><button class="scen-add" data-pgback="${k}" title="Go back to this step and run it again, with the variables as they are now">Restart here</button></li>`).join('') || '<li class="muted small">Nothing yet.</li>'}</ol></div>
        <div><h5>Variables <span class="muted small">change them, then go on</span></h5><textarea id="pg-vars" class="gherkin pg-vars" spellcheck="false">${esc(JSON.stringify(pg.vars, null, 2))}</textarea>
          <h5>Log</h5><pre class="log pg-log">${esc(pg.log.join('\n')) || '—'}</pre></div>
      </div></div>`;
}
/** An existing case opened: its run so far done, the first step that waits next (an ended case: all done). */
function pgOpen(p, x) {
    const steps = pgSteps(x), w = steps.findIndex(i => i.status === 'wait');
    Object.assign(pg, { s: x, from: p.scenarios.indexOf(x), at: w < 0 ? steps.length : w, vars: JSON.parse(JSON.stringify(x.data ?? {})), started: true,
        log: [`${new Date().toLocaleTimeString()} opened the case ${p.name}#${p.scenarios.indexOf(x) + 1}${w < 0 ? ' (ended)' : `, waiting at ${steps[w].name || steps[w].id}`}`] });
}
function wirePlayground(p, s0) {
    const s = pg?.s ?? s0;
    viewer = viewer ?? document.getElementById('canvas');
    sim = { s, at: pg?.at ?? 0, timer: null };
    const steps = pgSteps(s), redraw = () => { const box = app.querySelector('.playground'); box.outerHTML = playground(p, pg?.scen ?? s0); wirePlayground(p, s0); };
    const paint = () => { const k = pg.at ? s.items.indexOf(steps[pg.at - 1]) + 1 : 0; sim.at = k; if (k) paintTo(k); else clearMarks(); };
    const t = () => new Date().toLocaleTimeString();
    const advance = () => { const i = steps[pg.at]; if (!i) return false; pg.log.push(`${t()} ${pgWaits(i) ? 'completed' : 'ran'} ${i.name || i.id}`); pg.at++; return true; };
    const act = {
        start: () => { pg.s = pg.scen; pg.from = null; pg.started = true; pg.at = 0; pg.log = [`${t()} started a case of ${p.title}`]; advance(); },
        step: () => advance(),
        complete: () => { app.querySelectorAll('[data-pgf]').forEach(x => { pg.vars[x.dataset.pgf] = x.type === 'checkbox' ? x.checked : x.value; }); advance(); },
        continue: () => { do { if (!advance()) break; } while (steps[pg.at] && !pgWaits(steps[pg.at])); },
        stop: () => { pg.log.push(`${t()} stopped`); pg.started = false; },
        restart: () => { pg = null; },
    };
    app.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { act[b.dataset.pg](); redraw(); });
    app.querySelectorAll('[data-pgback]').forEach(b => b.onclick = e => { e.stopPropagation(); const k = Number(b.dataset.pgback); pg.log.push(`${t()} back to ${steps[k].name || steps[k].id}`); pg.at = k; redraw(); });
    app.querySelectorAll('.pg-done li[data-el]').forEach(li => li.onclick = () => focus(li.dataset.el));
    document.getElementById('pg-case')?.addEventListener('change', e => { if (e.target.value !== '') { pgOpen(p, p.scenarios[Number(e.target.value)]); redraw(); } });
    const v = document.getElementById('pg-vars'); if (v) v.onchange = () => { try { pg.vars = JSON.parse(v.value); v.classList.remove('bad'); pg.log.push(`${t()} variables changed`); } catch { v.classList.add('bad'); } };
    if (pg?.started) paint(); else clearMarks();
    const cur = steps[pg?.at ?? -1]; if (pg?.started && cur) svgEl(cur.id)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
function wireTests(p, f) {
    const redo = () => draw();
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
    on('cov-show', () => { covOn = !covOn; redo(); });
    on('cov-explore', () => { testNote = 'Explore: the model editor records scenarios that reach what is not reached (not in the prototype).'; redo(); });
    on('sc-runall', () => { const bl = splitFeature(p.feature).blocks; testNote = `Ran ${bl.length} scenarios: ${bl.filter(x => p.scenarios.find(s => s.name === x.name)?.ok).length} pass (the recorded runs).`; redo(); });
    on('sc-run', () => { testNote = 'Ran it again: the recorded run (the model editor runs it for real).'; go({ sv: 'run' }); });
    on('sc-debug', () => { pg = null; stopSim(); go({ sv: 'play' }); });
    app.querySelectorAll('[data-gap]').forEach(g => g.onclick = () => { focus(g.dataset.gap); svgEl(g.dataset.gap)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
    app.querySelectorAll('[data-fill]').forEach(btn => btn.onclick = () => {
        const e = [...modelElements(p).nodes, ...modelElements(p).flows].find(x => x.id === btn.dataset.fill), name = `Reaches ${e?.name || e?.id}`;
        const ft = splitFeature(p.feature);
        ft.blocks.push({ name, text: `  Scenario: ${name}
    When @start process:${p.name} as :i
    # the steps that lead to ${e?.id}: the model editor records them
    Then @check :i item ${e?.id} is reached` });
        p.feature = joinFeature(ft); testNote = `A new scenario to reach ${e?.name || e?.id}: not run yet.`; go({ sc: String(ft.blocks.length - 1), sv: 'text', tab: 'runs' });
    });
    paintCoverage(p);
}
function modelElements(p) {
    if (p._els) return p._els;
    const doc = new DOMParser().parseFromString(p.xml, 'application/xml');
    const NODE = /^(task|userTask|serviceTask|scriptTask|sendTask|receiveTask|manualTask|businessRuleTask|callActivity|subProcess|transaction|startEvent|endEvent|intermediateCatchEvent|intermediateThrowEvent|boundaryEvent|exclusiveGateway|parallelGateway|inclusiveGateway|eventBasedGateway|complexGateway)$/;
    const all = [...doc.getElementsByTagName('*')].filter(e => e.getAttribute('id'));
    const named = e => ({ id: e.getAttribute('id'), name: e.getAttribute('name') || '', type: e.localName });
    return p._els = { nodes: all.filter(e => NODE.test(e.localName)).map(named), flows: all.filter(e => e.localName === 'sequenceFlow').map(named) };
}
function coverage(p) {
    const passed = new Set(p.scenarios.filter(s => s.ok).flatMap(s => s.items.map(i => i.id)));
    const reached = new Set(p.scenarios.flatMap(s => (s.items ?? []).map(i => i.id)));
    const { nodes, flows } = modelElements(p);
    const of = list => ({ total: list.length, tested: list.filter(e => passed.has(e.id)).length, reached: list.filter(e => reached.has(e.id) && !passed.has(e.id)).length,
        gaps: list.filter(e => !reached.has(e.id)) });
    return { nodes: of(nodes), flows: of(flows), passed, reached, notRun: splitFeature(p.feature).blocks.filter(b => !p.scenarios.some(s => s.name === b.name)).length };
}
function coverageHtml(p) {
    const c = coverage(p), pc = (a, b) => b ? Math.round(100 * a / b) : 0;
    const gaps = [...c.nodes.gaps, ...c.flows.gaps];
    const label = e => e.name ? `${e.name}` : `${e.id}`;
    return `<div class="cov"><h5>Coverage <strong title="Nodes and flows tested, of all of them">${pc(c.nodes.tested + c.flows.tested, c.nodes.total + c.flows.total)}%</strong></h5>
      <div class="covline"><span>Nodes</span><b>${c.nodes.tested} of ${c.nodes.total}</b></div>
      <div class="covline"><span>Flows</span><b>${c.flows.tested} of ${c.flows.total}</b></div>
      ${c.nodes.reached + c.flows.reached ? `<p class="covnote">${c.nodes.reached + c.flows.reached} reached, but not in a run that passed</p>` : ''}
      ${c.notRun ? `<p class="covnote">${c.notRun} scenario${c.notRun === 1 ? ' has' : 's have'} not run</p>` : ''}
      <button class="scen-add ${covOn ? 'on' : ''}" id="cov-show" title="Green: tested. Orange: reached, but not in a run that passed. Purple, dashed: not reached by any scenario">${covOn ? 'Hide on diagram' : 'Show on diagram'}</button>
      <button class="scen-add" id="cov-explore" ${gaps.length ? '' : 'disabled'} title="Record new scenarios that reach what is not reached: the model editor runs it">Explore…</button>
      ${gaps.length ? `<details class="covgaps" open><summary>Not reached (${gaps.length})</summary><ul>${gaps.map(e => `<li><span class="gapname" data-gap="${esc(e.id)}" title="Show it on the diagram">${esc(label(e))} <span class="muted small">${esc(e.type)}</span></span><button class="scen-add" data-fill="${esc(e.id)}" title="Record a new scenario that reaches this">Fill</button></li>`).join('')}</ul></details>` : '<p class="covnote ok">Every node and flow is reached.</p>'}
    </div>`;
}
function paintCoverage(p) {
    viewer?.querySelectorAll('.cov-tested, .cov-reached, .cov-gap').forEach(e => e.classList.remove('cov-tested', 'cov-reached', 'cov-gap'));
    if (!covOn) return;
    const c = coverage(p), { nodes, flows } = modelElements(p);
    for (const e of [...nodes, ...flows]) svgEl(e.id)?.classList.add(c.passed.has(e.id) ? 'cov-tested' : c.reached.has(e.id) ? 'cov-reached' : 'cov-gap');
}
function checksOf(block) {
    const lines = block.text.split(/\r?\n/).map(l => l.trim());
    let inThen = false;
    return lines.filter(l => { if (/^Then\b/.test(l)) inThen = true; else if (/^(When|Given)\b/.test(l)) inThen = false; return (inThen && /^(Then|And|But)\b/.test(l)) || /@check\b/.test(l); });
}
function scenEditor(p, f) {
    const { blocks } = splitFeature(p.feature);
    const sel = f.sc === 'all' ? 'all' : Math.min(Number(f.sc ?? 0) || 0, Math.max(0, blocks.length - 1));
    const ran = name => p.scenarios.find(s => s.name === name);
    const run = SW.simulate && typeof sel === 'number' && blocks[sel] ? ran(blocks[sel].name) : null;
    const sv = run ? (['run', 'play', 'checks', 'inspect', 'text'].includes(f.sv) ? f.sv : 'run') : 'text';
    const mark = b => { const r = ran(b.name); return r ? `<span class="mark ${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'}</span>` : '<span class="mark new" title="Not run yet">○</span>'; };
    const passing = blocks.filter(b => ran(b.name)?.ok).length;
    const b = typeof sel === 'number' ? blocks[sel] : null;
    const checks = b ? checksOf(b) : [];
    const steps = run ? run.items.filter(i => !/Flow/.test(i.type)).length : 0;
    const tab = (k, l) => `<button class="${sv === k ? 'on' : ''}" data-sv="${k}">${l}</button>`;
    const view = !b ? '' : sv === 'run' ? ''
        : sv === 'play' ? playground(p, run)
        : sv === 'checks' ? `<ul class="checks">${checks.map((c, i) => { const bad = !run.ok && i === checks.length - 1; return `<li class="${bad ? 'bad' : 'ok'}"><span class="mark ${bad ? 'bad' : 'ok'}">${bad ? '✗' : '✓'}</span> <code>${esc(c)}</code>${bad && run.error ? `<div class="item-error">${esc(run.error)}</div>` : ''}</li>`; }).join('') || '<li class="muted">No checks: a scenario says what it expects with Then … (@check).</li>'}</ul>`
        : sv === 'inspect' ? `<details class="insp" open><summary>Data</summary><pre class="json">${esc(JSON.stringify(run.data ?? {}, null, 2))}</pre></details>
            <details class="insp" open><summary>Items (${run.items.length})</summary><div class="itemswrap">${itemsTable(run)}</div></details>
            <details class="insp"><summary>Log</summary><pre class="log">${esc(run.items.flatMap(i => { const st = run.stories?.[i.seq]; return [`#${i.seq} ${i.name || i.id} (${i.type}) ${i.status}`, ...(st?.by ?? []).map(x => `   ${x.at} ${x.label}${x.userName ? ' by ' + x.userName : ''}`), ...(st?.events ?? []).map(x => `   ${x.at} ${x.word}`)]; }).join('\n'))}</pre></details>`
        : `<textarea id="e-scen" class="gherkin" spellcheck="false">${esc(b.text)}</textarea>
          <p class="muted small">${run ? 'Its run is the one recorded when the catalog\'s data was made: ▶ Run runs it again.' : 'Not run yet: ▶ Run records it.'}</p>`;
    return `<div class="runs testpanel">
      <div class="testlist"><div class="testtools"><button class="scen-add" id="sc-runall" title="Run every scenario">▶ Run all</button><button class="scen-add" id="sc-add">+ New</button><button class="scen-add ${sel === 'all' ? 'on' : ''}" data-sc="all" title="The whole .feature file">Text</button>
          <span class="muted small">${passing} of ${blocks.length} pass</span></div>
        ${testNote ? `<p class="covnote">${esc(testNote)}</p>` : ''}
        <ol class="scen">${blocks.map((x, i) => `<li><button class="${sel === i ? 'on' : ''}" data-sc="${i}">${mark(x)} ${esc(x.name || '(unnamed)')}</button></li>`).join('')}</ol>
        ${coverageHtml(p)}</div>
      <div>${sel === 'all'
        ? `<p class="muted small">The whole <code>.feature</code>: its Feature, its Background and every scenario.</p><textarea id="e-feature" class="gherkin" spellcheck="false">${esc(p.feature)}</textarea>`
        : b ? `<div class="row testhead"><b>${esc(b.name || '(unnamed)')}</b>
            ${run ? `<span class="st ${run.ok ? 'end' : 'cancelled'}">${run.ok ? 'passes' : 'fails'}</span><span class="muted small">${steps} steps · ${checks.length} check${checks.length === 1 ? '' : 's'}${run.status ? ` · the case ${run.status === 'end' ? 'ended' : 'waits'}` : ''}</span>` : '<span class="muted small">not run yet</span>'}
            <span class="testbtns"><button class="scen-add" id="sc-run" title="Run it again">▶ Run</button><button class="scen-add" id="sc-debug" ${run ? '' : 'disabled'} title="The Playground: run it live, a step at a time; complete its tasks by their forms, change its variables, go back to a step">⏯ Debug</button><button id="sc-del" class="scen-add" title="Delete this scenario">Delete</button></span></div>
          ${run ? `<span class="subtabs">${tab('run', 'Run')}${tab('play', '⏯ Playground')}${tab('checks', `Checks <span class="n">${checks.length}</span>`)}${tab('inspect', 'Inspect')}${tab('text', 'Gherkin')}</span>` : ''}
          ${view}`
        : '<p class="muted pad">No scenarios yet: + New.</p>'}</div></div>`;
}

/** Edit mode's View: which panels show, the process list as a side panel or a drop-down, the properties beside or below
 * the editor; this browser remembers it. */
const VIEW_DEFAULT = { header: true, filters: true, summary: true, props: true, tabs: true, list: 'side', propsAt: 'beside' };
function vw() { try { return { ...VIEW_DEFAULT, ...JSON.parse(localStorage.getItem('catalog.editView') || '{}') }; } catch { return { ...VIEW_DEFAULT }; } }
// a panel on or off is the panels' common controls' now (View ▾, panels.js): the View menu's old switches no longer hide one
const off = part => '';
let vmOpen = false;
const objChips = objs => objs.map((o, i) => `<span class="chip obj ${i ? '' : 'primary'}" title="${esc(data.concepts[o]?.description)}">${esc(data.concepts[o]?.title ?? o)} <button class="rm" data-rm="${i}" title="Remove">×</button></span>`).join('') || '<span class="muted small">none yet: a process acts on business objects</span>';

async function wireEdit(p, f) {
    // moving a panel: its ⠿ dragged onto another; the panel goes where that one is
    const saveView = v => { try { localStorage.setItem('catalog.editView', JSON.stringify(v)); } catch { } };
    app.querySelectorAll('[data-grip]').forEach(g => g.ondragstart = e => { e.dataTransfer.setData('text/plain', g.dataset.grip); e.dataTransfer.effectAllowed = 'move'; g.closest('.mv-panel').classList.add('dragging'); });
    app.querySelectorAll('[data-grip]').forEach(g => g.ondragend = () => app.querySelectorAll('.dragging, .drop').forEach(x => x.classList.remove('dragging', 'drop')));
    app.querySelectorAll('.mv-panel').forEach(panel => {
        panel.ondragover = e => { e.preventDefault(); panel.classList.add('drop'); };
        panel.ondragleave = () => panel.classList.remove('drop');
        panel.ondrop = e => {
            e.preventDefault();
            const from = e.dataTransfer.getData('text/plain'), to = panel.dataset.panel;
            if (!from || from === to) return;
            const order = panelOrder().filter(k => k !== from);
            order.splice(order.indexOf(to) + (panelOrder().indexOf(from) < panelOrder().indexOf(to) ? 1 : 0), 0, from);
            saveView({ ...vw(), order }); draw();
        };
    });
    const reset = document.getElementById('vm-reset');
    if (reset) reset.onclick = () => { try { localStorage.removeItem('catalog.editView'); } catch { } vmOpen = true; draw(); };
    const pick = document.getElementById('pick');
    if (pick) pick.onchange = () => { stopSim(); go({ p: pick.value, run: '', tab: '' }); };
    const menu = app.querySelector('.viewmenu');
    if (menu) menu.ontoggle = () => { vmOpen = menu.open; };
    app.querySelectorAll('[data-vw]').forEach(i => i.onchange = () => {
        const v = vw();
        v[i.dataset.vw] = i.type === 'checkbox' ? i.checked : i.value;
        try { localStorage.setItem('catalog.editView', JSON.stringify(v)); } catch { }
        vmOpen = true; draw();
    });
    const changed = msg => { const m = document.getElementById('savemsg'); if (m) m.textContent = msg ?? 'Not saved'; };
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go({ tab: b.dataset.tab }));
    const field = (id, set) => { const e = document.getElementById(id); if (e) e.oninput = () => { set(e.value); changed(); }; };
    field('e-title', v => { p.title = v; });
    field('e-purpose', v => { p.purpose = v; });
    field('e-topic', v => { p.category = v; });
    field('e-tags', v => { p.tags = v.split(',').map(s => s.trim()).filter(Boolean); });
    field('e-feature', v => { p.feature = v; });
    // the scenarios: one chosen, its text edited into the file; a new one; one deleted
    app.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { stopSim(); go({ sc: b.dataset.sc, tab: 'runs' }); });
    app.querySelectorAll('[data-sv]').forEach(b => b.onclick = () => { stopSim(); go({ sv: b.dataset.sv }); });
    const sc = Number(f.sc ?? 0) || 0;
    field('e-scen', v => { const ft = splitFeature(p.feature); if (ft.blocks[sc]) { ft.blocks[sc].text = v; p.feature = joinFeature(ft); } });
    const add = document.getElementById('sc-add');
    if (add) add.onclick = () => {
        const ft = splitFeature(p.feature);
        ft.blocks.push({ name: 'A new scenario', text: `  Scenario: A new scenario\n    When @start process:${p.name} as :i\n    Then @check :i status is "end"` });
        p.feature = joinFeature(ft); changed(); go({ sc: String(ft.blocks.length - 1), tab: 'runs' });
    };
    const del = document.getElementById('sc-del');
    if (del) del.onclick = () => {
        const ft = splitFeature(p.feature);
        if (!ft.blocks[sc] || !confirm(`Delete the scenario "${ft.blocks[sc].name}"?`)) return;
        ft.blocks.splice(sc, 1); p.feature = joinFeature(ft); changed(); go({ sc: '0', tab: 'runs' });
    };
    const objs = () => {
        document.getElementById('e-objs').innerHTML = objChips(p.objects);
        app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { p.objects.splice(Number(b.dataset.rm), 1); objs(); changed(); });
    };
    objs();
    document.getElementById('e-addobj').onchange = e => { if (e.target.value && !p.objects.includes(e.target.value)) { p.objects.push(e.target.value); objs(); changed(); } e.target.value = ''; };
    document.getElementById('save').onclick = async () => {
        if (modeler) p.xml = (await modeler.saveXML({ format: true })).xml;
        const all = savedEdits();
        all[p.name] = { title: p.title, purpose: p.purpose, description: (p.purpose || '').split(/(?<=[.;])\s/)[0], category: p.category, tags: p.tags, objects: p.objects, xml: p.xml, feature: p.feature };
        try { localStorage.setItem('catalog.edits', JSON.stringify(all)); changed('Saved in this browser'); p.edited = true; }
        catch (e) { changed(`Not saved: ${e.message}`); }
    };
    document.getElementById('discard').onclick = () => {
        const all = savedEdits(); delete all[p.name];
        try { localStorage.setItem('catalog.edits', JSON.stringify(all)); } catch { }
        location.reload();
    };
    // the model editor, in place of the picture
    const canvas = document.getElementById('canvas');
    // with its properties panel (bpmn-io's, Camunda's properties; OWF's owf: attributes known), beside the canvas; without
    // it (the modules not reachable), the editor alone, a click on an element editing its name and description
    const panel = await propertiesPanel();
    if (panel) {
        modeler = new panel.Modeler({ container: canvas, propertiesPanel: vw().props !== false ? { parent: '#props' } : {}, additionalModules: panel.modules, moddleExtensions: panel.extensions });
    } else {
        document.getElementById('props')?.remove();
        if (!window.BpmnJS) { canvas.innerHTML = '<p class="muted pad">The model editor needs the network (bpmn-js).</p>'; return; }
        modeler = new window.BpmnJS({ container: canvas });
    }
    try { await modeler.importXML(p.xml); modeler.get('canvas').zoom('fit-viewport'); }
    catch (e) { canvas.innerHTML = `<p class="note">${esc(e.message)}</p>`; return; }
    // a change on the canvas: kept in the page (a tab change re-draws from it), marked unsaved
    modeler.get('eventBus').on('commandStack.changed', async () => { p.xml = (await modeler.saveXML({ format: true })).xml; changed(); });
    // no properties panel shown: a click on an element edits its name and description in a box over the editor
    if (!panel || vw().props === false) modeler.get('eventBus').on('element.click', e => editDetails(e.element));
    // the chosen scenario's recorded run, played on the editor's canvas
    viewer = canvas;
    const ft = splitFeature(p.feature), b = ft.blocks[Number(f.sc ?? 0) || 0];
    const run = SW.simulate && (f.tab ?? 'runs') === 'runs' && f.sc !== 'all' && b ? p.scenarios.find(x => x.name === b.name) : null;
    if (run && (!f.sv || f.sv === 'run')) {
        wireRun(run);
        if (sessionStorage.getItem('catalog.debug')) { sessionStorage.removeItem('catalog.debug'); stop(); sim.at = 0; step(); text('Debug: a step at a time (Step ▶, ◀ Back)'); }
    }
    if (run && f.sv === 'inspect') wireItems(run);
    if (run && f.sv === 'play') wirePlayground(p, run);
    wireTests(p, f);
}

/** The modeler with its properties panel, as ES modules from a CDN (no build in the prototype); null when not reachable. */
let panelModules;
async function propertiesPanel() {
    if (panelModules !== undefined) return panelModules;
    try {
        // built once from OWF's own bpmn-js and properties panel (vendor/modeler-panel.js: one copy of everything)
        const [pp, owf] = await Promise.all([import('./vendor/modeler-panel.js'), fetch('data/owf.json').then(r => r.json())]);
        const Modeler = pp.Modeler, camunda = pp.camunda;
        panelModules = { Modeler, modules: [pp.BpmnPropertiesPanelModule, pp.BpmnPropertiesProviderModule, pp.CamundaPlatformPropertiesProviderModule], extensions: { camunda, owf } };
    } catch (e) { console.warn('properties panel not loaded:', e.message); panelModules = null; }
    return panelModules;
}

/** An element's name and description, edited on the model (bpmn-js's modeling, so undo works). */
function editDetails(el) {
    const box = document.getElementById('details');
    if (!el || /^bpmn:(Process|Collaboration)$/.test(el.type) || el.type === 'label') { box.hidden = true; return; }
    const bo = el.businessObject, modeling = modeler.get('modeling'), moddle = modeler.get('moddle');
    box.hidden = false;
    box.innerHTML = `<button class="x" title="Close">✕</button><span class="muted small">${esc(nice(el.type.replace('bpmn:', '').replace(/([a-z])([A-Z])/g, '$1 $2')))} · ${esc(bo.id)}</span>
      <label class="fld"><span>Name</span><input id="d-name" value="${esc(bo.name ?? '')}"></label>
      <label class="fld"><span>Description</span><textarea id="d-doc" rows="4">${esc(bo.documentation?.[0]?.text ?? '')}</textarea></label>`;
    box.querySelector('.x').onclick = () => { box.hidden = true; };
    document.getElementById('d-name').onchange = e => modeling.updateProperties(el, { name: e.target.value });
    document.getElementById('d-doc').onchange = e => modeling.updateProperties(el, { documentation: e.target.value ? [moddle.create('bpmn:Documentation', { text: e.target.value })] : [] });
}

/** The page as the designer (designer.js) sees it: its name, its layout (PAGES), the panels its code draws; set() draws it. */
const pagePanels = () => SW.cases ? CASE_PANELS : SW.single ? INSTANCE_PANELS : EDIT ? EDITOR_PANELS : CATALOG_PANELS;
window.owfPage = {
    get name() { return pageName(); },
    get page() { return PAGES[pageName()]; },
    set(page) { PAGES[pageName()] = page; draw(); },
    panels: () => Object.keys(pagePanels()).filter(n => n !== 'pageHeader'),
};

start();
