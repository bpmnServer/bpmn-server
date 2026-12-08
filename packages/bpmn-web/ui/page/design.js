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
const D = { info: null, saved: null, work: null, offered: null, sel: null, note: '', pop: null };

const cols = () => Number(D.work?.columns) || 12;
const num = b => ({ x: Number(b.x) || 0, y: Number(b.y) || 0, w: Number(b.w) || cols(), h: Number(b.h) || 1 });
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const namesOf = b => b.panels ?? [b.panel];
const titleOf = n => REGISTRY.panels?.[n]?.title ?? n;
const used = () => new Set(D.work.blocks.flatMap(namesOf));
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
    if (!bad) D.work.blocks = next;
    draw();
    return !bad;
}

/** The page's address, as the page customizer opens it. */
function pageUrl(p) {
    if (p.url) return `${p.url}?page=${encodeURIComponent(p.name)}`;
    return `index.html?${new URLSearchParams({ skin: p.skin ?? 'catalog', page: p.name })}`;
}

async function load() {
    const res = await fetch('data/pages', { credentials: 'same-origin' });
    if (!res.ok || !/json/.test(res.headers.get('content-type') ?? '')) { $('bar').innerHTML = '<b>Design</b> <span class="muted">The designer is for administrators.</span>'; return false; }
    D.info = (await res.json()).pages.find(p => p.name === NAME);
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
        if (list) { D.offered = list; frame.remove(); if (D.pop) openPop(D.pop.kind, D.pop.at, null, D.pop.wish); return; }
        if (n < 100) setTimeout(() => ask(n + 1), 200); else { D.offered = Object.keys(REGISTRY.panels ?? {}); frame.remove(); }
    };
    ask();
    return true;
}

function bar() {
    $('bar').innerHTML = `<h1>${esc(D.info.title)}</h1><code>${esc(NAME)}</code><span class="muted small">${esc(D.info.skin ?? '')}</span>
      <span class="note">${esc(D.note)}</span>
      <span class="right"><span class="muted small">Click an empty cell to add a block; drag a block to move it, its corner to size it; click it for its panels.</span>
        <button data-act="save" class="primary" ${changed() ? '' : 'disabled'}>Save for everyone</button>
        <button data-act="discard" ${changed() ? '' : 'disabled'}>Discard</button>
        <button data-act="preview" title="The page, live, in a new tab">Preview ↗</button>
        ${D.info.layout === 'application' ? '<button data-act="product" class="danger" title="The application\'s layout taken away">Product layout</button>' : ''}</span>`;
}

/** The grid's cell size: every row of blocks, and one more to add to, in the window. */
function geometry() {
    const g = $('grid'), rows = Math.max(1, ...D.work.blocks.map(b => num(b).y + num(b).h)) + 1;
    return { cw: g.clientWidth / cols(), rh: Math.max(44, g.clientHeight / rows), rows };
}
function draw() {
    bar();
    const { cw, rh, rows } = geometry(), at = (x, y, w, h) => `left:${x * cw}px;top:${y * rh}px;width:${w * cw}px;height:${h * rh}px`;
    const taken = (x, y) => D.work.blocks.some(b => over(num(b), { x, y, w: 1, h: 1 }));
    let cells = '';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols(); x++) if (!taken(x, y)) cells += `<div class="cell" data-cell="${x},${y}" style="${at(x, y, 1, 1)}" title="Add a block here"></div>`;
    $('grid').innerHTML = cells + D.work.blocks.map((b, i) => {
        const p = num(b), names = namesOf(b);
        return `<div class="blk ${D.sel === i ? 'on' : ''}" data-block="${i}" style="${at(p.x, p.y, p.w, p.h)}"><div class="box">
          <span class="t">${esc(names.map(titleOf).join(b.together ? ' | ' : ' · '))}</span>
          <span class="n">${names.length > 1 ? (b.together ? 'side by side' : 'tabs') : esc(names[0])} · ${p.w}×${p.h}</span>
          <span class="size" data-size="${i}" title="Drag to size it"></span></div></div>`;
    }).join('');
}

/**
 * A pop-up (B36): for an empty cell, the new block's panel; for a block, what is inside it (its panel, changed by
 * choosing another; or its tabs, each a panel), Split into 2 horizontally (left | right) or vertically (top / bottom),
 * Make it tabs (# of tabs), Remove the block. What a new half or a new tab holds is asked for: a block always holds a panel.
 */
function openPop(kind, at, near, wish = {}) {
    closePop();
    const box = document.createElement('div');
    box.className = 'pop';
    const free = (D.offered ?? []).filter(n => !used().has(n));
    const options = (current, label) => `${label ? `<option value="">${label}</option>` : ''}${current ? `<option value="${esc(current)}" selected>${esc(titleOf(current))}</option>` : ''}${free.map(n => `<option value="${esc(n)}">${esc(titleOf(n))} (${esc(n)})</option>`).join('')}`;
    const reading = D.offered == null ? '<p class="muted small">Reading the panels this page has…</p>' : '';
    if (kind === 'cell') {
        box.innerHTML = `<h2>A new block <button data-x aria-label="Close">✕</button></h2>${reading || (free.length ? `<select data-new>${options(null, 'Its panel…')}</select>` : '<p class="muted small">Every panel of this page is on it.</p>')}`;
    } else {
        const b = D.work.blocks[at], names = namesOf(b), p = num(b), tabs = names.length + (wish.tabs ?? 0);
        const about = n => `<span class="about">${esc(REGISTRY.panels?.[n]?.about ?? '')}</span>`;
        box.innerHTML = `<h2>What is inside <button data-x aria-label="Close">✕</button></h2>
          ${reading}
          ${names.length === 1 ? `<label class="small muted">Its panel</label><select data-swap="0">${options(names[0])}</select>${about(names[0])}`
            : `<ul>${names.map((n, k) => `<li><span class="small muted">Tab ${k + 1}</span><select data-swap="${k}">${options(n)}</select><button data-out="${k}" title="Take this tab out">✕</button></li>`).join('')}
              ${Array.from({ length: wish.tabs ?? 0 }, (_, k) => `<li><span class="small muted">Tab ${names.length + k + 1}</span><select data-newtab>${options(null, 'Its panel…')}</select></li>`).join('')}</ul>`}
          ${names.length === 1 && wish.tabs ? `<ul>${Array.from({ length: wish.tabs }, (_, k) => `<li><span class="small muted">Tab ${k + 2}</span><select data-newtab>${options(null, 'Its panel…')}</select></li>`).join('')}</ul>` : ''}
          <label class="row small">Make it tabs: <input type="number" data-tabs min="1" max="${names.length + free.length}" value="${tabs}" style="width:60px"> <span class="muted">tab${tabs === 1 ? '' : 's'}, each a panel</span></label>
          ${b.together ? '<button data-astabs>Its panels as tabs (not side by side)</button>' : ''}
          <div class="row"><button data-split="h" ${p.w < 2 ? 'disabled title="One column wide: it cannot be split across"' : ''}>⬌ Split into 2 horizontally</button><button data-split="v">⬍ Split into 2 vertically</button></div>
          ${wish.split ? `<label class="small muted">${wish.split === 'h' ? 'The right' : 'The lower'} half's panel</label><select data-splitpick>${options(null, 'Its panel…')}</select>` : ''}
          <div class="row"><span></span><button data-remove class="danger">Remove the block</button></div>`;
    }
    document.body.append(box);
    D.pop = { kind, at, near: near ?? D.pop?.near, box, wish };
    const r = D.pop.near ?? { left: innerWidth / 2 - 160, bottom: 120 };
    box.style.left = `${Math.min(innerWidth - 336, Math.max(8, r.left))}px`;
    box.style.top = `${Math.min(innerHeight - box.offsetHeight - 8, Math.max(8, r.bottom + 6))}px`;
}
// the pop-up taken away first, then removed: removing it blurs its focused field, whose change must not act again
function closePop() { const box = D.pop?.box; D.pop = null; box?.remove(); }

/** A block split in two: across (left | right) or down (top / bottom: a row made for it where it is one row high). */
function split(bs, at, how, name) {
    const b = bs[at], p = num(b);
    if (how === 'h') { const w1 = Math.ceil(p.w / 2); Object.assign(b, { w: w1 }); bs.push({ panel: name, x: p.x + w1, y: p.y, w: p.w - w1, ...(p.h > 1 ? { h: p.h } : {}) }); return; }
    if (p.h >= 2) { const h1 = Math.ceil(p.h / 2); Object.assign(b, { h: h1 }); bs.push({ panel: name, x: p.x, y: p.y + h1, w: p.w, h: p.h - h1 }); return; }
    // one row high: a row under it, for the lower half; what is below moves down, what spans its row grows
    bs.forEach((o, k) => { if (k === at) return; const q = num(o); if (q.y > p.y) o.y = q.y + 1; else if (q.y + q.h - 1 >= p.y) o.h = q.h + 1; });
    bs.push({ panel: name, x: p.x, y: p.y + 1, w: p.w });
}
/** A block's panels set: one, a panel; more, tabs. */
const setPanels = (b, names) => { if (names.length === 1) { b.panel = names[0]; delete b.panels; delete b.together; } else { b.panels = names; delete b.panel; } };

document.addEventListener('change', e => {
    const t = e.target, ds = t.dataset ?? {};
    if (!D.pop || !D.pop.box.contains(t)) return;
    const { kind, at, wish } = D.pop;
    if ('new' in ds && t.value) {
        const [x, y] = at; let w = 1;
        // the block as wide as the free cells to its right in that row
        while (x + w < cols() && !D.work.blocks.some(b => over(num(b), { x: x + w, y, w: 1, h: 1 }))) w++;
        if (change(bs => bs.push({ panel: t.value, x, y, w }), `${titleOf(t.value)} added.`)) { D.sel = D.work.blocks.length - 1; draw(); }
        return closePop();
    }
    if (kind !== 'block') return;
    if ('swap' in ds) { const k = Number(ds.swap); change(bs => { const n = namesOf(bs[at]); n[k] = t.value; setPanels(bs[at], n); }, `${titleOf(t.value)} in it.`); return openPop('block', at, null, wish); }
    if ('newtab' in ds && t.value) { change(bs => setPanels(bs[at], [...namesOf(bs[at]), t.value]), `${titleOf(t.value)} a tab of it.`); return openPop('block', at, null, { ...wish, tabs: Math.max(0, (wish.tabs ?? 0) - 1) }); }
    if ('tabs' in ds) {
        const want = Math.max(1, Number(t.value) || 1), have = namesOf(D.work.blocks[at]).length;
        if (want < have) { change(bs => setPanels(bs[at], namesOf(bs[at]).slice(0, want)), want === 1 ? 'One panel, no tabs.' : `${want} tabs.`); return openPop('block', at, null, { ...wish, tabs: 0 }); }
        return openPop('block', at, null, { ...wish, tabs: want - have });
    }
    if ('splitpick' in ds && t.value) {
        if (change(bs => split(bs, at, wish.split, t.value), `Split: ${titleOf(t.value)} in the new half.`)) { D.sel = D.work.blocks.length - 1; draw(); }
        return closePop();
    }
});
document.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest?.('[data-x]')) return closePop();
    if (D.pop && t.closest('.pop')) {
        const at = D.pop.at;
        const wish = D.pop.wish ?? {};
        if (t.dataset.out) { const k = Number(t.dataset.out); change(bs => setPanels(bs[at], namesOf(bs[at]).filter((_, i) => i !== k)), 'Tab taken out.'); openPop('block', at, null, wish); }
        else if ('astabs' in t.dataset) { change(bs => { delete bs[at].together; }, 'Its panels as tabs.'); openPop('block', at, null, wish); }
        else if (t.dataset.split && !t.disabled) openPop('block', at, null, { ...wish, split: t.dataset.split });
        else if ('remove' in t.dataset) { change(bs => bs.splice(at, 1), 'Block removed.'); D.sel = null; closePop(); draw(); }
        return;
    }
    const act = t.closest?.('[data-act]')?.dataset.act;
    if (act === 'save') {
        const res = await fetch(`${encodeURIComponent(NAME)}.json`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify(D.work) });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { D.saved = copy(body); D.work = copy(body); D.info.layout = D.info.layout === 'product' ? 'application' : D.info.layout; D.note = 'Saved: everyone gets this layout.'; }
        else D.note = `Not saved: ${body.error ?? res.status}`;
        return draw();
    }
    if (act === 'discard') { D.work = copy(D.saved); D.sel = null; D.note = 'Changes discarded.'; closePop(); return draw(); }
    if (act === 'preview') return window.open(pageUrl(D.info), '_blank');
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
    e.preventDefault();
    const i = Number(el.dataset.block), sizing = !!e.target.closest('[data-size]'), start = num(D.work.blocks[i]);
    const { cw, rh } = geometry(), x0 = e.clientX, y0 = e.clientY;
    const ghost = document.createElement('div'); ghost.className = 'ghost';
    let to = start, moved = false;
    const place = () => {
        const others = D.work.blocks.filter((_, k) => k !== i);
        const bad = to.x < 0 || to.y < 0 || to.w < 1 || to.h < 1 || to.x + to.w > cols() || others.some(o => over(to, num(o)));
        ghost.classList.toggle('bad', bad);
        Object.assign(ghost.style, { left: `${to.x * cw}px`, top: `${to.y * rh}px`, width: `${to.w * cw}px`, height: `${to.h * rh}px` });
    };
    const onMove = m => {
        const dx = Math.round((m.clientX - x0) / cw), dy = Math.round((m.clientY - y0) / rh);
        if (!moved && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 5) return;
        if (!moved) { moved = true; closePop(); el.classList.add('dragging'); $('grid').append(ghost); }
        to = sizing ? { ...start, w: Math.max(1, start.w + dx), h: Math.max(1, start.h + dy) } : { ...start, x: start.x + dx, y: Math.max(0, start.y + dy) };
        place();
    };
    const onUp = () => {
        removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp);
        ghost.remove(); el.classList.remove('dragging');
        if (!moved) { D.sel = i; draw(); return openPop('block', i, document.querySelector(`.blk[data-block="${i}"]`).getBoundingClientRect()); }
        if (to.x === start.x && to.y === start.y && to.w === start.w && to.h === start.h) return draw();
        change(bs => Object.assign(bs[i], { x: to.x, y: to.y, w: to.w, h: to.h }), sizing ? 'Sized.' : 'Moved.');
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
addEventListener('resize', () => { if (D.work) draw(); });
addEventListener('beforeunload', e => { if (D.work && changed()) e.preventDefault(); });

if (await load()) draw();
