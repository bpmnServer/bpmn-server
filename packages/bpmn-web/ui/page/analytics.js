// Analytics as blocks (docs/design/pages-decisions.md A1-A9): how long cases and their steps take, its four panels
// (analyticsFilters, analyticsCases, analyticsSteps, analyticsPeople) drawn from the same report as Dashboard ▸ Analytics
// (/dashboard/performance/data, routes/performance.ts), their markup and figures as its page has them
// (views/dashboards/performance.pug); laid out by its page file (pages/analytics.page.json, an application's over it).
// The filters are on the address (#range=30&model=&type=&tests=1). For administrators, designers and the groups
// PERFORMANCE_GROUPS names: the report says no to others.
import { drawBlocks } from './blocks.js';
import { WIDGETS } from './widgets.js';

const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAME = (() => { const n = new URLSearchParams(location.search).get('page'); return n && /^[a-z][a-z0-9-]{0,40}$/.test(n) ? n : 'analytics'; })();
let PAGE = await fetch(`${NAME}.json`, { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null);

// ---- the figures as the page shows them (performance.pug's)
const span = msec => {
    if (msec == null) return '—';
    const m = Math.round(msec / 60000);
    if (m < 1) return `${Math.max(0, Math.round(msec / 1000))} s`;
    if (m < 60) return `${m} m`;
    const h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d ? `${d} d${h % 24 ? ` ${h % 24} h` : ''}` : `${h} h${m % 60 ? ` ${m % 60} m` : ''}`;
};
const pair = s => s && s.n ? `${span(s.median)} · ${span(s.p90)}` : '—';
const day = iso => { const d = new Date(iso); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`; };
// bpmn:UserTask: User task
const typeName = t => { const n = String(t).replace(/^bpmn:/, '').replace(/([a-z])([A-Z])/g, '$1 $2'); return n.charAt(0) + n.slice(1).toLowerCase(); };
const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last year']];

/** The filters, from the address. */
function filters() {
    const h = new URLSearchParams(location.hash.slice(1));
    return { range: RANGES.some(r => r[0] === h.get('range')) ? h.get('range') : '30', model: h.get('model') ?? '', type: h.get('type') ?? '', tests: h.get('tests') === '1' };
}
const go = change => { const f = { ...filters(), ...change }; location.hash = new URLSearchParams(Object.entries({ range: f.range, model: f.model, type: f.type, tests: f.tests ? '1' : '' }).filter(([, v]) => v)).toString(); };

const S = { report: null, error: null, models: [], computed: null, asked: '' };
/** The report for these filters (the steps of every type: the type a filter here), read once per change. */
async function read() {
    const f = filters(), key = `${f.range}|${f.model}|${f.tests}`;
    if (S.asked === key) return;
    S.asked = key;
    const res = await fetch(`/dashboard/performance/data?range=${f.range}${f.model ? `&model=${encodeURIComponent(f.model)}` : ''}${f.tests ? '&tests=1' : ''}`, { credentials: 'same-origin' });
    if (!res.ok || !/json/.test(res.headers.get('content-type') ?? '')) {
        S.report = null; S.error = res.status === 403 ? 'Analytics is for those who design or run the processes.' : `The figures could not be read (${res.status}).`; return;
    }
    S.report = await res.json(); S.error = null; S.computed = new Date();
    if (!S.models.length) S.models = await fetch('/ui/data/cases', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : {}).then(a => a.processes ?? []).catch(() => []);
}

const PANELS = {
    analyticsFilters: ({ f, r, types, models }) => ({ html: `<form class="perf-form" onsubmit="return false">
        <label>Range <select data-f="range">${RANGES.map(([v, l]) => `<option value="${v}" ${f.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Model <select data-f="model"><option value="" ${!f.model ? 'selected' : ''}>All models</option>${models.map(n => `<option value="${esc(n)}" ${f.model === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label>Step type <select data-f="type"><option value="" ${!f.type ? 'selected' : ''}>All steps</option>${types.map(t => `<option value="${esc(t)}" ${f.type === t ? 'selected' : ''}>${esc(typeName(t))}</option>`).join('')}</select></label>
        <label><input type="checkbox" data-f="tests" ${f.tests ? 'checked' : ''}> Include test runs</label>
        <span class="perf-note">${day(r.from)} → ${day(r.to)} · ${r.cases} cases${r.capped ? ` · the newest ${r.cases} only (more are in the range)` : ''} · computed ${S.computed.toTimeString().slice(0, 5)}</span></form>` }),
    analyticsCases: ({ r }) => {
        const byDay = r.periods.length > 1 && (new Date(r.periods[0].to) - new Date(r.periods[0].from)) <= 86400000;
        return { count: r.models.length, html: !r.models.length ? '<p class="dash-empty">No case ended in the range, and none is running.</p>' : `<table id="perf-cases"><thead><tr>
            <th>Model</th><th class="num">Started</th><th class="num">Finished</th><th class="num">Stopped</th><th class="num">Running</th><th>Case duration (median · 90%)</th><th>Finished, by ${byDay ? 'day' : 'week'}</th></tr></thead><tbody>
            ${r.models.map(m => { const top = Math.max(1, ...m.trend); return `<tr data-model="${esc(m.model)}">
              <td class="perf-model"><a href="#" data-model-pick="${esc(m.model)}">${esc(m.model)}</a></td><td class="num">${m.started}</td><td class="num">${m.finished}</td><td class="num">${m.stopped}</td><td class="num">${m.running}</td>
              <td>${pair(m.duration)}</td>
              <td><svg class="perf-trend" width="${m.trend.length * 16}" height="22" role="img" aria-label="finished per period: ${m.trend.join(', ')}">${m.trend.map((n, i) => {
                const hgt = Math.max(n ? 2 : 0, Math.round(n / top * 20)); return `<rect x="${i * 16 + 1}" y="${22 - hgt}" width="13" height="${hgt}"><title>${esc(day(r.periods[i].from))}: ${n} finished</title></rect>`; }).join('')}</svg></td></tr>`; }).join('')}
          </tbody></table>` };
    },
    analyticsSteps: ({ f, steps }) => ({ count: steps.length, tab: `${f.type ? `${typeName(f.type)}s` : 'Steps'}${f.model ? ` of ${f.model}` : ''}`,
        html: !steps.length ? `<p class="dash-empty">No ${f.type ? typeName(f.type).toLowerCase() : 'step'} done in the range, and none open.</p>` : `<table id="perf-steps"><thead><tr>
          ${f.model ? '' : '<th>Model</th>'}<th>Step</th><th class="num">Done</th><th>Waiting (median · 90%)</th><th>Working (median · 90%)</th><th>Total (median · 90%)</th><th>Where the time goes</th><th class="num">Open</th><th>Oldest open</th><th class="num">On time</th><th class="num">Escalated</th></tr></thead><tbody>
          ${steps.map(s => { const w = s.waiting && s.working && (s.waiting.median + s.working.median) > 0 ? Math.round(s.waiting.median / (s.waiting.median + s.working.median) * 100) : null;
            const late = s.onTime.due && s.onTime.met / s.onTime.due < 0.8;
            return `<tr data-step="${esc(s.elementId)}">${f.model ? '' : `<td>${esc(s.model)}</td>`}<td title="${esc(s.elementId)} (${esc(typeName(s.type))})">${esc(s.name)}</td><td class="num">${s.done}</td>
              <td>${pair(s.waiting)}</td><td>${pair(s.working)}</td><td>${pair(s.total)}</td>
              <td>${w == null ? '' : `<span class="perf-split" title="waiting ${w}% · working ${100 - w}% (medians)"><span class="w" style="width:${w}%"></span><span class="k" style="width:${100 - w}%"></span></span>`}</td>
              <td class="num">${s.open || ''}</td><td>${s.oldest != null ? span(s.oldest) : ''}</td>
              <td class="num ${late ? 'perf-late' : ''}">${s.onTime.due ? `${Math.round(s.onTime.met / s.onTime.due * 100)} %` : ''}</td><td class="num">${s.escalated || ''}</td></tr>`; }).join('')}
          </tbody></table>` }),
    // only when the server measures per person (PERFORMANCE_BY_PERSON): else nothing to show (B27)
    analyticsPeople: ({ r }) => !r.people ? false : { count: r.people.length, html: `<p class="dash-intro">A person: the tasks theirs at the end, their time working on tasks, theirs open now. A group: the tasks offered to it, how long they waited before someone took one, offered to it now.</p>
        ${!r.people.length ? '<p class="dash-empty">No task in the range was someone\'s or a group\'s.</p>' : `<table id="perf-people"><thead><tr><th>Who</th><th></th><th class="num">Done</th><th>Time (median · 90%)</th><th class="num">Open</th></tr></thead><tbody>
          ${r.people.map(p => `<tr data-who="${esc(p.who)}" data-kind="${esc(p.kind)}"><td>${esc(p.who)}</td><td>${p.kind === 'person' ? 'working' : 'waiting, offered'}</td><td class="num">${p.done}</td><td>${pair(p.time)}</td><td class="num">${p.open || ''}</td></tr>`).join('')}
          </tbody></table>`}` },
    // the small panels any page may have (pages-decisions B33)
    ...WIDGETS,
};

// the heading: the page's own title (its page file's: an application's copy has its own), as the page list names it
const header = () => `<header class="top"><h1>${esc(PAGE?.title ?? 'Analytics')}</h1><span class="muted">How long cases and their steps take: the cases that ended in the range, and those running now. A task waits while offered and no one has it, then is worked on. Median, and 90% (nine in ten took no longer).</span></header>`;

async function draw() {
    if (!PAGE?.blocks) { app.innerHTML = `<p class="note">This page has no layout (pages/${esc(NAME)}.page.json: blocks).</p>`; return; }
    await read();
    if (S.error) { app.innerHTML = `${header()}<p class="note">${esc(S.error)}</p>`; return; }
    const f = filters(), r = S.report;
    const types = [...new Set(r.steps.map(s => s.type))].sort();
    const steps = f.type ? r.steps.filter(s => s.type === f.type) : r.steps;
    const models = [...new Set([...S.models, ...r.models.map(m => m.model)])].sort();
    const ctx = { f, r, types, steps, models };
    document.title = PAGE?.title ?? 'Analytics';
    drawBlocks(app, PAGE, name => PANELS[name] ? PANELS[name](ctx) : null, { header: header() });
}

app.addEventListener('change', e => {
    const k = e.target.dataset?.f; if (!k) return;
    go({ [k]: k === 'tests' ? e.target.checked : e.target.value, ...(k === 'model' ? {} : {}) });
});
app.addEventListener('click', e => { const m = e.target.closest?.('[data-model-pick]'); if (m) { e.preventDefault(); go({ model: m.dataset.modelPick }); } });
window.addEventListener('hashchange', draw);

/** The page as the designer (designer.js) sees it: its name, its layout, the panels its code draws; set() draws it. */
window.owfPage = {
    get name() { return NAME; },
    get page() { return PAGE; },
    set(page) { PAGE = page; draw(); },
    panels: () => Object.keys(PANELS),
};
draw();
