// The catalog's list panel (docs/design/catalog.md): a piece of its own. Its input is the catalog's index
// (catalog.index.json, GET /ui/data/catalog/index); its output is the name of the model chosen. It knows nothing of what
// shows that model. The filters: a search of the name, description, keywords, category, features and policies; the
// category; a keyword; a BPMN feature; a part (has tests, can be simulated, has policies, has mocks). The page keeps them
// in its address and hands them in; an action on the panel answers the filters' changes.
import { esc } from './lib.js';

/** The filters, from the page's address: each a string, '' for none. */
export const filtersOf = p => ({ q: p.q ?? '', category: p.category ?? '', keyword: p.keyword ?? '', feature: p.feature ?? '', part: p.part ?? '', model: p.model ?? '' });

/** The parts a model can be filtered by: [id, label, whether a model has it]. */
export const PARTS = [
  ['tests', 'Has tests', m => m.parts.tests > 0],
  ['simulate', 'Can be simulated', m => m.parts.logs > 0],
  ['policies', 'Has policies', m => m.parts.policies.length > 0],
  ['mocks', 'Has mocks', m => m.parts.mocks],
];

/** The index's models as a list, each with its name; by title. */
export function modelsOf(index) {
  return Object.entries(index?.models ?? {}).map(([name, m]) => ({
    name, ...m, keywords: m.keywords ?? [], features: m.features ?? [], scenarios: m.scenarios ?? {},
    parts: { tests: 0, logs: 0, policies: [], mocks: false, diagram: false, ...(m.parts ?? {}) },
  })).sort((a, b) => a.title.localeCompare(b.title));
}

export const categoryOf = m => m.category ?? 'Other';
const words = m => `${m.title} ${m.name} ${m.description} ${m.category ?? ''} ${m.keywords.join(' ')} ${m.features.join(' ')} ${m.parts.policies.join(' ')}`.toLowerCase();

/** The models the filters keep: every word of the search somewhere in the model; the category; keyword; feature; part. */
export function shownOf(models, f) {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const part = PARTS.find(([id]) => id === f.part)?.[2];
  return models.filter(m => (!f.category || categoryOf(m) === f.category) && (!f.keyword || m.keywords.includes(f.keyword))
    && (!f.feature || m.features.includes(f.feature)) && (!part || part(m)) && terms.every(t => words(m).includes(t)));
}

/** The model the list has chosen: the one named, if the filters keep it, else the first kept. */
export const chosenOf = (shown, f) => shown.find(m => m.name === f.model) ?? shown[0] ?? null;

/** The filters' panel: search, feature, part; the categories as chips; the keywords of what is shown. */
export function renderFilters(models, shown, f) {
  const categories = [...new Set(models.map(categoryOf))].sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
  const count = c => models.filter(m => categoryOf(m) === c).length;
  // the keywords of what is shown, the most used first: the ones to narrow by
  const used = new Map();
  for (const m of shown) for (const k of m.keywords) used.set(k, (used.get(k) ?? 0) + 1);
  const top = [...used].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
  const features = [...new Set(models.flatMap(m => m.features))].sort().map(x => [x, models.filter(m => m.features.includes(x)).length]);
  const any = f.q || f.category || f.keyword || f.feature || f.part;
  return `<div class="panel catalog-filters">
      <div class="row">
        <label class="grow">Search<input type="search" data-filter="q" placeholder="Name, purpose or keyword: invoice approval, onboarding…" value="${esc(f.q)}" aria-label="Search the models"></label>
        <label class="feature">BPMN feature<select data-filter="feature" aria-label="A BPMN feature the model uses"><option value="">Any feature</option>
          ${features.map(([x, n]) => `<option value="${esc(x)}" ${f.feature === x ? 'selected' : ''}>${esc(x)} (${n})</option>`).join('')}</select></label>
        <label class="part">Parts<select data-filter="part" aria-label="What the model comes with"><option value="">Any</option>
          ${PARTS.map(([id, label, has]) => `<option value="${id}" ${f.part === id ? 'selected' : ''}>${esc(label)} (${models.filter(has).length})</option>`).join('')}</select></label>
        ${any ? '<button class="btn" data-act="clear">Clear</button>' : ''}</div>
      <div class="row chips-row" role="group" aria-label="Category">
        <button class="chip ${!f.category ? 'on' : ''}" data-act="category" data-id="">All <span class="n">${models.length}</span></button>
        ${categories.map(c => `<button class="chip ${f.category === c ? 'on' : ''}" data-act="category" data-id="${esc(c)}">${esc(c)} <span class="n">${count(c)}</span></button>`).join('')}</div>
      ${top.length || f.keyword ? `<div class="row chips-row keywords" role="group" aria-label="Keywords"><span class="muted small">Keywords</span>
        ${f.keyword && !used.has(f.keyword) ? `<button class="chip kw on" data-act="keyword" data-id="${esc(f.keyword)}">${esc(f.keyword)} ✕</button>` : ''}
        ${top.map(([k, n]) => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}" title="${n} model${n === 1 ? '' : 's'}">${esc(k)}${f.keyword === k ? ' ✕' : ''}</button>`).join('')}</div>` : ''}
    </div>`;
}

/** The list: the models kept, by category; each with its keywords and what it comes with. */
export function renderList(shown, chosen, f) {
  const any = f.q || f.category || f.keyword || f.feature || f.part;
  const categories = [...new Set(shown.map(categoryOf))].sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
  const marks = m => [m.parts.logs ? `<span title="${m.parts.logs} of ${m.parts.tests} scenarios can be simulated">▶ ${m.parts.logs} to simulate</span>` : '',
    m.parts.policies.length ? `<span title="Policies: ${esc(m.parts.policies.join(', '))}">${m.parts.policies.length} polic${m.parts.policies.length === 1 ? 'y' : 'ies'}</span>` : ''].filter(Boolean).join(' · ');
  return `<div class="panel catalog-list" aria-label="The models">
      <div class="list-head"><b>${shown.length} model${shown.length === 1 ? '' : 's'}</b>${any ? '<span class="muted small"> · filtered</span>' : ''}</div>
      ${categories.map(c => {
        const ms = shown.filter(m => categoryOf(m) === c);
        return `<div class="catalog-group"><h4>${esc(c)} <span class="muted">${ms.length}</span></h4>
          ${ms.map(m => `<button class="catalog-item ${m === chosen ? 'on' : ''}" data-act="model" data-id="${esc(m.name)}">
            <b>${esc(m.title)}</b><span class="muted small">${esc(m.keywords.slice(0, 4).join(' · '))}</span>${marks(m) ? `<span class="muted small catalog-marks">${marks(m)}</span>` : ''}</button>`).join('')}</div>`;
      }).join('') || `<p class="pad muted">No model ${any ? 'matches these filters' : 'here'}.</p>`}
    </div>`;
}

/**
 * An action on the panel (data-act, data-id): the filters' changes, or null when it is not the panel's. Choosing a model
 * is `{ model }`: the panel's output.
 */
export function listAct(name, id, f) {
  if (name === 'model') return { model: id, tab: '', take: '' };
  if (name === 'category') return { category: f.category === id ? '' : id, model: '' };
  if (name === 'keyword') return { keyword: f.keyword === id ? '' : id, model: '' };
  if (name === 'feature') return { feature: f.feature === id ? '' : id, model: '' };
  if (name === 'part') return { part: f.part === id ? '' : id, model: '' };
  return null;
}
