// A page as blocks (pages-decisions B1): a page is a set of blocks on a grid, each block one panel, by its canonical
// name (panels.json): { "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }. x and y
// count from 0; w columns wide, h rows high (a row as tall as its tallest block). A block may hold several panels, as tabs:
// { "panels": ["scenarios", "report", "history"], ... } (B6), or side by side under one title bar: "together": true (B13). A block's panel is drawn by the page's own code (`draw(name)`:
// its HTML, any classes its styles need, its tab's label, and a count its title bar shows: `count`); a panel the page has no code for is said so. A page says
// which tab of a block is open (`opts.tab(names)`) and what choosing one does (`opts.onTab(name)`).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the panels' titles (panels.json), for a tab's label when its page gives none
const REG = await fetch(new URL('panels.json', import.meta.url)).then(r => r.json()).catch(() => ({ panels: {} }));
const label = n => !n ? 'Empty' : esc(REG.panels?.[n]?.title ?? n);

/** A block's identity: its panels (never its place in the page's list). */
const blockId = b => b.panel ?? flat(b).join('+');
/** Every panel of a block: its tabs' (a tab a panel, or a group of panels: { panels, dir }: B41). */
const leaves = x => x && typeof x === 'object' && Array.isArray(x.panels) ? x.panels.flatMap(leaves) : [partName(x)];
export const flat = b => (Array.isArray(b.panels) ? b.panels : [b.panel]).flatMap(leaves);
/** A block inside a split tab (B43): its panel's name, or { panel, controls }. */
export const partName = p => p && typeof p === 'object' ? p.panel ?? '' : p ?? '';
const offOf = c => Object.keys(c ?? {}).filter(k => c[k] === false).join(' ');
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Each person's places (blocks moved by their title bar, B23), kept by the browser: { block: { x, y, w, h } }. */
const placesKey = page => `owf.places.${page.skin ?? page.title ?? 'page'}`;
const placesOf = page => { try { return JSON.parse(localStorage.getItem(placesKey(page)) ?? 'null'); } catch { return null; } };
/** The page's blocks, their places as numbers: this person's places when they are the page's very blocks, each inside
 * the grid, no two over each other; else the page's own (a layout changed since: its places, never a mix). */
function sized(page, cols) {
    const own = (page.blocks ?? []).map(b => ({ ...b, x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 }));
    const mine = window.owfDesign?.on ? null : placesOf(page);
    if (!mine || Object.keys(mine).length !== own.length || !own.every(b => mine[blockId(b)])) return own;
    const moved = own.map(b => ({ ...b, ...mine[blockId(b)] }));
    const fits = moved.every(b => [b.x, b.y, b.w, b.h].every(Number.isInteger) && b.x >= 0 && b.w >= 1 && b.h >= 1 && b.x + b.w <= cols)
        && !moved.some((a, i) => moved.some((b, k) => k > i && overlap(a, b)));
    return fits ? moved : own;
}
const place = (b, cols) => `grid-column:${(Number(b.x) || 0) + 1} / span ${Number(b.w) || cols}; grid-row:${(Number(b.y) || 0) + 1} / span ${Number(b.h) || 1}`;

/** The page's blocks drawn into `el`. */
export function drawBlocks(el, page, draw, opts = {}) {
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
                const id = leaves(g).join('+'), mine = tsizesOf(page)[id], sizes = Array.isArray(mine) && mine.length === kids.length ? mine : Array.isArray(g.sizes) && g.sizes.length === kids.length ? g.sizes : null;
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
        const places = Object.fromEntries(blocks.map(b => [blockId(b), { x: b.x, y: b.y, w: b.w, h: b.h }]));
        const a = blockId(blocks[from]), b = blockId(blocks[to]);
        [places[a], places[b]] = [places[b], places[a]];
        try { localStorage.setItem(placesKey(page), JSON.stringify(places)); } catch { }
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
}

/** `o` starts where `b` ends, in a row `b` is in: it gives or takes the room `b` takes or gives. */
const rightNeighbour = (b, o) => (Number(o.x) || 0) === (Number(b.x) || 0) + (Number(b.w) || 0)
    && (Number(o.y) || 0) < (Number(b.y) || 0) + (Number(b.h) || 1) && (Number(b.y) || 0) < (Number(o.y) || 0) + (Number(o.h) || 1);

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
    const widths = kids.map(k => k.getBoundingClientRect().width), total = widths.reduce((t, w) => t + w, 0);
    let now = widths;
    document.body.classList.add('resizing');
    const move = m => {
        const d = Math.max(60 - widths[j], Math.min(widths[j + 1] - 60, m.clientX - x0));
        now = widths.map((w, k) => k === j ? w + d : k === j + 1 ? w - d : w);
        tg.style.gridTemplateColumns = now.map(w => `minmax(0, ${(w / total * kids.length).toFixed(3)}fr)`).join(' ');
    };
    const up = () => {
        removeEventListener('mousemove', move); removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        const all = tsizesOf(page); all[tg.dataset.tg] = now.map(w => Number((w / total * kids.length).toFixed(3)));
        try { localStorage.setItem(tsizesKey(page), JSON.stringify(all)); } catch { }
    };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
}
const splitKey = page => `owf.split.${page.skin ?? page.title ?? 'page'}`;
const splitOf = page => { try { return JSON.parse(localStorage.getItem(splitKey(page)) ?? 'null'); } catch { return null; } };
export function tracksOf(page, cols) {
    const sp = window.owfDesign?.on ? null : splitOf(page);
    if (!sp || !(sp.k > 0 && sp.k < cols && sp.r > 0.05 && sp.r < 0.95)) return Array(cols).fill('minmax(0, 1fr)');
    const left = (100 * sp.r / sp.k).toFixed(4), right = (100 * (1 - sp.r) / (cols - sp.k)).toFixed(4);
    return Array.from({ length: cols }, (_, c) => `minmax(0, ${c < sp.k ? left : right}fr)`);
}
const setTracks = (grid, tracks) => { grid.dataset.tracks = JSON.stringify(tracks); grid.style.gridTemplateColumns = tracks.join(' '); };

/** A block's right edge dragged: the boundary there follows the pointer (between a tenth and nine tenths of the page). */
function resize(e, el, page, blocks, i, cols) {
    e.preventDefault(); e.stopPropagation();
    const grid = el.querySelector('.blocks'), b = blocks[i], k = (Number(b.x) || 0) + (Number(b.w) || 1);
    const box = grid.getBoundingClientRect();
    let r = null;
    document.body.classList.add('resizing');
    const move = m => {
        r = Math.max(0.1, Math.min(0.9, (m.clientX - box.left) / box.width));
        const left = (100 * r / k).toFixed(4), right = (100 * (1 - r) / (cols - k)).toFixed(4);
        setTracks(grid, Array.from({ length: cols }, (_, c) => `minmax(0, ${c < k ? left : right}fr)`));
    };
    const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        if (r === null) return;
        try { localStorage.setItem(splitKey(page), JSON.stringify({ k, r: Number(r.toFixed(4)) })); } catch { }
        window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
}
