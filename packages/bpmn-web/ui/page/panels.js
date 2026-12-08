// The panels' common controls, the same on every panel of every page: auto-hide (to a strip; a click on it opens the
// panel, a click elsewhere folds it again, as VS Code's side bar), maximize (the whole window; Esc or ⤡ puts it back), close (Panels ▾ brings it back) and,
// for a panel beside another, side by side or stacked (⇄). A panel is found by its place in the page (PANELS); the
// controls are added whenever the page is drawn, so the pages' own code does not change. The browser remembers each
// panel's state. Superseded: the 📌 pins and the Cases list's Auto-hide (pages-decisions.md P1–P5).
const app = document.getElementById('app');

/** The panels' canonical names (panels.json: the one name each has on every page, in a page's JSON and here). */
const REGISTRY = await fetch(new URL('panels.json', import.meta.url)).then(r => r.json()).catch(() => ({ panels: {}, blocks: {} }));
const titleOf = name => REGISTRY.panels[name]?.title ?? REGISTRY.blocks[name]?.title ?? name;
const isBlock = name => !!REGISTRY.blocks[name];
/** The tab open in the model's tabs: its panel's name. */
const tabName = el => ({ runs: 'scenarios', report: 'report', history: 'history' })[el.parentElement?.querySelector('.tabs button.on')?.dataset.tab] ?? 'scenarios';
/** Where each panel and block is on these pages: [selector, its name (or how to tell it), its split (for ⇄), a side panel
 * (its strip upright)]. The first place found for a name is its place; the names are panels.json's, never others. */
const PANELS = [
    // a page laid out as blocks (blocks.js): each block is its panel, by its name
    // a block whose open tab is split into blocks (B43) is named for its tab, its blocks by their panels
    ['.blk[data-panel]', el => el.querySelector(':scope > .tab > .tgroup') ? `tab:${el.dataset.panel}` : el.dataset.panel],
    ['header.top.instance', 'instanceHead'],
    ['section.filters', 'modelFilters'],
    ['.split > nav.list', 'modelList', 'catalog', true],
    ['.split > main.view', 'modelView', 'catalog'],
    ['.mv-panel[data-panel]', el => ({ summary: 'modelSummary', editor: 'modeler', tabs: 'modelTabs' })[el.dataset.panel], 'editor'],
    ['.summary.panel', 'modelSummary'],
    ['.view > .diagram', 'modelDiagram'],
    ['.editcols > #props', 'modelProperties', 'props', true],
    ['.tab', tabName],
    ['.playground', 'playground'],
    ['.casefilters', 'caseFilters'],
    ['.casesplit > .caselist', 'caseList', 'cases', true],
    ['.casesplit > .caseview', 'instanceView', 'cases'],
    ['.caseview .idhead', 'instanceHead'],
    ['details.card[data-card="info"]', 'instanceInfo'],
    ['details.card[data-card="data"]', 'instanceData'],
    ['.diagpanel', 'diagram'],
    ['main.single > .diagram', 'diagram'],
    ['.run > .simbar', 'diagramActions'],
    ['.run > .ifilter', 'runFilter'],
    ['.run > details', el => /timeline/i.test(el.querySelector('summary')?.textContent ?? '') ? 'timeline' : 'items'],
];

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
/** Each panel's state: 'hidden', 'closed' or 'max' (none: shown). */
const states = () => load('owf.panels', {});
const setState = (id, s) => { const all = states(); if (s) all[id] = s; else delete all[id]; keep('owf.panels', all); };
/** Each split's way: 'stacked' (none: side by side). */
const ways = () => load('owf.splits', {});

const found = new Map(); // id -> { el, title, split, side }
/** A control the page turned off for this panel's block (B37: data-off, blocks.js): bar, autoHide, max, min, close. */
const isOff = (el, what) => !!el?.dataset?.off?.split(' ').includes(what);

function decorate() {
    observer.disconnect();
    found.clear();
    const st = states(), wy = ways();
    for (const [sel, nameOf, split, side] of PANELS)
        for (const el of app.querySelectorAll(sel)) {
            const id = typeof nameOf === 'function' ? nameOf(el) : nameOf;
            // a block of panels together: their titles together
            const title = el.classList.contains('blk-together') || id?.startsWith('tab:') ? el.dataset.panels.split(' ').map(titleOf).join(' · ') : titleOf(id);
            if (!id || found.has(id)) continue;
            found.set(id, { el, title, split, side });
            el.classList.add('pnl');
            el.dataset.pnl = id;
            el.classList.toggle('pnl-side', !!side);
            // a block holding a header (its type, panels.json) keeps its own line: no title bar
            el.classList.toggle('blk-header', el.classList.contains('blk') && REGISTRY.panels[id]?.type === 'Header');
            el.classList.toggle('p-hidden', st[id] === 'hidden');
            el.classList.toggle('p-closed', st[id] === 'closed');
            el.classList.toggle('p-max', st[id] === 'max');
            el.classList.toggle('p-folded', st[id] === 'folded');
            el.classList.toggle('p-nobar', isOff(el, 'bar'));
            if (!isOff(el, 'bar') && !el.querySelector(':scope > .pctl, :scope > summary > .pctl')) {
                const where = el.tagName === 'DETAILS' ? el.querySelector('summary') : el;
                where.insertAdjacentHTML(el.tagName === 'DETAILS' ? 'beforeend' : 'afterbegin', controls(id, title, split, el));
                if (openMenu === id) el.querySelector('.pmore')?.setAttribute('open', '');
            }
            // switched (⇄): the catalog's and the cases' splits stack; the editor's panels (stacked) go side by side
            if (split && el.parentElement) el.parentElement.classList.toggle(split === 'editor' ? 'p-row' : 'p-stacked', wy[split] === 'stacked');
        }
    foldSideways();
    document.body.classList.toggle('p-anymax', Object.values(st).includes('max') && [...found.keys()].some(id => st[id] === 'max'));
    menu();
    observer.observe(app, { childList: true, subtree: true });
}

/** A panel's … menu: hide or show, maximize or restore, side by side or stacked, close; and its table's columns (the
 * table's own column switches, worked through: data-casecol, data-itemcol). */
let openMenu = null;
const COLUMN_SWITCHES = ['casecol', 'itemcol'];
/** A hidden block by itself in its stack (a list down the side: nothing else in its columns alongside the blocks beside it) folds sideways: a narrow
 * upright strip, its columns' room given to the blocks beside it. Others fold to their title bar. */
function foldSideways() {
    for (const grid of app.querySelectorAll('.blocks')) {
        const cols = Number(getComputedStyle(grid).getPropertyValue('--cols')) || 12;
        const span = v => { const m = /(\d+)\s*\/\s*span\s*(\d+)/.exec(v); return m ? [Number(m[1]) - 1, Number(m[2])] : null; };
        const blocks = [...grid.querySelectorAll(':scope > .blk')].map(el => ({ el, at: span(el.style.gridColumn), rows: span(el.style.gridRow) ?? [0, 1] })).filter(b => b.at);
        const meet = (a, b) => a[0] < b[0] + b[1] && b[0] < a[0] + a[1];
        // the page's columns as drawn (a person's boundary kept: blocks.js), the folded strip on top of them
        const tracks = (() => { try { return JSON.parse(grid.dataset.tracks); } catch { return null; } })() ?? Array(cols).fill('minmax(0, 1fr)');
        for (const b of blocks) {
            const [x, w] = b.at;
            // by itself in its stack: blocks beside it (other columns, its rows), and over the whole height of those, no
            // other block in its columns (a list down the side). The timeline, beside the list, shares its columns with
            // the panels above and below it: it is in a stack, and folds to its title bar
            const beside = blocks.filter(o => o !== b && !meet(o.at, b.at) && meet(o.rows, b.rows));
            const top = Math.min(b.rows[0], ...beside.map(o => o.rows[0])), end = Math.max(b.rows[0] + b.rows[1], ...beside.map(o => o.rows[0] + o.rows[1]));
            const alone = beside.length > 0 && !blocks.some(o => o !== b && meet(o.at, b.at) && meet(o.rows, [top, end - top]));
            const side = alone && b.el.classList.contains('p-folded');
            b.el.classList.toggle('p-vfold', side);
            if (side) for (let c = x; c < x + w; c++) tracks[c] = c === x ? '34px' : '0px';
        }
        grid.style.gridTemplateColumns = tracks.join(' ');
    }
}

function controls(id, title, split, el) {
    const st = states()[id], stacked = ways()[split] === 'stacked';
    const wayLabel = split === 'editor' ? (stacked ? 'Stacked' : 'Side by side') : split === 'props' ? (stacked ? 'Beside the editor' : 'Below the editor') : (stacked ? 'Side by side' : 'Stacked');
    const cols = COLUMN_SWITCHES.flatMap(attr => [...el.querySelectorAll(`input[data-${attr}]`)].map(i => ({ attr, key: i.dataset[attr], on: i.checked, fixed: i.disabled,
        label: i.closest('label')?.textContent.trim() ?? i.dataset[attr] })));
    const count = el.dataset.count ? `<span class="pcount">${el.dataset.count}</span>` : '';
    // a block's bar is dragged to move it (blocks.js): onto another block, they swap places
    const drag = el.classList.contains('blk') ? ' draggable="true"' : '';
    return `<span class="pctl" data-for="${id}"${drag}><span class="ptitle" title="${st === 'max' ? `Click to put ${title} back` : `Click to ${st === 'folded' ? 'show' : 'hide'} ${title}; double-click to maximize it`}">${title}${count}</span>
      <span class="pstrip" title="Click to show ${title}; a click elsewhere folds it again">${title} ›</span>
      <details class="pmore"><summary title="${title}: its options">…</summary><div class="pm">
        ${isOff(el, 'autoHide') ? '' : `<button data-pact="hide">${st === 'hidden' ? 'Keep open' : 'Auto-hide'}</button>`}
        ${isOff(el, 'max') ? '' : `<button data-pact="max">${st === 'max' ? 'Restore (Esc)' : 'Maximize'}</button>`}
        ${split ? `<button data-pact="way">${wayLabel}</button>` : ''}
        ${isOff(el, 'close') ? '' : '<button data-pact="close">Close</button>'}
        ${cols.length ? `<b>Columns</b>${cols.map(c => `<label><input type="checkbox" data-pcol="${c.attr}:${c.key}" ${c.on ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${c.label}</label>`).join('')}` : ''}
        ${el.querySelector('[data-itemcols="reset"]') ? '<button data-pown="[data-itemcols=&quot;reset&quot;]">Default columns and widths</button>' : ''}
      </div></details></span>`;
}

/** View ▾: every panel of the page, on or off; how a hidden one opens; the hidden ones shown; all reset. In the page's
 * top line: the editor's View menu (its layout options kept), or a View ▾ of its own in the header; when the header is
 * itself hidden or closed, at the bottom right. */
function menuBody() {
    const st = states(), here = [...found.entries()].filter(([id]) => !isBlock(id));
    const hidden = here.filter(([id]) => st[id] === 'hidden');
    return `<b>Panels</b>
      ${here.map(([id, p]) => `<label title="${st[id] === 'closed' ? 'Closed: tick to show it' : 'Untick to close it'}"><input type="checkbox" data-pshow="${id}" ${st[id] === 'closed' ? '' : 'checked'} ${isOff(p.el, 'close') && st[id] !== 'closed' ? 'disabled title="This page keeps it open"' : ''}> ${p.title} <code class="pname">${id}</code>${st[id] === 'hidden' ? ' <span class="muted small">(auto-hide)</span>' : st[id] === 'folded' ? ' <span class="muted small">(hidden)</span>' : st[id] === 'max' ? ' <span class="muted small">(maximized)</span>' : ''}</label>`).join('')}
      ${hidden.length ? '<button class="scen-add" data-pall="show">Keep them all open</button>' : ''}
      <button class="scen-add" data-pall="reset">Reset all panels</button>
      ${window.owfDesign?.admin && window.owfPage?.page?.blocks ? '<b>Everyone&rsquo;s layout</b><button class="scen-add" data-pall="design">Design this page…</button>' : ''}`;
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
    if (what === 'way' && p.split) { const w = ways(); w[p.split] = w[p.split] === 'stacked' ? undefined : 'stacked'; keep('owf.splits', w); }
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
    // a block's title bar (not its … menu): maximized, a click puts it back; otherwise a click hides or shows its panel,
    // a double click maximizes it (the click waits a moment, so a double click is not two of them)
    const bar = e.target.closest('.blk > .pctl');
    if (bar && !e.target.closest('.pmore')) {
        e.preventDefault(); e.stopPropagation();
        const id = bar.dataset.for;
        if (states()[id] === 'max') { setState(id, null); return refresh(); }
        clearTimeout(barClick);
        // minimize (fold to its bar) turned off for this block: a click does nothing
        if (isOff(found.get(id)?.el, 'min')) return;
        barClick = setTimeout(() => { setState(id, states()[id] === 'folded' ? null : 'folded'); refresh(); }, 250);
        return;
    }
    const own = e.target.closest('[data-pown]');
    if (own) { e.preventDefault(); e.stopPropagation(); const id = own.closest('.pctl').dataset.for; openMenu = id;
        found.get(id)?.el.querySelector(own.dataset.pown)?.click(); return; }
    const more = e.target.closest('.pmore > summary');
    if (more) { const d = more.parentElement; openMenu = d.open ? null : d.closest('.pctl').dataset.for;
        document.querySelectorAll('.pmore[open]').forEach(x => { if (x !== d) x.removeAttribute('open'); }); return; }
    if (!e.target.closest('.pmore')) { openMenu = null; document.querySelectorAll('.pmore[open]').forEach(x => x.removeAttribute('open')); }
    const strip = e.target.closest('.pstrip');
    if (strip) { e.preventDefault(); e.stopPropagation(); strip.closest('.pnl').classList.toggle('p-peek'); return; }
    const all = e.target.closest('[data-pall]');
    if (all?.dataset.pall === 'design') { e.preventDefault(); return void window.open(new URL(`design.html?page=${encodeURIComponent(window.owfPage?.name ?? '')}`, import.meta.url), '_blank'); }
    if (all) {
        if (all.dataset.pall === 'reset') { keep('owf.panels', {}); keep('owf.splits', {});
            // each person's block sizes too: the page as laid out
            Object.keys(localStorage).filter(k => k.startsWith('owf.layout.') || k.startsWith('owf.sizes.') || k.startsWith('owf.split.') || k.startsWith('owf.tsizes.') || k.startsWith('owf.heights.') || k.startsWith('owf.places.')).forEach(k => localStorage.removeItem(k));
            window.dispatchEvent(new HashChangeEvent('hashchange')); }
        if (all.dataset.pall === 'show') { const s = states(); for (const k of Object.keys(s)) if (s[k] === 'hidden') delete s[k]; keep('owf.panels', s); }
        return refresh();
    }
    // a click outside a panel opened from its strip hides it again
    app.querySelectorAll('.p-peek').forEach(p => { if (!p.contains(e.target)) p.classList.remove('p-peek'); });
}, true);
let barClick = null;
document.addEventListener('dblclick', e => {
    const bar = e.target.closest('.blk > .pctl');
    if (!bar || e.target.closest('.pmore')) return;
    e.preventDefault(); clearTimeout(barClick);
    const id = bar.dataset.for;
    if (isOff(found.get(id)?.el, 'max')) return;
    if (states()[id] !== 'max') { setState(id, 'max'); refresh(); }
}, true);
document.addEventListener('change', e => {
    if (e.target.dataset.pcol) {
        const [attr, key] = e.target.dataset.pcol.split(':'), id = e.target.closest('.pctl').dataset.for;
        const own = found.get(id)?.el.querySelector(`input[data-${attr}="${key}"]`);
        if (own) { openMenu = id; own.checked = e.target.checked; own.dispatchEvent(new Event('change', { bubbles: true })); }
        return;
    }
    if (e.target.dataset.pshow) { setState(e.target.dataset.pshow, e.target.checked ? null : 'closed'); refresh(); }
});
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    app.querySelectorAll('.p-peek').forEach(p => p.classList.remove('p-peek'));
    const s = states(); let changed = false;
    for (const k of Object.keys(s)) if (s[k] === 'max') { delete s[k]; changed = true; }
    if (changed) { keep('owf.panels', s); refresh(); }
});

const observer = new MutationObserver(() => { clearTimeout(observer.t); observer.t = setTimeout(decorate, 30); });
observer.observe(app, { childList: true, subtree: true });
decorate();
