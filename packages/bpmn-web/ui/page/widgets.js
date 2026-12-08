// The small panels any page may have (docs/design/pages-decisions.md B33): To do (myTasks: HRDemo's right-hand task
// panel) and Start… (processStart). Each page's code spreads WIDGETS into its panels; a panel draws what it has and
// reads its data itself (GET /ui/tasks/data/mine, once, again after acting or on Refresh), then draws the page again
// through the page's contract (window.owfPage.set). Acting is in place: a task of mine opens its form as a pop-up; one
// offered to me is taken (assigned to me) and its form opened; one done opens its case; Start starts a case and opens its
// first task's form when it is mine. After acting, the page is told (the event owf:work) so it may read its own data again.
import { openFormPopup } from '../form.js';
import { assignTask } from '../assign.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');
const ago = iso => {
    if (!iso) return '';
    const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    return m < 60 ? `${m} m` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};

const W = { data: null, asked: false, error: null, note: '' };
const redraw = () => window.owfPage?.set(window.owfPage.page);
const worked = () => window.dispatchEvent(new Event('owf:work'));
async function read() {
    W.asked = true;
    try {
        const res = await fetch('/ui/tasks/data/mine', { credentials: 'same-origin' });
        if (!res.ok || !/json/.test(res.headers.get('content-type') ?? '')) throw new Error(`${res.status}`);
        W.data = await res.json(); W.error = null;
    } catch (error) { W.error = `Your tasks could not be read (${error.message}).`; }
    redraw();
}
const ready = () => { if (!W.asked) read(); return W.data; };

const row = (t, act, meta) => `<li><button class="w-item ${act === 'case' ? 'done' : ''}" data-wact="${act}" data-id="${esc(t.id)}" data-case="${esc(t.instanceId)}" data-label="${esc(t.name)}" title="${act === 'case' ? 'Open its case' : act === 'take' ? 'Take it and open it' : 'Open it'}">
    <span class="w-name">${esc(t.name)}</span><span class="w-meta">${esc(t.processName)} · ${meta}</span></button></li>`;
const waiting = t => `${ago(t.startedAt)}${t.dueDate ? ` · due ${esc(new Date(t.dueDate).toLocaleDateString())}` : ''}`;

export const WIDGETS = {
    myTasks: () => {
        const d = ready();
        if (!d) return { cls: 'w-panel', html: `<p class="w-empty">${esc(W.error ?? 'Reading your tasks…')}</p>` };
        return { cls: 'w-panel', count: d.mine.length + d.offered.length, html: `
          <div class="w-head"><span class="w-note">${esc(W.note)}</span><button class="w-icon" data-wact="refresh" title="Refresh">↻</button></div>
          <h4>Assigned to me <span class="w-count">${d.mine.length}</span></h4>
          ${d.mine.length ? `<ul>${d.mine.map(t => row(t, 'open', waiting(t))).join('')}</ul>` : '<p class="w-empty">Nothing assigned to you.</p>'}
          <h4>Available to me <span class="w-count">${d.offered.length}</span></h4>
          <p class="w-hint">Offered to you or your groups: open one to take it.</p>
          ${d.offered.length ? `<ul>${d.offered.map(t => row(t, 'take', waiting(t))).join('')}</ul>` : '<p class="w-empty">Nothing waiting for your groups.</p>'}
          <h4>Recently done</h4>
          ${d.done.length ? `<ul>${d.done.map(t => row(t, 'case', `${ago(t.endedAt)} ago`)).join('')}</ul>` : '<p class="w-empty">Nothing completed yet.</p>'}` };
    },
    processStart: () => {
        const d = ready();
        if (!d) return { cls: 'w-panel', html: `<p class="w-empty">${esc(W.error ?? 'Reading what you may start…')}</p>` };
        return { cls: 'w-panel', count: d.starts.length, html: !d.starts.length ? '<p class="w-empty">No process you may start.</p>' : `
          <ul class="w-starts">${d.starts.map(s => `<li><span><b>${esc(s.name)}</b>${s.name !== s.processName ? ` <span class="w-meta">${esc(s.processName)}</span>` : ''}</span>
            <button data-wact="start" data-process="${esc(s.processName)}" data-start="${esc(s.id ?? '')}">Start</button></li>`).join('')}</ul>
          ${W.note ? `<p class="w-hint">${esc(W.note)}</p>` : ''}` };
    },
};

/** A task's form as a pop-up; after it is completed, the panels read again. */
async function openTask(id, label) {
    const res = await fetch(`/ui/tasks/data/tasks/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    const task = await res.json().catch(() => ({}));
    if (!res.ok) { W.note = `Not opened: ${task.error ?? res.status}`; return redraw(); }
    openFormPopup({ task: id, title: label, instructions: task.instructions, fields: task.fields ?? [], onDone: () => { W.note = `${label}: completed.`; read(); worked(); } });
}

document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-wact]'); if (!b) return;
    e.preventDefault();
    const { wact: act, id, label } = b.dataset;
    if (act === 'refresh') { W.note = ''; return read(); }
    if (act === 'open') return openTask(id, label);
    if (act === 'case') { location.href = `/ui/page/index.html?skin=instance#case=${encodeURIComponent(b.dataset.case)}`; return; }
    if (act === 'take') {
        try { await assignTask(id, { assignee: W.data.me }); } catch (error) { W.note = `Not taken: ${error.message}`; return read(); }
        read(); worked(); return openTask(id, label);
    }
    if (act === 'start') {
        const name = b.dataset.process; b.disabled = true;
        const res = await fetch('/ui/tasks/data/start', { method: 'POST', credentials: 'same-origin',
            headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify({ processName: name, startNodeId: b.dataset.start || undefined }) });
        const started = await res.json().catch(() => ({}));
        if (!res.ok) { W.note = `${name} not started: ${started.error ?? res.status}`; return redraw(); }
        await read(); worked();
        // its first task, when it is mine or offered to me (then taken): its form opened
        const caseId = started.instance?.id ?? started.id;
        const mine = (W.data?.mine ?? []).find(t => t.instanceId === caseId), offered = (W.data?.offered ?? []).find(t => t.instanceId === caseId);
        const first = mine ?? offered;
        W.note = `${name} started.${first ? ` "${first.name}" is waiting.` : ''}`; redraw();
        if (!first) return;
        if (!mine) { try { await assignTask(first.id, { assignee: W.data.me }); read(); } catch { return; } }
        openTask(first.id, first.name);
    }
});
