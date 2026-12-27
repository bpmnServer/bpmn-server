// A page as blocks (pages-decisions B1): a page is a set of blocks on a grid, each block one panel, by its canonical
// name (panels.json): { "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }. x and y
// count from 0; w columns wide, h rows high (a row as tall as its tallest block). A block may hold several panels, as tabs:
// { "panels": ["scenarios", "report", "history"], ... } (B6), or side by side under one title bar: "together": true (B13). A block's panel is drawn by the page's own code (`draw(name)`:
// its HTML, any classes its styles need, its tab's label, and a count its title bar shows: `count`); a panel the page has no code for is said so. A page says
// which tab of a block is open (`opts.tab(names)`) and what choosing one does (`opts.onTab(name)`).
// the layout as data (blocks, places, splits, a person's sizes): layout.js; here it is drawn and its edges wired
import { partName, flat, blockId, personal, swapPlaces, place, rightNeighbour, tracks, boundary, boundaryTracks, shareRoom, weights, groupSizes, withoutPanelsOff } from './layout.js';
export { flat, partName };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the panels' titles (panels.json), for a tab's label when its page gives none
const REG = await fetch(new URL('panels.json', import.meta.url)).then(r => r.json()).catch(() => ({ panels: {} }));
const label = n => !n ? 'Empty' : esc(REG.panels?.[n]?.title ?? n);

/** Every panel of a tab (a tab a panel, or a group of panels: { panels, dir }: B41). */
const leaves = x => x && typeof x === 'object' && Array.isArray(x.panels) ? x.panels.flatMap(leaves) : [partName(x)];
const offOf = c => Object.keys(c ?? {}).filter(k => c[k] === false).join(' ');
/** Each person's places (blocks moved by their title bar, B23), kept by the browser: { block: { x, y, w, h } }. */
const placesKey = page => `owf.places.${page.skin ?? page.title ?? 'page'}`;
const placesOf = page => { try { return JSON.parse(localStorage.getItem(placesKey(page)) ?? 'null'); } catch { return null; } };
/** The page's blocks, their places as numbers: this person's places when they are the page's very blocks, each inside
 * the grid, no two over each other; else the page's own (a layout changed since: its places, never a mix). */
const sized = (page, cols) => personal(page.blocks, window.owfDesign?.on ? null : placesOf(page), cols);

/** The page's blocks drawn into `el`. */
export function drawBlocks(el, page, draw, opts = {}) {
    page = withoutPanelsOff(page);
    const cols = Number(page.columns) || 12;
    const blocks = sized(page, cols);
    // the page's header (its title, View ▾): the page's own, above its blocks, not a panel (B19)
    el.innerHTML = `${opts.header ?? ''}<div class="blocks" style="--cols:${cols}">${blocks.map((b, i) => {
        const at = place(b, cols);
        // its right edge resizes it, when another block is beside it
        // its right edge resizes it (when another block is beside it), its bottom edge its height (B53), unless the page turned them off
        const edge = (b.resize?.w !== false && blocks.some(o => o !== b && rightNeighbour(b, o)) ? `<span class="blk-resize" data-bi="${i}" title="Drag to make it wider or narrower"></span>` : '')
            + (b.resize?.h !== false ? `<span class="blk-resize-h" data-bi="${i}" title="Drag to make it taller or shorter"></span>` : '');
        const names = flat(b);
        // a tab is a panel, or a group of panels side by side (or one above the other: dir 'column'), drawn together
        // an empty place (B42: '' or none) is a container: its room kept, nothing in it
        const drawOne = n => !n ? { html: '<div class="pcontainer"></div>', cls: 'blk-container' } : draw(n);
        const all = (Array.isArray(b.panels) ? b.panels : [b.panel]).map(x => {
            if (!x || typeof x !== 'object') return [x ?? '', drawOne(x)];
            if (!Array.isArray(x.panels)) return [partName(x), drawOne(partName(x))];
            // a split tab: its blocks, each filled by its panel, each a block as the page's (its own bar, its controls:
            // panels.js); a block split into 2 again holds blocks (B46)
            const leaf = p => { const n = partName(p), q = drawOne(n); if (!q) return null; const off = offOf(p?.controls);
                return { key: n, tab: q.tab ?? label(n), count: q.count, cls: q.cls ?? '', html: `<section class="blk blk-inner tpart ${q.cls ?? ''}" data-panel="${esc(n)}" data-part="${esc(n)}" ${q.count != null ? `data-count="${esc(q.count)}"` : ''} ${off ? `data-off="${off}"` : ''}>${q.html}</section>` }; };
            const group = g => { const kids = g.panels.map(p => p && typeof p === 'object' && Array.isArray(p.panels) ? group(p) : leaf(p)).filter(Boolean);
                if (!kids.length) return null;
                // its blocks side by side: each resized by its right edge, as the page's blocks are (B50), the person's sizes kept
                const id = leaves(g).join('+'), sizes = groupSizes(tsizesOf(page)[id], g.sizes, kids.length);
                const row = g.dir !== 'column', edge = j => row && j < kids.length - 1 ? `<span class="blk-resize tresize" data-ti="${j}" title="Drag to make it wider or narrower"></span>` : '';
                return { key: kids[0].key, tab: kids.map(k => k.tab).join(' · '), count: kids[0].count, cls: kids.map(k => k.cls).join(' '),
                    html: `<div class="together tgroup ${row ? '' : 'col'}" data-tg="${esc(id)}" ${sizes ? `style="grid-template-${row ? 'columns' : 'rows'}: ${sizes.map(w => `minmax(0, ${Number(w)}fr)`).join(' ')}"` : ''}>${kids.map((k, j) => k.html.replace(/<\/(section|div)>$/, `${edge(j)}</$1>`)).join('')}</div>` }; };
            const r = group(x);
            return r ? [r.key, { html: r.html, cls: r.cls, count: r.count, tab: r.tab }] : [leaves(x)[0], false];
        }), drawn = all.filter(([, p]) => p);
        // a panel with nothing to show now (false: no run chosen) leaves no block; one this page has no code for says so
        // while designing it is a placeholder, to be placed like any block (B27: shown only when it has something)
        if (!drawn.length && all.every(([, p]) => p === false)) return window.owfDesign?.on
            ? `<section class="blk blk-idle" data-panel="${esc(names[0])}" ${Array.isArray(b.panels) ? `data-panels="${esc(names.join(' '))}"` : ''} data-block="${i}" style="${at}"><p class="muted pad">Shown when there is something to show (${esc(names.join(', '))}: a case chosen, a run open).</p></section>` : '';
        if (!drawn.length) return `<section class="blk blk-missing" data-panel="${esc(names[0])}" data-block="${i}" style="${at}"><p class="muted pad">No panel <code>${esc(names.join(', '))}</code> on this page.</p></section>`;
        if (drawn.length === 1 && !Array.isArray(b.panels)) { const [n, p] = drawn[0];
            return `<section class="blk ${p.cls ?? ''}" data-panel="${esc(n)}" data-block="${i}" ${p.count != null ? `data-count="${esc(p.count)}"` : ''} style="${at}">${p.html}${edge}</section>`; }
        // together (`"together": true`): the panels side by side in the one block, under one title bar
        if (b.together) return `<section class="blk blk-together" data-panel="${esc(drawn[0][0])}" data-panels="${esc(drawn.map(([n]) => n).join(' '))}" data-block="${i}" style="${at}">
          <div class="together">${drawn.map(([n, q]) => `<div class="tpart ${q.cls ?? ''}" data-part="${esc(n)}">${q.html}</div>`).join('')}</div>${edge}</section>`;
        // tabs: the one open drawn, the others their labels
        const open = opts.tab?.(drawn.map(([n]) => n)) ?? drawn[0][0];
        const [on, p] = drawn.find(([n]) => n === open) ?? drawn[0];
        return `<section class="blk blk-tabs ${p.cls ?? ''}" data-panel="${esc(on)}" data-panels="${esc(drawn.map(([n]) => n).join(' '))}" data-block="${i}" style="${at}">
          <div class="tabs">${drawn.map(([n, q]) => `<button class="${n === on ? 'on' : ''}" data-btab="${esc(n)}">${q.tab ?? label(n)}</button>`).join('')}</div>
          <div class="tab">${p.html}</div>${edge}</section>`;
    }).join('')}</div>`;
    // the bar and controls a block has turned off (B37: controls { bar, autoHide, max, min, close: false }), for panels.js
    // its size (B53): as tall as its contents; a height a person gave it (its bottom edge), kept by the browser
    const heights = heightsOf(page);
    el.querySelectorAll('.blocks > .blk').forEach(x => { const b = blocks[Number(x.dataset.block)]; if (b?.fit) x.classList.add('blk-fit');
        const hh = b && b.resize?.h !== false ? heights[blockId(b)] : null; if (hh) { x.style.height = `${hh}px`; x.classList.add('blk-sized'); } });
    el.querySelectorAll('.blk-resize-h').forEach(h => h.onmousedown = e => hresize(e, page, blocks[Number(h.dataset.bi)], h.closest('.blk')));
    el.querySelectorAll('.blocks > .blk').forEach(x => { const c = blocks[Number(x.dataset.block)]?.controls ?? {}; const off = Object.keys(c).filter(k => c[k] === false); if (off.length) x.dataset.off = off.join(' '); });
    el.querySelectorAll('[data-btab]').forEach(b => b.onclick = () => opts.onTab?.(b.dataset.btab));
    setTracks(el.querySelector('.blocks'), tracksOf(page, cols));
    el.querySelectorAll('.blk-resize:not(.tresize)').forEach(h => h.onmousedown = e => resize(e, el, page, blocks, Number(h.dataset.bi), cols));
    el.querySelectorAll('.tresize').forEach(h => h.onmousedown = e => tresize(e, page, h));
    el._blocks = { page, blocks };
    if (!el._moving) { el._moving = true; movable(el); }
}

/** A block's title bar dragged onto another block: the two swap places (each takes the other's place and size: the page
 * stays whole, nothing over anything); kept for this person; the page drawn again. */
function movable(el) {
    let from = null;
    const target = e => e.target.closest?.('.blocks > .blk');
    el.addEventListener('dragstart', e => {
        const bar = e.target.closest?.('.blk > .pctl'); if (!bar) return;
        from = Number(bar.parentElement.dataset.block);
        e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from));
        bar.parentElement.classList.add('blk-moving');
    });
    el.addEventListener('dragend', () => { from = null; el.querySelectorAll('.blk-moving, .blk-drop').forEach(b => b.classList.remove('blk-moving', 'blk-drop')); });
    el.addEventListener('dragover', e => {
        const t = target(e); if (from === null || !t || Number(t.dataset.block) === from) return;
        e.preventDefault(); el.querySelectorAll('.blk-drop').forEach(b => b !== t && b.classList.remove('blk-drop')); t.classList.add('blk-drop');
    });
    el.addEventListener('dragleave', e => { const t = target(e); if (t && !t.contains(e.relatedTarget)) t.classList.remove('blk-drop'); });
    el.addEventListener('drop', e => {
        const t = target(e); if (from === null || !t) return;
        e.preventDefault();
        const to = Number(t.dataset.block), { page, blocks } = el._blocks;
        if (to === from || !blocks[from] || !blocks[to]) return;
        if (window.owfDesign?.on) return window.owfDesign.swap(from, to);
        const places = swapPlaces(blocks, from, to);
        try { localStorage.setItem(placesKey(page), JSON.stringify(places)); } catch { }
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
}


/** A page's columns: each person's boundary (a block's right edge dragged) kept as where it is, a share of the width: the
 * columns left of it share that share, those right of it the rest. Blocks keep their columns; only the columns' widths
 * change, so the boundary follows the pointer smoothly, and is kept where it was let go (B17). */
// the blocks of a split tab, sized by each person (B50): their sizes by the group (its panels), this browser's
// a block's height given by a person (its bottom edge dragged, B53), by the block, this browser's
const heightsKey = page => `owf.heights.${page.skin ?? page.title ?? 'page'}`;
const heightsOf = page => { try { return JSON.parse(localStorage.getItem(heightsKey(page)) ?? '{}') ?? {}; } catch { return {}; } };
function hresize(e, page, b, blk) {
    e.preventDefault(); e.stopPropagation();
    const y0 = e.clientY, h0 = blk.getBoundingClientRect().height;
    let now = h0;
    document.body.classList.add('resizing');
    const move = m => { now = Math.max(60, h0 + m.clientY - y0); blk.style.height = `${now}px`; blk.classList.add('blk-sized'); };
    const up = () => {
        removeEventListener('mousemove', move); removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        const all = heightsOf(page); all[blockId(b)] = Math.round(now);
        try { localStorage.setItem(heightsKey(page), JSON.stringify(all)); } catch { }
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
}
const tsizesKey = page => `owf.tsizes.${page.skin ?? page.title ?? 'page'}`;
const tsizesOf = page => { try { return JSON.parse(localStorage.getItem(tsizesKey(page)) ?? '{}') ?? {}; } catch { return {}; } };
/** A block of a split tab resized by its right edge: it and the block after it share their room. */
function tresize(e, page, h) {
    e.preventDefault(); e.stopPropagation();
    const tg = h.closest('.tgroup'), kids = [...tg.children], j = Number(h.dataset.ti), x0 = e.clientX;
    const widths = kids.map(k => k.getBoundingClientRect().width);
    let now = widths;
    document.body.classList.add('resizing');
    const move = m => {
        now = shareRoom(widths, j, m.clientX - x0);
        tg.style.gridTemplateColumns = weights(now).map(w => `minmax(0, ${w}fr)`).join(' ');
    };
    const up = () => {
        removeEventListener('mousemove', move); removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        const all = tsizesOf(page); all[tg.dataset.tg] = weights(now);
        try { localStorage.setItem(tsizesKey(page), JSON.stringify(all)); } catch { }
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
}
const splitKey = page => `owf.split.${page.skin ?? page.title ?? 'page'}`;
const splitOf = page => { try { return JSON.parse(localStorage.getItem(splitKey(page)) ?? 'null'); } catch { return null; } };
export const tracksOf = (page, cols) => tracks(cols, window.owfDesign?.on ? null : splitOf(page));
const setTracks = (grid, tracks) => { grid.dataset.tracks = JSON.stringify(tracks); grid.style.gridTemplateColumns = tracks.join(' '); };

/** A block's right edge dragged: the boundary there follows the pointer (between a tenth and nine tenths of the page). */
function resize(e, el, page, blocks, i, cols) {
    e.preventDefault(); e.stopPropagation();
    const grid = el.querySelector('.blocks'), b = blocks[i], k = (Number(b.x) || 0) + (Number(b.w) || 1);
    const box = grid.getBoundingClientRect();
    let r = null;
    document.body.classList.add('resizing');
    const move = m => {
        r = boundary((m.clientX - box.left) / box.width);
        setTracks(grid, boundaryTracks(cols, k, r));
    };
    const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        if (r === null) return;
        try { localStorage.setItem(splitKey(page), JSON.stringify({ k, r: Number(r.toFixed(4)) })); } catch { }
        window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
}
