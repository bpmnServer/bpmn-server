// A page's layout as data (pages-decisions B1–B56), apart from drawing it: the blocks on the grid, their panels, tabs and
// split groups, and every change the designer and the page make to them. No DOM, no browser storage: blocks.js and
// design.js draw and wire; these say what the layout is and what a change does to it, and are tested alone
// (test/unit/page-layout.test.mjs). Moved here as written in blocks.js and design.js, the number of columns passed in.
//
// A page: { columns: 12, blocks: [ { panel, x, y, w, h } ] }; a block's panels as tabs: { panels: [...] } (B6), side by
// side: together (B13); a tab may be a group { panels, dir } (B41) whose items are blocks: a panel's name or
// { panel, controls } (B43), or groups again (B46); '' is an empty container (B42).

/** A block inside a split tab (B43): its panel's name, or { panel, controls }. */
export const partName = p => p && typeof p === 'object' ? p.panel ?? '' : p ?? '';
/** A split group (B41, B46): { panels: [blocks], dir }. */
export const isGroup = x => !!x && typeof x === 'object' && Array.isArray(x.panels);
/** A block's tabs: its panels, or its one panel. */
export const namesOf = b => b.panels ?? [b.panel];
/** A group's item at a path ([1, 0]: its 2nd item's 1st). */
export const partAt = (g, path) => path.reduce((x, j) => x.panels[j], g);
/** Every leaf of a tab, each with its path. */
export const leavesOf = (x, path = []) => isGroup(x) ? x.panels.flatMap((y, j) => leavesOf(y, [...path, j])) : [[x, path]];
/** Every panel of a block, its tabs' groups opened. */
export const flat = b => namesOf(b).flatMap(x => leavesOf(x).map(([y]) => partName(y)));
/** A block's identity: its panels (never its place in the page's list). */
export const blockId = b => b.panel ?? flat(b).join('+');
/** A split group with one block left is that block; a split group with none goes. */
export const tidy = x => { if (!isGroup(x)) return x; const panels = x.panels.map(tidy).filter(y => !(isGroup(y) && !y.panels.length)); return panels.length === 1 ? panels[0] : { ...x, panels }; };
/** A block's panels set: one, a panel; more, tabs. */
export const setPanels = (b, names) => { if (names.length === 1) { b.panel = names[0]; delete b.panels; delete b.together; } else { b.panels = names; delete b.panel; } };

/** A block's place as numbers (w the whole width, h one row, when not given). */
export const num = (b, cols = 12) => ({ x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 });
/** Two places over each other. */
export const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** A place inside the grid and over none of `others`. */
export const fits = (r, others, cols) => r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= cols && !others.some(o => over(r, num(o, cols)));
/** What is wrong with these blocks (one leaving the grid, two over each other), or ''. */
export function wrong(blocks, cols, titleOf = n => n) {
    const say = b => namesOf(b).map(titleOf).join(' · ');
    for (const [i, b] of blocks.entries()) {
        const p = num(b, cols);
        if (p.x < 0 || p.y < 0 || p.w < 1 || p.h < 1 || p.x + p.w > cols) return `${say(b)} would leave the grid`;
        for (const [k, o] of blocks.entries()) if (k > i && over(p, num(o, cols))) return `${say(b)} would be over ${say(o)}`;
    }
    return '';
}
/** A block's place on the CSS grid. */
export const place = (b, cols) => `grid-column:${(Number(b.x) || 0) + 1} / span ${Number(b.w) || cols}; grid-row:${(Number(b.y) || 0) + 1} / span ${Number(b.h) || 1}`;
/** `o` starts where `b` ends, in a row `b` is in: it gives or takes the room `b` takes or gives (its right edge resizes). */
export const rightNeighbour = (b, o) => (Number(o.x) || 0) === (Number(b.x) || 0) + (Number(b.w) || 0)
    && (Number(o.y) || 0) < (Number(b.y) || 0) + (Number(b.h) || 1) && (Number(b.y) || 0) < (Number(o.y) || 0) + (Number(o.h) || 1);

// ---- a person's own layout (kept by their browser; blocks.js reads and writes it) ----

/** The page's blocks with this person's places (B23), when those are the page's very blocks, each inside the grid, none
 *  over another; else the page's own (a layout changed since: its places, never a mix). */
export function personal(blocks, mine, cols) {
    const own = (blocks ?? []).map(b => ({ ...b, x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols, h: Number(b.h) || 1 }));
    if (!mine || Object.keys(mine).length !== own.length || !own.every(b => mine[blockId(b)])) return own;
    const moved = own.map(b => ({ ...b, ...mine[blockId(b)] }));
    const ok = moved.every(b => [b.x, b.y, b.w, b.h].every(Number.isInteger) && b.x >= 0 && b.w >= 1 && b.h >= 1 && b.x + b.w <= cols)
        && !moved.some((a, i) => moved.some((b, k) => k > i && over(a, b)));
    return ok ? moved : own;
}
/** Two blocks' places swapped (a title bar dragged onto another block, B23): the places by block, the two exchanged. */
export function swapPlaces(blocks, from, to) {
    const places = Object.fromEntries(blocks.map(b => [blockId(b), { x: b.x, y: b.y, w: b.w, h: b.h }]));
    const a = blockId(blocks[from]), b = blockId(blocks[to]);
    [places[a], places[b]] = [places[b], places[a]];
    return places;
}
/** The boundary a block's right edge is dragged to (B17): kept between a tenth and nine tenths of the page. */
export const boundary = r => Math.max(0.1, Math.min(0.9, r));
/** The columns' widths with a boundary after column k at share r: the columns left of it share r, the rest 1 − r. */
export const boundaryTracks = (cols, k, r) => {
    const left = (100 * r / k).toFixed(4), right = (100 * (1 - r) / (cols - k)).toFixed(4);
    return Array.from({ length: cols }, (_, c) => `minmax(0, ${c < k ? left : right}fr)`);
};
/** The columns' widths: a person's boundary ({ k, r }) when it is a sound one, else every column alike. */
export const tracks = (cols, split) => !split || !(split.k > 0 && split.k < cols && split.r > 0.05 && split.r < 0.95)
    ? Array(cols).fill('minmax(0, 1fr)') : boundaryTracks(cols, split.k, split.r);
/** Two neighbouring blocks of a split group resized (B50): block j and j + 1 share their room, each at least `min` wide. */
export const shareRoom = (widths, j, d, min = 60) => {
    const dd = Math.max(min - widths[j], Math.min(widths[j + 1] - min, d));
    return widths.map((w, k) => k === j ? w + dd : k === j + 1 ? w - dd : w);
};
/** Widths as the group's weights (each a share of the group, 3 decimals). */
export const weights = widths => { const total = widths.reduce((t, w) => t + w, 0); return widths.map(w => Number((w / total * widths.length).toFixed(3))); };
/** A group's sizes: this person's when they fit its blocks, else the page's (B49), else none (equal). */
export const groupSizes = (mine, own, n) => Array.isArray(mine) && mine.length === n ? mine : Array.isArray(own) && own.length === n ? own : null;

// ---- the designer's changes (design.js: each made on a copy, kept only when the page stays whole) ----

/** A block split in two, the new half (empty) on a side: l, r (across), t, b (down: a row made for it where it is one row
 *  high: what is below moves down, what spans that row grows) (B45). */
export function split(bs, at, side, cols) {
    const b = bs[at], p = num(b, cols), hh = p.h > 1 ? { h: p.h } : {};
    if (side === 'l' || side === 'r') {
        const keep = Math.ceil(p.w / 2), add = p.w - keep;
        if (side === 'r') { b.w = keep; bs.push({ panel: '', x: p.x + keep, y: p.y, w: add, ...hh }); }
        else { Object.assign(b, { x: p.x + add, w: keep }); bs.push({ panel: '', x: p.x, y: p.y, w: add, ...hh }); }
        return;
    }
    if (p.h >= 2) {
        const keep = Math.ceil(p.h / 2), add = p.h - keep, sz = n => n > 1 ? { h: n } : {};
        if (side === 'b') { b.h = keep; bs.push({ panel: '', x: p.x, y: p.y + keep, w: p.w, ...sz(add) }); }
        else { b.y = p.y + add; b.h = keep; bs.push({ panel: '', x: p.x, y: p.y, w: p.w, ...sz(add) }); }
        if (b.h === 1) delete b.h;
        return;
    }
    const row = side === 'b' ? p.y + 1 : p.y;
    bs.forEach((o, k) => { if (k === at) return; const q = num(o, cols); if (q.y >= row) o.y = q.y + 1; else if (q.y + q.h - 1 >= row) o.h = q.h + 1; });
    if (side === 't') b.y = p.y + 1;
    bs.push({ panel: '', x: p.x, y: row, w: p.w });
}
/** A panel taken out of its place (a block's panel, a tab, a tab's group): an emptied tab or block goes. */
export function takeOut(bs, name) {
    const strip = x => isGroup(x) ? { ...x, panels: x.panels.map(strip).filter(y => y !== null) } : partName(x) === name ? null : x;
    for (let i = bs.length - 1; i >= 0; i--) {
        const items = namesOf(bs[i]).map(strip).filter(x => x !== null).map(tidy).filter(x => !(isGroup(x) && !x.panels.length));
        if (!items.length) bs.splice(i, 1); else setPanels(bs[i], items);
    }
}
/** Where a panel is to go: a place marked so, then `putHere`. */
export const HERE = '#here#';
/** A panel put in the place marked HERE, its old place left first (a panel is on a page once); a block's controls kept. */
export function putHere(bs, name) {
    takeOut(bs, name);
    const put = p => p === HERE ? name : p && typeof p === 'object' && p.panel === HERE ? { ...p, panel: name } : p;
    const deep = x => isGroup(x) ? { ...x, panels: x.panels.map(deep) } : put(x);
    for (const b of bs) setPanels(b, namesOf(b).map(deep));
}
/** How wide a new block at (x, y) may be: the free cells to its right in that row. */
export function freeWidth(blocks, x, y, cols) {
    let w = 1;
    while (x + w < cols && !blocks.some(o => over(num(o, cols), { x: x + w, y, w: 1, h: 1 }))) w++;
    return w;
}
/** A block moved where it does not fit, fitted to the empty space at (cx, cy): as wide and high as that space, up to its
 *  own size (B44); null when that cell is not free. */
export function fitToSpace(size, others, cx, cy, cols) {
    const free = (x, y) => x >= 0 && x < cols && y >= 0 && !others.some(o => over({ x, y, w: 1, h: 1 }, num(o, cols)));
    if (!free(cx, cy)) return null;
    let x = cx; while (x > 0 && free(x - 1, cy) && cx - x + 1 < size.w) x--;
    let w = 1; while (w < size.w && free(x + w, cy)) w++;
    let h = 1; while (h < size.h && [...Array(w).keys()].every(c => free(x + c, cy + h))) h++;
    return { x, y: cy, w, h };
}
/** What is inside a block (its panels, tabs, controls), apart from its place. */
const INSIDE = ['panel', 'panels', 'together', 'controls'];
/** Two blocks keep their places; what is inside them changes places (a block dropped onto another). */
export function swapInside(bs, i, j) {
    const inside = b => Object.fromEntries(INSIDE.filter(k => k in b).map(k => [k, b[k]]));
    const a = inside(bs[i]), c = inside(bs[j]);
    INSIDE.forEach(k => { delete bs[i][k]; delete bs[j][k]; });
    Object.assign(bs[i], c); Object.assign(bs[j], a);
}
/** A block dropped onto an empty container (B42, B50): the container filled with what was inside it, its own place left. */
export function fillContainer(bs, from, into) {
    INSIDE.forEach(k => delete bs[into][k]);
    INSIDE.filter(k => k in bs[from]).forEach(k => { bs[into][k] = bs[from][k]; });
    if (!('panel' in bs[into]) && !('panels' in bs[into])) bs[into].panel = '';
    bs.splice(from, 1);
}
/** A block given a new place (moved or sized): one row high is said by leaving h out. */
export function moveTo(bs, i, to) {
    Object.assign(bs[i], { x: to.x, y: to.y, w: to.w });
    if (to.h > 1) bs[i].h = to.h; else delete bs[i].h;
}
/** A change to the blocks, made on a copy: { next, bad }: bad says why the page would not stay whole ('' when it does). */
export function tryChange(blocks, fn, cols, titleOf) {
    const next = JSON.parse(JSON.stringify(blocks));
    fn(next);
    return { next, bad: wrong(next, cols, titleOf) };
}
/** Undo and redo (B48): a change kept pushes what was; undo and redo move the blocks between the two stacks. */
export function record(h, was) { h.undo.push(JSON.parse(JSON.stringify(was))); h.redo = []; }
export function step(h, current, back = true) {
    const from = back ? h.undo : h.redo, to = back ? h.redo : h.undo;
    if (!from.length) return null;
    to.push(JSON.parse(JSON.stringify(current)));
    return from.pop();
}

/** The page without the panels its `panels` turns off (an application's page file: `"timeline": false`, routes/pages.ts
 * pageOf): each taken out of its block, a block left empty gone. */
export function withoutPanelsOff(page) {
    const off = Object.entries(page?.panels ?? {}).filter(([, v]) => v === false).map(([k]) => k);
    if (!off.length || !Array.isArray(page.blocks)) return page;
    const blocks = JSON.parse(JSON.stringify(page.blocks));
    for (const name of off) takeOut(blocks, name);
    return { ...page, blocks };
}
