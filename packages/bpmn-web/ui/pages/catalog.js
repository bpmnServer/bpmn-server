// The model catalog: every model of the site, read only, to find one, read it, simulate it and take it. The filters
// across the top (a search of the name, the description, the keywords and the category; the categories as chips; a
// keyword; a BPMN feature the model uses), the models as a list by category, the one chosen beside it: its diagram, what
// it does, its keywords and features (each a filter), its test scenarios, each one to Simulate (run in an engine of its
// own on the server, nothing kept, its path then played on the diagram), Download (an OWF package any site imports; or
// a file), and Try (on the try site, when this one names it). Kept in the address
// (#catalog?q=&category=&keyword=&feature=&model=). Its data: GET /ui/data/catalog (fixtures/catalog.json with ?fixture).
import { esc, load, post, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Model catalog';
let main = null, data = null, sim = null, playing = null;

const filtersOf = p => ({ q: p.q ?? '', category: p.category ?? '', keyword: p.keyword ?? '', feature: p.feature ?? '', model: p.model ?? '' });
const words = m => `${m.title} ${m.name} ${m.description} ${m.category ?? ''} ${m.keywords.join(' ')} ${(m.features ?? []).join(' ')}`.toLowerCase();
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
  data.models.forEach(m => { m.features ??= []; m.keywords ??= []; m.scenarios ??= []; });
  draw(params);
}

function draw(params = route().params) {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const chosen = shown.find(m => m.name === f.model) ?? shown[0] ?? null;
  if (sim && sim.model !== chosen?.name) { sim = null; stop(); }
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
  if (chosen) diagram(chosen);
}

function detail(m, f) {
  return `<div class="pad">
      <div class="catalog-title"><h2>${esc(m.title)}</h2>${m.category ? `<button class="chip" data-act="category" data-id="${esc(m.category)}">${esc(m.category)}</button>` : ''}
        <span class="catalog-actions">
          ${fixtureMode ? '' : `<a class="btn primary" href="data/catalog/package/${encodeURIComponent(m.name)}" download title="An OWF package: the model, what it needs, its tests and diagram, for Import on any OWF site">Download</a>`}
          ${data.tryUrl ? `<a class="btn" href="${esc(data.tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener" title="Open it on the try site, to run and change it">Try ↗</a>` : ''}</span></div>
      ${m.description ? `<p class="catalog-text">${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
      ${m.keywords.length ? `<div class="row chips-row">${m.keywords.map(k => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      ${m.features.length ? `<div class="row chips-row catalog-features"><span class="muted small">Uses</span>${m.features.map(x => `<button class="chip ${f.feature === x ? 'on' : ''}" data-act="feature" data-id="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <div class="catalog-figure" id="catalog-figure">${fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>' : '<p class="muted">Drawing…</p>'}</div>
      ${sim ? simPanel() : ''}
      <div class="cols catalog-cols">
        <section><h3>Test scenarios <span class="muted">${m.scenarios.length}</span></h3>
          ${m.scenarios.length ? `<ol class="catalog-scenarios">${m.scenarios.map(s => `<li><span>${esc(s)}</span>
            ${fixtureMode ? '' : `<button class="btn small ${sim?.scenario === s ? 'on' : ''}" data-act="simulate" data-id="${esc(s)}" title="Run it in an engine of its own, nothing kept, and play its path on the diagram">▶ Simulate</button>`}</li>`).join('')}</ol>`
            : '<p class="muted">No tests.</p>'}</section>
        <section><h3>Files</h3>
          <ul class="catalog-files">${m.files.map(x => `<li><a href="${file(x)}" download>${esc(x)}</a> <span class="muted small">${x.endsWith('.bpmn') ? 'the model' : x.endsWith('.feature') ? 'its tests (Gherkin)' : 'its diagram'}</span></li>`).join('')}</ul></section>
      </div></div>`;
}

/** The simulation's result: each step in order, the one being played marked; passed or why not. */
function simPanel() {
  if (sim.running) return `<div class="panel catalog-sim"><div class="pad muted">Simulating “${esc(sim.scenario)}”…</div></div>`;
  const r = sim.result;
  if (!r) return '';
  if (r.error && !r.steps?.length) return `<div class="panel catalog-sim"><div class="pad"><p class="note">${esc(r.error)}</p></div></div>`;
  const steps = r.steps.filter(s => !/Flow$/.test(s.type ?? '') && !/SequenceFlow/.test(s.type ?? ''));
  return `<div class="panel catalog-sim"><div class="pad">
      <div class="row"><b>${esc(r.scenario)}</b> <span class="chip ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'passed' : 'failed'}</span>
        <span class="muted small">${steps.length} steps · nothing kept</span>
        <button class="btn small" data-act="replay">↻ Play again</button></div>
      ${r.error ? `<p class="note">${esc(r.error)}</p>` : ''}
      <ol class="catalog-steps">${steps.map((s, i) => `<li data-step="${i}" data-element="${esc(s.elementId)}">${esc(s.name || s.elementId)} <span class="muted small">${esc((s.type ?? '').replace('bpmn:', ''))} · ${esc(s.status)}</span></li>`).join('')}</ol>
    </div></div>`;
}

/** The diagram, inline (its elements can be marked as the simulation plays). */
async function diagram(m) {
  if (fixtureMode) return;
  const box = main.querySelector('#catalog-figure');
  if (!box) return;
  if (box.dataset.model === m.name) return;
  try {
    const res = await fetch(`data/catalog/diagram/${encodeURIComponent(m.name)}`, { credentials: 'same-origin' });
    box.innerHTML = res.ok ? await res.text() : '<p class="muted">No diagram.</p>';
    box.dataset.model = m.name;
    const svg = box.querySelector('svg');
    if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.classList.add('catalog-diagram'); }
    if (sim?.result && !sim.running) play();
  } catch { box.innerHTML = '<p class="muted">No diagram.</p>'; }
}

function stop() { if (playing) clearInterval(playing); playing = null; }
/** Plays the simulated path: each step marked in turn, on the diagram and in the list; the flows taken as it goes. */
function play() {
  stop();
  const box = main.querySelector('#catalog-figure');
  const r = sim?.result;
  if (!box || !r?.steps?.length) return;
  box.querySelectorAll('.sim-done, .sim-now').forEach(e => e.classList.remove('sim-done', 'sim-now'));
  const all = r.steps;
  const listed = [...main.querySelectorAll('.catalog-steps li')];
  let i = 0, shown = 0;
  playing = setInterval(() => {
    if (i >= all.length) { stop(); box.querySelectorAll('.sim-now').forEach(e => e.classList.replace('sim-now', 'sim-done')); return; }
    const s = all[i++];
    box.querySelectorAll('.sim-now').forEach(e => e.classList.replace('sim-now', 'sim-done'));
    box.querySelectorAll(`[data-element-id="${CSS.escape(s.elementId)}"]`).forEach(e => e.classList.add(/Flow/.test(s.type ?? '') ? 'sim-done' : 'sim-now'));
    if (!/Flow/.test(s.type ?? '')) {
      listed.forEach(li => li.classList.remove('now'));
      const li = listed[shown++];
      if (li) { li.classList.add('now', 'done'); }
    }
  }, 450);
}

async function simulate(name, scenario) {
  sim = { model: name, scenario, running: true };
  draw();
  try { sim.result = await post('catalog/simulate', { name, scenario }); }
  catch (error) { sim.result = { scenario, ok: false, error: error.message, steps: [] }; }
  sim.running = false;
  const box = main.querySelector('#catalog-figure');
  const keep = box?.innerHTML, model = box?.dataset.model;
  draw();
  const again = main.querySelector('#catalog-figure');
  if (again && keep && model === name) { again.innerHTML = keep; again.dataset.model = model; }
  play();
}

export function act(name, el) {
  const id = el.dataset.id ?? '';
  const f = filtersOf(route().params);
  if (name === 'model') set({ model: id });
  else if (name === 'category') set({ category: f.category === id ? '' : id, model: '' });
  else if (name === 'keyword') set({ keyword: f.keyword === id ? '' : id, model: '' });
  else if (name === 'feature') set({ feature: f.feature === id ? '' : id, model: '' });
  else if (name === 'simulate') simulate(shownOf(f).find(m => m.name === f.model)?.name ?? shownOf(f)[0]?.name, id);
  else if (name === 'replay') play();
  else if (name === 'clear') go('catalog', {});
}
