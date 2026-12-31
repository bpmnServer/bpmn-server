// From the MDE repository (packages/pages/src/tree.js at 50da57af), where it was written; the framework's copy now.
// A page's layout as one tree (docs/layout.md): a cell holds a panel, or is split by a group into cells. No DOM: the
// React layer draws it (react/Layout.jsx), and these say what a layout is and what a change does to it. Every change
// returns a new tree; the one given is left as it was.

const copy = x => structuredClone(x);
const ORIENTATIONS = ['horizontal', 'vertical'];

/** Every cell, depth first, each with its parent and its place there. */
export function* walk(cell, parent = null, index = -1) {
    yield { cell, parent, index };
    if (cell.group) for (const [i, c] of cell.group.cells.entries()) yield* walk(c, cell, i);
}
/** A cell by its id: { cell, parent, index }, or undefined. */
export const find = (root, id) => [...walk(root)].find(x => x.cell.id === id);
/** The leaves: the cells that hold a panel (or are empty containers). */
export const leaves = root => [...walk(root)].filter(x => !x.cell.group).map(x => x.cell);
/** The panels on the page, in order. */
export const panelsOf = root => leaves(root).map(c => c.panel ?? '').filter(Boolean);
/** The leaf that holds a panel. */
export const cellOf = (root, panel) => leaves(root).find(c => c.panel === panel);
/** A new id, not used in the tree: c1, c2, ... */
export function nextId(root, taken = []) {
    let n = 0;
    for (const id of [...[...walk(root)].map(x => x.cell.id), ...taken]) { const m = /^c(\d+)$/.exec(id); if (m) n = Math.max(n, +m[1]); }
    return 'c' + (n + 1);
}
const share = n => Array.from({ length: n }, () => Number((100 / n).toFixed(2)));
/** Sizes made equal again, `auto` kept (MDEX §8). */
function even(sizes) {
    const k = sizes.filter(s => s !== 'auto').length, each = k ? Number((100 / k).toFixed(2)) : 0;
    return sizes.map(s => s === 'auto' ? 'auto' : each);
}
const leafContent = c => Object.fromEntries(['panel', 'controls', 'group'].filter(k => k in c).map(k => [k, c[k]]));

// ---- the rules (docs/layout.md §2) ----

/** Every problem with a layout, as sentences; none: []. `known`: the panels the page has, when given. */
export function check(root, known) {
    const out = [], ids = new Set(), seen = new Map();
    if (!root || typeof root !== 'object') return ['The layout has no root cell'];
    for (const { cell, parent } of walk(root)) {
        const name = cell.id ?? '(no id)';
        if (!cell.id) out.push('A cell has no id');
        else if (ids.has(cell.id)) out.push(`Two cells are ${cell.id}`);
        ids.add(cell.id);
        if (cell.group && 'panel' in cell) out.push(`${name} holds a panel and a group`);
        if (cell.group) {
            const g = cell.group;
            if (!ORIENTATIONS.includes(g.orientation)) out.push(`${name}: its group is neither horizontal nor vertical`);
            if (!Array.isArray(g.cells) || g.cells.length < 2) out.push(`${name}: its group has fewer than two cells`);
            if (g.presentation !== 'tabs' || g.sizes) {
                if (!Array.isArray(g.sizes) || g.sizes.length !== g.cells?.length) out.push(`${name}: its group needs one size per cell`);
                else for (const s of g.sizes) {
                    if (s === 'auto') { if (g.orientation !== 'vertical') out.push(`${name}: "auto" is a height, for a vertical group`); }
                    else if (!(typeof s === 'number' && s > 0)) out.push(`${name}: a size is a positive number or "auto"`);
                }
            }
        }
        if ('phone' in cell && !PHONE.includes(cell.phone)) out.push(`${name}: phone is ${PHONE.map(p => `"${p}"`).join(' or ')}`);
        if (!cell.group && cell.panel) {
            if (seen.has(cell.panel)) out.push(`${cell.panel} is on the page twice`);
            seen.set(cell.panel, cell.id);
            if (known && !known.includes(cell.panel)) out.push(`${name}: no panel ${cell.panel}`);
        }
        void parent;
    }
    return out;
}

// ---- on a phone (docs/layout.md §Phones) ----

/** What a cell's `phone` may say: left out on a phone, or first in its group there. */
export const PHONE = ['hide', 'first'];

/**
 * The layout as a phone draws it: one column. Every group side by side or one above the other is one above the other,
 * each cell as tall as its contents (the page scrolls), in the order written, a cell marked `phone: "first"` first in its
 * group; a cell marked `phone: "hide"` left out, and a group left with one cell is that cell. Tabs stay tabs. Nothing
 * is resized there, so no sizes are shares. The layout given is not changed.
 */
export function forPhone(cell) {
    if (!cell || cell.phone === 'hide') return null;
    if (!cell.group) return cell;
    const g = cell.group;
    const kept = (g.cells || []).map(forPhone).filter(Boolean);
    const cells = [...kept.filter(c => c.phone === 'first'), ...kept.filter(c => c.phone !== 'first')];
    if (!cells.length) return null;
    if (cells.length === 1 && !g.together) return { ...cells[0], id: cells[0].id, ...(cell.phone === 'first' ? { phone: 'first' } : {}) };
    if (g.presentation === 'tabs') return { ...cell, group: { ...g, cells } };
    return { ...cell, group: { ...g, orientation: 'vertical', sizes: cells.map(() => 'auto'), cells } };
}

// ---- the changes (docs/layout.md §3) ----

/** A cell split into n, side by side (horizontal) or one above the other (vertical); its contents in the first cell,
 *  or the last when the new ones go before it. The new cells are empty containers. */
export function split(root, id, orientation, n = 2, before = false) {
    const next = copy(root), at = find(next, id);
    if (!at) throw new Error(`no cell ${id}`);
    const taken = [], fresh = () => { const i = nextId(next, taken); taken.push(i); return i; };
    const kept = { id: fresh(), ...leafContent(at.cell) };
    const empties = Array.from({ length: n - 1 }, () => ({ id: fresh(), panel: '' }));
    for (const k of ['panel', 'controls', 'group']) delete at.cell[k];
    at.cell.group = { orientation, sizes: share(n), cells: before ? [...empties, kept] : [kept, ...empties] };
    return next;
}
/** A new empty cell beside one, in its group; the numbers made equal again. */
export function addSibling(root, id, before = false) {
    const next = copy(root), at = find(next, id);
    if (!at?.parent) throw new Error('the root has no siblings: split it');
    const g = at.parent.group, i = before ? at.index : at.index + 1;
    g.cells.splice(i, 0, { id: nextId(next), panel: '' });
    if (g.sizes) { g.sizes.splice(i, 0, g.orientation === 'vertical' ? 'auto' : 1); g.sizes = even(g.sizes); }
    return next;
}
/** A cell removed with everything in it; its siblings share the room equally; a group left with one cell collapses
 *  into its cell (that cell takes the group's place). */
export function remove(root, id) {
    const next = copy(root), at = find(next, id);
    if (!at?.parent) throw new Error('the root is not removed');
    const owner = at.parent, g = owner.group;
    g.cells.splice(at.index, 1);
    if (g.sizes) { g.sizes.splice(at.index, 1); g.sizes = even(g.sizes); }
    if (g.cells.length === 1) {
        const only = g.cells[0];
        delete owner.group;
        Object.assign(owner, leafContent(only));
    }
    return next;
}
/** A split cell made one again: an empty container. */
export function unsplit(root, id) {
    const next = copy(root), at = find(next, id);
    if (!at?.cell.group) throw new Error(`${id} is not split`);
    delete at.cell.group;
    at.cell.panel = '';
    return next;
}
/** The boundary after cell j of a group moved by d (in the sizes' units): cells j and j + 1 share their room, each at
 *  least `min`; the others do not change. */
export function resize(root, groupId, j, d, min = 8) {
    const next = copy(root), at = find(next, groupId), s = at?.cell.group?.sizes;
    if (!s || typeof s[j] !== 'number' || typeof s[j + 1] !== 'number') throw new Error('no boundary to move there');
    const dd = Math.max(min - s[j], Math.min(s[j + 1] - min, d));
    s[j] = Number((s[j] + dd).toFixed(2)); s[j + 1] = Number((s[j + 1] - dd).toFixed(2));
    return next;
}
/** Two panels change places: each takes the other's cell (and its size). */
export function swap(root, a, b) {
    const next = copy(root), x = cellOf(next, a), y = cellOf(next, b);
    if (!x || !y) throw new Error('both panels must be on the page');
    const cx = leafContent(x), cy = leafContent(y);
    for (const k of ['panel', 'controls']) { delete x[k]; delete y[k]; }
    Object.assign(x, cy); Object.assign(y, cx);
    return next;
}
/** A panel put into an empty container; its old cell goes (as remove). A panel not yet on the page is added. */
export function place(root, panel, intoId) {
    let next = copy(root);
    const into = find(next, intoId)?.cell;
    if (!into || into.group || into.panel) throw new Error(`${intoId} is not an empty container`);
    into.panel = panel;
    const old = leaves(next).find(c => c.panel === panel && c.id !== intoId);
    if (old) next = remove(next, old.id);
    return next;
}
/** A panel dropped on a cell's edge (left, right, top, bottom): it takes that side of the cell. In a group that already
 *  runs that way it becomes a sibling, taking half of that cell's room; else the cell is split in two for it. */
export function dock(root, panel, targetId, side) {
    const orientation = side === 'left' || side === 'right' ? 'horizontal' : 'vertical', before = side === 'left' || side === 'top';
    let next = copy(root);
    const from = cellOf(next, panel);
    if (from?.id === targetId) return next;
    if (from) next = remove(next, from.id);
    const at = find(next, targetId);
    if (!at) throw new Error(`no cell ${targetId}`);
    const g = at.parent?.group;
    if (g && g.orientation === orientation && g.presentation !== 'tabs') {
        const i = before ? at.index : at.index + 1, mine = g.sizes?.[at.index];
        g.cells.splice(i, 0, { id: nextId(next), panel });
        if (g.sizes) {
            const half = typeof mine === 'number' ? Number((mine / 2).toFixed(2)) : 'auto';
            if (typeof mine === 'number') g.sizes[at.index] = half;
            g.sizes.splice(i, 0, half);
        }
        return next;
    }
    next = split(next, targetId, orientation, 2, before);
    const empty = find(next, targetId).cell.group.cells.find(c => c.panel === '');
    empty.panel = panel;
    if (orientation === 'vertical') find(next, targetId).cell.group.sizes = ['auto', 'auto'];
    return next;
}
/** A change made on a copy: { next, bad }: bad says why the layout would not be right ('' when it is). */
export function tryChange(root, fn, known) {
    try {
        const next = fn(root);
        const problems = check(next, known);
        return { next, bad: problems[0] ?? '' };
    } catch (e) { return { next: root, bad: e.message }; }
}
/** Undo and redo (OWF B48): a kept change pushes what was; undo and redo move between the two stacks. */
export const history = () => ({ undo: [], redo: [] });
export function record(h, was) { h.undo.push(copy(was)); h.redo = []; }
export function step(h, current, back = true) {
    const from = back ? h.undo : h.redo, to = back ? h.redo : h.undo;
    if (!from.length) return null;
    to.push(copy(current));
    return from.pop();
}

// ---- a person's own layout (docs/layout.md §4) ----

/** The page's layout with this person's sizes and panels, when they still fit it; else the page's own (never a mix). */
export function personal(root, mine) {
    if (!mine || (!mine.sizes && !mine.panels)) return root;
    const next = copy(root);
    for (const [id, sizes] of Object.entries(mine.sizes ?? {})) {
        const g = find(next, id)?.cell.group;
        if (!g?.sizes || !Array.isArray(sizes) || sizes.length !== g.sizes.length
            || sizes.some((s, i) => (s === 'auto') !== (g.sizes[i] === 'auto') || (s !== 'auto' && !(s > 0)))) return root;
        g.sizes = sizes;
    }
    const page = panelsOf(root).sort().join();
    for (const [id, panel] of Object.entries(mine.panels ?? {})) {
        const c = find(next, id)?.cell;
        if (!c || c.group) return root;
        c.panel = panel;
    }
    if (panelsOf(next).sort().join() !== page || check(next).length) return root;
    if (mine.panels) for (const c of leaves(next)) { const o = find(root, c.id).cell; if (o.panel !== c.panel) { const src = cellOf(root, c.panel); if (src?.controls) c.controls = src.controls; else delete c.controls; } }
    return next;
}
/** What a person changed from the page: the sizes and panels that differ, to keep. */
export function remember(root, mine) {
    const out = {};
    for (const { cell } of walk(mine)) {
        const o = find(root, cell.id)?.cell;
        if (!o) continue;
        if (cell.group?.sizes && JSON.stringify(cell.group.sizes) !== JSON.stringify(o.group?.sizes)) (out.sizes ??= {})[cell.id] = cell.group.sizes;
        if (!cell.group && cell.panel !== o.panel) (out.panels ??= {})[cell.id] = cell.panel;
    }
    return out;
}

/** A leaf's controls set: those turned off kept, nothing else (OWF B37). */
export function setControls(root, id, controls) {
    const next = copy(root), c = find(next, id)?.cell;
    if (!c || c.group) throw new Error(`${id} holds no panel`);
    const off = Object.fromEntries(Object.entries({ ...c.controls, ...controls }).filter(([, v]) => v === false));
    if (Object.keys(off).length) c.controls = off; else delete c.controls;
    return next;
}

/** A group's arrangement changed: side by side (horizontal), one above the other (vertical), or tabs. Sizes follow:
 *  across, every cell a share (equal where it was "auto"); down, as tall as its contents; tabs, none. */
export function setArrangement(root, id, to) {
    const next = copy(root), g = find(next, id)?.cell.group;
    if (!g) throw new Error(`${id} is not split`);
    if (to === 'tabs') { g.presentation = 'tabs'; delete g.sizes; return next; }
    delete g.presentation;
    const was = g.orientation;
    g.orientation = to;
    if (to === 'horizontal') g.sizes = g.sizes && was === 'horizontal' && g.sizes.every(s => s !== 'auto') ? g.sizes : share(g.cells.length);
    else g.sizes = g.cells.map(() => 'auto');
    return next;
}
/** A cell moved earlier or later among its group's cells (tabs: their order), its size with it. */
export function moveWithin(root, id, by) {
    const next = copy(root), at = find(next, id);
    const g = at?.parent?.group, to = (at?.index ?? 0) + by;
    if (!g || to < 0 || to >= g.cells.length) throw new Error('it cannot move that way');
    const [c] = g.cells.splice(at.index, 1); g.cells.splice(to, 0, c);
    if (g.sizes) { const [s] = g.sizes.splice(at.index, 1); g.sizes.splice(to, 0, s); }
    return next;
}
/** A leaf made tabs: its panel the first tab, a new empty tab beside it (OWF "Make it tabs"). */
export function makeTabs(root, id) {
    const next = split(root, id, 'horizontal', 2);
    const g = find(next, id).cell.group;
    g.presentation = 'tabs'; delete g.sizes;
    return next;
}
/** A cell's size in its group: a share (in %, the other shares scaled to the rest) or "auto" (as tall as its contents). */
export function setSize(root, id, size) {
    const next = copy(root), at = find(next, id), g = at?.parent?.group;
    if (!g?.sizes) throw new Error('it has no size of its own here');
    if (size === 'auto') { g.sizes[at.index] = 'auto'; return next; }
    const s = Number(size);
    if (!(s > 0 && s < 100)) throw new Error('a share is between 0 and 100 %');
    const others = g.sizes.map((x, i) => i !== at.index && x !== 'auto' ? x : 0), rest = others.reduce((a, b) => a + b, 0);
    g.sizes = g.sizes.map((x, i) => i === at.index ? s : x === 'auto' ? 'auto' : rest ? Number((x / rest * (100 - s)).toFixed(2)) : x);
    return next;
}
/** Whether people may resize a cell on the live page (OWF B53: across, up and down). */
export function setResizable(root, id, may) {
    const next = copy(root), c = find(next, id)?.cell;
    if (!c) throw new Error(`no cell ${id}`);
    if (may) delete c.resize; else c.resize = false;
    return next;
}

/** A group's panels under one title bar, or each under its own (OWF B13, panels together). */
export function setTogether(root, id, on) {
    const next = copy(root), g = find(next, id)?.cell.group;
    if (!g || g.presentation === 'tabs') throw new Error('only a group side by side or one above the other');
    if (on) g.together = true; else delete g.together;
    return next;
}
