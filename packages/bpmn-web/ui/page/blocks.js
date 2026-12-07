// A page as blocks (pages-decisions B1): a page is a set of blocks on a grid, each block one panel, by its canonical
// name (panels.json): { "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }. x and y
// count from 0; w columns wide, h rows high (a row as tall as its tallest block). A block's panel is drawn by the page's
// own code (`draw(name)`: its HTML, and any classes its styles need); a panel the page has no code for is said so.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The page's blocks drawn into `el`. */
export function drawBlocks(el, page, draw) {
    const cols = Number(page.columns) || 12;
    el.innerHTML = `<div class="blocks" style="--cols:${cols}">${(page.blocks ?? []).map((b, i) => {
        const p = draw(b.panel);
        const place = `grid-column:${(Number(b.x) || 0) + 1} / span ${Number(b.w) || cols}; grid-row:${(Number(b.y) || 0) + 1} / span ${Number(b.h) || 1}`;
        if (!p) return `<section class="blk blk-missing" data-panel="${esc(b.panel)}" data-block="${i}" style="${place}"><p class="muted pad">No panel <code>${esc(b.panel)}</code> on this page.</p></section>`;
        return `<section class="blk ${p.cls ?? ''}" data-panel="${esc(b.panel)}" data-block="${i}" style="${place}">${p.html}</section>`;
    }).join('')}</div>`;
}
