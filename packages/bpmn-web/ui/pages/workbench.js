// The Design Workbench: the application's artifacts as a tree, and views of them: Testing (built), Lifecycle,
// Documentation, Reviews (next). The tree's node is the scope of the view: its tests shown, and run. Its data:
// GET /ui/data/workbench (fixtures/workbench.json with ?fixture), its runs: POST /ui/data/workbench/run.
import { esc, chip, load, post, ago, toast, drawer, tree, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Design Workbench';
const VIEWS = [['lifecycle', 'Lifecycle'], ['testing', 'Testing'], ['docs', 'Documentation'], ['reviews', 'Reviews']];
const RESULT = { passed: ['ok', 'Passed'], failed: ['bad', 'Failed'], 'not-run': ['', 'Not run'] };
let data = null, main = null, running = null;

/** The node's tests: the root's all, a group's its artifacts', an artifact's its own. */
function testsOf(node) {
  if (!node || node === 'root') return data.tests;
  const group = data.tree.find(g => g.id === node);
  if (group) return data.tests.filter(t => group.kids.some(k => k.id === t.node));
  return data.tests.filter(t => t.node === node);
}
function nameOf(node) {
  if (!node || node === 'root') return data.app;
  for (const g of data.tree) { if (g.id === node) return g.name; const k = g.kids.find(k => k.id === node); if (k) return k.name; }
  return node;
}
function artifactOf(node) { for (const g of data.tree) { const k = g.kids.find(k => k.id === node); if (k) return k; } return null; }
const counts = ts => ({ passed: ts.filter(t => t.result === 'passed').length, failed: ts.filter(t => t.result === 'failed').length, notRun: ts.filter(t => t.result === 'not-run').length });

export async function render(el, params) {
  main = el;
  data = await load('workbench');
  if (!data) return;
  draw(params);
}

function draw(params = route().params) {
  const view = VIEWS.some(v => v[0] === params.view) ? params.view : 'lifecycle';
  const node = params.node || 'root';
  const filter = params.result || 'all';
  const testCount = n => {
    const ts = testsOf(n.id); if (!ts.length) return '';
    const c = counts(ts);
    return c.failed ? chip('bad', `${c.failed} ✗`, `${c.failed} failed`) : `${c.passed}/${ts.length}`;
  };
  const attnCount = n => {
      const ids = n.id === 'root' ? Object.keys(data.lifecycle ?? {}) : data.tree.find(g => g.id === n.id) ? data.tree.find(g => g.id === n.id).kids.map(k => k.id) : [n.id];
      const k = ids.reduce((sum, id) => sum + STEPS.filter(([d]) => data.lifecycle?.[id]?.[d]?.s === 'attn').length, 0);
      return k ? chip('bad', `${k} !`, `${k} need attention`) : '';
    };
  const artifact = artifactOf(node);
  main.innerHTML = `<div class="head"><h1>${view === 'testing' ? 'Testing' : 'Design Workbench'}</h1>
      <span class="q">${view === 'testing' ? 'Is the application verified, and what fails?' : 'Where does the application stand?'}</span>
      <span class="pattern">${['Workbench', data.environment, data.version].filter(Boolean).map(esc).join(' · ')}</span></div>
    <div class="body"><div class="two"><div class="panel"><h3>Artifacts</h3>${tree(data.tree, { selected: node, count: view === 'testing' ? testCount : view === 'lifecycle' ? attnCount : () => '', root: data.app })}</div>
      <div class="panel"><div class="tabs" style="padding:0 8px">${VIEWS.map(([k, l]) => `<button class="${view === k ? 'on' : ''}" data-act="view" data-id="${k}">${l}</button>`).join('')}
        ${artifact?.href ? `<a class="btn" style="margin:4px 4px 4px auto" href="${esc(artifact.href)}">Open ${esc(artifact.name)} ↗</a>` : ''}</div>
        <div class="pad">${view === 'testing' ? testing(node, filter) : view === 'lifecycle' ? lifecycle(node, params.layout) : next(view)}</div></div></div></div>`;
}

function testing(node, filter) {
  const all = testsOf(node), c = counts(all);
  const shown = filter === 'all' ? all : all.filter(t => t.result === filter);
  const last = data.runs?.[0];
  const many = new Set(all.map(t => t.node)).size > 1;
  const filters = [['all', `All ${all.length}`], ['failed', `Failed ${c.failed}`], ['passed', `Passed ${c.passed}`], ['not-run', `Not run ${c.notRun}`]];
  return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><div><b>${esc(nameOf(node))}</b>
        <span class="muted small">${last ? ` · last run ${esc(ago(last.at))}: ${last.passed} passed, ${last.failed} failed (${esc(last.scope)})` : ' · not run here yet'}</span></div>
      <div class="row">${data.runs?.length ? '<button class="btn" data-act="history">Runs</button>' : ''}
        <button class="btn primary" data-act="run" ${running || !all.length ? 'disabled' : ''}>${running ? '<span class="spinner"></span> Running…' : `Run ${node === 'root' ? 'all' : 'these'} (${all.length})`}</button></div></div>
    <div class="tiles" style="grid-template-columns:repeat(3,1fr)"><div class="tile"><div class="v" style="color:var(--green)">${c.passed}</div><div class="l">Passed</div></div>
      <div class="tile"><div class="v" style="color:${c.failed ? 'var(--red)' : 'inherit'}">${c.failed}</div><div class="l">Failed</div></div>
      <div class="tile"><div class="v">${c.notRun}</div><div class="l">Not run</div></div></div>
    <div class="row" style="margin-bottom:6px">${filters.map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="result" data-id="${k}">${l}</button>`).join('')}</div>
    ${!all.length ? `<p class="muted">No tests here yet.${artifactOf(node)?.kind === 'model' ? ' A model\'s scenarios are written in its Test tab.' : ''}</p>` : `
    <table><tr><th>Test</th>${many ? '<th>Of</th>' : ''}<th>Result</th><th>When</th><th></th></tr>
      ${shown.map(t => `<tr><td>${esc(t.name)}</td>${many ? `<td class="small"><a href="#" data-act="node" data-id="${esc(t.node)}">${esc(t.artifact.name)}</a></td>` : ''}
        <td>${chip(...RESULT[t.result])}</td><td class="muted small">${esc(ago(t.at))}</td>
        <td class="small" style="white-space:nowrap"><a href="#" data-act="runOne" data-id="${esc(t.id)}">Run</a>
          ${t.result === 'failed' ? ` · <a href="#" data-act="why" data-id="${esc(t.id)}">Why</a>` : ''}
          ${t.instanceId ? ` · <a href="#frame?${new URLSearchParams({ to: '/instanceDetails?id=' + t.instanceId, title: 'Its case' })}">Its case</a>` : ''}</td></tr>`).join('')}</table>`}
    <p class="muted small" style="margin-top:12px">The tree sets what is shown and run. A model's scenarios keep their last run (its case); decisions' and policies' results are this session's.</p>`;
}

const STEPS = [['design', 'Design'], ['develop', 'Develop'], ['test', 'Test'], ['document', 'Document'], ['review', 'Review']];
const STATE = { not: ['', 'Not started'], prog: ['run', 'In progress'], attn: ['bad', 'Needs attention'], done: ['ok', 'Done'], na: ['', '—'] };
/** The artifacts under a node: the root's all, a group's its own, an artifact itself. */
function artifactsOf(node) {
  if (!node || node === 'root') return data.tree.flatMap(g => g.kids);
  const group = data.tree.find(g => g.id === node);
  return group ? group.kids : [artifactOf(node)].filter(Boolean);
}
function lifecycle(node, layout = 'matrix') {
  const all = artifactsOf(node).filter(a => data.lifecycle?.[a.id]);
  // the contract's roles: one row for them all (each is only named in the contract), unless one is chosen
  const roles = all.filter(a => a.kind === 'role');
  const items = roles.length > 1 ? all.filter(a => a.kind !== 'role') : all;
  const cell = (a, d) => { const st = data.lifecycle[a.id][d]; return st.s === 'na' ? '<span class="muted">—</span>'
    : `<button class="chip ${STATE[st.s][0]}" data-act="step" data-id="${esc(a.id)}" data-step="${d}" title="${esc(st.ev)}">${STATE[st.s][1]}</button>`; };
  const steps = items.flatMap(a => STEPS.map(([d, l]) => ({ a, d, l, st: data.lifecycle[a.id][d] }))).filter(x => x.st.s !== 'na');
  const done = steps.filter(x => x.st.s === 'done').length;
  const head = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><div><b>${esc(nameOf(node))}</b>
      <span class="muted small"> · ${done} of ${steps.length} steps done${steps.some(x => x.st.s === 'attn') ? ` · ${steps.filter(x => x.st.s === 'attn').length} need attention` : ''}</span></div>
    <div class="row"><button class="chip ${layout !== 'board' ? 'on' : ''}" data-act="layout" data-id="matrix">Matrix</button><button class="chip ${layout === 'board' ? 'on' : ''}" data-act="layout" data-id="board">Board</button></div></div>`;
  if (!items.length) return head + '<p class="muted">Nothing here yet.</p>';
  if (layout === 'board') {
    const lanes = [['not', 'Not started'], ['prog', 'In progress'], ['attn', 'Needs attention'], ['done', 'Done']];
    return head + `<div class="board">${lanes.map(([k, l]) => `<div class="lane"><h5>${l} (${steps.filter(x => x.st.s === k).length})</h5>${steps.filter(x => x.st.s === k).map(x =>
      `<div class="card" data-act="step" data-id="${esc(x.a.id)}" data-step="${x.d}"><b>${esc(x.a.name)}</b><span class="what">${x.l} · ${esc(x.st.ev)}</span></div>`).join('')}</div>`).join('')}</div>`;
  }
  return head + `<table><tr><th>Artifact</th>${STEPS.map(([, l]) => `<th>${l}</th>`).join('')}</tr>${items.map(a => `<tr><td><a href="#" data-act="node" data-id="${esc(a.id)}">${esc(a.name)}</a> <span class="muted small">${esc(a.kind)}</span></td>${STEPS.map(([d]) => `<td>${cell(a, d)}</td>`).join('')}</tr>`).join('')}${roles.length > 1 ? `<tr><td colspan="6" class="muted small">Roles (${roles.length}), in the application contract: ${roles.map(a => esc(a.name)).join(', ')}</td></tr>` : ''}</table>
    <p class="muted small" style="margin-top:12px">Worked out from what exists: the model's check (Design; its services and connectors, Develop), its tests, its description. Reviews come with the Reviews view.</p>`;
}

function next(view) {
  const what = { lifecycle: 'Each artifact along design, develop, test, document, review, on a board.', docs: 'Each artifact\'s documentation, and what is missing.', reviews: 'What waits for a review: approve, or ask for changes.' }[view];
  return `<p class="note">Next in 3.9: ${esc(what)} The same tree, its scope.</p>`;
}

export async function act(name, el) {
  const params = route().params;
  if (name === 'node') return go('workbench', { ...params, node: el.dataset.id === 'root' ? '' : el.dataset.id });
  if (name === 'view') return go('workbench', { ...params, view: el.dataset.id });
  if (name === 'result') return go('workbench', { ...params, result: el.dataset.id === 'all' ? '' : el.dataset.id });
  if (name === 'layout') return go('workbench', { ...params, layout: el.dataset.id === 'matrix' ? '' : el.dataset.id });
  if (name === 'step') {
    const a = artifactOf(el.dataset.id), d = el.dataset.step, st = data.lifecycle[a.id][d];
    const to = d === 'test' ? `<a class="btn primary" href="#workbench?view=testing&node=${encodeURIComponent(a.id)}">Its tests</a>`
      : a.href ? `<a class="btn primary" href="${esc(a.href)}">Work on it in ${a.kind === 'model' ? 'the BPMN Modeler' : a.kind === 'policy' ? 'the Policy Editor' : a.kind === 'decision' ? 'the Decision Editor' : 'its page'} ↗</a>` : '';
    return drawer(`${a.name} · ${STEPS.find(x => x[0] === d)[1]}`, `<p>${chip(...STATE[st.s])}</p><h3 class="s">Evidence</h3><p>${esc(st.ev) || '<span class="muted">None</span>'}</p><p>${to}</p>`);
  }
  if (name === 'why') {
    const t = data.tests.find(x => x.id === el.dataset.id);
    return drawer(`Why: ${t.name}`, `<p>${esc(t.why || 'No reason was recorded.')}</p><p class="muted small">${esc(t.artifact.name)} · ${esc(ago(t.at))}</p>
      ${t.instanceId ? `<p><a class="btn" href="#frame?${new URLSearchParams({ to: '/instanceDetails?id=' + t.instanceId, title: 'Its case' })}">Its case: the run, its rationale</a></p>` : ''}
      <p><a class="btn" href="${esc(t.artifact.href)}">Open ${esc(t.artifact.name)} ↗</a></p>`);
  }
  if (name === 'history')
    return drawer('Runs', `<table><tr><th>When</th><th>Of</th><th>Passed</th><th>Failed</th><th>By</th></tr>${data.runs.map(r =>
      `<tr><td>${esc(new Date(r.at).toLocaleString())}</td><td>${esc(r.scope)}</td><td>${r.passed}</td><td>${r.failed}</td><td>${esc(r.by ?? '')}</td></tr>`).join('')}</table>
      <p class="muted small">Each with its version (${esc(data.version)}) and environment${data.environment ? ` (${esc(data.environment)})` : ''}.</p>`);
  if (name === 'run' || name === 'runOne') {
    if (running) return;
    const body = name === 'runOne' ? { test: el.dataset.id } : { node: params.node || 'root' };
    running = body; draw(params);
    try {
      if (fixtureMode) {
        await new Promise(r => setTimeout(r, 600));
        for (const t of name === 'runOne' ? data.tests.filter(t => t.id === body.test) : testsOf(body.node))
          if (t.result === 'not-run') { t.result = 'passed'; t.at = new Date().toISOString(); }
        const c = counts(name === 'runOne' ? data.tests.filter(t => t.id === body.test) : testsOf(body.node));
        data.runs.unshift({ at: new Date().toISOString(), scope: nameOf(body.node), passed: c.passed, failed: c.failed, by: 'designer' });
        toast(`${c.passed} passed, ${c.failed} failed`);
      } else {
        data = await post('workbench/run', body);
        toast(`${data.ran.scope}: ${data.ran.passed} passed, ${data.ran.failed} failed`);
      }
    } catch (error) { toast('Not run: ' + error.message); }
    running = null; draw(route().params);
  }
}
