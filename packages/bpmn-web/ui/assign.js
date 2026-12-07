// One assignment (docs/design/pages-decisions.md T25): who has a task, or is offered it. The Task List's Assign to…
// (its choices: a person, you first; a group; a team), in its own menu there and as a pop-up over any page (the case
// list, a case's items): Assign to me, Assign (a person has it; a group or a team is offered it, no one has it until
// one of them claims it), Release (no one has it), Cancel. As the person, on the server (its security policy decides).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');

/**
 * The choices of whom (the Task List's, as it had them): you first, then the directory's people, its groups, its teams;
 * each option "user:<id>", "group:<name>" or "team:<id>".
 */
export function assignChoicesHtml({ id, me, meName, directory }) {
    const people = (directory?.people ?? []).filter(p => p.id !== me);
    return `<select id="${esc(id)}" data-act="noop">
          <optgroup label="People"><option value="user:${esc(me)}">${esc(meName ?? me)} (you)</option>${people.map(p => `<option value="user:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>
          <optgroup label="Groups">${(directory?.groups ?? []).map(g => `<option value="group:${esc(g)}">${esc(g)}</option>`).join('')}</optgroup>
          <optgroup label="Teams">${(directory?.teams ?? []).map(team => `<option value="team:${esc(team.id)}">${esc(team.name)} (${team.members.length})</option>`).join('')}</optgroup>
        </select>`;
}

/** "user:<id>", "group:<name>" or "team:<id>" as the server's assignment: a person has it; a group or a team's members are offered it. */
export function assignmentOf(who, directory) {
    const [kind, ...rest] = String(who).split(':'), id = rest.join(':');
    if (kind === 'user') return { assignee: id };
    if (kind === 'group') return { assignee: null, candidateGroups: [id] };
    const team = (directory?.teams ?? []).find(t => t.id === id);
    return { assignee: null, candidateUsers: team?.members ?? [] };
}

/** Who has the task, as the person: the server's answer, or an error saying why not. */
export async function assignTask(taskId, assignment) {
    const res = await fetch(`/ui/tasks/data/tasks/${encodeURIComponent(taskId)}/assign`, {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify(assignment) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(answer.error ?? `${res.status} ${res.statusText}`);
    return answer;
}

/** The people, groups and teams one may give a task to (the Task List's directory). */
export async function directory() {
    const res = await fetch('/ui/tasks/data/directory', { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json();
}

/**
 * Assignment as a pop-up over the page, in place: `tasks` ([{ id, label }]), Assign to me, Assign, Release, Cancel;
 * `onDone({ done, failed })` after. Esc or Cancel closes it, nothing sent.
 */
export async function openAssignPopup({ tasks, onDone }) {
    const dir = await directory();
    const me = dir.me?.userName, title = tasks.length === 1 ? `Assign "${tasks[0].label}"` : `Assign ${tasks.length} tasks`;
    const box = document.createElement('div');
    box.className = 'owf-form-popup owf-assign-popup';
    box.innerHTML = `<div class="owf-form-dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><b>${esc(title)}</b><button type="button" class="owf-form-x" data-assign="cancel" aria-label="Close">✕</button></header>
      <form class="owf-form" onsubmit="return false"><label class="field"><b>Assign to</b> ${assignChoicesHtml({ id: 'owf-assign-who', me, meName: dir.me?.name, directory: dir })}</label>
        <p class="muted small">A person has it; a group or a team is offered it: one of them claims it.</p></form>
      <footer><span class="owf-form-msg muted small"></span><button type="button" data-assign="cancel">Cancel</button>
        <button type="button" data-assign="release" title="No one has it: back to those it is offered to">Release</button>
        <button type="button" data-assign="me">Assign to me</button><button type="button" class="primary" data-assign="assign">Assign</button></footer></div>`;
    document.body.appendChild(box);
    const msg = box.querySelector('.owf-form-msg');
    const close = () => { box.remove(); document.removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    box.addEventListener('click', async e => {
        const act = e.target.closest('[data-assign]')?.dataset.assign;
        if (act === 'cancel' || e.target === box) return close();
        if (!act) return;
        const assignment = act === 'release' ? { assignee: null } : act === 'me' ? { assignee: me } : assignmentOf(box.querySelector('#owf-assign-who').value, dir);
        msg.textContent = 'Assigning…';
        let done = 0; const failed = [];
        for (const t of tasks) { try { await assignTask(t.id, assignment); done++; } catch (error) { failed.push(`${t.label}: ${error.message}`); } }
        if (failed.length) { msg.textContent = `Not done: ${failed.join('; ')}`; if (!done) return; }
        close(); onDone?.({ done, failed, assignment });
    });
    box.querySelector('select')?.focus();
    return { close };
}
