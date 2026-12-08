// The page designer (docs/design/pages-decisions.md B3, B26): an administrator lays out a page for everyone. View ▾ →
// Design this page… opens a bar over the live page: add a panel (a new block, or a tab of the chosen one), and for the
// chosen block move it, its width and height, its panels as tabs or side by side, remove it; a block dragged onto
// another swaps with it. Every change is checked before it is made (inside the grid, no two blocks over each other) and
// the page drawn again with its real panels. Save writes it for everyone (PUT /ui/page/<name>.json: the application's
// pages/<name>.page.json); Discard drops the changes; Product layout takes the page back to the product's. While
// designing, a person's own places and widths are set aside: the page as everyone gets it.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REGISTRY = await fetch(new URL('panels.json', import.meta.url)).then(r => r.json()).catch(() => ({ panels: {} }));
const me = await fetch('data/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));

/** The CSRF token the server checks on a change (the _csrf cookie, sent as x-csrf-token, as public/javascripts/csrf.js does). */
const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');
const D = window.owfDesign = { admin: me.admin === true, on: false, work: null, saved: null, sel: null, note: '' };
const idOf = b => b.panel ?? (b.panels ?? []).join('+');
const copy = v => JSON.parse(JSON.stringify(v));
const cols = () => Number(D.work?.columns) || 12;
const num = b => ({ x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols(), h: Number(b.h) || 1 });
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** What is wrong with these blocks, or nothing. */
function wrong(blocks) {
    for (const [i, b] of blocks.entries()) {
        const p = num(b);
        if (p.x < 0 || p.y < 0 || p.w < 1 || p.h < 1 || p.x + p.w > cols()) return `${title(b)} would leave the grid`;
        for (const [k, o] of blocks.entries()) if (k > i && over(p, num(o))) return `${title(b)} would be over ${title(o)}`;
    }
    return '';
}
const title = b => (b.panels ?? [b.panel]).map(n => REGISTRY.panels?.[n]?.title ?? n).join(' · ');

/** A change to the blocks: made only if the page stays whole; the page drawn again. */
function change(fn, say = '') {
    const next = copy(D.work.blocks);
    fn(next);
    const bad = wrong(next);
    D.note = bad ? `Not done: ${bad}.` : say;
    if (!bad) { D.work.blocks = next; window.owfPage.set({ ...window.owfPage.page, ...D.work }); }
    bar();
}

D.start = () => {
    if (!D.admin || !window.owfPage?.page?.blocks) return;
    D.on = true; D.saved = copy(window.owfPage.page); D.work = { columns: Number(D.saved.columns) || 12, blocks: copy(D.saved.blocks) };
    D.sel = null; D.note = 'Choose a block (a click on it), or add a panel.';
    document.body.classList.add('designing');
    window.owfPage.set({ ...window.owfPage.page });
    bar();
};
D.stop = () => { D.on = false; document.body.classList.remove('designing'); document.getElementById('designbar')?.remove(); window.owfPage.set({ ...window.owfPage.page }); };
D.swap = (a, b) => change(bs => { const pa = num(bs[a]), pb = num(bs[b]); Object.assign(bs[a], pb); Object.assign(bs[b], pa); D.sel = b; }, `${title(D.work.blocks[a])} and ${title(D.work.blocks[b])} swapped.`);

/** The design bar: the page, adding a panel, the chosen block's changes, Save, Discard, Product layout, JSON. */
function bar() {
    let el = document.getElementById('designbar');
    if (!el) { el = document.createElement('div'); el.id = 'designbar'; document.body.prepend(el); }
    const on = new Set(D.work.blocks.flatMap(b => b.panels ?? [b.panel]));
    const drawn = new Set(window.owfPage.panels());
    const b = D.sel !== null ? D.work.blocks[D.sel] : null, p = b ? num(b) : null;
    const changed = JSON.stringify(D.work.blocks) !== JSON.stringify(D.saved.blocks);
    const open = el.querySelector('details.dadd')?.open ?? false, json = el.querySelector('details.djson')?.open ?? false;
    el.innerHTML = `<b>Designing: ${esc(window.owfPage.page.title ?? window.owfPage.name)}</b> <span class="dmuted">the layout everyone gets</span>
      <details class="dadd" ${open ? 'open' : ''}><summary>+ Add panel ▾</summary><div class="dmenu">
        ${Object.entries(REGISTRY.panels ?? {}).map(([n, r]) => `<div class="drow ${on.has(n) ? 'don' : ''}">
          <span title="${esc(r.about)}">${esc(r.title)} <code>${esc(n)}</code>${on.has(n) ? ' <i>on the page</i>' : ''}${drawn.has(n) ? '' : ' <i class="dno">not drawn by this page yet</i>'}</span>
          <button data-dadd="${esc(n)}" ${on.has(n) ? 'disabled' : ''} title="${on.has(n) ? 'On the page already: a panel is on a page once' : 'A new block, full width, at the bottom'}">New block</button>
          <button data-dtab="${esc(n)}" ${b && !on.has(n) ? '' : 'disabled'} title="A tab of the chosen block">As a tab</button></div>`).join('')}
      </div></details>
      ${b ? `<span class="dsel">${esc(title(b))}</span>
        <span class="dgrp" title="Its place"><button data-dmove="-1,0">◀</button><button data-dmove="1,0">▶</button><button data-dmove="0,-1">▲</button><button data-dmove="0,1">▼</button></span>
        <span class="dgrp" title="Its width: ${p.w} of ${cols()} columns"><button data-dsize="-1,0">− wide</button><b>${p.w}</b><button data-dsize="1,0">+ wide</button></span>
        <span class="dgrp" title="Its height: ${p.h} row(s)"><button data-dsize="0,-1">− tall</button><b>${p.h}</b><button data-dsize="0,1">+ tall</button></span>
        ${b.panels?.length > 1 ? `<button data-dkind>${b.together ? 'As tabs' : 'Side by side'}</button><button data-dtakeout title="The last panel out of this block">Take out ${esc(REGISTRY.panels?.[b.panels.at(-1)]?.title ?? b.panels.at(-1))}</button>` : ''}
        <button data-dremove class="ddanger">Remove</button>` : '<span class="dmuted">No block chosen</span>'}
      <span class="dright">
        <button data-dsave class="dprimary" ${changed ? '' : 'disabled'}>Save for everyone</button>
        <button data-ddiscard>${changed ? 'Discard' : 'Done'}</button>
        <button data-dproduct title="The product's layout for this page (the application's taken away)">Product layout</button>
        <details class="djson" ${json ? 'open' : ''}><summary>JSON</summary><pre>${esc(JSON.stringify(D.work, null, 2))}</pre></details></span>
      <div class="dnote">${esc(D.note)}</div>`;
    document.querySelectorAll('.blocks > .blk').forEach(x => x.classList.toggle('dselected', Number(x.dataset.block) === D.sel));
}

// a click on a block chooses it (its bar's fold and maximize wait while designing); the bar's buttons do the rest
window.addEventListener('click', async e => {
    if (!D.on) return;
    const t = e.target;
    const blk = t.closest?.('.blocks > .blk');
    if (blk && !t.closest('#designbar')) { e.preventDefault(); e.stopPropagation(); D.sel = Number(blk.dataset.block); D.note = ''; return bar(); }
    if (!t.closest?.('#designbar')) return;
    const at = D.sel, B = () => D.work.blocks;
    const bottom = () => Math.max(0, ...B().map(x => num(x).y + num(x).h));
    if (t.dataset.dadd) change(bs => { bs.push({ panel: t.dataset.dadd, x: 0, y: bottom(), w: cols() }); D.sel = bs.length - 1; }, `${t.dataset.dadd} added at the bottom.`);
    else if (t.dataset.dtab && at !== null) change(bs => { const x = bs[at]; const names = [...new Set([...(x.panels ?? [x.panel]), t.dataset.dtab])]; delete x.panel; x.panels = names; }, `${t.dataset.dtab} is a tab of the chosen block.`);
    else if (t.dataset.dmove && at !== null) { const [dx, dy] = t.dataset.dmove.split(',').map(Number); change(bs => { const p = num(bs[at]); bs[at].x = p.x + dx; bs[at].y = p.y + dy; }); }
    else if (t.dataset.dsize && at !== null) { const [dw, dh] = t.dataset.dsize.split(',').map(Number); change(bs => { const p = num(bs[at]); bs[at].w = p.w + dw; bs[at].h = p.h + dh; if (bs[at].h === 1) delete bs[at].h; }); }
    else if ('dkind' in t.dataset && at !== null) change(bs => { if (bs[at].together) delete bs[at].together; else bs[at].together = true; });
    else if ('dtakeout' in t.dataset && at !== null) change(bs => { const x = bs[at]; const out = x.panels.pop(); if (x.panels.length === 1) { x.panel = x.panels[0]; delete x.panels; delete x.together; } bs.push({ panel: out, x: 0, y: bottom(), w: cols() }); }, 'Taken out, at the bottom.');
    else if ('dremove' in t.dataset && at !== null) change(bs => { bs.splice(at, 1); D.sel = null; }, 'Removed.');
    else if ('dsave' in t.dataset) {
        const res = await fetch(`${window.owfPage.name}.json`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify(D.work) });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { D.saved = copy(body); D.work.blocks = copy(body.blocks); D.note = 'Saved: everyone gets this layout.'; window.owfPage.set(body); }
        else D.note = `Not saved: ${body.error ?? res.status}`;
        bar();
    }
    else if ('ddiscard' in t.dataset) { window.owfPage.set(copy(D.saved)); D.stop(); }
    else if ('dproduct' in t.dataset) {
        if (!confirm('Take this page back to the product\'s layout, for everyone?')) return;
        const res = await fetch(`${window.owfPage.name}.json`, { method: 'DELETE', credentials: 'same-origin', headers: { 'x-csrf-token': csrf() } });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { D.saved = copy(body); D.work = { columns: Number(body.columns) || 12, blocks: copy(body.blocks) }; D.sel = null; D.note = 'Back to the product\'s layout.'; window.owfPage.set(body); }
        else D.note = `Not done: ${body.error ?? res.status}`;
        bar();
    }
}, true);
// while designing, a block's bar is not folded or maximized by a double click either
window.addEventListener('dblclick', e => { if (D.on && e.target.closest?.('.blocks > .blk')) { e.preventDefault(); e.stopPropagation(); } }, true);
// the page drawn again (a change, a hash): the chosen block shown chosen
new MutationObserver(() => { if (D.on) document.querySelectorAll('.blocks > .blk').forEach(x => x.classList.toggle('dselected', Number(x.dataset.block) === D.sel)); })
    .observe(document.getElementById('app'), { childList: true });
// opened to design (?design=1: the page customizer's Design), for an administrator: the designer at once, the page drawn first
if (new URLSearchParams(location.search).get('design') === '1' && D.admin) {
    const begin = () => window.owfPage?.page?.blocks ? D.start() : setTimeout(begin, 200);
    begin();
}
