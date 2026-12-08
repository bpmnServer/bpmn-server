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
        if (list) { D.offered = list; frame.remove(); if (D.pop) openPop(D.pop.kind, D.pop.at); return; }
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

/** A pop-up: a block's panels, or a panel for a new block in an empty cell. */
function openPop(kind, at, near) {
    closePop();
    const box = document.createElement('div');
    box.className = 'pop';
    const free = (D.offered ?? []).filter(n => !used().has(n));
    const pick = label => D.offered == null ? '<p class="muted small">Reading the panels this page has…</p>'
        : !free.length ? '<p class="muted small">Every panel of this page is on it.</p>'
        : `<select data-pick><option value="">${label}</option>${free.map(n => `<option value="${esc(n)}">${esc(titleOf(n))} (${esc(n)})</option>`).join('')}</select>`;
    if (kind === 'cell') {
        box.innerHTML = `<h2>A new block <button data-x aria-label="Close">✕</button></h2>${pick('Its panel…')}`;
    } else {
        const b = D.work.blocks[at], names = namesOf(b);
        box.innerHTML = `<h2>What is inside <button data-x aria-label="Close">✕</button></h2>
          <ul>${names.map(n => `<li><span><b>${esc(titleOf(n))}</b> <code>${esc(n)}</code><br><span class="about">${esc(REGISTRY.panels?.[n]?.about ?? '')}</span></span>
            ${names.length > 1 ? `<button data-out="${esc(n)}" title="Take it out of the block">✕</button>` : ''}</li>`).join('')}</ul>
          ${pick('Add a panel to it…')}
          <div class="row">${names.length > 1 ? `<button data-kind>${b.together ? 'As tabs' : 'Side by side'}</button>` : '<span></span>'}<button data-remove class="danger">Remove the block</button></div>`;
    }
    document.body.append(box);
    D.pop = { kind, at, near: near ?? D.pop?.near, box };
    const r = D.pop.near ?? { left: innerWidth / 2 - 150, bottom: 120 };
    box.style.left = `${Math.min(innerWidth - 316, Math.max(8, r.left))}px`;
    box.style.top = `${Math.min(innerHeight - box.offsetHeight - 8, Math.max(8, r.bottom + 6))}px`;
}
function closePop() { D.pop?.box.remove(); D.pop = null; }

document.addEventListener('change', e => {
    const name = e.target.dataset?.pick !== undefined ? e.target.value : null;
    if (!name || !D.pop) return;
    const { kind, at } = D.pop;
    if (kind === 'cell') {
        // the block as wide as the free cells to its right in that row
        const [x, y] = at; let w = 1;
        while (x + w < cols() && !D.work.blocks.some(b => over(num(b), { x: x + w, y, w: 1, h: 1 }))) w++;
        if (change(bs => bs.push({ panel: name, x, y, w }), `${titleOf(name)} added.`)) { D.sel = D.work.blocks.length - 1; draw(); }
        closePop();
    } else {
        change(bs => { const b = bs[at]; bs[at] = { ...b, panels: [...namesOf(b), name] }; delete bs[at].panel; }, `${titleOf(name)} added to the block.`);
        openPop('block', at);
    }
});
document.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest?.('[data-x]')) return closePop();
    if (D.pop && t.closest('.pop')) {
        const at = D.pop.at;
        if (t.dataset.out) { change(bs => { const b = bs[at], rest = namesOf(b).filter(n => n !== t.dataset.out); if (rest.length === 1) { bs[at] = { ...b, panel: rest[0] }; delete bs[at].panels; delete bs[at].together; } else b.panels = rest; }, `${titleOf(t.dataset.out)} taken out.`); openPop('block', at); }
        else if ('kind' in t.dataset) { change(bs => { if (bs[at].together) delete bs[at].together; else bs[at].together = true; }); openPop('block', at); }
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
