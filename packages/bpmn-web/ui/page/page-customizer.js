// The page customizer (docs/design/pages-decisions.md B29), for administrators: every page of the workspace (the
// product's and the application's own, GET /ui/page/data/pages), each live in a frame; for each, Design (the page with
// its designer started, in place: designer.js), Open, Product layout (the application's layout taken away; an own page
// deleted), its JSON; New page… (a name, a title, based on a page: its kind and its blocks; the application's own page,
// opened by ?page=<name>). The frames' columns and height, and which pages are shown, kept by the browser.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');
const $ = id => document.getElementById(id);
const KEY = 'owf.pageCustomizer';
const prefs = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
const S = { cols: prefs.cols ?? '2', h: prefs.h ?? '720', hidden: new Set(prefs.hidden ?? []), pages: [], skins: [], designing: null, note: '', firstCase: null };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ cols: S.cols, h: S.h, hidden: [...S.hidden] })); } catch { } };

/** A page's address: its kind, its own name, and for a case's page, a case to show. */
function src(p, design = false) {
    // a page with a place of its own: there (a page of blocks there, by its name, designable)
    if (p.url) return p.layout === 'its own' ? p.url : `${p.url}?${new URLSearchParams({ page: p.name, ...(design ? { design: '1' } : {}) })}`;
    const q = new URLSearchParams({ skin: p.skin ?? 'catalog', page: p.name, ...(design ? { design: '1' } : {}) });
    const hash = p.skin === 'instance' && S.firstCase ? `#case=${encodeURIComponent(S.firstCase)}` : '';
    return `index.html?${q}${hash}`;
}
const where = p => ({ product: 'the product\'s layout', application: 'the application\'s layout', 'own page': 'the application\'s own page', 'its own': 'its own layout, not blocks yet' })[p.layout] ?? p.layout;

async function load() {
    const res = await fetch('data/pages', { credentials: 'same-origin' });
    if (res.status === 401 || res.status === 403 || !/json/.test(res.headers.get('content-type') ?? '')) {
        $('main').innerHTML = '<p class="note">The page customizer is for administrators.</p>'; $('top').innerHTML = '<h1>Page customizer</h1>'; return false;
    }
    const answer = await res.json();
    S.pages = answer.pages ?? []; S.skins = answer.skins ?? [];
    S.firstCase ??= await fetch('/ui/data/cases', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(a => a?.cases?.[0]?.id ?? null).catch(() => null);
    return true;
}

function top() {
    $('top').innerHTML = `<h1>Page customizer</h1><span class="muted">every page of the workspace, live; design any of them</span>
      <label>Columns <select id="cols">${['1', '2', '3', '4'].map(n => `<option ${n === S.cols ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Height <select id="h">${['520', '720', '900', '1200'].map(n => `<option ${n === S.h ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button id="new" class="primary">+ New page…</button>`;
    document.body.style.setProperty('--cols', S.cols); document.body.style.setProperty('--h', `${S.h}px`);
}

function draw() {
    top();
    $('main').innerHTML = `
      <table class="pages"><thead><tr><th>Shown</th><th>Page</th><th>Kind</th><th>Its layout</th><th>Blocks</th><th></th></tr></thead><tbody>
        ${S.pages.map(p => `<tr data-page="${esc(p.name)}" class="${S.designing === p.name ? 'designing' : ''}">
          <td><input type="checkbox" data-show="${esc(p.name)}" ${S.hidden.has(p.name) ? '' : 'checked'}></td>
          <td><b>${esc(p.title)}</b> <code>${esc(p.name)}</code></td><td>${esc(p.skin ?? '—')}</td><td>${esc(where(p))}</td><td>${p.blocks}</td>
          <td class="acts"><button data-design="${esc(p.name)}" ${p.layout === 'its own' ? 'disabled title="Its own layout: not blocks yet"' : ''}>${S.designing === p.name ? 'Designing…' : 'Design'}</button>
            <a href="${esc(src(p))}" target="_blank" rel="noreferrer">Open ↗</a>
            ${p.layout === 'application' ? `<button data-product="${esc(p.name)}" title="The application's layout taken away: the product's again">Product layout</button>` : ''}
            ${p.layout === 'own page' ? `<button data-delete="${esc(p.name)}" class="danger">Delete page</button>` : ''}
            <button data-json="${esc(p.name)}">JSON</button></td></tr>`).join('')}
      </tbody></table>
      ${S.note ? `<p class="note">${esc(S.note)}</p>` : ''}
      <div id="grid">${S.pages.filter(p => !S.hidden.has(p.name)).map(p => `
        <section class="card ${S.designing === p.name ? 'wide' : ''}" data-card="${esc(p.name)}">
          <div class="bar"><b>${esc(p.title)}</b> <code>${esc(p.name)}</code> <span class="muted">${esc(where(p))}</span>
            <span class="right">${S.designing === p.name ? '<button data-done="1">Done designing</button>' : `<button data-design="${esc(p.name)}" ${p.layout === 'its own' ? 'disabled title="Its own layout: not blocks yet"' : ''}>Design</button>`}</span></div>
          <iframe src="${esc(src(p, S.designing === p.name))}" title="${esc(p.title)}"></iframe></section>`).join('')}</div>`;
}

/** New page…: a name, a title, the page it is based on (its kind and its blocks). */
function newPage() {
    const box = document.createElement('div');
    box.className = 'popup';
    box.innerHTML = `<form class="dialog" onsubmit="return false"><h2>New page</h2>
      <label>Its name <input name="name" required pattern="[a-z][a-z0-9-]{0,40}" placeholder="hr-cases"> <span class="muted small">lower-case letters, digits and -</span></label>
      <label>Its title <input name="title" required placeholder="HR cases"></label>
      <label>Based on <select name="base">${S.pages.filter(p => p.skin && p.layout !== 'its own').map(p => `<option value="${esc(p.name)}">${esc(p.title)} (${esc(p.name)})</option>`).join('')}</select>
        <span class="muted small">its kind and its blocks, to design from</span></label>
      <p class="msg muted small"></p>
      <div class="row"><button type="button" data-x>Cancel</button><button type="submit" class="primary">Make it, and design it</button></div></form>`;
    document.body.appendChild(box);
    const form = box.querySelector('form'), msg = box.querySelector('.msg');
    box.querySelector('[data-x]').onclick = () => box.remove();
    // the form not sent by the browser (the page would load again): made here
    form.onsubmit = e => { e.preventDefault(); make(); return false; };
    const make = async () => {
        if (!form.reportValidity()) return false;
        const name = form.name.value.trim(), title = form.title.value.trim();
        if (S.pages.some(p => p.name === name)) { msg.textContent = `There is a page ${name} already.`; return false; }
        const base = await fetch(`${encodeURIComponent(form.base.value)}.json`, { credentials: 'same-origin' }).then(r => r.json());
        const res = await fetch(`${encodeURIComponent(name)}.json`, { method: 'PUT', credentials: 'same-origin',
            headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify({ skin: base.skin, title, ...(base.url ? { url: base.url } : {}), columns: base.columns ?? 12, blocks: base.blocks ?? [] }) });
        const answer = await res.json().catch(() => ({}));
        if (!res.ok) { msg.textContent = `Not made: ${answer.error ?? res.status}`; return false; }
        box.remove();
        await load(); S.designing = name; S.hidden.delete(name); S.note = `${title} made: design it below, then Save for everyone.`; draw();
        return false;
    };
    form.name.focus();
}

document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'cols' || t.id === 'h') { S[t.id] = t.value; keep(); return draw(); }
    if (t.dataset.show) { if (t.checked) S.hidden.delete(t.dataset.show); else S.hidden.add(t.dataset.show); keep(); draw(); }
});
document.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'new') return newPage();
    if (t.dataset.design) { S.designing = t.dataset.design; S.hidden.delete(t.dataset.design); S.note = ''; draw(); document.querySelector(`[data-card="${CSS.escape(t.dataset.design)}"]`)?.scrollIntoView({ behavior: 'smooth' }); }
    if (t.dataset.done) { S.designing = null; await load(); draw(); }
    if (t.dataset.json) {
        const page = await fetch(`${encodeURIComponent(t.dataset.json)}.json`, { credentials: 'same-origin' }).then(r => r.json());
        const box = document.createElement('div'); box.className = 'popup';
        box.innerHTML = `<div class="dialog"><h2>${esc(t.dataset.json)}.page.json</h2><pre>${esc(JSON.stringify(page, null, 2))}</pre><div class="row"><button data-x>Close</button></div></div>`;
        document.body.appendChild(box); box.querySelector('[data-x]').onclick = () => box.remove();
    }
    const gone = t.dataset.product ?? t.dataset.delete;
    if (gone) {
        if (!confirm(t.dataset.delete ? `Delete the page ${gone}, for everyone?` : `Take ${gone} back to the product's layout, for everyone?`)) return;
        const res = await fetch(`${encodeURIComponent(gone)}.json`, { method: 'DELETE', credentials: 'same-origin', headers: { 'x-csrf-token': csrf() } });
        S.note = res.ok || res.status === 404 ? (t.dataset.delete ? `${gone} deleted.` : `${gone}: the product's layout again.`) : `Not done: ${res.status}`;
        await load(); draw();
    }
});

if (await load()) draw();
