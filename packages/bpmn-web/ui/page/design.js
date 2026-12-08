// The designer, focused (docs/design/pages-decisions.md B35), for administrators, in a tab of its own
// (design.html?page=<name>): the page's blocks as blocks (not the live page), made to fit the window. An empty cell
// clicked: a block there (its panel chosen); a block dragged: moved; its corner dragged: its size; a block clicked: a
// pop-up with what is inside it (its panels: add one as a tab, take one out, as tabs or side by side; remove the block).
// Every change checked first (inside the grid, no two blocks over each other: as the server checks it). One bar: the
// page, Save (for everyone: PUT /ui/page/<name>.json), Discard, Preview ↗, Product layout. The panels a page may have:
// those its code draws, read from the page itself (window.owfPage.panels(), in a hidden frame).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');
const copy = v => JSON.parse(JSON.stringify(v));
const $ = id => document.getElementById(id);
const NAME = new URLSearchParams(location.search).get('page') ?? '';
const REGISTRY = await fetch('panels.json').then(r => r.json()).catch(() => ({ panels: {} }));
const D = { undo: [], redo: [], names: [], open: {}, info: null, saved: null, work: null, offered: null, sel: null, note: '', pop: null };

const cols = () => Number(D.work?.columns) || 12;
const num = b => ({ x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols(), h: Number(b.h) || 1 });
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const namesOf = b => b.panels ?? [b.panel];
// a tab is a panel's name, or a group of panels (B41: { panels, dir: 'column' }): its title its panels', side by side (|) or one above the other (/)
/** A block inside a split tab (B43): its panel's name, or { panel, controls }: a block like the page's. */
const pn = p => p && typeof p === 'object' ? p.panel ?? '' : p ?? '';
/** A split block (B46): { panels: [blocks], dir }; a block in it at a path ("1.0": its 2nd block's 1st block). */
const isGroup = x => !!x && typeof x === 'object' && Array.isArray(x.panels);
const P = s => String(s).split('.').map(Number);
const partAt = (g, path) => path.reduce((x, j) => x.panels[j], g);
const leavesOf = (x, path = []) => isGroup(x) ? x.panels.flatMap((y, j) => leavesOf(y, [...path, j])) : [[x, path]];
/** A split block with one block left is that block; a split block with none goes. */
const tidy = x => { if (!isGroup(x)) return x; const panels = x.panels.map(tidy).filter(y => !(isGroup(y) && !y.panels.length)); return panels.length === 1 ? panels[0] : { ...x, panels }; };
const titleOf = n => n && typeof n === 'object' ? !Array.isArray(n.panels) ? titleOf(pn(n)) : n.panels.map(p => isGroup(p) ? titleOf(p) : titleOf(pn(p))).join(n.dir === 'column' ? ' / ' : ' | ') : !n ? 'Empty container' : REGISTRY.panels?.[n]?.title ?? n;
/** Every panel of a block, its tabs' groups opened. */
const flatOf = b => namesOf(b).flatMap(x => leavesOf(x).map(([y]) => pn(y)));
const used = () => new Set(D.work.blocks.flatMap(flatOf).filter(Boolean));
/** A block's bar and controls (B37): each on unless the page turns it off. */
const CONTROL_ICONS = [['autoHide', '⇤', 'Auto-hide'], ['min', '—', 'Minimize (a click on the bar folds it)'], ['max', '▢', 'Maximize (a double click on the bar)'], ['close', '✕', 'Close']];
const CONTROLS = [['bar', 'Title bar'], ...CONTROL_ICONS.map(([k, , label]) => [k, label])];
const changed = () => JSON.stringify(D.work.blocks) !== JSON.stringify(D.saved.blocks);

/** What is wrong with these blocks, or nothing. */
function wrong(blocks) {
    for (const [i, b] of blocks.entries()) {
        const p = num(b);
        if (p.x < 0 || p.y < 0 || p.w < 1 || p.h < 1 || p.x + p.w > cols()) return `${namesOf(b).map(titleOf).join(' · ')} would leave the grid`;
        for (const [k, o] of blocks.entries()) if (k > i && over(p, num(o))) return `${namesOf(b).map(titleOf).join(' · ')} would be over ${namesOf(o).map(titleOf).join(' · ')}`;
    }
    return '';
}
/** A change, made only if the page stays whole. */
function change(fn, say = '') {
    const next = copy(D.work.blocks);
    fn(next);
    const bad = wrong(next);
    D.note = bad ? `Not done: ${bad}.` : say;
    // each change undone by Ctrl+Z (redone by Ctrl+Y)
    if (!bad && JSON.stringify(next) !== JSON.stringify(D.work.blocks)) { D.undo.push(copy(D.work.blocks)); D.redo = []; D.work.blocks = next; }
    draw();
    return !bad;
}
/** Undo (or redo) the last change: the blocks as they were. */
function undo(back = true) {
    const from = back ? D.undo : D.redo, to = back ? D.redo : D.undo;
    if (!from.length) { D.note = back ? 'Nothing to undo.' : 'Nothing to redo.'; return bar(); }
    to.push(copy(D.work.blocks)); D.work.blocks = from.pop(); D.sel = null; D.selTab = null; closePop();
    D.note = back ? 'Undone.' : 'Redone.'; draw();
}

/** The page's address, as the page customizer opens it. */
function pageUrl(p) {
    if (p.url) return `${p.url}?page=${encodeURIComponent(p.name)}`;
    return `index.html?${new URLSearchParams({ skin: p.skin ?? 'catalog', page: p.name })}`;
}

async function load() {
    const res = await fetch('data/pages', { credentials: 'same-origin' });
    if (!res.ok || !/json/.test(res.headers.get('content-type') ?? '')) { $('bar').innerHTML = '<b>Design</b> <span class="muted">The designer is for administrators.</span>'; return false; }
    const all = (await res.json()).pages; D.names = all.map(p => p.name);
    D.info = all.find(p => p.name === NAME);
    if (!D.info || D.info.layout === 'its own') { $('bar').innerHTML = `<b>Design</b> <span class="muted">${D.info ? `${esc(D.info.title)} has its own layout, not blocks yet.` : `There is no page ${esc(NAME)}.`} <a href="./">The pages</a></span>`; return false; }
    D.saved = await fetch(`${encodeURIComponent(NAME)}.json`, { credentials: 'same-origin' }).then(r => r.json());
    D.work = copy(D.saved);
    document.title = `Design: ${D.info.title}`;
    // the panels its code draws: read from the page itself, out of sight
    const frame = document.createElement('iframe');
    frame.hidden = true; frame.src = pageUrl(D.info);
    document.body.append(frame);
    const ask = (n = 0) => {
        const list = (() => { try { return frame.contentWindow.owfPage?.panels(); } catch { return null; } })();
        if (list) { D.offered = list; frame.remove(); if (D.pop) openPop(D.pop.kind, D.pop.at); return; }
        if (n < 100) setTimeout(() => ask(n + 1), 200); else { D.offered = Object.keys(REGISTRY.panels ?? {}); frame.remove(); }
    };
    ask();
    return true;
}

function bar() {
    $('bar').innerHTML = `<h1>${esc(D.info.title)}</h1><code>${esc(NAME)}</code><span class="muted small">${esc(D.info.skin ?? '')}</span>
      <span class="note">${esc(D.note)}</span>
      <span class="right"><span class="muted small">Click an empty cell to add a block; drag a block to an empty place to move it, onto another to swap them; its corner sizes it; click it for its commands.</span>
        <button data-act="undo" title="Undo (Ctrl+Z)" ${D.undo.length ? '' : 'disabled'}>↶</button><button data-act="redo" title="Redo (Ctrl+Y)" ${D.redo.length ? '' : 'disabled'}>↷</button>
        <button data-act="save" class="primary" ${changed() ? '' : 'disabled'}>Save for everyone</button>
        <button data-act="saveas" title="This layout as a new page">Save as…</button>
        <button data-act="discard" ${changed() ? '' : 'disabled'}>Discard</button>
        <button data-act="preview" title="The page, live, in a new tab">Preview ↗</button>
        ${D.info.layout === 'application' ? '<button data-act="product" class="danger" title="The application\'s layout taken away">Product layout</button>' : ''}</span>`;
}

/** The grid's cell size: every row of blocks, and one more to add to, in the window. */
function geometry() {
    const g = $('grid'), rows = Math.max(1, ...D.work.blocks.map(b => num(b).y + num(b).h)) + 1;
    return { cw: g.clientWidth / cols(), rh: Math.max(60, g.clientHeight / rows), rows };
}
function draw() {
    bar();
    const { cw, rh, rows } = geometry(), at = (x, y, w, h) => `left:${x * cw}px;top:${y * rh}px;width:${w * cw}px;height:${h * rh}px`;
    const taken = (x, y) => D.work.blocks.some(b => over(num(b), { x, y, w: 1, h: 1 }));
    let cells = '';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols(); x++) if (!taken(x, y)) cells += `<div class="cell" data-cell="${x},${y}" style="${at(x, y, 1, 1)}" title="Add a block here"></div>`;
    $('grid').innerHTML = cells + D.work.blocks.map((b, i) => {
        const p = num(b), names = namesOf(b);
        const off = k => b.controls?.[k] === false;
        // the tab shown: the one being edited, else the one last opened here, else the first
        const on = Math.min(names.length - 1, D.sel === i && D.selTab != null ? D.selTab : D.open[i] ?? 0), item = names[on];
        // what the shown tab holds, drawn: its panels as boxes (side by side, or one above the other), each to click
        const parts = item && typeof item === 'object' && Array.isArray(item.panels) ? { list: item.panels, col: item.dir === 'column' } : b.together ? { list: names, col: false } : null;
        const icons = c => CONTROL_ICONS.map(([k, icon, label]) => `<span class="${c?.[k] === false ? 'off' : ''}" title="${label}${c?.[k] === false ? ': off' : ''}">${icon}</span>`).join('');
        const body = parts
            ? partsHtml(isGroup(item) ? item : { panels: parts.list }, [], icons, isGroup(item) ? on : null)
            : `<span class="t">${esc(titleOf(item))}</span><span class="n">${esc(item || '')}</span>`;
        // its bar, as the page shows it: its title (or its tabs), its controls; none when the bar is off
        const bar = off('bar') ? '<div class="mbar nobar">no bar</div>' : `<div class="mbar">${names.length > 1 && !b.together
            ? `<span class="mtabs">${names.map((n, k) => `<span class="mtab ${k === on ? 'on' : ''} ${n ? '' : 'none'}" data-tab="${k}" title="Click to edit this tab">${esc(titleOf(n))}</span>`).join('')}</span>`
            : `<span class="mtitle">${esc(names.map(titleOf).join(' | '))}</span>`}
            <span class="msize">${p.w}×${b.fit ? `${p.h} fit` : p.h}</span><span class="mctl">${CONTROL_ICONS.map(([k, icon, label]) => `<span class="${off(k) ? 'off' : ''}" title="${label}${off(k) ? ': off' : ''}">${icon}</span>`).join('')}</span></div>`;
        return `<div class="blk ${D.sel === i ? 'on' : ''} ${flatOf(b).some(n => !n) ? 'empty' : ''}" data-block="${i}" style="${at(p.x, p.y, p.w, p.h)}"><div class="box">${bar}<div class="mbody">${body}</div>
          <span class="edge-r" data-size="w" title="Drag to make it wider or narrower"></span><span class="edge-b" data-size="h" title="Drag to make it taller or shorter"></span>
          <span class="size" data-size="wh" title="Drag to size it"></span></div></div>`;
    }).join('');
}

/**
 * A pop-up (B36, B38): a block's dialog: its panel (or its tabs) as it is now, each a button to change it; Make it
 * tabs / Add a tab; Split, the new half on the top, left, right or bottom; its bar and controls, switched in place;
 * Remove the block. Each command does one thing. A command that needs a panel then asks for it alone, a list of the page's free panels (Split: the
 * new half's; Make it tabs: the new tab's). An empty cell: its panel, from the same list.
 */
function openPop(kind, at, near, pick = null) {
    closePop();
    const box = document.createElement('div');
    box.className = 'pop';
    const free = (D.offered ?? []).filter(n => !used().has(n));
    // the panels to pick from: the one there now first, ticked; then those free on this page
    // the panels to pick from: the one there now first, ticked; those free on this page; then those elsewhere on it
    // (picked: moved here, out of their place)
    const elsewhere = now => (D.offered ?? []).filter(n => used().has(n) && n !== now);
    const pickBtn = (n, slot, about) => `<button data-pick="${esc(n)}" data-slot="${slot}"><b>${esc(titleOf(n))}</b><span class="about">${esc(about)}</span></button>`;
    const list = (slot, now = '') => D.offered == null ? '<p class="muted small">Reading the panels this page has…</p>'
        : `<div class="picks">${now ? `<button data-pick="${esc(now)}" data-slot="${slot}" class="now"><b>✓ ${esc(titleOf(now))}</b><span class="about">There now</span></button>` : ''}
          ${free.map(n => pickBtn(n, slot, REGISTRY.panels?.[n]?.about ?? '')).join('')}
          ${elsewhere(now).length ? `<b class="picks-h">On the page: moved here</b>${elsewhere(now).map(n => pickBtn(n, slot, `Now in ${titleOf(namesOf(D.work.blocks.find(b => flatOf(b).includes(n)))[0])}…`)).join('')}` : ''}</div>`;
    if (kind === 'cell') box.innerHTML = `<h2>A new block: its panel <button data-x aria-label="Close">✕</button></h2><button data-emptyblock class="container">▢ An empty container <span class="about">no panel yet: split it, or fill it later</span></button>${list('new')}`;
    else {
        const b = D.work.blocks[at], names = namesOf(b), p = num(b);
        const tabAt = typeof pick === 'string' && pick.startsWith('tab:') ? Number(pick.slice(4)) : null;
        const seg = typeof pick === 'string' ? pick.split(':') : [];
        const pickPart = seg[0] === 'part' ? [Number(seg[1]), seg[2]] : null, blkAt = seg[0] === 'blk' ? [Number(seg[1]), seg[2]] : null;
        if (blkAt) {
            // a block inside a split tab: the same as a page's block (its panel, split, its bar and controls, out, remove)
            const [k, j] = blkAt, x = partAt(names[k], P(j)), n = pn(x), c = x && typeof x === 'object' ? x.controls : null;
            box.innerHTML = `<h2><span><button data-tabopen="${k}" title="The tab">‹</button> ${esc(titleOf(n))}</span> <button data-x aria-label="Close">✕</button></h2>
          <div class="sect"><b>Its panel</b><button class="cur ${n ? '' : 'none'}" data-partchoose="${j}">${esc(titleOf(n))} <span class="muted">▾</span></button>
            ${n ? `<span class="about">${esc(REGISTRY.panels?.[n]?.about ?? '')}</span>` : ''}</div>
          <div class="sect"><b>Split into 2</b><div class="sides">
            <button data-tabsplit="r">⬌ Side by side</button><button data-tabsplit="b">⬍ One above the other</button></div></div>
          <div class="sect"><b>Bar and controls</b><div class="togs">${CONTROLS.map(([key, label]) => `<label class="tog"><input type="checkbox" data-pcontrol="${key}" ${c?.[key] === false ? '' : 'checked'} ${key !== 'bar' && c?.bar === false ? 'disabled' : ''}> ${label}</label>`).join('')}</div></div>
          <div class="sect"><b>Take it out: a block of the page on the</b><div class="sides">
            <button data-ptakeout="t">↑ Top</button><button data-ptakeout="l" ${p.w < 2 ? 'disabled' : ''}>← Left</button><button data-ptakeout="r" ${p.w < 2 ? 'disabled' : ''}>Right →</button><button data-ptakeout="b">↓ Bottom</button></div></div>
          <button data-partout="${j}" class="danger">Remove this block</button>`;
        }
        else if (pickPart) {
            const [k, j] = pickPart, g = names[k];
            box.innerHTML = `<h2><span><button data-blkopen="${j}" title="The block">‹</button> Its panel</span> <button data-x aria-label="Close">✕</button></h2>${list(`${k}:${j}`, pn(partAt(g, P(j))))}<button data-later>Leave it empty (a container)</button>`;
        }
        else if (tabAt != null) {
            const n = names[tabAt];
            box.innerHTML = `<h2><span><button data-back title="The block">‹</button> Tab ${tabAt + 1} of ${names.length}: ${esc(titleOf(n))}</span> <button data-x aria-label="Close">✕</button></h2>
          ${n && typeof n === 'object'
            ? `<div class="sect"><b>Its blocks</b>${leavesOf(n).map(([x, path]) => `<button class="cur ${pn(x) ? '' : 'none'}" data-blkopen="${path.join('.')}" title="This block">${esc(titleOf(pn(x)))} <span class="muted">›</span></button>`).join('')}</div>`
            : `<div class="sect"><b>Its panel</b><button class="cur ${n ? '' : 'none'}" data-choose="${tabAt}">${esc(n ? titleOf(n) : 'Empty: a container')} <span class="muted">▾</span></button>
            ${n ? `<span class="about">${esc(REGISTRY.panels?.[n]?.about ?? '')}</span>` : ''}</div>`}
          <div class="sect"><b>Split this tab into 2</b><div class="sides">
            <button data-tabsplit="r">⬌ Side by side</button><button data-tabsplit="b">⬍ One above the other</button></div></div>
          <div class="sect"><b>Its place among the tabs</b><div class="sides"><button data-tabmove="-1" ${tabAt === 0 ? 'disabled' : ''}>← Move left</button><button data-tabmove="1" ${tabAt === names.length - 1 ? 'disabled' : ''}>Move right →</button></div></div>
          <div class="sect"><b>Take it out: its own block on the</b><div class="sides">
            <button data-takeout="t">↑ Top</button><button data-takeout="l" ${p.w < 2 ? 'disabled title="One column wide"' : ''}>← Left</button>
            <button data-takeout="r" ${p.w < 2 ? 'disabled title="One column wide"' : ''}>Right →</button><button data-takeout="b">↓ Bottom</button></div></div>
          <button data-untabk="${tabAt}" class="danger">Remove this tab</button>`;
        }
        else if (pick != null) box.innerHTML = `<h2>${names.length > 1 ? `Tab ${pick + 1}: its panel` : 'Its panel'} <button data-x aria-label="Close">✕</button></h2>${list(pick, names[pick])}<button data-later>Leave it empty (a container)</button>`;
        else box.innerHTML = `<h2>${esc(names.map(titleOf).join(' · '))} <button data-x aria-label="Close">✕</button></h2>
          <div class="sect"><b>${names.length > 1 ? 'Its tabs' : 'Its panel'}</b>
            ${names.map((n, k) => `<button class="cur ${n ? '' : 'none'}" ${names.length > 1 ? `data-tabopen="${k}" title="Edit this tab"` : `data-choose="${k}" title="Change it"`}>${names.length > 1 ? `<span class="muted small">Tab ${k + 1}</span> ` : ''}${esc(n ? titleOf(n) : 'Empty: a container')} <span class="muted">▾</span></button>`).join('')}
            <div class="row">${names.length > 1 ? '<button data-tab>+ Add a tab</button><button data-untab>− Remove the last tab</button>' : '<button data-tab>⧉ Make it tabs</button>'}</div></div>
          <div class="sect"><b>Split into 2</b><div class="sides">
            <button data-split="r" ${p.w < 2 ? ' disabled title="One column wide"' : ''}>⬌ Side by side</button><button data-split="b">⬍ One above the other</button></div></div>
          <div class="sect"><b>Size</b><div class="sizes">
            <label>Width <input type="number" data-bsize="w" min="1" max="${cols()}" value="${p.w}"> columns</label>
            <label>Height <input type="number" data-bsize="h" min="1" max="40" value="${p.h}" ${b.fit ? 'disabled' : ''}> rows</label>
            <label class="tog"><input type="checkbox" data-bfit ${b.fit ? 'checked' : ''}> Fit its contents</label>
            <span class="about">On the page, people may resize it:</span>
            <label class="tog"><input type="checkbox" data-bresize="w" ${b.resize?.w === false ? '' : 'checked'}> across</label>
            <label class="tog"><input type="checkbox" data-bresize="h" ${b.resize?.h === false ? '' : 'checked'}> up and down</label></div></div>
          <div class="sect"><b>Bar and controls</b><div class="togs">${CONTROLS.map(([k, label]) => `<label class="tog"><input type="checkbox" data-control="${k}" ${b.controls?.[k] === false ? '' : 'checked'} ${k !== 'bar' && b.controls?.bar === false ? 'disabled' : ''}> ${label}</label>`).join('')}</div></div>
          <button data-remove class="danger">Remove the block</button>`;
    }
    document.body.append(box);
    D.pop = { kind, at, near: near ?? D.pop?.near, box, pick };
    const editing = typeof pick === 'string' && pick.startsWith('tab:') ? Number(pick.slice(4)) : null;
    if (kind === 'block' && editing != null) D.open[at] = editing;
    if (kind === 'block' && D.selTab !== editing) { D.selTab = editing; D.sel = at; draw(); }
    const r = D.pop.near ?? { left: innerWidth / 2 - 160, bottom: 120 };
    box.style.left = `${Math.min(innerWidth - 336, Math.max(8, r.left))}px`;
    box.style.top = `${Math.min(innerHeight - box.offsetHeight - 8, Math.max(8, r.bottom + 6))}px`;
}
// the pop-up taken away first, then removed: removing it blurs its focused field, whose change must not act again
function closePop() { const box = D.pop?.box; D.pop = null; box?.remove(); if (D.selTab != null) { D.selTab = null; if (D.work) draw(); } }
/** The block's pop-up again, by the block as it is now drawn. */
const reopen = (at, pick = null) => openPop('block', at, document.querySelector(`.blk[data-block="${at}"]`)?.getBoundingClientRect(), pick);

/** A block split in two, the new half (empty) on a side: l, r (across), t, b (down: a row made for it where it is one row high). */
function split(bs, at, side) {
    const b = bs[at], p = num(b), hh = p.h > 1 ? { h: p.h } : {};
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
    // one row high: a row made under it (bottom) or at it (top); what is below moves down, what spans that row grows
    const row = side === 'b' ? p.y + 1 : p.y;
    bs.forEach((o, k) => { if (k === at) return; const q = num(o); if (q.y >= row) o.y = q.y + 1; else if (q.y + q.h - 1 >= row) o.h = q.h + 1; });
    if (side === 't') b.y = p.y + 1;
    bs.push({ panel: '', x: p.x, y: row, w: p.w });
}
/** A panel taken out of its place on the page (a block's panel, a tab, a tab's group): an emptied tab or block goes. */
function takeOut(bs, name) {
    const strip = x => isGroup(x) ? { ...x, panels: x.panels.map(strip).filter(y => y !== null) } : pn(x) === name ? null : x;
    for (let i = bs.length - 1; i >= 0; i--) {
        const items = namesOf(bs[i]).map(strip).filter(x => x !== null).map(tidy).filter(x => !(isGroup(x) && !x.panels.length));
        if (!items.length) bs.splice(i, 1); else setPanels(bs[i], items);
    }
}
const HERE = '#here#';
/** A panel put in a place marked HERE (its old place left first: a panel is on a page once); a block's controls kept. */
function putHere(bs, name) {
    takeOut(bs, name);
    const put = p => p === HERE ? name : p && typeof p === 'object' && p.panel === HERE ? { ...p, panel: name } : p;
    const deep = x => isGroup(x) ? { ...x, panels: x.panels.map(deep) } : put(x);
    for (const b of bs) setPanels(b, namesOf(b).map(deep));
}
/** A panel inside a block's shown tab clicked: its pick (a tab's group), or, panels together, the block's tab of it. */
function partPick(i, j) {
    const b = D.work.blocks[i], names = namesOf(b), on = Math.min(names.length - 1, D.open[i] ?? 0);
    return isGroup(names[on]) ? `blk:${on}:${j}` : Number(j);
}
const blockOf = name => D.work.blocks.findIndex(b => flatOf(b).includes(name));
/** The blocks of a split tab (or a split block in it), drawn as blocks, each with its path. */
function partsHtml(g, path, icons, k) {
    // its blocks, each its share of the room (its size: a weight), a divider between two to drag (B49)
    const w = j => Array.isArray(g.sizes) ? g.sizes[j] : 1, kk = k == null ? '' : `data-k="${k}"`;
    return `<div class="mgroup ${g.dir === 'column' ? 'col' : ''}">${g.panels.map((x, j) => (j ? `<div class="msplit" ${kk} data-g="${path.join('.')}" data-j="${j - 1}" title="Drag to share the room"></div>` : '')
        + (isGroup(x) ? `<div class="mnest" style="--w:${w(j)}">${partsHtml(x, [...path, j], icons, k)}</div>`
        : `<div class="mpart ${pn(x) ? '' : 'none'}" style="--w:${w(j)}" ${kk} data-part="${[...path, j].join('.')}" title="Click for this block; drag it onto another block, or an empty place">
            ${x?.controls?.bar === false ? '<div class="mbar nobar">no bar</div>' : `<div class="mbar"><span class="mtitle">${esc(titleOf(pn(x)))}</span><span class="mctl">${icons(x?.controls)}</span></div>`}
            <div class="mpbody">${esc(pn(x) || 'a container')}</div></div>`)).join('')}</div>`;
}
/** A block's panels set: one, a panel; more, tabs. */
const setPanels = (b, names) => { if (names.length === 1) { b.panel = names[0]; delete b.panels; delete b.together; } else { b.panels = names; delete b.panel; } };

document.addEventListener('change', e => {
    const t = e.target, bat = D.pop?.at;
    if (D.pop && (t.dataset?.bsize || 'bfit' in (t.dataset ?? {}) || t.dataset?.bresize)) {
        if (t.dataset.bsize) { const v = Math.max(1, Math.round(Number(t.value) || 1)), k = t.dataset.bsize;
            change(bs => { if (k === 'h' && v === 1) delete bs[bat].h; else bs[bat][k] = v; }, `${k === 'w' ? 'Width' : 'Height'} ${v}.`); }
        else if ('bfit' in t.dataset) change(bs => { if (t.checked) bs[bat].fit = true; else delete bs[bat].fit; }, t.checked ? 'As tall as its contents.' : 'As tall as its rows.');
        else { const k = t.dataset.bresize;
            change(bs => { const r = { ...(bs[bat].resize ?? {}) }; if (t.checked) delete r[k]; else r[k] = false; if (Object.keys(r).length) bs[bat].resize = r; else delete bs[bat].resize; },
                `People ${t.checked ? 'may' : 'may not'} resize it ${k === 'w' ? 'across' : 'up and down'}.`); }
        return reopen(bat);
    }
    const pc = e.target.dataset?.pcontrol;
    if (pc && D.pop) {
        const at = D.pop.at, [, ks, js] = D.pop.pick.split(':'), k = Number(ks), path = P(js), on = e.target.checked;
        change(bs => { const n = namesOf(bs[at]); const par = partAt(n[k], path.slice(0, -1)), last = path.at(-1), x = par.panels[last], cur = x && typeof x === 'object' ? x : { panel: x };
            const c = { ...(cur.controls ?? {}) }; if (on) delete c[pc]; else c[pc] = false;
            par.panels[last] = Object.keys(c).length ? { panel: cur.panel, controls: c } : cur.panel; setPanels(bs[at], n); }, `${CONTROLS.find(([x]) => x === pc)[1]} ${on ? 'on' : 'off'}.`);
        return reopen(at, `blk:${k}:${js}`);
    }
    const k = e.target.dataset?.control; if (!k || !D.pop) return;
    const at = D.pop.at, on = e.target.checked;
    change(bs => { const c = { ...(bs[at].controls ?? {}) }; if (on) delete c[k]; else c[k] = false; if (Object.keys(c).length) bs[at].controls = c; else delete bs[at].controls; },
        `${CONTROLS.find(([x]) => x === k)[1]} ${on ? 'on' : 'off'}.`);
    reopen(at);
});
document.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest?.('[data-x]')) return closePop();
    if (D.pop && t.closest('.pop')) {
        const { kind, at } = D.pop, b = t.closest('button');
        if (!b || b.disabled) return;
        const ds = b.dataset;
        if (ds.pick && kind === 'cell') {
            const [x, y] = at; let w = 1;
            // the block as wide as the free cells to its right in that row
            while (x + w < cols() && !D.work.blocks.some(o => over(num(o), { x: x + w, y, w: 1, h: 1 }))) w++;
            if (change(bs => { bs.push({ panel: HERE, x, y, w }); putHere(bs, ds.pick); }, `${titleOf(ds.pick)} added.`)) { D.sel = blockOf(ds.pick); draw(); }
            return closePop();
        }
        if (ds.pick && String(ds.slot).includes(':')) {
            const [k, jp] = ds.slot.split(':'), path = P(jp);
            change(bs => { const n = namesOf(bs[at]); const g = n[Number(k)], par = partAt(g, path.slice(0, -1)), last = path.at(-1), x = par.panels[last];
                par.panels[last] = x && typeof x === 'object' ? { ...x, panel: HERE } : HERE; setPanels(bs[at], n); putHere(bs, ds.pick); }, `${titleOf(ds.pick)} in the block.`);
            // the block it is in now (a block or tab before it may have gone): its dialog
            const b2 = blockOf(ds.pick); if (b2 < 0) return closePop();
            const items = namesOf(D.work.blocks[b2]);
            for (const [k2, item] of items.entries()) { const hit = leavesOf(item).find(([y]) => pn(y) === ds.pick); if (hit) return reopen(b2, isGroup(item) ? `blk:${k2}:${hit[1].join('.')}` : `tab:${k2}`); }
            return closePop();
        }
        if (ds.pick) { const k = Number(ds.slot); change(bs => { const n = namesOf(bs[at]); n[k] = HERE; setPanels(bs[at], n); putHere(bs, ds.pick); }, `${titleOf(ds.pick)} in it.`); D.sel = blockOf(ds.pick); draw(); return closePop(); }
        if ('later' in ds) return closePop();
        if ('emptyblock' in ds) {
            const [x, y] = at; let w = 1;
            while (x + w < cols() && !D.work.blocks.some(o => over(num(o), { x: x + w, y, w: 1, h: 1 }))) w++;
            if (change(bs => bs.push({ panel: '', x, y, w }), 'An empty container added.')) { D.sel = D.work.blocks.length - 1; draw(); }
            return closePop();
        }
        if (ds.choose) return reopen(at, Number(ds.choose));
        if (ds.tabopen) return reopen(at, `tab:${ds.tabopen}`);
        // the tab (and the block in it) being edited: tab:k, blk:k:path, part:k:path
        const seg = String(D.pop.pick ?? '').split(':'), pk = Number(seg[1]), pp = seg[2] != null ? P(seg[2]) : null;
        if (ds.blkopen) return reopen(at, `blk:${pk}:${ds.blkopen}`);
        if (ds.partchoose) return reopen(at, `part:${pk}:${ds.partchoose}`);
        // a block out of where it is in the split tab (a split block left with one block is that block)
        const cut = (n, path) => { const par = partAt(n[pk], path.slice(0, -1)); const [x] = par.panels.splice(path.at(-1), 1); n[pk] = tidy(n[pk]); return x; };
        if (ds.partout) {
            change(bs => { const n = namesOf(bs[at]); cut(n, P(ds.partout)); setPanels(bs[at], n); }, 'Block removed.');
            return reopen(at, isGroup(namesOf(D.work.blocks[at])[pk]) ? `tab:${pk}` : null);
        }
        if (ds.ptakeout) {
            // a block of the split tab out, into a block of the page on that side
            const x = partAt(namesOf(D.work.blocks[at])[pk], pp);
            if (change(bs => { const n = namesOf(bs[at]); cut(n, pp); setPanels(bs[at], n);
                split(bs, at, ds.ptakeout); Object.assign(bs[bs.length - 1], { panel: pn(x) }, x && typeof x === 'object' && x.controls ? { controls: x.controls } : {}); }, `${titleOf(pn(x))} a block of the page.`)) { D.sel = D.work.blocks.length - 1; draw(); }
            return closePop();
        }
        if (ds.tabsplit) {
            // split into 2: side by side (r) or one above the other (b); the second empty, its panel asked. A block in a split
            // tab: beside it when its split goes the same way, else it is split into 2 blocks itself (B46)
            const dir = ds.tabsplit === 'b' ? 'column' : 'row', same = g => (g.dir ?? 'row') === (dir === 'column' ? 'column' : 'row');
            const pair = x => ({ panels: [x, ''], ...(dir === 'column' ? { dir: 'column' } : {}) });
            let newPath;
            change(bs => { const n = namesOf(bs[at]);
                if (pp) { const par = partAt(n[pk], pp.slice(0, -1)), last = pp.at(-1);
                    if (same(par)) { par.panels.splice(last + 1, 0, ''); newPath = [...pp.slice(0, -1), last + 1]; }
                    else { par.panels[last] = pair(par.panels[last]); newPath = [...pp, 1]; } }
                else if (isGroup(n[pk]) && same(n[pk])) { n[pk].panels.push(''); newPath = [n[pk].panels.length - 1]; }
                else { n[pk] = pair(n[pk]); newPath = [1]; }
                setPanels(bs[at], n); }, `Split into 2, ${dir === 'row' ? 'side by side' : 'one above the other'}: the new block empty.`);
            return reopen(at, `part:${pk}:${newPath.join('.')}`);
        }
        if ('back' in ds) return reopen(at);
        if (ds.tabmove) {
            const k = Number(D.pop.pick.slice(4)), to = k + Number(ds.tabmove);
            change(bs => { const n = namesOf(bs[at]); [n[k], n[to]] = [n[to], n[k]]; setPanels(bs[at], n); }, 'Tab moved.');
            return reopen(at, `tab:${to}`);
        }
        if (ds.takeout) {
            // the tab out of the block, into a block of its own on that side; the block keeps its other tabs
            const k = Number(D.pop.pick.slice(4)), name = namesOf(D.work.blocks[at])[k];
            if (change(bs => { const n = namesOf(bs[at]); split(bs, at, ds.takeout); if (typeof name === 'object') { delete bs[bs.length - 1].panel; bs[bs.length - 1].panels = [name]; } else bs[bs.length - 1].panel = name; setPanels(bs[at], n.filter((_, x) => x !== k)); },
                `${titleOf(name)} taken out into its own block.`)) { D.sel = D.work.blocks.length - 1; D.selTab = null; draw(); }
            return closePop();
        }
        if (ds.untabk) {
            const k = Number(ds.untabk);
            change(bs => setPanels(bs[at], namesOf(bs[at]).filter((_, x) => x !== k)), 'Tab removed.');
            return reopen(at);
        }
        if (ds.split) {
            // split; then the new half's panel asked for
            if (change(bs => split(bs, at, ds.split), `Split into 2, ${ds.split === 'r' ? 'side by side' : 'one above the other'}: the new block empty.`)) { D.sel = D.work.blocks.length - 1; draw(); reopen(D.sel, 0); }
            return;
        }
        if ('tab' in ds) { const k = namesOf(D.work.blocks[at]).length; change(bs => setPanels(bs[at], [...namesOf(bs[at]), '']), k === 1 ? 'Made tabs.' : 'A tab added.'); return reopen(at, k); }
        if ('untab' in ds) { change(bs => setPanels(bs[at], namesOf(bs[at]).slice(0, -1)), 'A tab removed.'); return reopen(at); }
        if ('remove' in ds) { change(bs => bs.splice(at, 1), 'Block removed.'); D.sel = null; closePop(); draw(); }
        return;
    }
    const act = t.closest?.('[data-act]')?.dataset.act;
    if (act === 'save') {
        // an empty place is kept: a container (B42), filled later
        const res = await fetch(`${encodeURIComponent(NAME)}.json`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify(D.work) });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { D.saved = copy(body); D.work = copy(body); D.info.layout = D.info.layout === 'product' ? 'application' : D.info.layout; D.note = 'Saved: everyone gets this layout.'; }
        else D.note = `Not saved: ${body.error ?? res.status}`;
        return draw();
    }
    if (act === 'undo') return undo(true);
    if (act === 'redo') return undo(false);
    if (act === 'saveas') return saveAs();
    if (act === 'discard') { D.undo.push(copy(D.work.blocks)); D.redo = []; D.work = copy(D.saved); D.sel = null; D.note = 'Changes discarded.'; closePop(); return draw(); }
    // the preview in one browser tab named 'preview', used again each time (it shows the page as saved)
    if (act === 'preview') { const w = window.open(pageUrl(D.info), 'preview'); w?.focus(); return; }
    if (act === 'product') {
        if (!confirm(`Take ${D.info.title} back to the product's layout, for everyone?`)) return;
        const res = await fetch(`${encodeURIComponent(NAME)}.json`, { method: 'DELETE', credentials: 'same-origin', headers: { 'x-csrf-token': csrf() } });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { D.saved = copy(body); D.work = copy(body); D.info.layout = 'product'; D.sel = null; D.note = 'Back to the product\'s layout.'; }
        else D.note = `Not done: ${body.error ?? res.status}`;
        return draw();
    }
    const cell = t.closest?.('[data-cell]');
    if (cell) { D.sel = null; draw(); return openPop('cell', cell.dataset.cell.split(',').map(Number), cell.getBoundingClientRect()); }
    if (!t.closest?.('.blk') && D.pop) closePop();
});

// a block dragged: moved (or, by its corner, sized); a click without moving: its pop-up
document.addEventListener('pointerdown', e => {
    const el = e.target.closest?.('.blk'); if (!el || e.button !== 0) return;
    const tabK = e.target.closest('.mtab')?.dataset.tab, partJ = e.target.closest('.mpart')?.dataset.part;
    e.preventDefault();
    const sp = e.target.closest('.msplit'), mp = e.target.closest('.mpart[data-k]');
    if (sp) return splitDrag(e, Number(el.dataset.block), sp);
    if (mp && !e.target.closest('[data-size]')) return innerDrag(e, Number(el.dataset.block), mp);
    // its right edge: its width; its bottom edge: its height; its corner: both
    const axis = e.target.closest('[data-size]')?.dataset.size ?? null, sizing = !!axis, i = Number(el.dataset.block), start = num(D.work.blocks[i]);
    const { cw, rh } = geometry(), x0 = e.clientX, y0 = e.clientY, st0 = $('grid').scrollTop;
    const ghost = document.createElement('div'); ghost.className = 'ghost';
    let to = start, moved = false;
    const place = () => {
        const others = D.work.blocks.filter((_, k) => k !== i);
        const bad = to.x < 0 || to.y < 0 || to.w < 1 || to.h < 1 || to.x + to.w > cols() || others.some(o => over(to, num(o)));
        ghost.classList.toggle('bad', bad);
        Object.assign(ghost.style, { left: `${to.x * cw}px`, top: `${to.y * rh}px`, width: `${to.w * cw}px`, height: `${to.h * rh}px` });
    };
    const onMove = m => {
        scroller.follow(m, onMove);
        const dx = Math.round((m.clientX - x0) / cw), dy = Math.round((m.clientY - y0 + $('grid').scrollTop - st0) / rh);
        if (!moved && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 5) return;
        if (!moved) { moved = true; closePop(); el.classList.add('dragging'); $('grid').append(ghost); }
        to = sizing ? { ...start, w: axis.includes('w') ? Math.max(1, start.w + dx) : start.w, h: axis.includes('h') ? Math.max(1, start.h + dy) : start.h } : { ...start, x: start.x + dx, y: Math.max(0, start.y + dy) };
        // moved where it does not fit: fitted to the empty space under the pointer (as wide and high as that space, up to its own size)
        if (!sizing) {
            const others = D.work.blocks.filter((_, k) => k !== i), free = (x, y) => x >= 0 && x < cols() && y >= 0 && !others.some(o => over({ x, y, w: 1, h: 1 }, num(o)));
            const fits = r => r.x >= 0 && r.y >= 0 && r.x + r.w <= cols() && !others.some(o => over(r, num(o)));
            const g = $('grid').getBoundingClientRect(), cx = Math.floor((m.clientX - g.left) / cw), cy = Math.floor((m.clientY - g.top + $('grid').scrollTop) / rh);
            if (!fits(to) && free(cx, cy)) {
                let x = cx; while (x > 0 && free(x - 1, cy) && cx - x + 1 < start.w) x--;
                let w = 1; while (w < start.w && free(x + w, cy)) w++;
                let h = 1; while (h < start.h && [...Array(w).keys()].every(c => free(x + c, cy + h))) h++;
                to = { x, y: cy, w, h };
            }
        }
        // over another block (moving, not sizing): its panels and this one's change places
        const pts = sizing ? [] : document.elementsFromPoint(m.clientX, m.clientY);
        // over a block of a tab (this block of one panel): the two change places
        intoPart = !Array.isArray(D.work.blocks[i].panels) ? pts.map(x => x.closest?.('.mpart[data-k]')).find(x => x && !el.contains(x)) ?? null : null;
        const under = intoPart ? null : pts.map(x => x.closest?.('.blk')).find(x => x && x !== el);
        swapWith = under ? Number(under.dataset.block) : null;
        document.querySelectorAll('.blk.swap, .mpart.swap').forEach(x => x.classList.remove('swap'));
        (intoPart ?? under)?.classList.add('swap');
        ghost.hidden = swapWith != null || !!intoPart;
        place();
    };
    let swapWith = null, intoPart = null;
    const onUp = () => {
        removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); scroller.stop();
        ghost.remove(); el.classList.remove('dragging');
        if (!moved) { D.sel = i; draw(); return openPop('block', i, document.querySelector(`.blk[data-block="${i}"]`).getBoundingClientRect(), tabK != null ? `tab:${tabK}` : partJ != null ? partPick(i, partJ) : null); }
        if (intoPart) {
            const i2 = Number(intoPart.closest('.blk').dataset.block), k2 = Number(intoPart.dataset.k), p2 = P(intoPart.dataset.part);
            if (!pn(partAt(namesOf(D.work.blocks[i2])[k2], p2))) return change(bs => { const par = partAt(namesOf(bs[i2])[k2], p2.slice(0, -1)), o = bs[i];
                par.panels[p2.at(-1)] = o.controls ? { panel: o.panel ?? '', controls: o.controls } : o.panel ?? ''; bs.splice(i, 1); }, `${titleOf(D.work.blocks[i].panel)} put in the container.`);
            return change(bs => { const par = partAt(namesOf(bs[i2])[k2], p2.slice(0, -1)), j2 = p2.at(-1), leaf = par.panels[j2], o = bs[i];
                par.panels[j2] = o.controls ? { panel: o.panel ?? '', controls: o.controls } : o.panel ?? '';
                o.panel = pn(leaf); if (leaf && typeof leaf === 'object' && leaf.controls) o.controls = leaf.controls; else delete o.controls; }, 'The two blocks changed places.');
        }
        // dropped onto an empty container: it is filled (this block's panel in it, its own place left)
        if (swapWith != null && flatOf(D.work.blocks[swapWith]).every(n => !n)) {
            const keys = ['panel', 'panels', 'together', 'controls'], name = namesOf(D.work.blocks[i]).map(titleOf).join(' · ');
            return change(bs => { keys.forEach(k => delete bs[swapWith][k]); keys.filter(k => k in bs[i]).forEach(k => { bs[swapWith][k] = bs[i][k]; }); if (!('panel' in bs[swapWith]) && !('panels' in bs[swapWith])) bs[swapWith].panel = ''; bs.splice(i, 1); },
                `${name} put in the container.`);
        }
        if (swapWith != null) {
            // the two blocks keep their places; what is inside them changes places
            const keys = ['panel', 'panels', 'together', 'controls'], inside = b => Object.fromEntries(keys.filter(k => k in b).map(k => [k, b[k]]));
            return change(bs => { const a = inside(bs[i]), c = inside(bs[swapWith]); keys.forEach(k => { delete bs[i][k]; delete bs[swapWith][k]; }); Object.assign(bs[i], c); Object.assign(bs[swapWith], a); },
                `${namesOf(D.work.blocks[i]).map(titleOf).join(' · ')} and ${namesOf(D.work.blocks[swapWith]).map(titleOf).join(' · ')} changed places.`);
        }
        if (to.x === start.x && to.y === start.y && to.w === start.w && to.h === start.h) return draw();
        change(bs => { Object.assign(bs[i], { x: to.x, y: to.y, w: to.w }); if (to.h > 1) bs[i].h = to.h; else delete bs[i].h; }, sizing ? 'Sized.' : to.w !== start.w || to.h !== start.h ? 'Moved, fitted to the space.' : 'Moved.');
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
});
/** While dragging near the top or bottom of the blocks: they scroll (the drag followed as they do). */
const scroller = {
    last: null, move: null, raf: null,
    follow(m, move) { this.last = m; this.move = move; if (!this.raf) this.tick(); },
    tick() {
        const g = $('grid'), r = g.getBoundingClientRect(), y = this.last?.clientY;
        const step = y == null ? 0 : y < r.top + 48 ? -Math.ceil((r.top + 48 - y) / 4) : y > r.bottom - 48 ? Math.ceil((y - (r.bottom - 48)) / 4) : 0;
        if (step) { const before = g.scrollTop; g.scrollTop += step; if (g.scrollTop !== before) this.move?.(this.last); }
        this.raf = requestAnimationFrame(() => this.tick());
    },
    stop() { cancelAnimationFrame(this.raf); this.raf = null; this.last = null; this.move = null; },
};
/** A divider between two blocks of a tab dragged: their shares of the room (sizes, weights) changed. */
function splitDrag(e, i, sp) {
    const k = Number(sp.dataset.k), gpath = sp.dataset.g === '' ? [] : P(sp.dataset.g), j = Number(sp.dataset.j);
    const box = sp.parentElement, col = box.classList.contains('col'), a = sp.previousElementSibling, b = sp.nextElementSibling;
    const g = partAt(namesOf(D.work.blocks[i])[k], gpath), sizes = Array.isArray(g.sizes) ? [...g.sizes] : g.panels.map(() => 1);
    const total = sizes.reduce((t, x) => t + x, 0), room = (col ? box.clientHeight : box.clientWidth) - 6 * (sizes.length - 1), per = room / total;
    const x0 = col ? e.clientY : e.clientX, wa = sizes[j], wb = sizes[j + 1];
    let next = sizes;
    const onMove = m => {
        const d = ((col ? m.clientY : m.clientX) - x0) / per, na = Math.max(0.2, Math.min(wa + wb - 0.2, wa + d));
        next = [...sizes]; next[j] = +na.toFixed(2); next[j + 1] = +(wa + wb - na).toFixed(2);
        a.style.setProperty('--w', next[j]); b.style.setProperty('--w', next[j + 1]);
    };
    const onUp = () => {
        removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); scroller.stop();
        if (next === sizes) return;
        change(bs => { const n = namesOf(bs[i]); const gg = partAt(n[k], gpath); if (new Set(next).size > 1) gg.sizes = next; else delete gg.sizes; setPanels(bs[i], n); }, 'Sized.');
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
}
/** A block of a tab dragged: onto another block (of a tab, or of the page: one panel) they change places; onto an empty
 * place, it is a block of the page there; not moved: its dialog. */
function innerDrag(e, i, mp) {
    const k = Number(mp.dataset.k), path = P(mp.dataset.part), x0 = e.clientX, y0 = e.clientY;
    const leaf = partAt(namesOf(D.work.blocks[i])[k], path);
    const tag = document.createElement('div'); tag.className = 'dragtag'; tag.textContent = titleOf(pn(leaf));
    let moved = false, target = null;
    const lit = () => document.querySelectorAll('.swap').forEach(x => x.classList.remove('swap'));
    const onMove = m => {
        if (!moved && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 5) return;
        scroller.follow(m, onMove);
        if (!moved) { moved = true; closePop(); document.body.append(tag); mp.classList.add('dragging'); }
        Object.assign(tag.style, { left: `${m.clientX + 12}px`, top: `${m.clientY + 8}px` });
        lit();
        const under = document.elementsFromPoint(m.clientX, m.clientY);
        const part = under.map(x => x.closest?.('.mpart[data-k]')).find(x => x && x !== mp), cell = under.map(x => x.closest?.('.cell')).find(Boolean);
        const blk = under.map(x => x.closest?.('.blk')).find(x => x && !x.querySelector('.mpart'));
        target = part ? { part } : blk ? { blk } : cell ? { cell } : null;
        (part ?? blk?.querySelector('.box') ?? cell)?.classList.add('swap');
    };
    const onUp = () => {
        removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); scroller.stop();
        tag.remove(); lit(); mp.classList.remove('dragging');
        if (!moved) { D.sel = i; draw(); return openPop('block', i, document.querySelector(`.blk[data-block="${i}"]`).getBoundingClientRect(), `blk:${k}:${path.join('.')}`); }
        if (!target) return draw();
        const slot = (bs, bi, kk, p) => { const par = partAt(namesOf(bs[bi])[kk], p.slice(0, -1)); return [par.panels, p.at(-1)]; };
        if (target.part) {
            const i2 = Number(target.part.closest('.blk').dataset.block), k2 = Number(target.part.dataset.k), p2 = P(target.part.dataset.part);
            const empty = !pn(partAt(namesOf(D.work.blocks[i2])[k2], p2));
            if (empty) return change(bs => { const [a, ja] = slot(bs, i, k, path), [b, jb] = slot(bs, i2, k2, p2), mine = a[ja]; b[jb] = mine; a[ja] = '#gone#';
                for (const o of bs) setPanels(o, namesOf(o).map(function drop(x) { return isGroup(x) ? tidy({ ...x, panels: x.panels.filter(y => y !== '#gone#').map(drop) }) : x; }).filter(x => x !== '#gone#')); }, `${titleOf(pn(leaf))} put in the container.`);
            return change(bs => { const [a, ja] = slot(bs, i, k, path), [b, jb] = slot(bs, i2, k2, p2); [a[ja], b[jb]] = [b[jb], a[ja]]; }, 'The two blocks changed places.');
        }
        if (target.blk) {
            const i2 = Number(target.blk.dataset.block), other = D.work.blocks[i2];
            if (Array.isArray(other.panels)) { D.note = 'Not done: drop it onto a block of one panel, or onto one block of a tab.'; return draw(); }
            return change(bs => { const [a, ja] = slot(bs, i, k, path), o = bs[i2], mine = a[ja];
                a[ja] = o.controls ? { panel: o.panel ?? '', controls: o.controls } : o.panel ?? '';
                o.panel = pn(mine); if (mine && typeof mine === 'object' && mine.controls) o.controls = mine.controls; else delete o.controls; }, 'The two blocks changed places.');
        }
        const [cx, cy] = target.cell.dataset.cell.split(',').map(Number);
        let w = 1; while (w < 4 && cx + w < cols() && !D.work.blocks.some(o => over(num(o), { x: cx + w, y: cy, w: 1, h: 1 }))) w++;
        change(bs => { const n = namesOf(bs[i]); const par = partAt(n[k], path.slice(0, -1)); const [x] = par.panels.splice(path.at(-1), 1); n[k] = tidy(n[k]); setPanels(bs[i], n);
            bs.push({ panel: pn(x), x: cx, y: cy, w, ...(x && typeof x === 'object' && x.controls ? { controls: x.controls } : {}) }); }, `${titleOf(pn(leaf))} a block of the page.`);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
}
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return closePop();
    // Ctrl+Z undoes, Ctrl+Y (or Ctrl+Shift+Z) redoes; not while typing in a field
    if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); undo(!e.shiftKey); } else if (k === 'y') { e.preventDefault(); undo(false); }
});
/** Save as: this layout as a new page (its name, its title), the application's own; then designed in its place. */
function saveAs() {
    closePop();
    const box = document.createElement('div');
    box.className = 'pop saveas';
    box.innerHTML = `<h2>Save as a new page <button data-x aria-label="Close">✕</button></h2>
      <form onsubmit="return false" class="cmds"><label>Its name <input name="name" required pattern="[a-z][a-z0-9-]{0,40}" placeholder="hr-cases"></label>
        <span class="about">lower-case letters, digits and -; its address /ui/page/&lt;name&gt;</span>
        <label>Its title <input name="title" required value="${esc(D.info.title)} (copy)"></label>
        <p class="about msg"></p><button type="submit" class="primary">Save as a new page</button></form>`;
    document.body.append(box);
    Object.assign(box.style, { left: `${Math.max(8, innerWidth - 360)}px`, top: '56px' });
    const form = box.querySelector('form'), msg = box.querySelector('.msg');
    box.querySelector('[data-x]').onclick = () => box.remove();
    form.onsubmit = async e => {
        e.preventDefault();
        if (!form.reportValidity()) return false;
        const name = form.name.value.trim(), title = form.title.value.trim();
        if (D.names.includes(name)) { msg.textContent = `There is a page ${name} already.`; return false; }
        const res = await fetch(`${encodeURIComponent(name)}.json`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() },
            body: JSON.stringify({ skin: D.info.skin, title, ...(D.info.url ? { url: D.info.url } : {}), columns: cols(), blocks: D.work.blocks }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) { msg.textContent = `Not saved: ${body.error ?? res.status}`; return false; }
        // the new page designed here; this page left as it was saved
        D.work = copy(D.saved);
        location.href = `design.html?page=${encodeURIComponent(name)}`;
        return false;
    };
    form.name.focus();
}
addEventListener('resize', () => { if (D.work) draw(); });
addEventListener('beforeunload', e => { if (D.work && changed()) e.preventDefault(); });

if (await load()) draw();
