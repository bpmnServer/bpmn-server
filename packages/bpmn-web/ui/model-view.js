// The shared Model View shell. Hosts supply normalized model/run data and keep their own permissions and actions.
// This is deliberately framework-free so Catalog, Instance Details and the model editor can adopt it incrementally.
import { esc } from './lib.js';

export const MODEL_VIEW_TABS = [['runs', 'Runs'], ['report', 'Report'], ['history', 'History']];

/** Normalize the host boundary without changing the existing instance/item shapes inside a selected run. */
export function normalizeModelView(input = {}) {
  const model = input.model ?? {};
  return {
    model: {
      name: String(model.name ?? ''),
      xml: String(model.xml ?? ''),
      ...(model.frontMatter ? { frontMatter: model.frontMatter } : {}),
    },
    runs: (input.runs ?? []).map(run => ({
      id: String(run.id ?? ''),
      label: String(run.label ?? run.id ?? ''),
      kind: ['scenario', 'simulation', 'case'].includes(run.kind) ? run.kind : 'simulation',
      status: String(run.status ?? 'unknown'),
      ...(run.passed == null ? {} : { passed: !!run.passed }),
    })),
    ...(input.selectedRun ? {
      selectedRun: {
        id: String(input.selectedRun.id ?? ''),
        instance: input.selectedRun.instance ?? null,
        items: Array.isArray(input.selectedRun.items) ? input.selectedRun.items : [],
        logs: Array.isArray(input.selectedRun.logs) ? input.selectedRun.logs : [],
        rationale: input.selectedRun.rationale ?? [],
        timeline: input.selectedRun.timeline ?? null,
        data: input.selectedRun.data ?? {},
      },
    } : {}),
  };
}

const statusClass = run => run.passed === true || run.status === 'end' || run.status === 'passed' ? 'ok'
  : run.passed === false || ['error', 'failed', 'terminated'].includes(run.status) ? 'bad'
    : ['running', 'wait', 'waiting'].includes(run.status) ? 'warn' : '';

const statusLabel = run => run.passed === true ? 'passed' : run.passed === false ? 'failed' : run.status;

/** Render the common page regions. Hosts provide the diagram and active tab contents as HTML slots. */
export function renderModelView({ view, tab = 'runs', runLabel = 'Runs', diagram = '', runList = '', selected = '', report = '', history = '', showSummary = true }) {
  const active = MODEL_VIEW_TABS.some(([id]) => id === tab) ? tab : 'runs';
  const title = view.model.frontMatter?.title || view.model.name;
  const description = view.model.frontMatter?.description;
  const selectedRun = view.selectedRun;
  const selectedMeta = selectedRun && view.runs.find(run => run.id === selectedRun.id);
  return `<section class="model-view" data-model-view data-model-name="${esc(view.model.name)}">
    ${showSummary ? `<div class="model-view-summary">
      <div><h2>${esc(title)}</h2>${description ? `<p class="model-view-description">${esc(description)}</p>` : ''}</div>
      ${view.model.frontMatter?.tags?.length ? `<div class="model-view-tags">${view.model.frontMatter.tags.map(tag => `<span class="chip">${esc(tag)}</span>`).join('')}</div>` : ''}
    </div>` : ''}
    <div class="model-view-diagram" data-model-view-diagram>${diagram}</div>
    <nav class="model-view-tabs" role="tablist" aria-label="Model details">
      ${MODEL_VIEW_TABS.map(([id, label]) => `<button role="tab" aria-selected="${active === id}" class="${active === id ? 'on' : ''}" data-act="model-view-tab" data-id="${id}">${id === 'runs' ? esc(runLabel) : label}${id === 'runs' ? ` <span class="muted">${view.runs.length}</span>` : ''}</button>`).join('')}
    </nav>
    ${active === 'runs' ? `<div class="model-view-runs">
      <aside class="model-view-run-list" aria-label="${esc(runLabel)}">${runList || '<p class="pad muted">No runs.</p>'}</aside>
      <section class="model-view-selected" aria-live="polite">
        ${selectedMeta ? `<div class="model-view-selected-head"><b>${esc(selectedMeta.label)}</b> <span class="chip ${statusClass(selectedMeta)}">${esc(statusLabel(selectedMeta))}</span></div>` : ''}
        ${selected || '<p class="pad muted">Choose a run to see its details.</p>'}
      </section>
    </div>` : active === 'report' ? `<section class="model-view-tab">${report}</section>` : `<section class="model-view-tab">${history}</section>`}
  </section>`;
}

export { statusClass };
