// The model catalog: every model of the site, read only, to find one, read it, simulate it and take it. The filters
// across the top (a search of the name, the description, the keywords and the category; the categories as chips; a
// keyword; a BPMN feature the model uses), the models as a list by category, the one chosen beside it: its diagram, what
// it does, its keywords and features (each a filter); under it, as the model editor's dock has them, Scenarios (its tests'
// scenarios, each to Simulate: run in an engine of its own on the server, nothing kept, then shown as a case's page shows
// a run, its Simulate and a step's details the same), Report (the editor's) and History (the commits that changed it);
// Download (an OWF package any site imports; or a file), and Try (on the try site, when this one names it). Kept in the
// address (#catalog?q=&category=&keyword=&feature=&model=&tab=). Its data: GET /ui/data/catalog (fixtures/catalog.json
// with ?fixture).
import { esc, load, post, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Model catalog';
let main = null, data = null, sim = null;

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
  draw(params);
}

function draw(params = route().params) {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const chosen = shown.find(m => m.name === f.model) ?? shown[0] ?? null;
  if (sim && sim.model !== chosen?.name) sim = null;
  const models = data.models;
  const categories = [...new Set(models.map(categoryOf))].sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
  const count = c => models.filter(m => categoryOf(m) === c).length;
  // the keywords of what is shown, the most used first: the ones to narrow by
  const used = new Map();
  for (const m of shown) for (const k of m.keywords) used.set(k, (used.get(k) ?? 0) + 1);
  const top = [...used].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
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
          ${top.map(([k, n]) => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}" title="${n} model${n === 1 ? '' : 's'}">${esc(k)}${f.keyword === k ? ' ✕' : ''}</button>`).join('')}</div>` : ''}
      </div>
      <div class="catalog-split">
        <div class="panel catalog-list" aria-label="The models">
          <div class="list-head"><b>${shown.length} model${shown.length === 1 ? '' : 's'}</b>${any ? '<span class="muted small"> · filtered</span>' : ''}</div>
          ${byCategory.map(([c, ms]) => `<div class="catalog-group"><h4>${esc(c)} <span class="muted">${ms.length}</span></h4>
            ${ms.map(m => `<button class="catalog-item ${m === chosen ? 'on' : ''}" data-act="model" data-id="${esc(m.name)}">
              <b>${esc(m.title)}</b><span class="muted small">${esc(m.keywords.slice(0, 4).join(' · '))}</span></button>`).join('')}</div>`).join('')
            || `<p class="pad muted">No model ${any ? 'matches these filters' : 'here'}.</p>`}
        </div>
        <div class="panel catalog-detail">${chosen ? detail(chosen, f) : '<div class="pad muted">Choose a model.</div>'}</div>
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
  if (chosen) {
    diagram(chosen);
    if (tabOf(params) === 'history') history(chosen);
    main.querySelectorAll('iframe.catalog-frame').forEach(fit);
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
          ${fixtureMode ? '' : `<button class="btn primary ${take === 'download' ? 'on' : ''}" data-act="take" data-id="download" title="For an OWF install you have (its package), or a new one">Download</button>`}
          ${data.tryUrl ? `<a class="btn" href="${esc(data.tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener" title="Open it on the try site, to run and change it">Try it ↗</a>` : ''}
          ${fixtureMode ? '' : `<button class="btn ${take === 'install' ? 'on' : ''}" data-act="take" data-id="install" title="Install OWF on your machine and run this model">Install</button>
          <button class="btn ${take === 'contribute' ? 'on' : ''}" data-act="take" data-id="contribute" title="Add a new model to the catalog, or change this one: a pull request on its repository">Contribute</button>`}</span></div>
      ${take && !fixtureMode ? `<div class="catalog-take"><div class="row"><span class="muted small">${take === 'download' ? 'Download' : take === 'install' ? 'Install' : 'Contribute'}</span><button class="btn small" data-act="take" data-id="" title="Close">✕ Close</button></div>
        <iframe class="catalog-frame" title="${esc(take)}" src="data/catalog/take/${encodeURIComponent(m.name)}?part=${take}${take === 'contribute' ? '&yours' : ''}"></iframe></div>` : ''}
      ${m.description ? `<p class="catalog-text">${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
      ${m.policies.length ? `<div class="row chips-row catalog-policies"><span class="muted small" title="Who works on its tasks, by when, who is told, who may see and complete: its rules (policies/), with their tests">Policies</span>${m.policies.map(x => `<button class="chip policy" data-act="policy" data-id="${esc(x)}" title="The models that use ${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${m.keywords.length ? `<div class="row chips-row">${m.keywords.map(k => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      ${running ? runView(running) : `<div class="catalog-figure" id="catalog-figure">${fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>' : '<p class="muted">Drawing…</p>'}</div>`}
      <div class="catalog-tabs" role="tablist">${TABS.map(([t, label]) => `<button role="tab" aria-selected="${tab === t}" class="${tab === t ? 'on' : ''}" data-act="tab" data-id="${t}">${label}${t === 'scenarios' ? ` <span class="muted">${m.scenarios.length}</span>` : ''}</button>`).join('')}</div>
      <div class="catalog-tab" role="tabpanel">${tab === 'report' ? report(m) : tab === 'history' ? '<div id="catalog-history"><p class="muted">Reading its history…</p></div>' : scenarios(m)}</div>
      ${m.features.length ? `<div class="row chips-row catalog-features"><span class="muted small">Uses</span>${m.features.map(x => `<button class="chip ${f.feature === x ? 'on' : ''}" data-act="feature" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    </div>`;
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

/** A scenario's run (Simulate): the case page's view of it (Simulate, a step's details, its items, its logs), framed; or its state. */
function runView(r) {
  const close = '<button class="btn small" data-act="close-run" title="Back to the model\'s diagram">✕ Close</button>';
  if (r.running) return `<div class="panel catalog-run"><div class="pad muted">Simulating “${esc(r.scenario)}”…</div></div>`;
  if (!r.result?.runId) return `<div class="panel catalog-run"><div class="pad"><div class="row"><b>${esc(r.scenario)}</b> <span class="chip bad">failed</span> ${close}</div><p class="note">${esc(r.result?.error ?? 'It did not run.')}</p></div></div>`;
  return `<div class="catalog-run"><div class="row"><b>${esc(r.result.scenario)}</b> <span class="chip ${r.result.ok ? 'ok' : 'bad'}">${r.result.ok ? 'passed' : 'failed'}</span>
      <span class="muted small">nothing kept</span>${close}</div>
    <iframe class="catalog-frame run" title="The scenario's run" src="data/catalog/run/${encodeURIComponent(r.result.runId)}?simulate"></iframe></div>`;
}

/** The diagram, inline. */
async function diagram(m) {
  if (fixtureMode) return;
  const box = main.querySelector('#catalog-figure');
  if (!box) return;
  try {
    const res = await fetch(`data/catalog/diagram/${encodeURIComponent(m.name)}`, { credentials: 'same-origin' });
    box.innerHTML = res.ok ? await res.text() : '<p class="muted">No diagram.</p>';
    const svg = box.querySelector('svg');
    if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.classList.add('catalog-diagram'); }
  } catch { box.innerHTML = '<p class="muted">No diagram.</p>'; }
}

/** The History tab: the commits that changed the model or its tests (the catalog repository's), newest first. */
async function history(m) {
  const box = main.querySelector('#catalog-history');
  if (!box || fixtureMode) { if (box) box.innerHTML = '<p class="note">Sample data: the model\'s history is read here from the server.</p>'; return; }
  let h = null;
  try { const res = await fetch(`data/catalog/history/${encodeURIComponent(m.name)}`, { credentials: 'same-origin' }); h = res.ok ? await res.json() : null; } catch { h = null; }
  if (!main.contains(box)) return;
  if (!h?.commits?.length) { box.innerHTML = '<p class="muted">No history: the models here are not kept in a git repository.</p>'; return; }
  box.innerHTML = `<table class="catalog-history"><thead><tr><th>When</th><th>Who</th><th>Change</th></tr></thead><tbody>
    ${h.commits.map(c => `<tr><td class="nowrap">${esc(new Date(c.at).toLocaleString())}</td><td>${esc(c.author)}</td>
      <td>${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.subject)}</a>` : esc(c.subject)} <span class="muted small">${esc(c.sha.slice(0, 7))}</span></td></tr>`).join('')}</tbody></table>
    ${h.repository ? `<p class="muted small">From <a href="${esc(h.repository)}" target="_blank" rel="noopener">${esc(h.repository.replace('https://', ''))}</a>: a model comes by pull request.</p>` : ''}`;
}

/** A framed page as tall as what it shows (same site): no scroll inside the catalog's. */
function fit(frame) {
  const size = () => { try { const d = frame.contentDocument; if (d?.body) frame.style.height = `${Math.max(240, d.documentElement.scrollHeight)}px`; } catch { /* not ours */ } };
  frame.addEventListener('load', () => {
    size();
    try { new ResizeObserver(size).observe(frame.contentDocument.body); } catch { /* sized once */ }
  });
}

async function simulate(name, scenario) {
  sim = { model: name, scenario, running: true };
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
    set({ model: id, tab: '', take: '' });
    // a phone: the list is above the model; the model chosen, into view
    if (window.matchMedia?.('(max-width: 900px)').matches) requestAnimationFrame(() => main.querySelector('.catalog-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  else if (name === 'category') set({ category: f.category === id ? '' : id, model: '' });
  else if (name === 'keyword') set({ keyword: f.keyword === id ? '' : id, model: '' });
  else if (name === 'feature') set({ feature: f.feature === id ? '' : id, model: '' });
  else if (name === 'simulate') simulate(shownOf(f).find(m => m.name === f.model)?.name ?? shownOf(f)[0]?.name, id);
  else if (name === 'tab') set({ tab: id });
  else if (name === 'take') set({ take: route().params.take === id ? '' : id });
  else if (name === 'policy') go('catalog', { q: id });
  else if (name === 'close-run') { sim = null; draw(); }
  else if (name === 'clear') go('catalog', {});
}
