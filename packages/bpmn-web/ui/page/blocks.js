// A page as blocks (pages-decisions B1): a page is a set of blocks on a grid, each block one panel, by its canonical
// name (panels.json): { "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }. x and y
// count from 0; w columns wide, h rows high (a row as tall as its tallest block). A block may hold several panels, as tabs:
// { "panels": ["scenarios", "report", "history"], ... } (B6), or side by side under one title bar: "together": true (B13). A block's panel is drawn by the page's own code (`draw(name)`:
// its HTML, any classes its styles need, its tab's label, and a count its title bar shows: `count`); a panel the page has no code for is said so. A page says
// which tab of a block is open (`opts.tab(names)`) and what choosing one does (`opts.onTab(name)`).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The page's blocks, their places as numbers (a person's own widths are the columns', not the blocks': tracksOf). */
const sized = (page, cols) => (page.blocks ?? []).map(b => ({ ...b, x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 }));
const place = (b, cols) => `grid-column:${(Number(b.x) || 0) + 1} / span ${Number(b.w) || cols}; grid-row:${(Number(b.y) || 0) + 1} / span ${Number(b.h) || 1}`;

/** The page's blocks drawn into `el`. */
export function drawBlocks(el, page, draw, opts = {}) {
    const cols = Number(page.columns) || 12;
    const blocks = sized(page, cols);
    // the page's header (its title, View ▾): the page's own, above its blocks, not a panel (B19)
    el.innerHTML = `${opts.header ?? ''}<div class="blocks" style="--cols:${cols}">${blocks.map((b, i) => {
        const at = place(b, cols);
        // its right edge resizes it, when another block is beside it
        const edge = blocks.some(o => o !== b && rightNeighbour(b, o)) ? `<span class="blk-resize" data-bi="${i}" title="Drag to make it wider or narrower"></span>` : '';
        const names = Array.isArray(b.panels) ? b.panels : [b.panel];
        const drawn = names.map(n => [n, draw(n)]).filter(([, p]) => p);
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
          <div class="tabs">${drawn.map(([n, q]) => `<button class="${n === on ? 'on' : ''}" data-btab="${esc(n)}">${q.tab ?? esc(n)}</button>`).join('')}</div>
          <div class="tab">${p.html}</div>${edge}</section>`;
    }).join('')}</div>`;
    el.querySelectorAll('[data-btab]').forEach(b => b.onclick = () => opts.onTab?.(b.dataset.btab));
    setTracks(el.querySelector('.blocks'), tracksOf(page, cols));
    el.querySelectorAll('.blk-resize').forEach(h => h.onmousedown = e => resize(e, el, page, blocks, Number(h.dataset.bi), cols));
}

/** `o` starts where `b` ends, in a row `b` is in: it gives or takes the room `b` takes or gives. */
const rightNeighbour = (b, o) => (Number(o.x) || 0) === (Number(b.x) || 0) + (Number(b.w) || 0)
    && (Number(o.y) || 0) < (Number(b.y) || 0) + (Number(b.h) || 1) && (Number(b.y) || 0) < (Number(o.y) || 0) + (Number(o.h) || 1);

/** A page's columns: each person's boundary (a block's right edge dragged) kept as where it is, a share of the width: the
 * columns left of it share that share, those right of it the rest. Blocks keep their columns; only the columns' widths
 * change, so the boundary follows the pointer smoothly, and is kept where it was let go (B17). */
const splitKey = page => `owf.split.${page.skin ?? page.title ?? 'page'}`;
const splitOf = page => { try { return JSON.parse(localStorage.getItem(splitKey(page)) ?? 'null'); } catch { return null; } };
export function tracksOf(page, cols) {
    const sp = splitOf(page);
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
