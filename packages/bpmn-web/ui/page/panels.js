// The panels' common controls, the same on every panel of every page: hide (to a strip; it opens on a click or on
// pointing at it, as chosen), maximize (the whole window; Esc or ⤡ puts it back), close (Panels ▾ brings it back) and,
// for a panel beside another, side by side or stacked (⇄). A panel is found by its place in the page (PANELS); the
// controls are added whenever the page is drawn, so the pages' own code does not change. The browser remembers each
// panel's state. Superseded: the 📌 pins and the Cases list's Auto-hide (pages-decisions.md P1–P5).
const app = document.getElementById('app');

/** Where each panel is: [selector, id, title, its split (for ⇄), a side panel (its strip is upright)]. */
const PANELS = [
    ['header.top:not(.fixedtop)', 'header', 'Header'],
    ['section.filters', 'filters', 'Filters'],
    ['.split > nav.list', 'list', 'Processes', 'catalog', true],
    ['.split > main.view', 'view', 'The process', 'catalog'],
    ['.summary.panel', 'summary', 'Summary'],
    ['.view > .diagram, main.single > .diagram', 'diagram', 'Diagram'],
    ['.mv-panel[data-panel]', el => 'ed-' + el.dataset.panel, el => ({ summary: 'Summary', editor: 'Model editor', tabs: 'Scenarios, Report, History' })[el.dataset.panel] ?? el.dataset.panel, 'editor'],
    ['.editcols > #props', 'ed-props', 'Properties', 'props', true],
    ['.casefilters', 'casefilters', 'Filters'],
    ['.casesplit > .caselist', 'cases', 'Cases', 'cases', true],
    ['.casesplit > .caseview', 'casedetails', 'Instance Details', 'cases'],
    ['.diagpanel', 'casediagram', 'Process diagram'],
    ['.run > .cards', 'info', 'Information and data'],
    ['.run > details', el => 'run-' + (/timeline/i.test(el.querySelector('summary')?.textContent ?? '') ? 'timeline' : 'items'), el => el.querySelector('summary')?.textContent.replace(/\s*\(.*$/, '').trim()],
];

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
/** Each panel's state: 'hidden', 'closed' or 'max' (none: shown). */
const states = () => load('catalog.panels', {});
const setState = (id, s) => { const all = states(); if (s) all[id] = s; else delete all[id]; keep('catalog.panels', all); };
/** Each split's way: 'stacked' (none: side by side), and how a hidden panel opens: 'click' or 'hover'. */
const ways = () => load('catalog.splits', {});
const openOn = () => load('catalog.panelsOpenOn', 'click');

const found = new Map(); // id -> { el, title, split, side }

function decorate() {
    observer.disconnect();
    found.clear();
    const st = states(), wy = ways();
    for (const [sel, idOf, titleOf, split, side] of PANELS)
        for (const el of app.querySelectorAll(sel)) {
            const id = typeof idOf === 'function' ? idOf(el) : idOf, title = typeof titleOf === 'function' ? titleOf(el) : titleOf;
            if (!id || found.has(id)) continue;
            found.set(id, { el, title, split, side });
            el.classList.add('pnl');
            el.dataset.pnl = id;
            el.classList.toggle('pnl-side', !!side);
            el.classList.toggle('p-hidden', st[id] === 'hidden');
            el.classList.toggle('p-closed', st[id] === 'closed');
            el.classList.toggle('p-max', st[id] === 'max');
            if (!el.querySelector(':scope > .pctl, :scope > summary > .pctl')) {
                const where = el.tagName === 'DETAILS' ? el.querySelector('summary') : el;
                where.insertAdjacentHTML(el.tagName === 'DETAILS' ? 'beforeend' : 'afterbegin', controls(id, title, split, el));
                if (openMenu === id) el.querySelector('.pmore')?.setAttribute('open', '');
            }
            // switched (⇄): the catalog's and the cases' splits stack; the editor's panels (stacked) go side by side
            if (split && el.parentElement) el.parentElement.classList.toggle(split === 'editor' ? 'p-row' : 'p-stacked', wy[split] === 'stacked');
        }
    document.body.classList.toggle('p-open-hover', openOn() === 'hover');
    document.body.classList.toggle('p-anymax', Object.values(st).includes('max') && [...found.keys()].some(id => st[id] === 'max'));
    menu();
    observer.observe(app, { childList: true, subtree: true });
}

/** A panel's … menu: hide or show, maximize or restore, side by side or stacked, close; and its table's columns (the
 * table's own column switches, worked through: data-casecol, data-itemcol). */
let openMenu = null;
const COLUMN_SWITCHES = ['casecol', 'itemcol'];
function controls(id, title, split, el) {
    const st = states()[id], stacked = ways()[split] === 'stacked';
    const wayLabel = split === 'editor' ? (stacked ? 'Stacked' : 'Side by side') : split === 'props' ? (stacked ? 'Beside the editor' : 'Below the editor') : (stacked ? 'Side by side' : 'Stacked');
    const cols = COLUMN_SWITCHES.flatMap(attr => [...el.querySelectorAll(`input[data-${attr}]`)].map(i => ({ attr, key: i.dataset[attr], on: i.checked, fixed: i.disabled,
        label: i.closest('label')?.textContent.trim() ?? i.dataset[attr] })));
    return `<span class="pctl" data-for="${id}">
      <span class="pstrip" title="${openOn() === 'click' ? 'Click to show' : 'Point here to show'} ${title}">${title} ›</span>
      <details class="pmore"><summary title="${title}: its options">…</summary><div class="pm">
        <button data-pact="hide">${st === 'hidden' ? 'Show' : 'Hide'}</button>
        <button data-pact="max">${st === 'max' ? 'Restore (Esc)' : 'Maximize'}</button>
        ${split ? `<button data-pact="way">${wayLabel}</button>` : ''}
        <button data-pact="close">Close</button>
        ${cols.length ? `<b>Columns</b>${cols.map(c => `<label><input type="checkbox" data-pcol="${c.attr}:${c.key}" ${c.on ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${c.label}</label>`).join('')}` : ''}
        ${el.querySelector('[data-itemcols="reset"]') ? '<button data-pown="[data-itemcols=&quot;reset&quot;]">Default columns and widths</button>' : ''}
      </div></details></span>`;
}

/** View ▾: every panel of the page, on or off; how a hidden one opens; the hidden ones shown; all reset. In the page's
 * top line: the editor's View menu (its layout options kept), or a View ▾ of its own in the header; when the header is
 * itself hidden or closed, at the bottom right. */
function menuBody() {
    const st = states(), here = [...found.entries()];
    const hidden = here.filter(([id]) => st[id] === 'hidden');
    return `<b>Panels</b>
      ${here.map(([id, p]) => `<label title="${st[id] === 'closed' ? 'Closed: tick to show it' : 'Untick to close it'}"><input type="checkbox" data-pshow="${id}" ${st[id] === 'closed' ? '' : 'checked'}> ${p.title}${st[id] === 'hidden' ? ' <span class="muted small">(hidden)</span>' : st[id] === 'max' ? ' <span class="muted small">(maximized)</span>' : ''}</label>`).join('')}
      <b>A hidden panel opens</b>
      <label><input type="radio" name="popen" value="click" ${openOn() === 'click' ? 'checked' : ''}> on a click on its strip</label>
      <label><input type="radio" name="popen" value="hover" ${openOn() === 'hover' ? 'checked' : ''}> on pointing at it</label>
      ${hidden.length ? '<button class="scen-add" data-pall="show">Show the hidden ones</button>' : ''}
      <button class="scen-add" data-pall="reset">Reset all panels</button>`;
}
function menu() {
    const st = states();
    const editorMenu = document.querySelector('header.top .viewmenu:not(.pviewmenu) .pview');
    const header = app.querySelector('header.top');
    const headerOk = header && !['hidden', 'closed'].includes(st[header.dataset.pnl]);
    const floating = document.getElementById('pmenu');
    if (editorMenu) { editorMenu.innerHTML = menuBody(); floating?.remove(); return; }
    if (headerOk) {
        let m = header.querySelector(':scope > .pviewmenu');
        if (!m) { m = document.createElement('details'); m.className = 'viewmenu pviewmenu'; header.appendChild(m); }
        const open = m.open;
        m.innerHTML = `<summary title="The panels of this page: on or off">View ▾</summary><div class="vm">${menuBody()}</div>`;
        m.open = open;
        floating?.remove();
        return;
    }
    let m = floating;
    if (!m) { m = document.createElement('details'); m.id = 'pmenu'; document.body.appendChild(m); }
    const open = m.open;
    m.innerHTML = `<summary title="The panels of this page: on or off">View ▾</summary><div class="pm">${menuBody()}</div>`;
    m.open = open;
}

function act(id, what) {
    const p = found.get(id), now = states()[id];
    if (!p) return;
    if (what === 'hide') setState(id, now === 'hidden' ? null : 'hidden');
    if (what === 'max') setState(id, now === 'max' ? null : 'max');
    if (what === 'close') setState(id, 'closed');
    if (what === 'way' && p.split) { const w = ways(); w[p.split] = w[p.split] === 'stacked' ? undefined : 'stacked'; keep('catalog.splits', w); }
    refresh();
}
/** The controls drawn again with the states (a page's own drawing is left as it is). */
function refresh() {
    observer.disconnect();
    app.querySelectorAll('.pctl').forEach(c => c.remove());
    decorate();
}

document.addEventListener('click', e => {
    const b = e.target.closest('[data-pact]');
    if (b) { e.preventDefault(); e.stopPropagation(); openMenu = null; return act(b.closest('.pctl').dataset.for, b.dataset.pact); }
    const own = e.target.closest('[data-pown]');
    if (own) { e.preventDefault(); e.stopPropagation(); const id = own.closest('.pctl').dataset.for; openMenu = id;
        found.get(id)?.el.querySelector(own.dataset.pown)?.click(); return; }
    const more = e.target.closest('.pmore > summary');
    if (more) { const d = more.parentElement; openMenu = d.open ? null : d.closest('.pctl').dataset.for;
        document.querySelectorAll('.pmore[open]').forEach(x => { if (x !== d) x.removeAttribute('open'); }); return; }
    if (!e.target.closest('.pmore')) { openMenu = null; document.querySelectorAll('.pmore[open]').forEach(x => x.removeAttribute('open')); }
    const strip = e.target.closest('.pstrip');
    if (strip) { e.preventDefault(); e.stopPropagation(); if (openOn() === 'click') strip.closest('.pnl').classList.toggle('p-peek'); return; }
    const all = e.target.closest('[data-pall]');
    if (all) {
        if (all.dataset.pall === 'reset') { keep('catalog.panels', {}); keep('catalog.splits', {}); }
        if (all.dataset.pall === 'show') { const s = states(); for (const k of Object.keys(s)) if (s[k] === 'hidden') delete s[k]; keep('catalog.panels', s); }
        return refresh();
    }
    // a click outside a panel opened from its strip hides it again
    app.querySelectorAll('.p-peek').forEach(p => { if (!p.contains(e.target)) p.classList.remove('p-peek'); });
}, true);
document.addEventListener('change', e => {
    if (e.target.dataset.pcol) {
        const [attr, key] = e.target.dataset.pcol.split(':'), id = e.target.closest('.pctl').dataset.for;
        const own = found.get(id)?.el.querySelector(`input[data-${attr}="${key}"]`);
        if (own) { openMenu = id; own.checked = e.target.checked; own.dispatchEvent(new Event('change', { bubbles: true })); }
        return;
    }
    if (e.target.dataset.pshow) { setState(e.target.dataset.pshow, e.target.checked ? null : 'closed'); refresh(); }
    if (e.target.name === 'popen') { keep('catalog.panelsOpenOn', e.target.value); refresh(); }
});
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    app.querySelectorAll('.p-peek').forEach(p => p.classList.remove('p-peek'));
    const s = states(); let changed = false;
    for (const k of Object.keys(s)) if (s[k] === 'max') { delete s[k]; changed = true; }
    if (changed) { keep('catalog.panels', s); refresh(); }
});

const observer = new MutationObserver(() => { clearTimeout(observer.t); observer.t = setTimeout(decorate, 30); });
observer.observe(app, { childList: true, subtree: true });
decorate();
