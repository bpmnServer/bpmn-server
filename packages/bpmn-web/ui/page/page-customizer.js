// The page customizer: every page at once, each the one codebase (index.html) in a frame, its switches on the address.
// A page: its skin (a set of switches, catalog.js SKINS) and the switches changed over it. A checkbox changed draws that
// page again; its JSON (as a page file holds it) is shown above it, a click copies it. The process and the scenario
// chosen here are every page's (#p=&run=). Kept in this browser.

// as catalog.js SKINS has them
const SWITCHES = ['cases', 'single', 'edit', 'workbench', 'simulate', 'pins'];
const SKINS = {
    catalog: { title: 'Catalog', switches: { cases: false, single: false, edit: false, workbench: false, simulate: true, pins: true } },
    editor: { title: 'Editor', switches: { cases: false, single: false, edit: true, workbench: true, simulate: true, pins: true } },
    cases: { title: 'Cases', switches: { cases: true, single: false, edit: false, workbench: false, simulate: true, pins: false } },
    instance: { title: 'Instance Details', switches: { cases: false, single: true, edit: false, workbench: false, simulate: true, pins: false } },
};
const KEY = 'pageCustomizer';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
const state = {
    p: saved.p ?? '', run: saved.run ?? '0', cols: saved.cols ?? '2', h: saved.h ?? '720',
    pages: saved.pages ?? Object.fromEntries(Object.keys(SKINS).map(k => [k, { skin: k, switches: {}, shown: true }])),
};
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { } };
const $ = id => document.getElementById(id);

const data = await fetch('data/catalog.json').then(r => r.json()).catch(() => ({ processes: [] }));
const procs = data.processes ?? [];
if (!procs.some(p => p.name === state.p)) state.p = procs[0]?.name ?? '';

const switchesOf = pg => ({ ...SKINS[pg.skin].switches, ...pg.switches });
const pageJson = pg => JSON.stringify({ skin: pg.skin, ...(Object.keys(pg.switches).length ? { switches: pg.switches } : {}) });
const src = pg => `index.html?${new URLSearchParams({ skin: pg.skin, ...Object.fromEntries(Object.entries(pg.switches).map(([k, v]) => [k, v ? '1' : '0'])) })}#${new URLSearchParams({ p: state.p, run: state.run })}`;

function header() {
    $('proc').innerHTML = procs.map(p => `<option value="${esc(p.name)}" ${p.name === state.p ? 'selected' : ''}>${esc(p.title)}</option>`).join('');
    const p = procs.find(x => x.name === state.p);
    $('run').innerHTML = (p?.scenarios ?? []).map((s, i) => `<option value="${i}" ${String(i) === state.run ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    $('cols').value = state.cols; $('h').value = state.h;
    document.body.style.setProperty('--cols', state.cols); document.body.style.setProperty('--h', `${state.h}px`);
    $('show').innerHTML = Object.entries(state.pages).map(([k, pg]) => `<label><input type="checkbox" data-show="${k}" ${pg.shown ? 'checked' : ''}> ${esc(SKINS[pg.skin].title)}</label>`).join(' ');
}
function card(k) {
    const pg = state.pages[k], sw = switchesOf(pg);
    return `<section class="card ${pg.shown ? '' : 'off'}" data-card="${k}">
      <div class="bar"><b>${esc(SKINS[pg.skin].title)}</b>
        ${SWITCHES.map(s => `<label title="${pg.switches[s] === undefined ? 'as the skin has it' : 'changed here'}"><input type="checkbox" data-k="${k}" data-sw="${s}" ${sw[s] ? 'checked' : ''}> ${s}${pg.switches[s] === undefined ? '' : ' *'}</label>`).join('')}
        <button data-reset="${k}" title="The skin's own switches">Reset</button>
        <a href="${esc(src(pg))}" target="_blank">Open ↗</a></div>
      <pre class="json" title="Click to copy: the page's JSON">${esc(pageJson(pg))}</pre>
      <iframe src="${esc(src(pg))}" title="${esc(SKINS[pg.skin].title)}"></iframe></section>`;
}
const draw = () => { header(); $('grid').innerHTML = Object.keys(state.pages).map(card).join(''); keep(); };
const redrawCard = k => { const el = document.querySelector(`[data-card="${k}"]`); el.outerHTML = card(k); keep(); };

document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'proc') { state.p = t.value; state.run = '0'; return draw(); }
    if (t.id === 'run') { state.run = t.value; return draw(); }
    if (t.id === 'cols' || t.id === 'h') { state[t.id] = t.value; header(); return keep(); }
    if (t.dataset.show) { state.pages[t.dataset.show].shown = t.checked; document.querySelector(`[data-card="${t.dataset.show}"]`).classList.toggle('off', !t.checked); return keep(); }
    if (t.dataset.sw) {
        const pg = state.pages[t.dataset.k], s = t.dataset.sw;
        if (t.checked === SKINS[pg.skin].switches[s]) delete pg.switches[s]; else pg.switches[s] = t.checked;
        redrawCard(t.dataset.k);
    }
});
document.addEventListener('click', e => {
    const t = e.target;
    if (t.dataset.reset) { state.pages[t.dataset.reset].switches = {}; redrawCard(t.dataset.reset); }
    if (t.classList.contains('json')) navigator.clipboard?.writeText(t.textContent);
});
draw();
