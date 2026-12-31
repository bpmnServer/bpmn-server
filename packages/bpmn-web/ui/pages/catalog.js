// The model catalog: every model of the site, read only, to find one, read it, simulate it and take it. The filters
// across the top (a search of the name, the description, the keywords and the category; the categories as chips; a
// keyword; a BPMN feature the model uses), the models as a list by category, the one chosen beside it: its diagram, what
// it does, its keywords and features (each a filter); under it, as the model editor's dock has them, Scenarios (its tests'
// scenarios, each to Simulate: run in an engine of its own on the server, nothing kept, then shown as a case's page shows
// a run, its Simulate and a step's details the same), Report (the editor's) and History (its kept versions, the engine's model history);
// Download (an OWF package any site imports; or a file), and Try (on the try site, when this one names it). Kept in the
// address (#catalog?q=&category=&keyword=&feature=&model=&tab=&policy=). The policies too, each a page of its own (a chip
// across the top or on a model): what it is, the models that attach it, its rules, its tests run on the server, its
// history, its files. Its data: GET /ui/data/catalog (fixtures/catalog.json with ?fixture), /ui/data/catalog/policy/:name.
import { esc, load, post, fixtureMode } from '../lib.js';
import { go, route } from '../route.js';
import { normalizeModelView, renderModelView } from '../model-view.js';

export const title = 'Model catalog';
let main = null, data = null, sim = null;
/** Every keyword shown, not only the most used (the "+N more" chip); for this visit only. */
let allKeywords = false;
const KEYWORDS_SHOWN = 8;
let reportFrame = null, reportFrameName = '', reportFrameReady = null;
let elementDialog = null, elementDialogKeydown = null, elementDetailRequest = 0;

const filtersOf = p => ({ q: p.q ?? '', category: p.category ?? '', keyword: p.keyword ?? '', feature: p.feature ?? '', model: p.model ?? '' });
const words = m => `${m.title} ${m.name} ${m.description} ${m.category ?? ''} ${m.keywords.join(' ')} ${(m.features ?? []).join(' ')} ${(m.policies ?? []).join(' ')}`.toLowerCase();
/** The models the filters keep: every word of the search somewhere in the model; the category; the keyword; the feature. */
const shownOf = f => {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return data.models.filter(m => (!f.category || (m.category ?? 'Other') === f.category) && (!f.keyword || m.keywords.includes(f.keyword))
    && (!f.feature || (m.features ?? []).includes(f.feature)) && terms.every(t => words(m).includes(t)));
};
const categoryOf = m => m.category ?? 'Other';
const set = changes => go('catalog', { ...route().params, ...changes });
const file = name => `data/catalog/file/${encodeURIComponent(name)}`;

export async function render(el, params) {
  main = el;
  if (!data) data = (await load('catalog')) ?? { models: [] };
  data.models.forEach(m => { m.features ??= []; m.keywords ??= []; m.scenarios ??= []; m.policies ??= []; });
  data.policies ??= [];
  draw(params);
}

function draw(params = route().params) {
  closeElementDetails();
  const f = filtersOf(params);
  const shown = shownOf(f);
  const policy = data.policies.find(p => p.name === params.policy) ?? null;
  const chosen = policy ? null : shown.find(m => m.name === f.model) ?? shown[0] ?? null;
  if (sim && sim.model !== chosen?.name) sim = null;
  const models = data.models;
  const categories = [...new Set(models.map(categoryOf))].sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
  const count = c => models.filter(m => categoryOf(m) === c).length;
  // the keywords of what is shown, the most used first: the ones to narrow by
  const used = new Map();
  for (const m of shown) for (const k of m.keywords) used.set(k, (used.get(k) ?? 0) + 1);
  // the most used KEYWORDS_SHOWN, the rest behind "+N more" (the search finds any keyword too); the one chosen always shown
  const ranked = [...used].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
  const top = allKeywords ? ranked : ranked.filter(([k], i) => i < KEYWORDS_SHOWN || k === f.keyword);
  const hidden = ranked.length - top.length;
  const features = [...new Set(models.flatMap(m => m.features))].sort().map(x => [x, models.filter(m => m.features.includes(x)).length]);
  const any = f.q || f.category || f.keyword || f.feature;
  const byCategory = categories.map(c => [c, shown.filter(m => categoryOf(m) === c)]).filter(([, ms]) => ms.length);

  main.innerHTML = `<div class="head"><h1>Model catalog</h1><span class="q">${models.length} models, each with its tests: find one, read it, simulate it, take it.</span></div>
    <div class="body catalog">
      <div class="panel catalog-filters">
        <div class="row">
          <label class="grow">Search<input type="search" data-filter="q" placeholder="Name, purpose or keyword: invoice approval, onboarding…" value="${esc(f.q)}" aria-label="Search the models"></label>
          <label class="feature">BPMN feature<select data-filter="feature" aria-label="A BPMN feature the model uses"><option value="">Any feature</option>
            ${features.map(([x, n]) => `<option value="${esc(x)}" ${f.feature === x ? 'selected' : ''}>${esc(x)} (${n})</option>`).join('')}</select></label>
          ${any ? '<button class="btn" data-act="clear">Clear</button>' : ''}</div>
        <div class="row chips-row" role="group" aria-label="Category">
          <button class="chip ${!f.category ? 'on' : ''}" data-act="category" data-id="">All <span class="n">${models.length}</span></button>
          ${categories.map(c => `<button class="chip ${f.category === c ? 'on' : ''}" data-act="category" data-id="${esc(c)}">${esc(c)} <span class="n">${count(c)}</span></button>`).join('')}</div>
        ${top.length || f.keyword ? `<div class="row chips-row keywords" role="group" aria-label="Keywords"><span class="muted small">Keywords</span>
          ${f.keyword && !used.has(f.keyword) ? `<button class="chip kw on" data-act="keyword" data-id="${esc(f.keyword)}">${esc(f.keyword)} ✕</button>` : ''}
          ${top.map(([k, n]) => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}" title="${n} model${n === 1 ? '' : 's'}">${esc(k)}${f.keyword === k ? ' ✕' : ''}</button>`).join('')}
          ${hidden > 0 ? `<button class="chip kw-more" data-act="keywords-more" aria-expanded="false">+${hidden} more</button>` : allKeywords && ranked.length > KEYWORDS_SHOWN ? '<button class="chip kw-more" data-act="keywords-more" aria-expanded="true">Fewer</button>' : ''}</div>` : ''}
        ${data.policies.length ? `<div class="row chips-row catalog-policy-list" role="group" aria-label="Policies"><span class="muted small">Policies</span>
          ${data.policies.map(p => `<button class="chip policy ${policy?.name === p.name ? 'on' : ''}" data-act="policy" data-id="${esc(p.name)}" title="${esc(p.description)}">${esc(p.name)} <span class="n">${p.models.length}</span></button>`).join('')}</div>` : ''}
      </div>
      <div class="catalog-split">
        <div class="panel catalog-list" aria-label="The models">
          <div class="list-head"><b>${shown.length} model${shown.length === 1 ? '' : 's'}</b>${any ? '<span class="muted small"> · filtered</span>' : ''}</div>
          ${byCategory.map(([c, ms]) => `<div class="catalog-group"><h4>${esc(c)} <span class="muted">${ms.length}</span></h4>
            ${ms.map(m => `<button class="catalog-item ${m === chosen ? 'on' : ''}" data-act="model" data-id="${esc(m.name)}">
              <b>${esc(m.title)}</b><span class="muted small">${esc(m.keywords.slice(0, 4).join(' · '))}</span></button>`).join('')}</div>`).join('')
            || `<p class="pad muted">No model ${any ? 'matches these filters' : 'here'}.</p>`}
        </div>
        <div class="panel catalog-detail">${policy ? policyDetail(policy) : chosen ? detail(chosen, f) : '<div class="pad muted">Choose a model.</div>'}</div>
      </div>
    </div>`;

  main.querySelectorAll('[data-filter]').forEach(input => {
    const key = input.dataset.filter;
    input.addEventListener(key === 'q' ? 'input' : 'change', () => {
      const at = input.selectionStart;
      set({ [key]: input.value, model: '' });
      if (key === 'q') requestAnimationFrame(() => { const b = main.querySelector('[data-filter="q"]'); b?.focus(); b?.setSelectionRange(at, at); });
    });
  });
  if (policy) policyPage(policy);
  if (chosen) {
    diagram(chosen);
    if (tabOf(params) === 'history') history(chosen);
    main.querySelectorAll('iframe.catalog-frame').forEach(fit);
    loadSelectedRun(sim);
  }
}

const TABS = [['scenarios', 'Scenarios'], ['report', 'Report'], ['history', 'History']];
const tabOf = p => TABS.some(([t]) => t === p.tab) ? p.tab : 'scenarios';

function detail(m, f) {
  const tab = tabOf(route().params);
  const running = sim?.model === m.name ? sim : null;
  const take = ['download', 'install', 'contribute'].includes(route().params.take) ? route().params.take : '';
  return `<div class="pad">
      <div class="catalog-title"><h2>${esc(m.title)}</h2>${m.category ? `<button class="chip" data-act="category" data-id="${esc(m.category)}">${esc(m.category)}</button>` : ''}
        <span class="catalog-actions">
          ${fixtureMode ? '' : `<button class="btn primary ${take === 'download' ? 'on' : ''}" data-act="take" data-id="download">Download</button>`}
          ${data.tryUrl ? `<a class="btn" href="${esc(data.tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener" title="Open it on the try site: change it, run it, save it as yours">Modify and run in Try</a>` : ''}
          ${fixtureMode ? '' : `<button class="btn ${take === 'install' ? 'on' : ''}" data-act="take" data-id="install">Install</button>
          <button class="btn ${take === 'contribute' ? 'on' : ''}" data-act="take" data-id="contribute">Contribute</button>`}</span></div>
      ${take && !fixtureMode ? `<div class="catalog-take"><div class="row"><span class="muted small">${esc(take)}</span><button class="btn small" data-act="take" data-id="">Close</button></div>
        <iframe class="catalog-frame" title="${esc(take)}" src="data/catalog/take/${encodeURIComponent(m.name)}?part=${take}${take === 'contribute' ? '&yours' : ''}"></iframe></div>` : ''}
      ${m.description ? `<p class="catalog-text">${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
      ${m.policies.length ? `<div class="row chips-row catalog-policies"><span class="muted small">Policies</span>${m.policies.map(x => `<button class="chip policy" data-act="policy" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${m.keywords.length ? `<div class="row chips-row">${m.keywords.map(k => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      ${catalogView(m, f, running, tab)}
      ${m.features.length ? `<div class="row chips-row catalog-features"><span class="muted small">Uses</span>${m.features.map(x => `<button class="chip ${f.feature === x ? 'on' : ''}" data-act="feature" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    </div>`;
}

function legacyDetail(m, f) {
  const tab = tabOf(route().params);
  const running = sim?.model === m.name ? sim : null;
  const take = ['download', 'install', 'contribute'].includes(route().params.take) ? route().params.take : '';
  return `<div class="pad">
      <div class="catalog-title"><h2>${esc(m.title)}</h2>${m.category ? `<button class="chip" data-act="category" data-id="${esc(m.category)}">${esc(m.category)}</button>` : ''}
        <span class="catalog-actions">
          ${fixtureMode ? '' : `<button class="btn primary ${take === 'download' ? 'on' : ''}" data-act="take" data-id="download" title="For an OWF install you have (its package), or a new one">Download</button>`}
          ${data.tryUrl ? `<a class="btn" href="${esc(data.tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener" title="Open it on the try site: change it, run it, save it as yours">Modify and run in Try ↗</a>` : ''}
          ${fixtureMode ? '' : `<button class="btn ${take === 'install' ? 'on' : ''}" data-act="take" data-id="install" title="Install OWF on your machine and run this model">Install</button>
          <button class="btn ${take === 'contribute' ? 'on' : ''}" data-act="take" data-id="contribute" title="Add a new model to the catalog, or change this one: a pull request on its repository">Contribute</button>`}</span></div>
      ${take && !fixtureMode ? `<div class="catalog-take"><div class="row"><span class="muted small">${take === 'download' ? 'Download' : take === 'install' ? 'Install' : 'Contribute'}</span><button class="btn small" data-act="take" data-id="" title="Close">✕ Close</button></div>
        <iframe class="catalog-frame" title="${esc(take)}" src="data/catalog/take/${encodeURIComponent(m.name)}?part=${take}${take === 'contribute' ? '&yours' : ''}"></iframe></div>` : ''}
      ${m.description ? `<p class="catalog-text">${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
      ${m.policies.length ? `<div class="row chips-row catalog-policies"><span class="muted small" title="Who works on its tasks, by when, who is told, who may see and complete: its rules (policies/), with their tests">Policies</span>${m.policies.map(x => `<button class="chip policy" data-act="policy" data-id="${esc(x)}" title="The models that use ${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${m.keywords.length ? `<div class="row chips-row">${m.keywords.map(k => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      ${running ? runView(running) : `<div class="catalog-figure" id="catalog-figure" data-theme="light">${fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>' : '<p class="muted">Drawing…</p>'}</div>`}
      <div class="catalog-tabs" role="tablist">${TABS.map(([t, label]) => `<button role="tab" aria-selected="${tab === t}" class="${tab === t ? 'on' : ''}" data-act="tab" data-id="${t}">${label}${t === 'scenarios' ? ` <span class="muted">${m.scenarios.length}</span>` : ''}</button>`).join('')}</div>
      <div class="catalog-tab" role="tabpanel">${tab === 'report' ? report(m) : tab === 'history' ? '<div id="catalog-history"><p class="muted">Reading its history…</p></div>' : scenarios(m)}</div>
      ${m.features.length ? `<div class="row chips-row catalog-features"><span class="muted small">Uses</span>${m.features.map(x => `<button class="chip ${f.feature === x ? 'on' : ''}" data-act="feature" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    </div>`;
}

/** Catalog's host view: the shared shell owns the diagram/tabs/run layout; Catalog owns scenario actions. */
function catalogView(m, f, running, tab) {
  const selectedId = running?.result?.runId;
  const runs = m.scenarios.map(s => {
    const selected = running?.scenario === s && selectedId;
    const shipped = m.tested?.[s]?.current ? m.tested[s] : null;
    const passed = selected ? !!running.result.ok : shipped ? shipped.ok : undefined;
    return { id: selected ? selectedId : `scenario:${s}`, label: s, kind: selected ? 'simulation' : 'scenario',
      status: passed == null ? 'not-run' : passed ? 'passed' : 'failed', ...(passed == null ? {} : { passed }) };
  });
  const view = normalizeModelView({ model: { name: m.name, xml: '', frontMatter: { title: m.title, description: m.description, tags: m.keywords } }, runs,
    selectedRun: running?.selectedRun ? { id: selectedId, ...running.selectedRun } : undefined });
  const runList = runs.length ? `<ol class="model-view-scenarios">${runs.map(run => {
    const selected = running?.scenario === run.label;
    return `<li><button class="model-view-run ${selected ? 'on' : ''}" data-act="simulate" data-id="${esc(run.label)}"><span>${esc(run.label)}</span><span class="chip ${run.passed == null ? '' : run.passed ? 'ok' : 'bad'}">${run.passed == null ? 'not run' : run.passed ? 'passed' : 'failed'}</span></button></li>`;
  }).join('')}</ol>` : '<p class="pad muted">No scenarios.</p>';
  const selected = running ? runView(running) : `<div class="pad model-view-empty"><p>Select a scenario to simulate it. Catalog simulations are read-only and kept temporarily.</p>
    <h3>Files</h3><ul class="catalog-files">${m.files.map(x => `<li><a href="${file(x)}" download>${esc(x.replace(/^policies\//, ''))}</a> <span class="muted small">${x.endsWith('.bpmn') ? 'the model' : x.endsWith('.rules') ? 'a policy it attaches' : x.endsWith('.rules.feature') ? "the policy's tests" : x.endsWith('.feature') ? 'its tests (Gherkin)' : 'its diagram'}</span></li>`).join('')}</ul></div>`;
  // the diagram already read is put in at once: a redraw (each step Play takes) never empties it and never reads it again
  const diagramText = fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>' : diagrams.get(m.name) ?? '<p class="muted">Drawing...</p>';
  return renderModelView({ view, tab: tab === 'scenarios' ? 'runs' : tab, runLabel: 'Scenarios', showSummary: false,
    diagram: `<div class="catalog-figure" id="catalog-figure" data-theme="light">${diagramText}</div>`, runList, selected,
    report: report(m), history: '<div id="catalog-history"><p class="muted">Reading its history...</p></div>' });
}

/** The Scenarios tab: its tests' scenarios, each to Simulate; its files. */
function scenarios(m) {
  return `<div class="cols catalog-cols">
      <section>
        ${m.scenarios.length ? `<ol class="catalog-scenarios">${m.scenarios.map(s => `<li><span>${esc(s)}</span>
          ${fixtureMode ? '' : `<button class="btn small ${sim?.model === m.name && sim?.scenario === s ? 'on' : ''}" data-act="simulate" data-id="${esc(s)}" title="Run it in an engine of its own, nothing kept, and show the run as a case's page shows one: Simulate, each step's details">▶ Simulate</button>`}</li>`).join('')}</ol>`
          : '<p class="muted">No tests.</p>'}</section>
      <section><h3>Files</h3>
        <ul class="catalog-files">${m.files.map(x => `<li><a href="${file(x)}" download>${esc(x.replace(/^policies\//, ''))}</a> <span class="muted small">${x.endsWith('.bpmn') ? 'the model' : x.endsWith('.rules') ? 'a policy it attaches' : x.endsWith('.rules.feature') ? "the policy's tests" : x.endsWith('.feature') ? 'its tests (Gherkin)' : 'its diagram'}</span></li>`).join('')}</ul></section>
    </div>`;
}

/** The Report tab: the model's report, as the editor's Report tab and a case's page show it (its own page, framed). */
function report(m) {
  if (fixtureMode) return '<p class="note">Sample data: the model\'s report is drawn here from the server.</p>';
  return `<iframe class="catalog-frame" title="The model report" src="data/catalog/report/${encodeURIComponent(m.name)}"></iframe>`;
}

function instanceDate(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function instanceValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') {
    try { return JSON.stringify(value); } catch { return String(value); }
  }
  return String(value);
}

function instanceSummary(r) {
  const selected = r.selectedRun ?? {};
  const instance = selected.instance ?? {};
  const items = selected.items ?? instance.items ?? [];
  const lastItem = items.length ? items[items.length - 1] : null;
  const failedItem = items.find(item => item.status === 'error');
  const lastAt = lastItem && (lastItem.endedAt || lastItem.startedAt);
  const status = failedItem
    ? `<span class="status-badge status-error"${failedItem.statusDetails?.error ? ` title="${esc(failedItem.statusDetails.error)}"` : ''}>failed at ${esc(failedItem.name || failedItem.elementId || 'step')}</span>`
    : `<span class="status-badge ${lastItem?.status === 'wait' ? 'status-wait' : 'status-end'}">${esc(lastItem?.status || 'Unknown')}</span>`;
  const data = selected.data ?? instance.data ?? {};
  const vars = Object.entries(data).map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${esc(instanceValue(value))}</dd></div>`).join('');
  const actors = Object.entries(instance.actors ?? {})
    .filter(([, who]) => who != null && !(Array.isArray(who) && !who.length))
    .map(([name, who]) => `<div data-actor="${esc(name)}"><dt>${esc(name)}</dt><dd>${esc(Array.isArray(who) ? who.join(', ') : instanceValue(who))}</dd></div>`).join('');
  return `<div class="instance-summary-grid">
      <section class="instance-card" aria-labelledby="catalog-instance-info-heading">
        <h2 id="catalog-instance-info-heading">Instance information</h2>
        <dl class="instance-facts">
          <div><dt>Model</dt><dd>${esc(instance.name || '—')}</dd></div>
          <div><dt>Status</dt><dd>${status}</dd></div>
          <div><dt>Started</dt><dd>${esc(instanceDate(instance.startedAt) || '—')}</dd></div>
          <div><dt>Ended</dt><dd>${esc(instanceDate(instance.endedAt) || '—')}</dd></div>
          <div><dt>Last activity</dt><dd>${esc(instanceDate(lastAt) || '—')}</dd></div>
          <div><dt>Last element</dt><dd>${esc(lastItem?.elementId || '—')}</dd></div>
        </dl>
      </section>
      <section class="instance-card" aria-labelledby="catalog-instance-data-heading">
        <h2 id="catalog-instance-data-heading">Instance data</h2>
        ${vars ? `<dl class="instance-facts instance-data">${vars}</dl>` : '<p class="instance-empty">No instance data.</p>'}
        ${actors ? `<h3 class="instance-subheading" id="catalog-instance-actors-heading">Actors</h3>
          <dl class="instance-facts instance-data" aria-labelledby="catalog-instance-actors-heading">${actors}</dl>` : ''}
      </section>
    </div>`;
}

/** The normalized selected run. The compatibility case page remains linked below for comparison during the migration. */
function runView(r) {
  const close = '<button class="btn small" data-act="close-run">Close</button>';
  if (r.running) return `<div class="panel catalog-run"><div class="pad muted">Simulating ${esc(r.scenario)}...</div></div>`;
  if (!r.result?.runId) return `<div class="panel catalog-run"><div class="pad"><div class="row"><b>${esc(r.scenario)}</b> <span class="chip bad">failed</span> ${close}</div><p class="note">${esc(r.result?.error ?? 'It did not run.')}</p></div></div>`;
  if (!r.selectedRun) return `<div class="catalog-run"><div class="row"><b>${esc(r.result.scenario)}</b> <span class="chip ${r.result.ok ? 'ok' : 'bad'}">${r.result.ok ? 'passed' : 'failed'}</span>
      <span class="muted small">${r.result.recorded ? `as shipped, run ${esc(String(r.result.recorded.ranAt).slice(0, 10))}` : 'nothing kept'}</span>${close}</div><p class="pad muted">Reading the selected run...</p>
      <p class="pad small"><a href="data/catalog/run/${encodeURIComponent(r.result.runId)}?simulate" target="_blank" rel="noopener">Open full run details</a></p></div>`;
  const items = r.selectedRun.items ?? [];
  const cursor = Math.max(0, Math.min(r.cursor ?? items.length, items.length));
  const shown = items.map((item, index) => {
    const status = index < cursor || item.status === 'end' ? 'done' : item.status === 'wait' ? 'waiting' : 'started';
    return `<li class="model-view-item item-${status} ${index === cursor - 1 ? 'current' : ''}" data-run-item="${index}"><span class="item-number">${item.seq ?? index + 1}</span><span>${esc(item.name || item.elementId || 'Step')}</span><span class="chip ${status === 'done' ? 'ok' : status === 'waiting' ? 'warn' : 'info'}">${status}</span></li>`;
  }).join('');
  const current = items[cursor - 1];
  const controls = `<div class="model-view-controls" role="group" aria-label="Simulation controls">
    <button class="btn small" data-act="run-control" data-id="back" ${cursor < 2 ? 'disabled' : ''}>Back</button>
    <button class="btn small" data-act="run-control" data-id="step" ${cursor >= items.length ? 'disabled' : ''}>Step</button>
    <button class="btn small" data-act="run-control" data-id="${r.playing ? 'pause' : 'play'}">${r.playing ? 'Pause' : 'Play'}</button>
    <button class="btn small" data-act="run-control" data-id="stop">Stop</button>
    <label class="model-view-toggle"><input type="checkbox" data-act="run-option" data-id="details" ${r.details ? 'checked' : ''}> Show details</label>
    <label class="model-view-toggle"><input type="checkbox" data-act="run-option" data-id="close-up" ${r.closeUp ? 'checked' : ''}> Close-up</label>
    ${close}</div>`;
  return `<div class="catalog-run model-view-run-detail"><div class="row"><span class="muted small">${r.result.recorded ? `as shipped, run ${esc(String(r.result.recorded.ranAt).slice(0, 10))}` : 'nothing kept'}</span></div>${controls}
    <p class="model-view-status" role="status">${cursor ? `${cursor} of ${items.length}: ${esc(current?.name || current?.elementId || 'Step')}` : 'Paused before the first step.'}</p>
    <ol class="model-view-items" aria-label="Items">${shown || '<li class="muted">No items.</li>'}</ol>
    ${instanceSummary(r)}
    ${r.details ? stepDetails(r, cursor) : ''}
    ${r.details ? runRationale(r) : ''}
    ${r.details ? `<details><summary>Rationale and timeline (raw)</summary><pre class="model-view-data">${esc(JSON.stringify({ rationale: r.selectedRun.rationale, timeline: r.selectedRun.timeline }, null, 2))}</pre></details>` : ''}
    ${r.selectedRun.logs?.length ? `<details><summary>Logs (${r.selectedRun.logs.length})</summary><pre class="model-view-data">${esc(JSON.stringify(r.selectedRun.logs, null, 2))}</pre></details>` : ''}</div>`;
}

/** Compatibility rendering retained while callers migrate from the old embedded case page. */
function legacyRunView(r) {
  const close = '<button class="btn small" data-act="close-run" title="Back to the model\'s diagram">✕ Close</button>';
  if (r.running) return `<div class="panel catalog-run"><div class="pad muted">Simulating “${esc(r.scenario)}”…</div></div>`;
  if (!r.result?.runId) return `<div class="panel catalog-run"><div class="pad"><div class="row"><b>${esc(r.scenario)}</b> <span class="chip bad">failed</span> ${close}</div><p class="note">${esc(r.result?.error ?? 'It did not run.')}</p></div></div>`;
  return `<div class="catalog-run"><div class="row"><b>${esc(r.result.scenario)}</b> <span class="chip ${r.result.ok ? 'ok' : 'bad'}">${r.result.ok ? 'passed' : 'failed'}</span>
      <span class="muted small">${r.result.recorded ? `as shipped, run ${esc(String(r.result.recorded.ranAt).slice(0, 10))}` : 'nothing kept'}</span>${close}</div>
    <iframe class="catalog-frame run" title="The scenario's run" src="data/catalog/run/${encodeURIComponent(r.result.runId)}?simulate"></iframe></div>`;
}

/** Each model's diagram as read, once (its SVG's text). */
const diagrams = new Map();

/** The diagram, inline: read once, then kept; the selected run's steps marked on it. */
async function diagram(m) {
  if (fixtureMode) return;
  let box = main.querySelector('#catalog-figure');
  if (!box) return;
  try {
    if (!box.querySelector('svg')) {
      if (!diagrams.has(m.name)) {
        const res = await fetch(`data/catalog/diagram/${encodeURIComponent(m.name)}`, { credentials: 'same-origin' });
        if (!res.ok) { box.innerHTML = '<p class="muted">No diagram.</p>'; return; }
        diagrams.set(m.name, await res.text());
      }
      // the page may have been drawn again while it was read: the box now on the page
      box = main.querySelector('#catalog-figure');
      if (!box || box.querySelector('svg')) return;
      box.innerHTML = diagrams.get(m.name);
    }
    const svg = box.querySelector('svg');
    markRun(svg, m);
    if (svg && !svg.dataset.wired) {
      svg.dataset.wired = '1';
      svg.removeAttribute('width'); svg.removeAttribute('height'); svg.classList.add('catalog-diagram');
      svg.addEventListener('click', event => {
        const shape = event.target.closest?.('.djs-element[data-element-id]');
        const rawId = shape?.getAttribute('data-element-id');
        const id = rawId?.replace(/_label$/, '');
        if (id) showElementDetails(m.name, id);
      });
    }
  } catch { if (box) box.innerHTML = '<p class="muted">No diagram.</p>'; }
}

/** The selected run's steps up to the cursor on the diagram: green done, amber waiting, blue the current one, each
 *  shape numbered; nothing marked when no run of this model is selected. */
const SVGNS = 'http://www.w3.org/2000/svg';
function markRun(svg, m) {
  if (!svg) return;
  svg.querySelectorAll('.run-now, .run-done, .run-wait').forEach(e => e.classList.remove('run-now', 'run-done', 'run-wait'));
  svg.querySelectorAll('.seqb').forEach(e => e.remove());
  const items = sim?.model === m.name ? sim.selectedRun?.items ?? [] : [];
  const cursor = Math.max(0, Math.min(sim?.cursor ?? items.length, items.length));
  const shape = id => [...svg.querySelectorAll('.djs-element[data-element-id]')].find(g => g.getAttribute('data-element-id') === id);
  items.slice(0, cursor).forEach((item, k) => {
    const g = shape(item.elementId);
    if (!g) return;
    g.classList.remove('run-now', 'run-done', 'run-wait');
    g.classList.add(k === cursor - 1 ? 'run-now' : item.status === 'wait' ? 'run-wait' : 'run-done');
    if (/Flow/.test(item.type ?? '')) return;
    g.querySelector('.seqb')?.remove();
    const b = document.createElementNS(SVGNS, 'g'); b.setAttribute('class', 'seqb');
    const c = document.createElementNS(SVGNS, 'circle'); c.setAttribute('cx', '0'); c.setAttribute('cy', '0'); c.setAttribute('r', '9');
    const t = document.createElementNS(SVGNS, 'text'); t.setAttribute('x', '0'); t.setAttribute('y', '3.5'); t.setAttribute('text-anchor', 'middle'); t.textContent = item.seq ?? k + 1;
    b.append(c, t); g.append(b);
  });
  closeUp(svg, items, cursor, shape);
}

/** The step a change is about, up to the cursor: a flow taken leaves the step before it shown. */
function stepAt(items, cursor) {
  for (let k = cursor - 1; k >= 0; k--) if (!/Flow/.test(items[k]?.type ?? '')) return items[k];
  return null;
}
const shortType = type => String(type ?? '').replace(/^bpmn:/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
const valueText = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** What the Rationale says of a step: who did it with what data, what happened and why. */
function storyLines(item, withData = true) {
  const story = sim?.selectedRun?.stories?.[item?.seq] ?? { events: [], by: [] };
  return [
    ...(story.by ?? []).map(b => `<b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${withData && b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}`),
    ...(story.events ?? []).filter(e => e.word || e.decisions?.length).map(e => `${esc(e.word)}${(e.decisions ?? []).map(d => `${d.action ? ` <span class="${d.not ? 'not' : 'act'}">${esc(d.action)}</span>` : ''}${d.why ? ` <span class="muted">${esc(d.why)}</span>` : ''}`).join('')}`),
  ];
}
const whoOf = item => [item.userName ? `done by ${item.userName}` : '', item.assignee ? `assigned to ${item.assignee}` : '',
  item.candidateGroups?.length ? `offered to ${item.candidateGroups.join(', ')}` : '', item.candidateUsers?.length ? `offered to ${item.candidateUsers.join(', ')}` : ''].filter(Boolean).join(' · ');

/** Show details: the step shown, and what the Rationale says of it. */
function stepDetails(r, cursor) {
  const item = stepAt(r.selectedRun.items ?? [], cursor);
  if (!item) return '<ul class="catalog-sim-why"><li class="muted">Step the run to see what happened at each step, and why.</li></ul>';
  const lines = storyLines(item);
  const status = item.status === 'wait' ? 'waits' : 'done';
  return `<ul class="catalog-sim-why"><li class="head">#${esc(item.seq ?? '')} ${esc(item.name || item.elementId)} · ${status}</li>
    ${lines.map(l => `<li>${l}</li>`).join('') || '<li class="muted">Nothing more in the Rationale about this step.</li>'}</ul>`;
}

/** Show details: the whole run's Rationale in words, step by step: what drove it (who, with what data), then what
 *  each step caused and why (who it was offered to and by which policy, conditions, gateways, timers). */
function runRationale(r) {
  const steps = r.selectedRun.rationale ?? [];
  if (!steps.length) return '';
  const row = e => `<li>${e.seq != null ? `<span class="muted">#${esc(e.seq)}</span> ` : ''}${esc(e.name || e.id || '')}${e.word ? ` <span class="muted">${esc(e.word)}</span>` : ''}${(e.decisions ?? []).map(d => `${d.action ? ` <span class="${d.not ? 'not' : 'act'}">${esc(d.action)}</span>` : ''}${d.why ? ` <span class="muted">${esc(d.why)}</span>` : ''}`).join('')}</li>`;
  return `<details class="catalog-rationale" open><summary>Rationale: the whole run, step by step</summary>${steps.map((step, n) => `<ul class="catalog-sim-why">
    <li class="head">Step ${n + 1}${step.label ? ` · ${esc(step.label)}` : ''}${step.name || step.element ? ` ${esc(step.name || step.element)}` : ''}${step.userName ? ` by ${esc(step.userName)}` : ''}${step.data && Object.keys(step.data).length ? ` <code>${esc(JSON.stringify(step.data))}</code>` : ''}</li>
    ${(step.events ?? []).filter(e => e.word || e.decisions?.length).map(row).join('')}</ul>`).join('')}</details>`;
}

/** The close-up: a card beside the step on the diagram: what it is, who, the data given there, what happened. */
function closeUp(svg, items, cursor, shape) {
  const box = svg.closest('.catalog-figure');
  if (!box) return;
  box.querySelector('.catalog-closeup')?.remove();
  const item = sim?.closeUp ? stepAt(items, cursor) : null;
  const g = item && shape(item.elementId);
  if (!g) return;
  const given = Object.entries(item.input ?? {});
  const who = whoOf(item);
  const lines = storyLines(item, !given.length).slice(0, 4);
  const card = document.createElement('div');
  card.className = `catalog-closeup ${item.status === 'wait' ? 'waits' : 'done'}`;
  card.setAttribute('role', 'note');
  card.innerHTML = `<div class="cu-head"><b>#${esc(item.seq ?? '')} ${esc(item.name || item.elementId)}</b><span class="muted small">${esc(shortType(item.type))}</span></div>
    ${who ? `<div class="cu-who small">${esc(who)}</div>` : ''}
    ${given.length ? `<dl class="cu-data">${given.slice(0, 6).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(valueText(v).slice(0, 60))}</dd>`).join('')}</dl>${given.length > 6 ? `<div class="muted small">+ ${given.length - 6} more</div>` : ''}` : ''}
    ${lines.length ? `<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}`;
  box.append(card);
  // placed once the page is laid out: beside the step's shape (not its label or number), right of it, else left; inside
  // the diagram's box (which may scroll), no taller than it
  requestAnimationFrame(() => {
    if (!card.isConnected) return;
    card.style.maxHeight = `${Math.max(120, box.clientHeight - 16)}px`;
    const r = (g.querySelector('.djs-visual > :first-child') ?? g).getBoundingClientRect(), b = box.getBoundingClientRect();
    let left = r.right - b.left + box.scrollLeft + 12;
    if (left + card.offsetWidth > box.scrollLeft + b.width - 8) left = Math.max(box.scrollLeft + 8, r.left - b.left + box.scrollLeft - card.offsetWidth - 12);
    const top = Math.max(8, Math.min(r.top - b.top + box.scrollTop - 10, box.clientHeight + box.scrollTop - card.offsetHeight - 8));
    card.style.left = `${left}px`; card.style.top = `${top}px`;
  });
}

function closeElementDetails() {
  elementDetailRequest++;
  elementDialog?.remove();
  elementDialog = null;
  if (elementDialogKeydown) document.removeEventListener('keydown', elementDialogKeydown);
  elementDialogKeydown = null;
}

function reportFrameFor(name) {
  const visible = main?.querySelector('iframe.catalog-frame[title="The model report"]');
  if (visible) return Promise.resolve(visible);
  if (reportFrame?.isConnected && reportFrameName === name) return reportFrameReady;
  reportFrame?.remove();
  reportFrameName = name;
  const frame = document.createElement('iframe');
  reportFrame = frame;
  frame.className = 'catalog-report-source';
  frame.title = 'Model report source';
  frame.hidden = true;
  reportFrameReady = new Promise(resolve => {
    frame.addEventListener('load', () => resolve(frame), { once: true });
    frame.addEventListener('error', () => resolve(null), { once: true });
  });
  frame.src = `data/catalog/report/${encodeURIComponent(name)}`;
  main?.append(frame);
  return reportFrameReady;
}

async function reportSection(name, id) {
  const frame = await reportFrameFor(name);
  if (!frame) return null;
  for (let attempt = 0; attempt < 40; attempt++) {
    let section = null;
    try { section = frame.contentDocument?.querySelector(`#model-report [data-element-id="${CSS.escape(id)}"]`); } catch { /* invalid or unavailable report */ }
    if (section) return section;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return null;
}

async function showElementDetails(name, id) {
  const request = ++elementDetailRequest;
  const section = await reportSection(name, id);
  if (request !== elementDetailRequest) return;
  const copy = section?.cloneNode(true) ?? document.createElement('p');
  if (!section) copy.textContent = `No report details are available for ${id}.`;
  copy.querySelectorAll?.('.report-element, .report-flow').forEach(nested => nested.remove());
  copy.querySelectorAll?.('[id]').forEach(element => element.removeAttribute('id'));
  const heading = copy.querySelector?.('.report-head, h2, h3')?.textContent?.trim() || id;
  if (!document.querySelector('link[data-catalog-report-styles]')) {
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.dataset.catalogReportStyles = '';
    styles.href = new URL('../modeler/report.css', document.baseURI).href;
    document.head.append(styles);
  }
  const backdrop = document.createElement('div');
  backdrop.className = 'catalog-node-dialog-backdrop';
  backdrop.innerHTML = `<section class="catalog-node-dialog" role="dialog" aria-modal="true" aria-labelledby="catalog-node-dialog-title">
    <header class="catalog-node-dialog-head"><h2 id="catalog-node-dialog-title"></h2><button type="button" class="btn small" data-close>Close</button></header>
    <div class="catalog-node-dialog-body"></div>
  </section>`;
  backdrop.querySelector('#catalog-node-dialog-title').textContent = heading;
  backdrop.querySelector('.catalog-node-dialog-body').append(copy);
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop || event.target.closest?.('[data-close]')) closeElementDetails();
  });
  elementDialogKeydown = event => { if (event.key === 'Escape') closeElementDetails(); };
  document.addEventListener('keydown', elementDialogKeydown);
  main.append(backdrop);
  elementDialog = backdrop;
  backdrop.querySelector('[data-close]')?.focus();
}

/** The History tab: the model's kept versions (the engine's model history: one each time a release changed it), newest first. */
async function history(m) {
  const box = main.querySelector('#catalog-history');
  if (!box || fixtureMode) { if (box) box.innerHTML = '<p class="note">Sample data: the model\'s history is read here from the server.</p>'; return; }
  let h = null;
  try { const res = await fetch(`data/catalog/history/${encodeURIComponent(m.name)}`, { credentials: 'same-origin' }); h = res.ok ? await res.json() : null; } catch { h = null; }
  if (!main.contains(box)) return;
  if (!h?.versions?.length) { box.innerHTML = '<p class="muted">No history: no version of this model has been kept here yet.</p>'; return; }
  const at = v => `data/catalog/history/${encodeURIComponent(m.name)}/${v.version}`;
  box.innerHTML = `<table class="catalog-history"><thead><tr><th>Version</th><th>When</th><th>Who</th><th></th></tr></thead><tbody>
    ${h.versions.map(v => `<tr><td>${v.version}</td><td class="nowrap">${esc(new Date(v.savedAt).toLocaleString())}</td><td>${esc(v.savedBy ?? '')}</td>
      <td><a href="${esc(at(v))}" target="_blank" rel="noopener">The model</a></td></tr>`).join('')}</tbody></table>`;
}

/** A policy's page: what it says it is and the models that attach it at once; its rules, tests, history and files read. */
function policyDetail(p) {
  const title = name => data.models.find(m => m.name === name)?.title ?? name;
  return `<div class="pad catalog-policy">
      <div class="catalog-title"><h2>${esc(p.name)}</h2><span class="chip">Policy</span></div>
      ${p.description ? `<p class="catalog-text">${esc(p.description)}</p>` : '<p class="muted">No description.</p>'}
      <div class="row chips-row"><span class="muted small">Used by</span>${p.models.map(m => `<button class="chip" data-act="model" data-id="${esc(m)}">${esc(title(m))}</button>`).join('') || '<span class="muted small">no model</span>'}</div>
      <div id="catalog-policy-body"><p class="muted">Reading its rules and running its tests…</p></div>
    </div>`;
}

const policies = new Map();
/** Its rules, its tests (run on the server), its history and its files, into the policy's page. */
async function policyPage(p) {
  const box = () => main.querySelector('#catalog-policy-body');
  if (fixtureMode) { if (box()) box().innerHTML = '<p class="note">Sample data: the policy is read here from the server.</p>'; return; }
  let read = policies.get(p.name);
  if (!read) {
    const json = async url => { try { const res = await fetch(url, { credentials: 'same-origin' }); return res.ok ? await res.json() : null; } catch { return null; } };
    const at = encodeURIComponent(p.name);
    read = Promise.all([json(`data/catalog/policy/${at}`), json(`data/catalog/policy-history/${at}`)]);
    policies.set(p.name, read);
  }
  const [policy, history] = await read;
  const el = box();
  if (!el) return;
  if (!policy) { el.innerHTML = '<p class="muted">The policy could not be read.</p>'; policies.delete(p.name); return; }
  const tests = policy.tests?.scenarios ?? [];
  const passed = tests.filter(t => t.passed).length;
  const versions = history?.versions ?? [];
  el.innerHTML = `<h3>Rules</h3><pre class="catalog-rules">${esc(policy.source)}</pre>
    <h3>Tests <span class="chip ${tests.length && passed === tests.length ? 'ok' : tests.length ? 'bad' : ''}">${tests.length ? `${passed}/${tests.length} passed` : 'none'}</span></h3>
    ${tests.length ? `<ol class="catalog-scenarios">${tests.map(t => `<li><span>${esc(t.name)}</span><span class="chip ${t.passed ? 'ok' : 'bad'}">${t.passed ? 'passed' : 'failed'}</span>
      ${t.passed ? '' : `<div class="note small">${t.failures.map(esc).join('<br>')}</div>`}</li>`).join('')}</ol>` : '<p class="muted">No tests.</p>'}
    <h3>History</h3>${versions.length ? `<table class="catalog-history"><thead><tr><th>Version</th><th>When</th><th>Who</th><th></th></tr></thead><tbody>
      ${versions.map(v => `<tr><td>${v.version}</td><td class="nowrap">${esc(new Date(v.savedAt).toLocaleString())}</td><td>${esc(v.savedBy ?? '')}</td>
        <td><a href="data/catalog/policy-history/${encodeURIComponent(p.name)}/${v.version}" target="_blank" rel="noopener">The policy</a></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">No history: no version of this policy has been kept here yet.</p>'}
    <h3>Files</h3><ul class="catalog-files">${policy.files.map(x => `<li><a href="${file(x)}" download>${esc(x.replace(/^policies\//, ''))}</a> <span class="muted small">${x.endsWith('.feature') ? 'its tests (Gherkin)' : 'the policy'}</span></li>`).join('')}</ul>`;
}

/** A framed page as tall as what it shows (same site): no scroll inside the catalog's. */
function fit(frame) {
  const size = () => { try { const d = frame.contentDocument; if (d?.body) frame.style.height = `${Math.max(240, d.documentElement.scrollHeight)}px`; } catch { /* not ours */ } };
  frame.addEventListener('load', () => {
    size();
    try { new ResizeObserver(size).observe(frame.contentDocument.body); } catch { /* sized once */ }
  });
}

async function loadSelectedRun(r) {
  if (fixtureMode || !r?.result?.runId || r.selectedRun || r.loading) return;
  r.loading = true;
  try {
    const res = await fetch(`data/catalog/run/${encodeURIComponent(r.result.runId)}?format=json`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      r.selectedRun = data.selectedRun;
    }
  }
  catch { /* the compatibility link remains available */ }
  finally {
    r.loading = false;
    if (sim === r) draw();
  }
}

function runControl(action) {
  if (!sim?.selectedRun) return;
  const total = sim.selectedRun.items?.length ?? 0;
  if (action === 'back') sim.cursor = Math.max(0, (sim.cursor ?? total) - 1);
  else if (action === 'step') sim.cursor = Math.min(total, (sim.cursor ?? 0) + 1);
  else if (action === 'stop') { sim.playing = false; sim.cursor = 0; clearInterval(sim.timer); }
  else if (action === 'pause') { sim.playing = false; clearInterval(sim.timer); }
  else if (action === 'play') {
    sim.playing = true;
    clearInterval(sim.timer);
    sim.timer = setInterval(() => {
      if (!sim?.selectedRun || sim.cursor >= (sim.selectedRun.items?.length ?? 0)) { sim.playing = false; clearInterval(sim?.timer); }
      else sim.cursor = (sim.cursor ?? 0) + 1;
      draw();
    }, 450);
  }
  draw();
  if (sim.closeUp) requestAnimationFrame(() => main.querySelector('.model-view-item.current')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
}

async function simulate(name, scenario) {
  sim = { model: name, scenario, running: true, details: true, closeUp: true };
  set({ model: name, tab: 'scenarios' });
  try { sim.result = await post('catalog/simulate', { name, scenario }); }
  catch (error) { sim.result = { scenario, ok: false, error: error.message, steps: [] }; }
  sim.running = false;
  draw();
  main.querySelector('.catalog-run')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function act(name, el) {
  const id = el.dataset.id ?? '';
  const f = filtersOf(route().params);
  if (name === 'model') {
    set({ model: id, tab: '', take: '', policy: '' });
    // a phone: the list is above the model; the model chosen, into view
    if (window.matchMedia?.('(max-width: 900px)').matches) requestAnimationFrame(() => main.querySelector('.catalog-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  else if (name === 'category') set({ category: f.category === id ? '' : id, model: '' });
  else if (name === 'keyword') set({ keyword: f.keyword === id ? '' : id, model: '' });
  else if (name === 'keywords-more') { allKeywords = !allKeywords; draw(); main.querySelector('[data-act="keywords-more"]')?.focus(); }
  else if (name === 'feature') set({ feature: f.feature === id ? '' : id, model: '' });
  else if (name === 'simulate') simulate(shownOf(f).find(m => m.name === f.model)?.name ?? shownOf(f)[0]?.name, id);
  else if (name === 'tab') set({ tab: id });
  else if (name === 'model-view-tab') set({ tab: id === 'runs' ? 'scenarios' : id });
  else if (name === 'run-control') runControl(id);
  else if (name === 'run-option') {
    if (sim) { if (id === 'details') sim.details = el.checked; if (id === 'close-up') sim.closeUp = el.checked; draw(); }
  }
  else if (name === 'take') set({ take: route().params.take === id ? '' : id });
  else if (name === 'policy') set({ policy: route().params.policy === id ? '' : id, take: '' });
  else if (name === 'close-run') { clearInterval(sim?.timer); sim = null; draw(); }
  else if (name === 'clear') go('catalog', {});
}
