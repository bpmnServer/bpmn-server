// A page as blocks (pages-decisions B1): a page is a set of blocks on a grid, each block one panel, by its canonical
// name (panels.json): { "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }. x and y
// count from 0; w columns wide, h rows high (a row as tall as its tallest block). A block may hold several panels, as tabs:
// { "panels": ["scenarios", "report", "history"], ... } (B6), or side by side under one title bar: "together": true (B13). A block's panel is drawn by the page's own code (`draw(name)`:
// its HTML, any classes its styles need, and its tab's label); a panel the page has no code for is said so. A page says
// which tab of a block is open (`opts.tab(names)`) and what choosing one does (`opts.onTab(name)`).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Each person's sizes over a page's layout (a block's right edge dragged), kept by the browser: { its panels: { x, w } }.
 * By the block's panels, never its place in the list: a layout changed (a block added, removed, merged) leaves every other
 * block's size its own; a size that no longer fits is dropped (B15). */
const sizesKey = page => `owf.sizes.${page.skin ?? page.title ?? 'page'}`;
const blockId = b => b.panel ?? (b.panels ?? []).join('+');
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + (b.h ?? 1) && b.y < a.y + (a.h ?? 1);
/** The page's blocks with this person's sizes, when they fit: each inside the grid, no two over each other. */
function sized(page, cols) {
    const mine = sizesOf(page), num = b => ({ ...b, x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 });
    const own = (page.blocks ?? []).map(b => {
        const m = mine[blockId(b)];
        const ok = m && Number.isInteger(m.x) && Number.isInteger(m.w) && m.x >= 0 && m.w >= 1 && m.x + m.w <= cols;
        return num(ok ? { ...b, x: m.x, w: m.w } : b);
    });
    const clash = own.some((a, i) => own.some((b, k) => k > i && overlap(a, b)));
    return clash ? (page.blocks ?? []).map(num) : own;
}
const sizesOf = page => { try { return JSON.parse(localStorage.getItem(sizesKey(page)) ?? '{}'); } catch { return {}; } };
const place = (b, cols) => `grid-column:${(Number(b.x) || 0) + 1} / span ${Number(b.w) || cols}; grid-row:${(Number(b.y) || 0) + 1} / span ${Number(b.h) || 1}`;

/** The page's blocks drawn into `el`. */
export function drawBlocks(el, page, draw, opts = {}) {
    const cols = Number(page.columns) || 12;
    const blocks = sized(page, cols);
    el.innerHTML = `<div class="blocks" style="--cols:${cols}">${blocks.map((b, i) => {
        const at = place(b, cols);
        // its right edge resizes it, when another block is beside it
        const edge = blocks.some(o => o !== b && rightNeighbour(b, o)) ? `<span class="blk-resize" data-bi="${i}" title="Drag to make it wider or narrower"></span>` : '';
        const names = Array.isArray(b.panels) ? b.panels : [b.panel];
        const drawn = names.map(n => [n, draw(n)]).filter(([, p]) => p);
        if (!drawn.length) return `<section class="blk blk-missing" data-panel="${esc(names[0])}" data-block="${i}" style="${at}"><p class="muted pad">No panel <code>${esc(names.join(', '))}</code> on this page.</p></section>`;
        if (drawn.length === 1 && !Array.isArray(b.panels)) { const [n, p] = drawn[0];
            return `<section class="blk ${p.cls ?? ''}" data-panel="${esc(n)}" data-block="${i}" style="${at}">${p.html}${edge}</section>`; }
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
    el.querySelectorAll('.blk-resize').forEach(h => h.onmousedown = e => resize(e, el, page, blocks, Number(h.dataset.bi), cols));
}

/** `o` starts where `b` ends, in a row `b` is in: it gives or takes the room `b` takes or gives. */
const rightNeighbour = (b, o) => (Number(o.x) || 0) === (Number(b.x) || 0) + (Number(b.w) || 0)
    && (Number(o.y) || 0) < (Number(b.y) || 0) + (Number(b.h) || 1) && (Number(b.y) || 0) < (Number(o.y) || 0) + (Number(o.h) || 1);

/** A block's right edge dragged: its width in columns (at least 1), its neighbours' the other way; kept for this person. */
function resize(e, el, page, blocks, i, cols) {
    e.preventDefault(); e.stopPropagation();
    const grid = el.querySelector('.blocks'), b = blocks[i], x0 = e.clientX;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0, step = (grid.clientWidth + gap) / cols;
    const next = blocks.map((o, k) => [o, k]).filter(([o]) => o !== b && rightNeighbour(b, o));
    const w0 = Number(b.w) || 1, room = Math.min(...next.map(([o]) => (Number(o.w) || 1) - 1));
    let d = 0;
    document.body.classList.add('resizing');
    const show = () => {
        el.querySelector(`[data-block="${i}"]`).style.cssText = place({ ...b, w: w0 + d }, cols);
        for (const [o, k] of next) el.querySelector(`[data-block="${k}"]`).style.cssText = place({ ...o, x: (Number(o.x) || 0) + d, w: (Number(o.w) || 1) - d }, cols);
    };
    const move = m => { const want = Math.round((m.clientX - x0) / step); d = Math.max(1 - w0, Math.min(room, want)); show(); };
    const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing');
        if (!d) return;
        const mine = sizesOf(page);
        mine[blockId(b)] = { x: Number(b.x) || 0, w: w0 + d };
        for (const [o] of next) mine[blockId(o)] = { x: (Number(o.x) || 0) + d, w: (Number(o.w) || 1) - d };
        try { localStorage.setItem(sizesKey(page), JSON.stringify(mine)); } catch { }
        b.w = w0 + d; for (const [o] of next) { o.x = (Number(o.x) || 0) + d; o.w = (Number(o.w) || 1) - d; }
        window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
}
