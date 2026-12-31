// From the MDE repository (packages/pages/src/from-grid.js at 50da57af), where it was written; the framework's copy now.
// An OWF page (bpmn-server ui/page/pages/*.page.json: blocks on a 12-column grid) as one tree (docs/layout.md): the grid
// cut into rows where no block spans the line, each row into columns the same way, again inside each. A row is as tall as
// its contents ("auto"); columns keep their widths as shares. Tabs, panels together and splits inside a block carry over.
let n = 0;
const gid = () => 'g' + (++n);
const num = (b, cols) => ({ x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 });
const pct = ws => { const t = ws.reduce((a, b) => a + b, 0); return ws.map(w => Number((w / t * 100).toFixed(2))); };

function item(x) {
    if (x && typeof x === 'object' && Array.isArray(x.panels)) {
        const cells = x.panels.map(item);
        return { id: gid(), group: { orientation: x.dir === 'column' ? 'vertical' : 'horizontal', sizes: x.dir === 'column' ? cells.map(() => 'auto') : x.sizes?.length === cells.length ? pct(x.sizes) : pct(cells.map(() => 1)), cells } };
    }
    const panel = x && typeof x === 'object' ? x.panel ?? '' : x ?? '';
    return { id: panel || 'e' + (++n), panel, ...(x && typeof x === 'object' && x.controls ? { controls: x.controls } : {}) };
}
function block(b) {
    if (!b.panels) return { ...item(b.panel ?? ''), ...(b.controls ? { controls: b.controls } : {}) };
    const cells = b.panels.map(item);
    if (cells.length === 1) return cells[0];
    return b.together
        ? { id: gid(), group: { orientation: 'horizontal', together: true, sizes: pct(cells.map(() => 1)), cells } }
        : { id: gid(), group: { orientation: 'horizontal', presentation: 'tabs', cells } };
}
function cut(bs, cols) {
    if (bs.length === 1) return block(bs[0].b);
    const lines = (lo, hi, key, len) => {
        const at = [...new Set(bs.map(x => x.p[key]))].sort((a, b) => a - b).filter(v => v > lo);
        return at.filter(v => !bs.some(x => x.p[key] < v && v < x.p[key] + x.p[len]));
    };
    const band = (key, len, cuts) => {
        const edges = [Math.min(...bs.map(x => x.p[key])), ...cuts, Infinity];
        return edges.slice(0, -1).map((e, i) => bs.filter(x => x.p[key] >= e && x.p[key] < edges[i + 1])).filter(g => g.length);
    };
    const rows = lines(Math.min(...bs.map(x => x.p.y)), 0, 'y', 'h');
    if (rows.length) {
        const parts = band('y', 'h', rows);
        return { id: gid(), group: { orientation: 'vertical', sizes: parts.map(() => 'auto'), cells: parts.map(p => cut(p, cols)) } };
    }
    const columns = lines(Math.min(...bs.map(x => x.p.x)), 0, 'x', 'w');
    if (columns.length) {
        const parts = band('x', 'w', columns);
        const width = p => Math.max(...p.map(x => x.p.x + x.p.w)) - Math.min(...p.map(x => x.p.x));
        return { id: gid(), group: { orientation: 'horizontal', sizes: pct(parts.map(width)), cells: parts.map(p => cut(p, cols)) } };
    }
    throw new Error('these blocks cannot be cut into rows and columns: ' + bs.map(x => x.b.panel ?? x.b.panels).join(', '));
}
/** An OWF grid page's blocks as a layout tree; its root's id is "root". */
export function fromGrid(page) {
    n = 0;
    const cols = page.columns ?? 12;
    const root = cut((page.blocks ?? []).map(b => ({ b, p: num(b, cols) })), cols);
    return { ...root, id: 'root' };
}
