// The model catalog: every model of the site, read only, to find one, read it, simulate it and take it. Its data is the
// models folder's index (GET /ui/data/catalog/index, catalog/catalogIndex.ts; fixtures/catalog/index.json with ?fixture).
// On the left, the list panel (catalog-list.js, a piece of its own: the index in, the model chosen out) with its filters:
// a search, the categories, a keyword, a BPMN feature, a part (tests, logs, policies, mocks). On the right, the model,
// read only: its diagram, what it does, its keywords and features; under it, as the model editor's dock has them,
// Scenarios (each played from its log: its last run, saved by its tests in test-cases/; nothing runs; a scenario without
// a current log is shown so and not played), its tests' text and its policies with their tests, Report (the editor's) and
// History (the commits that changed it); Download (an OWF package any site imports; or a file), and Try (on the try site,
// when this one names it). Kept in the address (#catalog?q=&category=&keyword=&feature=&part=&model=&tab=).
import { esc, load, fixtureMode } from '../lib.js';
import { filtersOf, modelsOf, shownOf as shownIn, chosenOf, renderFilters, renderList, listAct } from '../catalog-list.js';
import { go, route } from '../route.js';
import { normalizeModelView, renderModelView } from '../model-view.js';

export const title = 'Model catalog';
let main = null, data = null, models = [], sim = null;
/** Files read for the page (the tests' text, a policy and its tests), by path. */
const texts = new Map();
let reportFrame = null, reportFrameName = '', reportFrameReady = null;
let elementDialog = null, elementDialogKeydown = null, elementDetailRequest = 0;

const shownOf = f => shownIn(models, f);
const set = changes => go('catalog', { ...route().params, ...changes });
const file = name => `data/catalog/file/${encodeURIComponent(name)}`;

export async function render(el, params) {
  main = el;
  if (!data) {
    data = (await load('catalog/index')) ?? { models: {} };
    // the index's models, as the model's view reads them: its scenarios' names (their logs apart), its policies, its files
    models = modelsOf(data).map(m => ({ ...m, logs: m.scenarios, scenarios: Object.keys(m.scenarios), policies: m.parts.policies,
      files: Object.keys(m.files ?? {}).filter(x => !x.startsWith('test-cases/') && !x.endsWith('.mocks.js')) }));
  }
  draw(params);
}

function draw(params = route().params) {
  closeElementDetails();
  const f = filtersOf(params);
  const shown = shownOf(f);
  const chosen = chosenOf(shown, f);
  if (sim && sim.model !== chosen?.name) sim = null;
  const withLogs = models.filter(m => m.parts.logs > 0).length;
  main.innerHTML = `<div class="head"><h1>Model catalog</h1><span class="q">${models.length} models, ${withLogs} with runs to simulate: find one, read it, simulate it, take it.</span></div>
    <div class="body catalog">
      ${renderFilters(models, shown, f)}
      <div class="catalog-split">
        ${renderList(shown, chosen, f)}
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
    readTexts();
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
          ${data.tryUrl ? `<a class="btn" href="${esc(data.tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener">Try it</a>` : ''}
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

/** Catalog's host view: the shared shell owns the diagram/tabs/run layout; Catalog owns scenario actions. */
function catalogView(m, f, running, tab) {
  const selectedId = running?.result?.runId;
  const runs = m.scenarios.map(s => {
    const selected = running?.scenario === s && selectedId;
    const log = m.logs[s] ?? { log: 'none' };
    return { id: selected ? selectedId : `scenario:${s}`, label: s, kind: selected ? 'log' : 'scenario', log,
      status: log.log !== 'current' ? 'not-run' : log.ok ? 'passed' : 'failed', ...(log.log === 'current' ? { passed: !!log.ok } : {}) };
  });
  const view = normalizeModelView({ model: { name: m.name, xml: '', frontMatter: { title: m.title, description: m.description, tags: m.keywords } }, runs,
    selectedRun: running?.selectedRun ? { id: selectedId, ...running.selectedRun } : undefined });
  const chip = run => run.log.log === 'none' ? '<span class="chip" title="Its tests have not saved a run: run them to make its log">no log</span>'
    : run.log.log === 'out of date' ? '<span class="chip warn" title="The model changed since its tests ran: run them again">out of date</span>'
    : `<span class="chip ${run.passed ? 'ok' : 'bad'}">${run.passed ? 'passed' : 'failed'}</span>`;
  const runList = runs.length ? `<ol class="model-view-scenarios">${runs.map(run => {
    const selected = running?.scenario === run.label, playable = run.log.log === 'current' && !fixtureMode;
    return `<li><button class="model-view-run ${selected ? 'on' : ''}" data-act="simulate" data-id="${esc(run.label)}" ${playable ? '' : 'disabled'}
      title="${playable ? `Play its last run, from its log (${esc(run.log.ranAt ?? '')}): nothing runs` : 'No current log of it: it can be read, not simulated'}"><span>${esc(run.label)}</span>${chip(run)}</button></li>`;
  }).join('')}</ol>` : '<p class="pad muted">No scenarios.</p>';
  const selected = running ? runView(running) : `<div class="pad model-view-empty"><p>Choose a scenario to play its last run, from its log. Nothing runs here.</p>
    ${readOnly(m)}</div>`;
  const diagramText = fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>' : '<p class="muted">Drawing...</p>';
  return renderModelView({ view, tab: tab === 'scenarios' ? 'runs' : tab, runLabel: 'Scenarios', showSummary: false,
    diagram: `<div class="catalog-figure" id="catalog-figure">${diagramText}</div>`, runList, selected,
    report: report(m), history: '<div id="catalog-history"><p class="muted">Reading its history...</p></div>' });
}

const fileNote = x => x.endsWith('.bpmn') ? 'the model' : x.endsWith('.rules') ? 'a policy it attaches' : x.endsWith('.rules.feature') ? "the policy's tests" : x.endsWith('.feature') ? 'its tests (Gherkin)' : 'its diagram';
/** The model's tests and its policies with their tests, as text (read when shown), then its files to download. */
function readOnly(m) {
  const source = (x, label) => `<details class="catalog-source" open><summary>${esc(label)} <span class="muted small">${esc(x.replace(/^policies\//, ''))}</span></summary>
    <pre data-src="${esc(x)}">${fixtureMode ? 'Sample data: read here from the server.' : 'Reading…'}</pre></details>`;
  const tests = m.files.find(x => x === `${m.name}.feature`);
  const policies = m.policies.map(p => `<section class="catalog-policy"><h3>Policy ${esc(p)}</h3>
      ${m.files.includes(`policies/${p}.rules`) ? source(`policies/${p}.rules`, 'Its rules') : ''}
      ${m.files.includes(`policies/${p}.rules.feature`) ? source(`policies/${p}.rules.feature`, 'Its tests') : '<p class="muted small">No tests of this policy.</p>'}</section>`).join('');
  return `${tests ? `<h3>Tests</h3>${source(tests, 'Its scenarios')}` : '<p class="muted">No tests.</p>'}
    ${policies}
    <h3>Files</h3><ul class="catalog-files">${m.files.map(x => `<li><a href="${file(x)}" download>${esc(x.replace(/^policies\//, ''))}</a> <span class="muted small">${fileNote(x)}</span></li>`).join('')}</ul>`;
}

/** The texts shown (the tests, a policy and its tests): each file read once. */
async function readTexts() {
  if (fixtureMode) return;
  for (const pre of main.querySelectorAll('pre[data-src]')) {
    const x = pre.dataset.src;
    if (!texts.has(x)) texts.set(x, fetch(file(x), { credentials: 'same-origin' }).then(r => r.ok ? r.text() : 'Not readable.').catch(() => 'Not readable.'));
    const text = await texts.get(x);
    if (pre.isConnected) pre.textContent = text;
  }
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
  if (r.running) return `<div class="panel catalog-run"><div class="pad muted">Reading the log of ${esc(r.scenario)}...</div></div>`;
  if (!r.selectedRun) return `<div class="panel catalog-run"><div class="pad"><div class="row"><b>${esc(r.scenario)}</b> ${close}</div><p class="note">${esc(r.result?.error ?? 'No log of it.')}</p></div></div>`;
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
  const page = `data/catalog/log/${encodeURIComponent(r.model)}/${encodeURIComponent(r.scenario)}?simulate`;
  return `<div class="catalog-run model-view-run-detail"><div class="row"><span class="muted small">its last run, from its log${r.result?.ranAt ? ` (${esc(instanceDate(r.result.ranAt))})` : ''}: nothing runs</span>
    <a class="small" href="${page}" target="_blank" rel="noopener">Open as a case's page</a></div>${controls}
    <p class="model-view-status" role="status">${cursor ? `${cursor} of ${items.length}: ${esc(current?.name || current?.elementId || 'Step')}` : 'Paused before the first step.'}</p>
    <ol class="model-view-items" aria-label="Items">${shown || '<li class="muted">No items.</li>'}</ol>
    ${instanceSummary(r)}
    ${r.details ? `<details open><summary>Rationale and timeline</summary><pre class="model-view-data">${esc(JSON.stringify({ rationale: r.selectedRun.rationale, timeline: r.selectedRun.timeline }, null, 2))}</pre></details>` : ''}
    ${r.selectedRun.logs?.length ? `<details><summary>Logs (${r.selectedRun.logs.length})</summary><pre class="model-view-data">${esc(JSON.stringify(r.selectedRun.logs, null, 2))}</pre></details>` : ''}</div>`;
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
    if (svg) {
      svg.removeAttribute('width'); svg.removeAttribute('height'); svg.classList.add('catalog-diagram');
      svg.addEventListener('click', event => {
        const shape = event.target.closest?.('.djs-element[data-element-id]');
        const rawId = shape?.getAttribute('data-element-id');
        const id = rawId?.replace(/_label$/, '');
        if (id) showElementDetails(m.name, id);
      });
    }
  } catch { box.innerHTML = '<p class="muted">No diagram.</p>'; }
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

/** Simulate reads the log: the scenario's last run, saved by its tests (test-cases/); nothing runs. */
async function simulate(name, scenario) {
  sim = { model: name, scenario, running: true };
  set({ model: name, tab: 'scenarios' });
  try {
    const run = await load(`catalog/log/${encodeURIComponent(name)}/${encodeURIComponent(scenario)}?format=json`);
    sim.result = { scenario: run.label, ok: run.passed, runId: run.id, ranAt: run.ranAt, current: run.current };
    sim.selectedRun = run.selectedRun;
  }
  catch (error) { sim.result = { scenario, ok: false, error: error.message }; }
  sim.running = false;
  draw();
  main.querySelector('.catalog-run')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function act(name, el) {
  const id = el.dataset.id ?? '';
  const f = filtersOf(route().params);
  const changes = listAct(name, id, f);
  if (name === 'model') {
    set(changes);
    // a phone: the list is above the model; the model chosen, into view
    if (window.matchMedia?.('(max-width: 900px)').matches) requestAnimationFrame(() => main.querySelector('.catalog-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  else if (changes) set(changes);
  else if (name === 'simulate') simulate(shownOf(f).find(m => m.name === f.model)?.name ?? shownOf(f)[0]?.name, id);
  else if (name === 'tab') set({ tab: id });
  else if (name === 'model-view-tab') set({ tab: id === 'runs' ? 'scenarios' : id });
  else if (name === 'run-control') runControl(id);
  else if (name === 'run-option') {
    if (sim) { if (id === 'details') sim.details = el.checked; if (id === 'close-up') sim.closeUp = el.checked; draw(); }
  }
  else if (name === 'take') set({ take: route().params.take === id ? '' : id });
  else if (name === 'policy') go('catalog', { q: id });
  else if (name === 'close-run') { clearInterval(sim?.timer); sim = null; draw(); }
  else if (name === 'clear') go('catalog', {});
}
