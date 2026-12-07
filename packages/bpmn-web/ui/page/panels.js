// The panels a page (ui/page/pages/*.page.json) is made of. Each: `html(ctx, opts)` draws it, `wire(ctx, el, opts)`
// makes it work; `defaults` are its options when the page names none. A panel reads the page's data (ctx.data), talks
// to the others on the page by ctx.bus (a filter chosen, a step played), and asks for another page by an action
// (ctx.act('case.view', { case })). What a person may see is the data routes' (API v3's): a panel draws what it got.
import { esc } from '../lib.js';

const STATUS = { end: ['ok', 'done'], wait: ['warn', 'waiting'], start: ['warn', 'running'], error: ['bad', 'failed'], cancelled: ['', 'cancelled'], running: ['warn', 'running'], terminated: ['', 'ended early'] };
const chip = s => { const [k, l] = STATUS[s] ?? ['', s ?? '—']; return `<span class="chip ${k}">${esc(l)}</span>`; };
const when = t => t ? esc(new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) : '—';
const clock = t => t ? esc(new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })) : '';
const steps = c => (c?.items ?? []).filter(i => !/Flow$/.test(i.type));
const keep = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) ?? 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
const theCase = ctx => ctx.data.case;
const problem = c => !c ? '<p class="pad muted">No case.</p>' : c.error ? `<p class="pad note">${esc(c.error)}</p>`
    : c.summaryOnly ? `<p class="pad note">You see this case as a summary: ${esc(c.summaryOnly.label || c.summaryOnly.name)}, ${esc(c.summaryOnly.status ?? '')}.</p>` : null;
const card = (key, title, body) => `<details class="pg-card" data-card="${key}" ${keep(`owf.page.card.${key}`) === false ? '' : 'open'}><summary><h3>${esc(title)}</h3></summary><div class="pg-card-body">${body}</div></details>`;
const wireCards = el => el.querySelectorAll('details[data-card]').forEach(d => d.addEventListener('toggle', () => keep(`owf.page.card.${d.dataset.card}`, d.open)));

// ---- one case
const instanceHead = {
    html(ctx) {
        const c = theCase(ctx), bad = problem(c);
        if (bad) return bad;
        const i = c.instance;
        return `<div class="pg-ihead"><div><h2>Instance Details</h2><div class="small">${esc(i.label || i.name)} ${chip(i.status)}</div>
          <div class="small"><a href="#" data-act="model.view">How this process goes</a></div></div><div class="muted small">ID: ${esc(i.id)}</div></div>`;
    },
    wire(ctx, el) { el.querySelector('[data-act="model.view"]')?.addEventListener('click', e => { e.preventDefault(); ctx.act('model.view', { model: theCase(ctx).instance.name }); }); },
};
const instanceInfo = {
    title: 'Instance information',
    html(ctx) {
        const c = theCase(ctx); if (problem(c)) return '';
        const i = c.instance, last = steps(c).reduce((t, x) => [x.endedAt, x.startedAt, t].filter(Boolean).sort().at(-1), null);
        const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
        return card('info', 'Instance information', `<dl class="pg-dl">${row('Model', esc(i.name))}${row('Status', chip(i.status))}${i.label && i.label !== i.name ? row('Label', esc(i.label)) : ''}${row('Started', when(i.startedAt))}${row('Ended', when(i.endedAt))}${row('Last activity', when(last))}${row('Last element', esc(c.lastElement ?? '—'))}</dl>`);
    },
    wire: (ctx, el) => wireCards(el),
};
const instanceData = {
    title: 'Instance data',
    html(ctx) {
        const c = theCase(ctx); if (problem(c)) return '';
        const entries = Object.entries(c.instance.data ?? {}).filter(([k]) => !k.startsWith('_'));
        return card('data', 'Instance data', `${entries.length ? `<dl class="pg-dl">${entries.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</dd></div>`).join('')}</dl>` : '<p class="muted small">No instance data.</p>'}
          ${c.actors?.length ? `<h4>Actors</h4><dl class="pg-dl">${c.actors.map(a => `<div><dt>${esc(a.name)}</dt><dd>${esc(a.who)}</dd></div>`).join('')}</dl>` : ''}`);
    },
    wire: (ctx, el) => wireCards(el),
};

// ---- the diagram, its steps marked; a click: what happened there
const SVGNS = 'http://www.w3.org/2000/svg';
const diagram = {
    title: 'Process diagram', defaults: { tools: ['tokens', 'simulate', 'playground'] },
    html(ctx, o) {
        const c = theCase(ctx); if (problem(c)) return '';
        const t = o.tools ?? [];
        return `<div class="pg-ph"><h3>Process diagram</h3><span class="pg-tools">${t.includes('tokens') ? '<button class="btn small on" data-tool="tokens" title="The steps numbered as they ran">Show tokens</button>' : ''}
            ${t.includes('simulate') ? '<button class="btn small" data-tool="simulate">▶ Simulate</button>' : ''}${t.includes('playground') ? '<button class="btn small" data-tool="playground" title="Go on with this case a step at a time (the editor\'s Playground)">Playground</button>' : ''}
            <span class="pg-zoom"><button class="btn small" data-zoom="-1">−</button><button class="btn small" data-zoom="0">Fit</button><button class="btn small" data-zoom="1">+</button></span></span></div>
          <div class="pg-canvas">${c.svg ?? '<p class="pad muted">No diagram.</p>'}</div><div class="pg-pop" hidden></div>`;
    },
    wire(ctx, el) {
        const c = theCase(ctx); if (problem(c)) return;
        const canvas = el.querySelector('.pg-canvas'), svg = canvas.querySelector('svg'); if (!svg) return;
        const vb = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number), w = vb[2] || 800, h = vb[3] || 400;
        svg.removeAttribute('width'); svg.removeAttribute('height');
        let scale = 1; const size = () => { svg.style.width = `${w * scale}px`; svg.style.height = `${h * scale}px`; };
        const fit = () => { scale = Math.min((canvas.clientWidth - 24) / w, (Math.min(canvas.clientHeight || 520, 520) - 24) / h, 1.2); size(); }; fit();
        el.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => { const z = Number(b.dataset.zoom); if (!z) fit(); else { scale = Math.max(.2, Math.min(3, scale * (z > 0 ? 1.25 : .8))); size(); } });
        const g = id => svg.querySelector(`[data-element-id="${CSS.escape(id)}"]`);
        const mark = (upTo = Infinity) => {
            svg.querySelectorAll('.run-done,.run-wait,.run-now').forEach(e => e.classList.remove('run-done', 'run-wait', 'run-now'));
            svg.querySelectorAll('.pg-seq').forEach(e => e.remove());
            c.items.filter(i => i.seq == null || i.seq <= upTo).forEach(i => {
                const e = g(i.elementId); if (!e) return;
                e.classList.add(i.seq === upTo ? 'run-now' : i.status === 'wait' && upTo === Infinity ? 'run-wait' : 'run-done');
                if (!/Flow$/.test(i.type) && i.seq != null) {
                    const b = e.getBBox?.(); if (!b) return;
                    const t = document.createElementNS(SVGNS, 'text'); t.setAttribute('x', b.x - 2); t.setAttribute('y', b.y - 3); t.setAttribute('class', 'pg-seq'); t.textContent = i.seq; e.appendChild(t);
                }
            });
        };
        mark();
        ctx.bus.addEventListener('play', e => { mark(e.detail?.seq ?? Infinity); const at = e.detail?.seq != null ? c.items.find(i => i.seq === e.detail.seq) : null; if (at) g(at.elementId)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
        ctx.bus.addEventListener('focus', e => { const x = g(e.detail); x?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); x?.classList.add('pg-hit'); setTimeout(() => x?.classList.remove('pg-hit'), 1600); });
        const pop = el.querySelector('.pg-pop');
        canvas.onclick = e => {
            const x = e.target.closest?.('[data-element-id]'); if (!x) { pop.hidden = true; return; }
            const id = x.getAttribute('data-element-id'), mine = c.items.filter(i => i.elementId === id);
            pop.innerHTML = `<b>${esc(mine[0]?.name || id)}</b> <span class="muted small">${esc(mine[0]?.type ?? '')}</span>${mine.length ? `<ul>${mine.map(i => `<li>#${i.seq} ${chip(i.status)} ${clock(i.startedAt)}${i.userName ? ` · ${esc(i.userName)}` : ''}${(c.stories?.[i.seq]?.events ?? []).slice(0, 3).map(s => `<div class="small muted">${esc(s.word)}</div>`).join('')}</li>`).join('')}</ul>` : '<p class="small muted">Not reached in this case.</p>'}`;
            pop.hidden = false;
        };
        el.querySelector('[data-tool="tokens"]')?.addEventListener('click', b => { b.currentTarget.classList.toggle('on'); svg.classList.toggle('pg-noseq'); });
        el.querySelector('[data-tool="simulate"]')?.addEventListener('click', () => ctx.bus.dispatchEvent(new CustomEvent('simulate')));
        el.querySelector('[data-tool="playground"]')?.addEventListener('click', () => ctx.act('case.debug', { model: c.instance.name, case: c.instance.id }));
    },
};

// ---- Simulate: the case's steps played on the diagram, each with what happened and why
const simulate = {
    title: 'Simulate', defaults: { speed: 1 },
    html(ctx) {
        if (problem(theCase(ctx))) return '';
        return `<div class="pg-simbar"><b>Simulate</b><button class="btn small" data-sim="back">◀ Back</button><button class="btn small" data-sim="step">Step ▶</button><button class="btn small" data-sim="play">▶ Play</button><button class="btn small" data-sim="stop">■ Stop</button>
          <span class="pg-speed"><button class="btn small" data-speed="-1">«</button><span class="v"></span><button class="btn small" data-speed="1">»</button></span><span class="muted small pg-simtext"></span></div><ul class="pg-simwhy" hidden></ul>`;
    },
    wire(ctx, el, o) {
        const c = theCase(ctx); if (problem(c)) return;
        const list = c.items.filter(i => i.seq != null).sort((a, b) => a.seq - b.seq), SPEEDS = [.5, 1, 1.5, 2, 3];
        let at = 0, timer = null, speed = keep('owf.page.speed') ?? o.speed ?? 1;
        const text = el.querySelector('.pg-simtext'), why = el.querySelector('.pg-simwhy');
        el.querySelector('.pg-speed .v').textContent = `${speed}×`;
        const show = () => {
            const i = list[at - 1];
            ctx.bus.dispatchEvent(new CustomEvent('play', { detail: { seq: i?.seq ?? null } }));
            if (!i) { text.textContent = ''; why.hidden = true; return; }
            text.textContent = `${at} of ${list.length}: ${i.name || i.elementId} (${i.type}) ${STATUS[i.status]?.[1] ?? i.status}`;
            const st = c.stories?.[i.seq];
            why.innerHTML = [...(st?.by ?? []).map(b => `<li><b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}</li>`),
                ...(st?.events ?? []).map(e => `<li>${esc(e.word)}${(e.decisions ?? []).map(d => d.why ? `<div class="small muted">${esc(d.why)}</div>` : '').join('')}</li>`)].join('');
            why.hidden = !why.innerHTML;
        };
        const stop = () => { clearTimeout(timer); timer = null; };
        const step = () => { if (at >= list.length) { stop(); at = 0; show(); ctx.bus.dispatchEvent(new CustomEvent('play', { detail: {} })); return false; } at++; show(); return true; };
        const play = () => { stop(); if (at >= list.length) at = 0; const tick = () => { if (step()) timer = setTimeout(tick, 1100 / speed); }; tick(); };
        const acts = { back: () => { stop(); if (at > 1) { at--; show(); } }, step: () => { stop(); step(); }, play, stop: () => { stop(); at = 0; show(); ctx.bus.dispatchEvent(new CustomEvent('play', { detail: {} })); } };
        el.querySelectorAll('[data-sim]').forEach(b => b.onclick = () => acts[b.dataset.sim]());
        el.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + Number(b.dataset.speed)))] ?? 1; keep('owf.page.speed', speed); el.querySelector('.pg-speed .v').textContent = `${speed}×`; });
        ctx.bus.addEventListener('simulate', () => { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); play(); });
    },
};

// ---- the filter: a type of element, then one of it; the timeline and the items show only their rows
const runFilter = {
    html(ctx) {
        const c = theCase(ctx); if (problem(c)) return '';
        const types = [...new Set(steps(c).map(i => i.type))].sort();
        return `<div class="pg-filter"><label>Type <select data-f="type"><option value="">All types</option>${types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
          <label>Element <select data-f="el"><option value="">All elements</option>${[...new Map(steps(c).map(i => [i.elementId, i.name || i.elementId])).entries()].map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('')}</select></label>
          <button class="btn small" data-f="clear">Clear</button></div>`;
    },
    wire(ctx, el) {
        const t = el.querySelector('[data-f="type"]'), x = el.querySelector('[data-f="el"]'); if (!t) return;
        const send = () => ctx.bus.dispatchEvent(new CustomEvent('filter', { detail: { type: t.value, el: x.value } }));
        t.onchange = send; x.onchange = send; el.querySelector('[data-f="clear"]').onclick = () => { t.value = ''; x.value = ''; send(); };
    },
};
const applyFilter = (ctx, el, rows) => ctx.bus.addEventListener('filter', e => {
    const c = theCase(ctx), byId = new Map(steps(c).map(i => [i.elementId, i]));
    el.querySelectorAll(rows).forEach(r => { const i = byId.get(r.dataset.el); r.hidden = !!i && ((e.detail.type && i.type !== e.detail.type) || (e.detail.el && i.elementId !== e.detail.el)); });
});

// ---- the timeline: each step over time, who had it; its length; the end, or now
const timeline = {
    title: 'Timeline', defaults: { by: 'step' },
    html(ctx, o) {
        const c = theCase(ctx); if (problem(c)) return '';
        return card('timeline', 'Timeline', `<div class="pg-tl">${tlBody(c, keep('owf.page.tl') ?? { by: o.by, zoom: 1 })}</div>`);
    },
    wire(ctx, el, o) {
        const c = theCase(ctx); if (problem(c)) return;
        wireCards(el);
        const box = el.querySelector('.pg-tl'); let v = keep('owf.page.tl') ?? { by: o.by, zoom: 1 };
        const redraw = () => { keep('owf.page.tl', v); box.innerHTML = tlBody(c, v); wire(); };
        const wire = () => {
            box.querySelectorAll('[data-tlby]').forEach(b => b.onclick = () => { v.by = b.dataset.tlby; redraw(); });
            box.querySelectorAll('[data-tlzoom]').forEach(b => b.onclick = () => { const z = Number(b.dataset.tlzoom); v.zoom = z ? Math.max(1, Math.min(8, v.zoom * (z > 0 ? 1.5 : 1 / 1.5))) : 1; redraw(); });
            box.querySelectorAll('.tl-row[data-el]').forEach(r => r.onclick = () => ctx.bus.dispatchEvent(new CustomEvent('focus', { detail: r.dataset.el })));
        };
        wire(); applyFilter(ctx, el, '.tl-row[data-el]');
    },
};
function dur(ms) {
    if (!(ms >= 1000)) return '0 s';
    const s = Math.round(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return [d && `${d} d`, h && `${h} h`, !d && m && `${m} min`, !d && !h && !m && `${s % 60} s`].filter(Boolean).join(' ');
}
function tlBody(c, v) {
    const st = steps(c), now = Date.now(), t = x => x ? new Date(x).getTime() : null;
    const t0 = Math.min(...st.map(i => t(i.startedAt)).filter(Boolean), t(c.instance.startedAt) ?? now);
    const end = c.instance.endedAt ? t(c.instance.endedAt) : now, span = Math.max(end - t0, 1000);
    const pos = x => ((x - t0) / span) * 100;
    const who = i => i.userName || i.assignee || [].concat(i.candidateGroups ?? []).join(', ') || '';
    const kind = i => /Task$/.test(i.type) && !/Service|Script|Send|BusinessRule/.test(i.type) ? (i.status === 'wait' ? 'waiting' : 'working') : i.status === 'cancelled' ? 'cancelled' : 'other';
    const bar = (i, label) => { const a = t(i.startedAt) ?? t0, z = t(i.endedAt) ?? end;
        return z - a < span / 400 && kind(i) === 'other' ? `<span class="tl-dia" style="left:${pos(a)}%" title="${when(i.startedAt)}"></span>`
            : `<span class="tl-bar ${kind(i)}" style="left:${pos(a)}%;width:${Math.max(.6, pos(z) - pos(a))}%" title="${when(i.startedAt)} → ${i.endedAt ? when(i.endedAt) : 'now'}">${esc(label)}</span>`; };
    const rows = v.by === 'person'
        ? [...new Set(st.map(i => who(i) || 'The system'))].map(w => ({ name: w, items: st.filter(i => (who(i) || 'The system') === w), label: i => i.name || i.elementId }))
        : st.map(i => ({ name: i.name || i.elementId, el: i.elementId, items: [i], label: who }));
    const ticks = []; const step = [60e3, 300e3, 900e3, 3600e3, 3 * 3600e3, 6 * 3600e3, 864e5, 7 * 864e5].find(s => span / s <= 10) ?? 30 * 864e5;
    for (let x = Math.ceil(t0 / step) * step; x < end; x += step) ticks.push(x);
    const tick = x => { const d = new Date(x); return step >= 864e5 ? d.toLocaleDateString([], { day: 'numeric', month: 'short' }) : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
    return `<div class="tl-head"><span class="small">${when(t0)} → ${c.instance.endedAt ? when(end) : 'now'} · ${dur(span)}${c.instance.endedAt ? '' : ' so far'}</span>
        <span class="tl-ctl"><span class="seg"><button class="btn small ${v.by === 'step' ? 'on' : ''}" data-tlby="step">By step</button><button class="btn small ${v.by === 'person' ? 'on' : ''}" data-tlby="person">By person</button></span>
        <button class="btn small" data-tlzoom="0">Fit</button><button class="btn small" data-tlzoom="1">+</button><button class="btn small" data-tlzoom="-1">−</button></span></div>
      <div class="tl-scroll"><div class="tl" style="min-width:${100 * v.zoom}%">
        <div class="tl-axis"><span></span><span class="tl-track">${ticks.map(x => `<span class="tl-tick" style="left:${pos(x)}%">${esc(tick(x))}</span>`).join('')}</span><span></span></div>
        ${rows.map(r => `<div class="tl-row" ${r.el ? `data-el="${esc(r.el)}"` : ''}><span class="tl-name">${esc(r.name)}</span><span class="tl-track">${ticks.map(x => `<span class="tl-grid" style="left:${pos(x)}%"></span>`).join('')}${r.items.map(i => bar(i, r.label(i))).join('')}<span class="tl-end" style="left:100%"></span></span>
          <span class="tl-dur">${dur(Math.max(...r.items.map(i => t(i.endedAt) ?? end)) - Math.min(...r.items.map(i => t(i.startedAt) ?? t0)))}</span></div>`).join('')}
      </div></div>
      <div class="tl-legend"><span><i class="lg waiting"></i> waiting (offered, no one has it)</span><span><i class="lg working"></i> working</span><span><i class="lg other"></i> another step</span><span>◆ instant</span></div>`;
}

// ---- the items: the case page's columns, chosen, moved and resized as the Tasklist's; each with what happened and why
const ITEM_COLS = {
    seq: { name: 'Seq #', w: 56, cell: i => String(i.seq ?? '') },
    id: { name: 'Element', w: 150, cell: i => `<span class="muted small">${esc(i.elementId)}</span>` },
    name: { name: 'Name', w: 220, cell: i => `${esc(i.name)}${i.itemKey ? ` <span class="muted small">[${esc(i.itemKey)}]</span>` : ''}${i.label ? `<div class="small muted">${esc(i.label)}</div>` : ''}` },
    started: { name: 'Started', w: 100, cell: i => clock(i.startedAt) },
    ended: { name: 'Ended', w: 100, cell: i => clock(i.endedAt) },
    status: { name: 'Status', w: 96, cell: i => `${chip(i.status)}${i.error ? `<div class="small bad">${esc(i.error)}</div>` : ''}` },
    type: { name: 'Type', w: 130, cell: i => esc(i.type) },
    user: { name: 'User', w: 90, cell: i => esc(i.userName ?? '') },
    assignee: { name: 'Assignee', w: 100, cell: i => esc(i.assignee ?? '') },
    candidateUsers: { name: 'Candidate users', w: 130, cell: i => esc([].concat(i.candidateUsers ?? []).join(', ')) },
    candidateGroups: { name: 'Candidate groups', w: 130, cell: i => esc([].concat(i.candidateGroups ?? []).join(', ')) },
    dueDate: { name: 'Due date', w: 130, cell: i => i.dueDate ? when(i.dueDate) : '' },
    followUpDate: { name: 'Follow-up date', w: 130, cell: i => i.followUpDate ? when(i.followUpDate) : '' },
    priority: { name: 'Priority', w: 70, cell: i => esc(i.priority ?? '') },
};
function itemCols(o) {
    const v = keep('owf.page.items') ?? {}, all = Object.keys(ITEM_COLS);
    const order = [...(v.order ?? []).filter(k => ITEM_COLS[k]), ...all.filter(k => !(v.order ?? []).includes(k))];
    const hidden = v.hidden ?? all.filter(k => o.columns && !o.columns.includes(k));
    const shown = order.filter(k => !hidden.includes(k));
    return { order, hidden, shown: shown.length ? shown : ['name'], widths: v.widths ?? {} };
}
const saveCols = v => keep('owf.page.items', { order: v.order, hidden: v.hidden, widths: v.widths });
const items = {
    title: 'Items', defaults: { columns: ['seq', 'id', 'name', 'started', 'ended', 'status', 'type', 'user', 'assignee'] },
    html(ctx, o) {
        const c = theCase(ctx); if (problem(c)) return '';
        return card('items', `Items and their Rationale (${steps(c).length})`, `<p class="muted small">Each step of the case, in order; ▸ opens what happened to it and why.</p><div class="pg-items">${itemsTable(c, o)}</div>`);
    },
    wire(ctx, el, o) {
        const c = theCase(ctx); if (problem(c)) return;
        wireCards(el);
        const box = el.querySelector('.pg-items');
        const redraw = () => { const open = box.querySelector('.cols')?.open; box.innerHTML = itemsTable(c, o); if (open) box.querySelector('.cols').open = true; wire(); };
        const wire = () => {
            box.querySelectorAll('[data-tog]').forEach(b => b.onclick = e => { e.stopPropagation(); const r = box.querySelector(`tr[data-why="${b.dataset.tog}"]`); r.hidden = !r.hidden; b.textContent = r.hidden ? '▸' : '▾'; });
            box.querySelectorAll('tr[data-el]').forEach(r => r.onclick = () => ctx.bus.dispatchEvent(new CustomEvent('focus', { detail: r.dataset.el })));
            box.querySelectorAll('[data-col]').forEach(x => x.onchange = () => { const v = itemCols(o); v.hidden = x.checked ? v.hidden.filter(k => k !== x.dataset.col) : [...v.hidden, x.dataset.col]; saveCols(v); redraw(); });
            box.querySelector('[data-cols-reset]')?.addEventListener('click', () => { keep('owf.page.items', null); redraw(); });
            let dragged = null, resized = 0;
            box.querySelectorAll('th[data-k]').forEach(th => {
                th.ondragstart = e => { dragged = th.dataset.k; e.dataTransfer.setData('text/plain', dragged); };
                th.ondragover = e => { if (dragged && dragged !== th.dataset.k) e.preventDefault(); };
                th.ondrop = e => { e.preventDefault(); if (!dragged || Date.now() - resized < 300) return; const v = itemCols(o), after = e.clientX > th.getBoundingClientRect().left + th.offsetWidth / 2;
                    const order = v.order.filter(k => k !== dragged); order.splice(order.indexOf(th.dataset.k) + (after ? 1 : 0), 0, dragged); v.order = order; saveCols(v); redraw(); };
            });
            box.querySelectorAll('.th-resize').forEach(h => h.onmousedown = e => {
                e.preventDefault(); e.stopPropagation();
                const k = h.dataset.k, table = box.querySelector('table'), col = table.querySelector(`col[data-k="${k}"]`), x0 = e.clientX, w0 = col.getBoundingClientRect().width || parseInt(col.style.width), t0 = table.getBoundingClientRect().width;
                const move = ev => { const w = Math.max(36, w0 + ev.clientX - x0); col.style.width = `${w}px`; table.style.width = `${t0 + w - w0}px`; };
                const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); resized = Date.now(); const v = itemCols(o); v.widths[k] = parseInt(col.style.width); saveCols(v); };
                document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
            });
        };
        wire(); applyFilter(ctx, el, 'tr[data-el]');
        ctx.bus.addEventListener('play', e => box.querySelectorAll('tr[data-seq]').forEach(r => r.classList.toggle('now', Number(r.dataset.seq) === e.detail?.seq)));
    },
};
function itemsTable(c, o) {
    const v = itemCols(o), w = k => v.widths[k] ?? ITEM_COLS[k].w;
    const row = i => {
        const st = c.stories?.[i.seq] ?? { events: [], by: [] }, has = st.events.length || st.by.length;
        return `<tr data-el="${esc(i.elementId)}" data-seq="${i.seq}"><td>${has ? `<button class="tog" data-tog="${i.seq}" title="What happened and why">▸</button>` : ''}</td>${v.shown.map(k => `<td>${ITEM_COLS[k].cell(i)}</td>`).join('')}</tr>
          ${has ? `<tr class="why" data-why="${i.seq}" data-el="${esc(i.elementId)}" hidden><td></td><td colspan="${v.shown.length}"><ul>${st.by.map(b => `<li><span class="muted">${esc(b.at)}</span> <b>${esc(b.label)}</b>${b.userName ? ` by ${esc(b.userName)}` : ''}${b.data && Object.keys(b.data).length ? ` <code>${esc(JSON.stringify(b.data))}</code>` : ''}</li>`).join('')}
            ${st.events.map(e => `<li><span class="muted">${esc(e.at)}</span> ${esc(e.word)}${(e.decisions ?? []).map(d => `${d.action ? ` <b>${esc(d.action)}</b>` : ''}${d.why ? `<div class="small muted">${esc(d.why)}</div>` : ''}`).join('')}</li>`).join('')}</ul></td></tr>` : ''}`;
    };
    return `<div class="pg-cols"><span class="muted small">${v.shown.length} of ${Object.keys(ITEM_COLS).length} columns · drag a header to move it, its edge to resize it</span>
        <details class="cols"><summary class="btn small">Columns ▾</summary><div class="menu">${v.order.map(k => `<label><input type="checkbox" data-col="${k}" ${v.shown.includes(k) ? 'checked' : ''}> ${esc(ITEM_COLS[k].name)}</label>`).join('')}<button class="btn small" data-cols-reset>Default columns</button></div></details></div>
      <div class="pg-scroll"><table class="pg-table" style="width:${30 + v.shown.reduce((n, k) => n + w(k), 0)}px"><colgroup><col style="width:30px">${v.shown.map(k => `<col data-k="${k}" style="width:${w(k)}px">`).join('')}</colgroup>
      <thead><tr><th></th>${v.shown.map(k => `<th draggable="true" data-k="${k}"><span>${esc(ITEM_COLS[k].name)}</span><span class="th-resize" data-k="${k}" draggable="false"></span></th>`).join('')}</tr></thead>
      <tbody>${steps(c).map(row).join('')}</tbody></table></div>`;
}

// ---- the cases: the filters, the list (its columns chosen, sorted, resized), one chosen: its page beside it
const CASE_COLS = {
    case: { label: 'Case', cell: c => `<b>${esc(c.label || c.name)}</b>`, key: c => (c.label || c.name).toLowerCase(), fixed: true },
    process: { label: 'Process', cell: c => esc(c.name), key: c => c.name.toLowerCase() },
    status: { label: 'Status', cell: c => chip(c.status === 'running' ? 'wait' : c.status), key: c => c.status },
    started: { label: 'Started', cell: c => when(c.startedAt), key: c => c.startedAt ?? '' },
    ended: { label: 'Ended', cell: c => c.endedAt ? when(c.endedAt) : '', key: c => c.endedAt ?? '' },
    id: { label: 'Id', cell: c => `<code>${esc(String(c.id).slice(0, 8))}</code>`, key: c => c.id },
};
const caseList = {
    title: 'Cases', defaults: { columns: ['case', 'status', 'started'] },
    html(ctx) {
        const d = ctx.data.cases;
        if (!d || d.error) return `<p class="pad note">${esc(d?.error ?? 'No cases.')}${d?.signIn ? ' <a href="/login">Sign in</a>' : ''}</p>`;
        return `<div class="pg-cases"></div>`;
    },
    wire(ctx, el, o) {
        const d = ctx.data.cases; if (!d || d.error) return;
        const box = el.querySelector('.pg-cases');
        let f = { status: ctx.params.status ?? 'all', q: '', process: ctx.params.process ?? '', sort: 'started', order: 'desc' }, sel = ctx.params.case ?? null;
        const prefs = () => keep('owf.page.cases') ?? { columns: o.columns, widths: {} };
        const draw = () => {
            const p = prefs(), cols = ['case', ...p.columns.filter(k => k !== 'case' && CASE_COLS[k])];
            const shown = d.cases.filter(c => (f.status === 'all' || c.status === f.status) && (!f.process || c.name === f.process) && (!f.q || `${c.name} ${c.label ?? ''} ${c.id}`.toLowerCase().includes(f.q.toLowerCase())))
                .sort((a, b) => { const x = CASE_COLS[f.sort].key(a), y = CASE_COLS[f.sort].key(b); return (x < y ? -1 : x > y ? 1 : 0) * (f.order === 'asc' ? 1 : -1); });
            box.innerHTML = `<div class="pg-cfilter">${[['all', 'All'], ['running', 'Running'], ['end', 'Completed'], ['error', 'Failed'], ['terminated', 'Ended early']].map(([k, l]) => `<button class="chip ${f.status === k ? 'on' : ''}" data-st="${k}">${l}</button>`).join('')}
                <input type="search" placeholder="Name, label or id" value="${esc(f.q)}"><select data-proc><option value="">Any process</option>${(d.processes ?? []).map(n => `<option ${f.process === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
              <div class="pg-lhead"><b>${shown.length} case${shown.length === 1 ? '' : 's'}</b><details class="cols"><summary class="btn small">Columns ▾</summary><div class="menu">${Object.entries(CASE_COLS).map(([k, c]) => `<label><input type="checkbox" data-ccol="${k}" ${cols.includes(k) ? 'checked' : ''} ${c.fixed ? 'disabled' : ''}> ${esc(c.label)}</label>`).join('')}</div></details></div>
              <div class="pg-scroll"><table class="pg-table" style="width:${cols.reduce((n, k) => n + (p.widths[k] ?? 140), 0)}px"><colgroup>${cols.map(k => `<col data-k="${k}" style="width:${p.widths[k] ?? (k === 'case' ? 220 : 120)}px">`).join('')}</colgroup>
              <thead><tr>${cols.map(k => `<th data-sort="${k}"><span>${esc(CASE_COLS[k].label)}${f.sort === k ? (f.order === 'asc' ? ' ▲' : ' ▼') : ''}</span><span class="th-resize" data-k="${k}"></span></th>`).join('')}</tr></thead>
              <tbody>${shown.map(c => `<tr class="${c.id === sel ? 'on' : ''}" data-case="${esc(c.id)}">${cols.map(k => `<td>${CASE_COLS[k].cell(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted">None.</td></tr>`}</tbody></table></div>`;
            box.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { f.status = b.dataset.st; draw(); });
            const q = box.querySelector('input[type=search]'); q.oninput = () => { f.q = q.value; const at = q.selectionStart; draw(); const n = box.querySelector('input[type=search]'); n.focus(); n.setSelectionRange(at, at); };
            box.querySelector('[data-proc]').onchange = e => { f.process = e.target.value; draw(); };
            box.querySelectorAll('[data-ccol]').forEach(x => x.onchange = () => { const v = prefs(); v.columns = Object.keys(CASE_COLS).filter(k => k === x.dataset.ccol ? x.checked : cols.includes(k)); keep('owf.page.cases', v); draw(); });
            let resized = 0;
            box.querySelectorAll('th[data-sort]').forEach(th => th.onclick = () => { if (Date.now() - resized < 300) return; const k = th.dataset.sort; f.order = f.sort === k && f.order === 'desc' ? 'asc' : f.sort === k ? 'desc' : ['started', 'ended'].includes(k) ? 'desc' : 'asc'; f.sort = k; draw(); });
            box.querySelectorAll('.th-resize').forEach(h => h.onmousedown = e => {
                e.preventDefault(); e.stopPropagation();
                const k = h.dataset.k, table = box.querySelector('table'), col = table.querySelector(`col[data-k="${k}"]`), x0 = e.clientX, w0 = col.getBoundingClientRect().width, t0 = table.getBoundingClientRect().width;
                const move = ev => { const w = Math.max(50, w0 + ev.clientX - x0); col.style.width = `${w}px`; table.style.width = `${t0 + w - w0}px`; };
                const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); resized = Date.now(); const v = prefs(); v.widths = { ...(v.widths ?? {}), [k]: parseInt(col.style.width) }; keep('owf.page.cases', v); };
                document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
            });
            box.querySelectorAll('tr[data-case]').forEach(r => r.onclick = () => {
                sel = r.dataset.case; box.querySelectorAll('tr.on').forEach(x => x.classList.remove('on')); r.classList.add('on');
                const q2 = new URLSearchParams(location.search); q2.set('case', sel); history.replaceState(null, '', `${location.pathname}?${q2}`);
                ctx.bus.dispatchEvent(new CustomEvent('params', { detail: { ...ctx.params, case: sel } }));
            });
        };
        draw();
        if (!sel && d.cases[0]) { sel = d.cases[0].id; ctx.bus.dispatchEvent(new CustomEvent('params', { detail: { ...ctx.params, case: sel } })); }
    },
};

// ---- the models (the catalog's data: /ui/data/catalog, the site's models): one chosen by ?model=
// the filters (as today's catalog: a search of the name, description, keywords and category; the category; a keyword;
// a BPMN feature), on the address, so a link keeps them
const filtersOf = ctx => ({ q: ctx.params.q ?? '', category: ctx.params.category ?? '', keyword: ctx.params.keyword ?? '', feature: ctx.params.feature ?? '' });
const allModels = ctx => ctx.data.catalog?.models ?? [];
const models = ctx => {
    const f = filtersOf(ctx), words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    return allModels(ctx).filter(m => (!f.category || (m.category || 'Other') === f.category) && (!f.keyword || (m.keywords ?? []).includes(f.keyword))
        && (!f.feature || (m.features ?? []).includes(f.feature))
        && words.every(w => `${m.name} ${m.title} ${m.description ?? ''} ${(m.keywords ?? []).join(' ')} ${m.category ?? ''}`.toLowerCase().includes(w)));
};
const chosen = ctx => allModels(ctx).find(m => m.name === ctx.params.model) ?? models(ctx)[0] ?? null;
const setParams = (ctx, changes) => {
    const q = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(changes)) { if (v) q.set(k, v); else q.delete(k); if (v) ctx.params[k] = v; else delete ctx.params[k]; }
    history.replaceState(null, '', `${location.pathname}?${q}`); ctx.rebuild();
};
const choose = (ctx, name) => setParams(ctx, { model: name, scenario: '' });
const counts = (list, key) => [...list.reduce((m, x) => { for (const k of [].concat(key(x) ?? [])) m.set(k, (m.get(k) ?? 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0]));
const modelFilters = {
    title: 'Filters',
    html(ctx) {
        const d = ctx.data.catalog; if (!d || d.error) return '';
        const f = filtersOf(ctx), all = allModels(ctx);
        const chip = (k, v, n) => `<button class="chip ${f[k] === v ? 'on' : ''}" data-f="${k}" data-v="${esc(v)}">${esc(v)} <span class="muted">${n}</span></button>`;
        return `<div class="pg-filters"><div class="pg-frow"><input type="search" class="pg-fq" placeholder="Search: name, what it does, keywords, category…" value="${esc(f.q)}">
            <label class="small">BPMN feature <select data-feature><option value="">Any</option>${counts(all, m => m.features).sort((a, b) => String(a[0]).localeCompare(b[0])).map(([v, n]) => `<option value="${esc(v)}" ${f.feature === v ? 'selected' : ''}>${esc(v)} (${n})</option>`).join('')}</select></label>
            ${f.q || f.category || f.keyword || f.feature ? '<button class="btn small" data-clear>Clear</button>' : ''}</div>
          <div class="pg-frow"><span class="muted small">Category</span>${counts(all, m => m.category || 'Other').map(([v, n]) => chip('category', v, n)).join('')}</div>
          <div class="pg-frow"><span class="muted small">Keywords</span>${counts(all, m => m.keywords).slice(0, 14).map(([v, n]) => chip('keyword', v, n)).join('')}${f.keyword && !counts(all, m => m.keywords).slice(0, 14).some(([v]) => v === f.keyword) ? chip('keyword', f.keyword, '') : ''}</div></div>`;
    },
    wire(ctx, el) {
        el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const f = filtersOf(ctx); setParams(ctx, { [b.dataset.f]: f[b.dataset.f] === b.dataset.v ? '' : b.dataset.v, model: '', scenario: '' }); });
        el.querySelector('[data-feature]')?.addEventListener('change', e => setParams(ctx, { feature: e.target.value, model: '', scenario: '' }));
        el.querySelector('[data-clear]')?.addEventListener('click', () => setParams(ctx, { q: '', category: '', keyword: '', feature: '', model: '', scenario: '' }));
        // the search narrows the list only (its focus kept), a moment after the last key
        const q = el.querySelector('.pg-fq'); let wait;
        if (q) q.oninput = () => { clearTimeout(wait); wait = setTimeout(() => {
            const u = new URLSearchParams(location.search); if (q.value) u.set('q', q.value); else u.delete('q'); history.replaceState(null, '', `${location.pathname}?${u}`);
            ctx.params.q = q.value; ctx.bus.dispatchEvent(new CustomEvent('models'));
        }, 150); };
    },
};
const listHtml = ctx => { const m = chosen(ctx), list = models(ctx);
    return `<div class="pg-ph"><h3>Models</h3><span class="muted small">${list.length} of ${allModels(ctx).length}</span></div>
      <div class="pg-mlist">${list.map(x => `<button class="pg-mitem ${x === m ? 'on' : ''}" data-model="${esc(x.name)}"><b>${esc(x.title)}</b><span class="muted small">${esc(x.category || 'Other')}${x.scenarios?.length ? ` · ${x.scenarios.length} scenario${x.scenarios.length === 1 ? '' : 's'}` : ''}</span></button>`).join('') || '<p class="pad muted small">Nothing matches.</p>'}</div>`; };
const modelList = {
    title: 'Models',
    html(ctx) {
        const d = ctx.data.catalog;
        if (!d || d.error) return `<p class="pad note">${esc(d?.error ?? 'No models.')}</p>`;
        return `<div class="pg-mlbox">${listHtml(ctx)}</div>`;
    },
    wire(ctx, el) {
        const box = el.querySelector('.pg-mlbox'); if (!box) return;
        const wire = () => box.querySelectorAll('[data-model]').forEach(b => b.onclick = () => choose(ctx, b.dataset.model));
        wire();
        ctx.bus.addEventListener('models', () => { box.innerHTML = listHtml(ctx); wire(); });
    },
};
// a model: what it is, its keywords (each a filter), its policies, taking it (Download, Try, Install, Contribute)
const modelSummary = {
    html(ctx, o) {
        const m = chosen(ctx); if (!m) return '<p class="pad muted">No model matches.</p>';
        const take = ctx.params.take, tryUrl = ctx.data.catalog?.tryUrl;
        const acts = o.actions ?? [];
        return `<div class="pg-msum"><div class="pg-mhead"><h2>${esc(m.title)}</h2>${m.category ? `<button class="chip" data-f="category" data-v="${esc(m.category)}">${esc(m.category)}</button>` : ''}
            <span class="pg-tools">${acts.includes('take') ? `<button class="btn small primary-s ${take === 'download' ? 'on' : ''}" data-take="download">Download</button>${tryUrl ? `<a class="btn small" href="${esc(tryUrl)}/model/from-catalog?name=${encodeURIComponent(m.name)}" target="_blank" rel="noopener">Try it</a>` : ''}<button class="btn small ${take === 'install' ? 'on' : ''}" data-take="install">Install</button><button class="btn small ${take === 'contribute' ? 'on' : ''}" data-take="contribute">Contribute</button>` : ''}
              ${acts.includes('edit') ? `<button class="btn small" data-do="model.edit">Edit</button>` : ''}${acts.includes('view') ? `<button class="btn small" data-do="model.view">Open in the catalog</button>` : ''}</span></div>
          ${take ? `<div class="pg-take"><div class="pg-frow"><span class="muted small">${esc(take)}</span><button class="btn small" data-take="">Close</button></div><iframe class="pg-frame pg-takef" src="/ui/data/catalog/take/${encodeURIComponent(m.name)}?part=${encodeURIComponent(take)}${take === 'contribute' ? '&yours' : ''}" title="${esc(take)}"></iframe></div>` : ''}
          ${m.description ? `<p>${esc(m.description)}</p>` : '<p class="muted">No description.</p>'}
          ${(m.policies ?? []).length ? `<div class="pg-frow"><span class="muted small">Policies</span>${m.policies.map(x => `<span class="chip warn">${esc(x)}</span>`).join('')}</div>` : ''}
          ${(m.keywords ?? []).length ? `<div class="pg-frow">${m.keywords.map(k => `<button class="chip" data-f="keyword" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}</div>`;
    },
    wire(ctx, el) {
        el.querySelectorAll('[data-do]').forEach(b => b.onclick = () => ctx.act(b.dataset.do, { model: chosen(ctx).name }));
        el.querySelectorAll('[data-take]').forEach(b => b.onclick = () => setParams(ctx, { take: ctx.params.take === b.dataset.take ? '' : b.dataset.take }));
        el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => setParams(ctx, { [b.dataset.f]: b.dataset.v, model: chosen(ctx).name }));
        fitFrame(el.querySelector('.pg-takef'));
    },
};
// the BPMN features it uses (each a filter), at the bottom, as today's catalog
const modelFeatures = {
    html(ctx) { const m = chosen(ctx); return m && (m.features ?? []).length ? `<div class="pg-frow pad"><span class="muted small">Uses</span>${m.features.map(x => `<button class="chip" data-f="feature" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''; },
    wire(ctx, el) { el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => setParams(ctx, { feature: b.dataset.v, model: '' })); },
};
const modelDiagram = {
    title: 'Diagram',
    html(ctx) { const m = chosen(ctx); return m ? `<div class="pg-ph"><h3>Diagram</h3></div><div class="pg-canvas"><img class="pg-mimg" alt="${esc(m.title)}" src="/ui/data/catalog/diagram/${encodeURIComponent(m.name)}"></div>` : ''; },
};
const scenarios = {
    title: 'Scenarios',
    html(ctx) {
        const m = chosen(ctx); if (!m) return '';
        const sc = m.scenarios ?? [], on = ctx.params.scenario;
        return `<div class="pg-scen"><ol>${sc.map(s => { const n = s.name ?? s; return `<li><button class="pg-mitem ${on === n ? 'on' : ''}" data-scenario="${esc(n)}">${esc(n)}</button></li>`; }).join('') || '<li class="muted small">No scenarios: this model has no tests.</li>'}</ol>
          <div class="pg-run">${on ? '<p class="muted pad">Running the scenario…</p>' : '<p class="muted pad">Choose a scenario: it runs apart, nothing kept, and shows as a case.</p>'}</div></div>`;
    },
    async wire(ctx, el) {
        const m = chosen(ctx); if (!m) return;
        el.querySelectorAll('[data-scenario]').forEach(b => b.onclick = () => { const q = new URLSearchParams(location.search); q.set('scenario', b.dataset.scenario); history.replaceState(null, '', `${location.pathname}?${q}`); ctx.params.scenario = b.dataset.scenario; ctx.rebuild(); });
        const on = ctx.params.scenario; if (!on) return;
        const box = el.querySelector('.pg-run');
        const res = await fetch('/ui/data/catalog/simulate', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: m.name, scenario: on }) });
        const run = res.ok ? await res.json() : null;
        box.innerHTML = run?.runId ? `<iframe class="pg-frame" src="/ui/data/catalog/run/${encodeURIComponent(run.runId)}" title="${esc(on)}"></iframe>` : `<p class="pad note">${esc(run?.error ?? 'The scenario could not run.')}</p>`;
        fitFrame(box.querySelector('iframe'));
    },
};
const report = {
    title: 'Report',
    html(ctx) { const m = chosen(ctx); return m ? `<iframe class="pg-frame" src="/ui/data/catalog/report/${encodeURIComponent(m.name)}" title="Report"></iframe>` : ''; },
    wire(ctx, el) { fitFrame(el.querySelector('iframe')); },
};
const historyPanel = {
    title: 'History',
    html(ctx) { return chosen(ctx) ? '<div class="pg-hist pad muted">Reading…</div>' : ''; },
    async wire(ctx, el) {
        const m = chosen(ctx); if (!m) return;
        const d = await fetch(`/ui/data/catalog/history/${encodeURIComponent(m.name)}`).then(r => r.json()).catch(() => ({ commits: [] }));
        el.querySelector('.pg-hist').outerHTML = d.commits?.length ? `<ul class="pg-histl">${d.commits.map(c => `<li><code>${esc(String(c.sha ?? c.hash ?? '').slice(0, 7))}</code> <span class="muted small">${esc(c.date ?? '')} · ${esc(c.author ?? '')}</span> ${esc(c.subject ?? c.message ?? '')}</li>`).join('')}</ul>` : '<p class="pad muted">No history: the models folder is not a git repository, or nothing changed it.</p>';
    },
};
// ---- the model editor: today's (/model/edit), in its place on the page
const modeler = {
    title: 'Editor',
    html(ctx) { const m = chosen(ctx); return m ? `<iframe class="pg-frame pg-modeler" src="/model/edit/${encodeURIComponent(m.name)}" title="The model editor: ${esc(m.title)}"></iframe>` : '<p class="pad muted">Choose a model.</p>'; },
};
/** A framed page (the same site's) at its whole height: the page scrolls, not the frame. */
function fitFrame(frame) {
    if (!frame) return;
    frame.addEventListener('load', () => { try { const doc = frame.contentDocument, fit = () => { frame.style.height = `${Math.max(420, doc.documentElement.scrollHeight)}px`; }; fit(); new ResizeObserver(fit).observe(doc.body); } catch { } });
}

// ---- today's pages, as they are (ui/pages/<module>.js: the shell's), hosted on a page: the same code, the same look.
// Its place in the hash (#catalog?model=x), as in the shell; its buttons (data-act) answered by its own act().
const shellPage = {
    html(ctx, o) { return `<div class="pg-shellpage" data-module="${esc(o.module)}"><p class="pad muted">Loading…</p></div>`; },
    async wire(ctx, el, o) {
        const box = el.querySelector('.pg-shellpage');
        const mod = await import(`/ui/pages/${o.module}.js`);
        const { route } = await import('/ui/route.js');
        if (!location.hash.slice(1).startsWith(o.module)) history.replaceState(null, '', `${location.pathname}${location.search}#${o.module}`);
        const draw = async () => { const r = route(); if (r.name !== o.module) return; try { await mod.render(box, r.params); } catch (e) { box.innerHTML = `<p class="pad note">${esc(e.message)}</p>`; } };
        box.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a && mod.act) { e.preventDefault(); mod.act(a.dataset.act, a); } });
        addEventListener('hashchange', draw);
        await draw();
    },
};
// ---- a page of the server's, framed at its whole height (today's case page: /instanceDetails?id=)
const frame = {
    html(ctx, o) { const src = String(o.src ?? '').replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(ctx.params[k] ?? '')); return src ? `<iframe class="pg-frame" src="${esc(src)}" title="${esc(o.title ?? '')}"></iframe>` : ''; },
    wire(ctx, el) { fitFrame(el.querySelector('iframe')); },
};

export const PANELS = { shellPage, frame, instanceHead, instanceInfo, instanceData, diagram, simulate, runFilter, timeline, items, caseList,
    modelFilters, modelList, modelSummary, modelDiagram, modelFeatures, scenarios, report, history: historyPanel, modeler };
