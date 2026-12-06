// The model catalog: every model of the site, read only, to find one, read it and take it. The filters across the top (a
// search of the name, the description, the keywords and the category; the categories as chips; a keyword picked), the
// models as a list by category, the one chosen beside it: its diagram, what it does, its keywords (each a filter), its
// test scenarios and its files to download. Kept in the address (#catalog?q=&category=&keyword=&model=). Its data:
// GET /ui/data/catalog (fixtures/catalog.json with ?fixture); a model's diagram: /ui/data/catalog/diagram/<name>.
import { esc, load, fixtureMode } from '../lib.js';
import { go, route } from '../shell.js';

export const title = 'Model catalog';
let main = null, models = null;

const filtersOf = p => ({ q: p.q ?? '', category: p.category ?? '', keyword: p.keyword ?? '', model: p.model ?? '' });
const words = m => `${m.title} ${m.name} ${m.description} ${m.category ?? ''} ${m.keywords.join(' ')}`.toLowerCase();
/** The models the filters keep: every word of the search somewhere in the model; the category; the keyword. */
const shownOf = f => {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return models.filter(m => (!f.category || (m.category ?? 'Other') === f.category) && (!f.keyword || m.keywords.includes(f.keyword))
    && terms.every(t => words(m).includes(t)));
};
const categoryOf = m => m.category ?? 'Other';
const set = (changes) => go('catalog', { ...route().params, ...changes });

export async function render(el, params) {
  main = el;
  if (!models) models = (await load('catalog'))?.models ?? [];
  draw(params);
}

function draw(params = route().params) {
  const f = filtersOf(params);
  const shown = shownOf(f);
  const chosen = shown.find(m => m.name === f.model) ?? shown[0] ?? null;
  const categories = [...new Set(models.map(categoryOf))].sort((a, b) => a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b));
  const count = c => models.filter(m => categoryOf(m) === c).length;
  // the keywords of what is shown, the most used first: the ones to narrow by
  const used = new Map();
  for (const m of shown) for (const k of m.keywords) used.set(k, (used.get(k) ?? 0) + 1);
  const top = [...used].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
  const any = f.q || f.category || f.keyword;
  const byCategory = categories.map(c => [c, shown.filter(m => categoryOf(m) === c)]).filter(([, ms]) => ms.length);

  main.innerHTML = `<div class="head"><h1>Model catalog</h1><span class="q">${models.length} models, each with its tests: find one, read it, take it.</span></div>
    <div class="body catalog">
      <div class="panel catalog-filters">
        <div class="row">
          <label class="grow">Search<input type="search" data-filter="q" placeholder="Name, purpose or keyword: invoice approval, onboarding…" value="${esc(f.q)}" aria-label="Search the models"></label>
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

  const box = main.querySelector('[data-filter="q"]');
  box?.addEventListener('input', () => {
    const at = box.selectionStart;
    set({ q: box.value, model: '' });
    requestAnimationFrame(() => { const b = main.querySelector('[data-filter="q"]'); b?.focus(); b?.setSelectionRange(at, at); });
  });
}

function detail(m, f) {
  const diagram = fixtureMode ? '<p class="note">Sample data: the model\'s diagram is drawn here from the server.</p>'
    : `<img class="catalog-diagram" src="data/catalog/diagram/${encodeURIComponent(m.name)}" alt="The diagram of ${esc(m.title)}" loading="lazy">`;
  return `<div class="pad">
      <div class="catalog-title"><h2>${esc(m.title)}</h2>${m.category ? `<button class="chip" data-act="category" data-id="${esc(m.category)}">${esc(m.category)}</button>` : ''}</div>
      ${m.description ? `<p class="catalog-text">${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
      ${m.keywords.length ? `<div class="row chips-row">${m.keywords.map(k => `<button class="chip kw ${f.keyword === k ? 'on' : ''}" data-act="keyword" data-id="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      <div class="catalog-figure">${diagram}</div>
      <div class="cols catalog-cols">
        <section><h3>Test scenarios <span class="muted">${m.scenarios.length}</span></h3>
          ${m.scenarios.length ? `<ol class="catalog-scenarios">${m.scenarios.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p class="muted">No tests.</p>'}</section>
        <section><h3>Files</h3>
          <ul class="catalog-files">${m.files.map(file => `<li><a href="/model/download/${encodeURIComponent(file)}" download>${esc(file)}</a> <span class="muted small">${file.endsWith('.bpmn') ? 'the model' : file.endsWith('.feature') ? 'its tests (Gherkin)' : 'its diagram'}</span></li>`).join('')}</ul></section>
      </div></div>`;
}

export function act(name, el) {
  const id = el.dataset.id ?? '';
  const f = filtersOf(route().params);
  if (name === 'model') set({ model: id });
  else if (name === 'category') set({ category: f.category === id ? '' : id, model: '' });
  else if (name === 'keyword') set({ keyword: f.keyword === id ? '' : id, model: '' });
  else if (name === 'clear') go('catalog', {});
}
