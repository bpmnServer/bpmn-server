// A case's timeline on its instance page (docs/design/case-timeline.md §3), drawn from routes/caseTimeline.ts's data:
// a lane per step (or per person), a bar per task, waiting then working, a segment per person; the history's marks
// (timers, reminders, escalations, denials) on the axis; a now line while it runs. Fit, zoom in and out; a bar's click
// says its step.

import './timeline.css';

const NS = 'http://www.w3.org/2000/svg';
const LABEL = 190, RIGHT = 70, ROW = 26, AXIS = 34, MARKS = 30, PAD = 6;
const DAY = 86400000, HOUR = 3600000;
const GLYPH = { 'timer set': '⏱', 'timer fired': '⏰', 'timer cancelled': '⊘', 'timer dropped': '⊘', escalated: '↑', reminded: '🔔', notified: '✉',
    denied: '⛔', allowed: '✓', failed: '⚠', 'not decided': '⚠', hung: '⚠', late: '!', due: '⚑' };

const svg = (tag, attrs = {}, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
};
const html = (tag, attrs = {}, ...children) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
    for (const c of children.flat()) if (c != null) e.append(c);
    return e;
};
const t = iso => new Date(iso).getTime();
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = n => String(n).padStart(2, '0');
export const when = iso => { const d = new Date(iso); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function span(msec) {
    const m = Math.round(msec / 60000);
    if (m < 1) return `${Math.max(0, Math.round(msec / 1000))} s`;
    if (m < 60) return `${m} m`;
    const h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d ? `${d} d${h % 24 ? ` ${h % 24} h` : ''}` : `${h} h${m % 60 ? ` ${m % 60} m` : ''}`;
}

/** The axis's ticks for a time range: hours, days or weeks, as many as fit. */
function ticks(from, to, width) {
    const range = to - from, fit = Math.max(2, Math.floor(width / 70));
    const steps = [HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY];
    const step = steps.find(s => range / s <= fit) ?? 30 * DAY;
    const first = new Date(from);
    first.setHours(0, 0, 0, 0);
    if (step === 7 * DAY) first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    const out = [];
    // from midnight, every step (hours stay on round hours: 00, 06, 12, 18)
    for (let at = first.getTime(); at <= to; at += step) {
        if (step < DAY && new Date(at).getHours() % (step / HOUR) !== 0) { const d = new Date(at); d.setHours(Math.floor(d.getHours() / (step / HOUR)) * (step / HOUR)); at = d.getTime(); }
        if (at >= from) out.push(at);
    }
    return { step, at: out };
}

export function drawTimeline(holder, data) {
    if (!holder || !data || !data.lanes?.length) return;
    const start = t(data.start), end = t(data.end);
    let view = { from: start - (end - start) * 0.02, to: end + (end - start) * 0.03 };
    let by = 'step';
    // across (lanes against time) or down (a list in time order, as a phone or a narrow panel reads it); the browser keeps it
    const KEPT = 'owf.case-timeline.orientation';
    let orientation = (() => { try { return localStorage.getItem(KEPT) === 'vertical' ? 'vertical' : 'horizontal'; } catch { return 'horizontal'; } })();
    // the page's filter (its type, its element): only their steps and marks; the case's span stays
    let only = null;
    document.addEventListener('instance-filter', e => { only = e.detail?.ids ?? null; render(); });
    const shown = elementId => !only || only.includes(elementId);
    const detail = html('div', { class: 'timeline-detail', role: 'status' });
    const canvas = html('div', { class: 'timeline-canvas' });
    const button = (label, title, fn) => { const b = html('button', { type: 'button', class: 'btn btn-default btn-sm', title }, label); b.onclick = fn; return b; };
    const toggle = html('div', { class: 'btn-group timeline-by', role: 'group', 'aria-label': 'Lanes' });
    const byStep = button('By step', 'A lane per step', () => { by = 'step'; render(); });
    const byPerson = button('By person', 'A lane per person', () => { by = 'person'; render(); });
    toggle.append(byStep, byPerson);
    const orient = html('div', { class: 'btn-group timeline-orientation', role: 'group', 'aria-label': 'Orientation' });
    const turn = o => () => { orientation = o; try { localStorage.setItem(KEPT, o); } catch { } render(); };
    const across = button('Horizontal', 'Lanes against time', turn('horizontal'));
    const down = button('Vertical', 'A list in time order', turn('vertical'));
    orient.append(across, down);
    const zoom = f => { const mid = (view.from + view.to) / 2, half = (view.to - view.from) * f / 2; view = { from: mid - half, to: mid + half }; render(); };
    const head = html('div', { class: 'timeline-head' },
        html('span', { class: 'timeline-range' }, `${when(data.start)} → ${data.running ? 'now' : when(data.end)} · ${span(end - start)}${data.running ? ' so far' : ''}`),
        orient, toggle, button('Fit', 'All of the case', () => { view = { from: start - (end - start) * 0.02, to: end + (end - start) * 0.03 }; render(); }),
        button('+', 'Zoom in', () => zoom(0.5)), button('−', 'Zoom out', () => zoom(2)));
    const legend = html('div', { class: 'timeline-legend' },
        html('span', { class: 'tl-key tl-waiting' }), ' waiting (offered, no one has it) ', html('span', { class: 'tl-key tl-working' }), ' working ',
        html('span', { class: 'tl-key tl-step' }), ' another step ', '◆ instant ', '⏰ timer ', '↑ escalated ', '🔔 reminded ', '✉ notified ', '⛔ denied');
    holder.replaceChildren(head, canvas, legend, detail);

    function lanes() {
        const steps = data.lanes.filter(l => shown(l.key));
        if (by === 'step') return steps.map(l => ({ label: l.label, rows: l.bars.map(b => ({ bar: b, segments: b.segments })) }));
        // by person: each segment where someone had it (or it was offered to a role), in that one's lane
        const out = new Map();
        for (const lane of steps) for (const bar of lane.bars) for (const s of bar.segments) {
            const who = s.who || (bar.task ? 'no one' : 'the system');
            if (!out.has(who)) out.set(who, { label: who, rows: [] });
            out.get(who).rows.push({ bar, segments: [s], name: bar.name });
        }
        return [...out.values()];
    }

    function render() {
        byStep.classList.toggle('active', by === 'step'); byPerson.classList.toggle('active', by === 'person');
        across.classList.toggle('active', orientation === 'horizontal'); down.classList.toggle('active', orientation === 'vertical');
        across.setAttribute('aria-pressed', String(orientation === 'horizontal')); down.setAttribute('aria-pressed', String(orientation === 'vertical'));
        // the lanes, Fit and zoom are the horizontal view's
        holder.classList.toggle('timeline-vertical', orientation === 'vertical');
        if (orientation === 'vertical') return renderVertical();
        const width = Math.max(480, holder.clientWidth || 900), plot = width - LABEL - RIGHT;
        const x = ms => LABEL + (ms - view.from) / (view.to - view.from) * plot;
        const rows = lanes();
        if (!rows.length) {
            canvas.replaceChildren(html('p', { class: 'instance-hint timeline-none' }, 'No step of the filter is on the timeline.'));
            return;
        }
        const height = AXIS + rows.length * ROW + MARKS + PAD;
        const s = svg('svg', { width, height, class: 'timeline-svg', role: 'img', 'aria-label': 'The case over time' });
        const clip = svg('clipPath', { id: 'tl-clip' }); clip.append(svg('rect', { x: LABEL, y: 0, width: plot, height }));
        const defs = svg('defs'); defs.append(clip); s.append(defs);
        const plotArea = svg('g', { 'clip-path': 'url(#tl-clip)' });
        // weekends and nights, shaded, when the view is days long
        const range = view.to - view.from;
        if (range > DAY / 2) {
            const d = new Date(view.from); d.setHours(0, 0, 0, 0);
            for (let at = d.getTime(); at < view.to; at += DAY) {
                const day = new Date(at).getDay();
                if (day === 0 || day === 6) plotArea.append(svg('rect', { x: x(at), y: AXIS, width: x(at + DAY) - x(at), height: rows.length * ROW, class: 'tl-weekend' }));
            }
        }
        // the axis
        const tk = ticks(view.from, view.to, plot);
        for (const at of tk.at) {
            plotArea.append(svg('line', { x1: x(at), x2: x(at), y1: AXIS - 6, y2: AXIS + rows.length * ROW, class: 'tl-grid' }));
            const d = new Date(at);
            const midnight = d.getHours() === 0 && d.getMinutes() === 0;
            // a day's name at its midnight; the hours between
            const label = tk.step >= DAY || midnight ? `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}` : `${pad(d.getHours())}:00`;
            plotArea.append(svg('text', { x: x(at) + 3, y: AXIS - 10, class: `tl-tick${midnight && tk.step < DAY ? ' tl-tick-day' : ''}` }, label));
        }
        // the lanes
        rows.forEach((lane, i) => {
            const y = AXIS + i * ROW;
            s.append(svg('rect', { x: 0, y, width, height: ROW, class: i % 2 ? 'tl-row tl-row-odd' : 'tl-row' }));
            const name = svg('text', { x: 6, y: y + ROW / 2 + 4, class: 'tl-lane' }, lane.label.length > 26 ? lane.label.slice(0, 25) + '…' : lane.label);
            name.append(svg('title', {}, lane.label));
            s.append(name);
            let total = 0;
            for (const row of lane.rows) {
                const bar = row.bar;
                for (const seg of row.segments) {
                    const a = x(t(seg.from)), b = x(t(seg.to)), w = b - a;
                    total += t(seg.to) - t(seg.from);
                    const tip = `${row.name ?? bar.name}: ${seg.phase === 'waiting' ? 'waiting' : bar.task ? 'working' : 'ran'}${seg.who ? ` (${seg.who})` : ''}\n${when(seg.from)} → ${bar.open && seg.to === bar.to ? 'now' : when(seg.to)} · ${span(t(seg.to) - t(seg.from))}`;
                    let shape;
                    if (w < 4) {
                        // a step of moments: a diamond
                        shape = svg('path', { d: `M${a} ${y + ROW / 2 - 6} l6 6 l-6 6 l-6 -6 z`, class: `tl-instant${bar.task ? ' tl-working' : ''}` });
                    }
                    else {
                        shape = svg('rect', { x: a, y: y + 6, width: w, height: ROW - 12, rx: 3,
                            class: `tl-bar ${bar.task ? (seg.phase === 'waiting' ? 'tl-waiting' : 'tl-working') : 'tl-step'}${bar.open && seg.to === bar.to ? ' tl-open' : ''}` });
                        if (seg.who && w > 46 && bar.task) plotArea.append(svg('text', { x: a + 4, y: y + ROW / 2 + 4, class: `tl-who${seg.phase === 'working' ? ' tl-who-on' : ''}` }, seg.who));
                    }
                    shape.append(svg('title', {}, tip));
                    shape.addEventListener('click', () => say(bar));
                    plotArea.insertBefore(shape, plotArea.querySelector('.tl-who'));
                }
            }
            s.append(svg('text', { x: width - RIGHT + 6, y: y + ROW / 2 + 4, class: 'tl-total', fill: '#555' }, span(total)));
        });
        // the marks: timers, reminders, escalations, denials, under the lanes
        const my = AXIS + rows.length * ROW + 18;
        const taken = [];   // marks close together: side by side
        for (const m of data.markers) {
            // a mark of a step the filter leaves out is left out with it; a case's own (no step) only when nothing is filtered
            if (only && !(m.elementId && only.includes(m.elementId))) continue;
            let mx = x(t(m.at));
            if (mx < LABEL || mx > width - RIGHT) continue;
            while (taken.some(p => Math.abs(p - mx) < 14)) mx += 15;
            taken.push(mx);
            const g = svg('text', { x: mx, y: my, class: `tl-mark tl-mark-${m.verb.replace(/\s+/g, '-')}${m.status === 'failed' ? ' tl-mark-failed' : ''}`, 'text-anchor': 'middle' }, GLYPH[m.verb] ?? '•');
            g.append(svg('title', {}, `${when(m.at)}  ${m.text}${m.why?.length ? '\n' + m.why.join('\n') : ''}`));
            plotArea.append(g);
            plotArea.append(svg('line', { x1: x(t(m.at)), x2: x(t(m.at)), y1: AXIS, y2: my - 12, class: 'tl-mark-line' }));
        }
        s.append(svg('text', { x: 6, y: my, class: 'tl-lane tl-marks-label' }, 'Policies'));
        // now
        if (data.running) {
            const nx = x(t(data.now));
            plotArea.append(svg('line', { x1: nx, x2: nx, y1: AXIS - 6, y2: my, class: 'tl-now' }));
            plotArea.append(svg('text', { x: nx + 3, y: AXIS - 10, class: 'tl-now-label' }, 'now'));
        }
        s.append(plotArea);
        // drag across the time to zoom into it (Fit shows all again)
        const band = svg('rect', { y: AXIS - 6, height: rows.length * ROW + 6, class: 'tl-zoom-band', visibility: 'hidden' });
        s.append(band);
        const timeAt = px => view.from + (px - LABEL) / plot * (view.to - view.from);
        let start = null;
        const pointX = e => e.clientX - s.getBoundingClientRect().left;
        s.addEventListener('pointerdown', e => {
            const px = pointX(e);
            if (px < LABEL || px > width - RIGHT || e.button !== 0 || e.target.closest?.('.tl-bar, .tl-instant')) return;
            start = px;
            s.setPointerCapture?.(e.pointerId);
        });
        s.addEventListener('pointermove', e => {
            if (start == null) return;
            const px = Math.min(width - RIGHT, Math.max(LABEL, pointX(e)));
            band.setAttribute('x', Math.min(start, px)); band.setAttribute('width', Math.abs(px - start)); band.setAttribute('visibility', 'visible');
        });
        s.addEventListener('pointerup', e => {
            if (start == null) return;
            const px = Math.min(width - RIGHT, Math.max(LABEL, pointX(e)));
            const a = Math.min(start, px), b = Math.max(start, px);
            start = null;
            band.setAttribute('visibility', 'hidden');
            if (b - a < 6) return;    // a click, not a drag
            view = { from: timeAt(a), to: timeAt(b) };
            render();
        });
        canvas.replaceChildren(s);
    }

    /**
     * Down the page: each step and each of the policies' marks in time order, under its day; a step says who had it, and
     * how long it waited and was worked on. As the lanes do, it follows the page's filter; a click says the step.
     */
    function renderVertical() {
        const entries = [];
        for (const lane of data.lanes.filter(l => shown(l.key))) for (const bar of lane.bars) entries.push({ at: bar.from, bar });
        for (const m of data.markers) if (!only || (m.elementId && only.includes(m.elementId))) entries.push({ at: m.at, mark: m });
        if (!entries.length) { canvas.replaceChildren(html('p', { class: 'instance-hint timeline-none' }, 'No step of the filter is on the timeline.')); return; }
        entries.sort((a, b) => t(a.at) - t(b.at));
        const list = html('ol', { class: 'timeline-list', 'aria-label': 'The case over time, in order' });
        let day = null;
        for (const e of entries) {
            const d = new Date(e.at), key = d.toDateString();
            if (key !== day) { day = key; list.append(html('li', { class: 'timeline-day' }, `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`)); }
            const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
            if (e.mark) {
                const m = e.mark;
                list.append(html('li', { class: `timeline-entry timeline-mark${m.status === 'failed' ? ' tl-mark-failed' : ''}` },
                    html('span', { class: 'timeline-time' }, time),
                    html('span', { class: 'timeline-glyph', 'aria-hidden': 'true' }, GLYPH[m.verb] ?? '•'),
                    html('span', { class: 'timeline-text' }, m.text, m.why?.length ? html('div', { class: 'instance-hint' }, m.why.join(' · ')) : null)));
                continue;
            }
            const bar = e.bar;
            const sum = phase => bar.segments.filter(s => s.phase === phase).reduce((a, s) => a + t(s.to) - t(s.from), 0);
            const who = [...new Set(bar.segments.map(s => s.who).filter(Boolean))].join(', ');
            const howLong = bar.task ? `waited ${span(sum('waiting'))} · worked ${span(sum('working'))}${bar.open ? ' (so far)' : ''}` : `ran ${span(t(bar.to) - t(bar.from))}`;
            const entry = html('li', { class: `timeline-entry${bar.task ? ' timeline-task' : ''}${bar.open ? ' timeline-open' : ''}` },
                html('span', { class: 'timeline-time' }, time),
                html('span', { class: `timeline-dot ${bar.task ? 'tl-working' : 'tl-step'}`, 'aria-hidden': 'true' }),
                html('button', { type: 'button', class: 'timeline-text', title: 'Say this step' },
                    html('b', {}, bar.name), ` · ${bar.status}`, who ? ` · ${who}` : '',
                    html('div', { class: 'instance-hint' }, howLong)));
            entry.querySelector('button').addEventListener('click', () => say(bar));
            list.append(entry);
        }
        if (data.running) list.append(html('li', { class: 'timeline-entry timeline-now' }, html('span', { class: 'timeline-time' }, 'now'), html('span', { class: 'timeline-text' }, 'still running')));
        canvas.replaceChildren(list);
    }

    /** A bar's step, said: when it started, who had it, when it ended; waiting and working. */
    function say(bar) {
        const waiting = bar.segments.filter(s => s.phase === 'waiting').reduce((a, s) => a + t(s.to) - t(s.from), 0);
        const working = bar.segments.filter(s => s.phase === 'working').reduce((a, s) => a + t(s.to) - t(s.from), 0);
        detail.replaceChildren(html('div', { class: 'timeline-detail-title' }, `${bar.name} · ${bar.status}`),
            html('table', { class: 'timeline-said' }, bar.said.map(l => html('tr', {}, html('td', {}, when(l.at)), html('td', {}, l.text)))),
            html('div', { class: 'instance-hint' }, bar.task ? `waiting ${span(waiting)} · working ${span(working)}${bar.open ? ' (so far)' : ''}` : `ran ${span(t(bar.to) - t(bar.from))}`));
    }

    render();
    new ResizeObserver(() => render()).observe(holder);
}
