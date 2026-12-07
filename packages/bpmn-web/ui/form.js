// One dynamic form (docs/design/pages-decisions.md T24): a task's form, its fields as API v3 gives them (asField: id,
// label, type, defaultValue, values, validation, list or lookup), drawn as the server's own form draws them
// (views/invokeItem.pug): a list (a drop-down whose choices come from its source) or a lookup (search as one types), both
// by public/javascripts/formLookup.js, the label kept as <id>Display; an enum a drop-down; a date a date; else text. Its
// rules are the input's attributes (routes/formAttributes.ts: required, readonly, minlength/maxlength, a number's or a
// date's min/max; a read-only drop-down disabled, so the case keeps its value); the engine checks them all again. A field
// whose owf:showIf is false for the person is not there: the server leaves it out. Shown in place (the task list's Task
// tab) or as a pop-up over any page (openFormPopup).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attrs = a => Object.entries(a).map(([k, v]) => v === true ? ` ${k}` : ` ${k}="${esc(v)}"`).join('');

/** A field's constraints, as { name: config } (API v3's validation: [{ name, config }]). */
function constraints(field) {
    return Object.fromEntries((field.validation ?? []).map(c => [String(c.name).toLowerCase(), c.config ?? true]));
}
/** Its rules as the input's attributes (formAttributes.ts ruleAttributes). */
export function ruleAttributes(field) {
    const c = constraints(field), a = {};
    if (c.required) a.required = true;
    if (c.readonly) a.readonly = true;
    for (const n of ['minlength', 'maxlength']) if (c[n] !== undefined && c[n] !== true) a[n] = c[n];
    if (field.type === 'long' || field.type === 'date') for (const n of ['min', 'max']) if (c[n] !== undefined && c[n] !== true) a[n] = c[n];
    return a;
}

/**
 * The form's HTML: `task` (its id), `fields` (API v3's), `values` (the case's data, or what was typed), `locked` (read
 * only: not the person's to fill in), `choicesBase` (where a list or lookup asks for its choices).
 */
export function formHtml({ task, fields = [], values = {}, locked = false, choicesBase = '/dashboard/choices/task' }) {
    if (!fields.length) return '<p class="muted owf-form-none">This task has no form.</p>';
    return fields.map(field => {
        const id = field.id, label = field.label ?? id;
        const rules = locked ? { ...ruleAttributes(field), readonly: true } : ruleAttributes(field);
        const selectRules = { ...rules }; if (selectRules.readonly) { delete selectRules.readonly; selectRules.disabled = true; }
        const chosen = values[id] == null ? '' : String(values[id]), shown = values[`${id}Display`] == null ? '' : String(values[`${id}Display`]);
        // each input its id (the page puts the focus back on it when it draws again)
        const fid = `f-${String(task).replace(/[^\w-]/g, '')}-${String(id).replace(/[^\w-]/g, '')}`;
        const url = `${choicesBase}/${encodeURIComponent(task)}/${encodeURIComponent(id)}`;
        let input;
        if (field.list)
            input = `<select id="${fid}" name="${esc(id)}" class="form-control" data-choices-url="${esc(url)}" data-value="${esc(chosen || field.defaultValue || '')}" data-filtered="${field.list.filter ? 'true' : 'false'}" data-display-for="${esc(id)}-display"${attrs(selectRules)}><option value=""></option></select>
              <input id="${esc(id)}-display" type="hidden" name="${esc(id)}Display" value="${esc(shown)}">`;
        else if (field.lookup)
            input = `<input id="${esc(id)}-text" type="text" autocomplete="off" class="form-control" list="${esc(id)}-choices" value="${esc(shown)}" data-choices-url="${esc(url)}" data-value-for="${esc(id)}-key" data-display-for="${esc(id)}-display"${attrs(rules)}>
              <input id="${esc(id)}-key" type="hidden" name="${esc(id)}" value="${esc(shown ? chosen : '')}">
              <input id="${esc(id)}-display" type="hidden" name="${esc(id)}Display" value="${esc(shown)}">
              <datalist id="${esc(id)}-choices"></datalist>`;
        else if (field.type === 'enum')
            input = `<select id="${fid}" name="${esc(id)}" class="form-control"${attrs(selectRules)}><option value="">Choose…</option>${(field.values ?? []).map(v =>
                `<option value="${esc(v.id)}" ${String(v.id) === (chosen || String(field.defaultValue ?? '')) ? 'selected' : ''}>${esc(v.name ?? v.id)}</option>`).join('')}</select>`;
        else if (field.type === 'date')
            input = `<input id="${fid}" name="${esc(id)}" type="date" class="form-control" value="${esc(chosen.slice(0, 10))}"${attrs(rules)}>`;
        else
            input = `<input id="${fid}" name="${esc(id)}" class="form-control" value="${esc(chosen || (field.defaultValue ?? ''))}"${attrs(rules)}>`;
        const required = constraints(field).required ? ' <span class="req">*</span>' : '';
        return `<div class="form-field" data-field="${esc(id)}"><label><b>${esc(label)}</b>${required}</label>${input}<span class="error"></span></div>`;
    }).join('');
}

/** A form's lists and lookups wired (formLookup.js), for a form drawn after the page loaded. */
export function wireForm(root) { window.owfFormLookup?.start(root); }

/** The form's values: { field: value, fieldDisplay: label } (a disabled read-only field is not sent: the case keeps it). */
export function formValues(form) {
    const data = {};
    new FormData(form).forEach((value, name) => { if (typeof value === 'string') data[name] = value; });
    return data;
}

/** Whether the form may be sent: each field's rules, the browser's check, each broken one said beside it. */
export function checkForm(form) {
    let ok = true;
    form.querySelectorAll('.form-field').forEach(f => {
        const bad = [...f.querySelectorAll('input:not([type=hidden]), select')].find(i => !i.checkValidity());
        f.classList.toggle('bad', !!bad);
        f.querySelector('.error').textContent = bad ? bad.validationMessage : '';
        if (bad) ok = false;
    });
    return ok;
}

const csrf = () => decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf=([^;]+)/) ?? [])[1] ?? '');
/** The task completed with the form's values, as the person (the Tasklist's route: API v3 underneath). */
export async function completeTask(taskId, data) {
    const res = await fetch(`/ui/tasks/data/tasks/${encodeURIComponent(taskId)}/complete`, {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() }, body: JSON.stringify({ data }) });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(answer.error ?? `${res.status} ${res.statusText}`);
    return answer;
}

/**
 * The form as a pop-up over the page, in place (an item invoked, a case's waiting step): its title, instructions, the
 * form, Complete and Cancel. `onDone(answer)` after it is completed. Esc or Cancel closes it, nothing sent.
 */
export function openFormPopup({ task, title, instructions = '', fields = [], values = {}, locked = false, onDone }) {
    const box = document.createElement('div');
    box.className = 'owf-form-popup';
    box.innerHTML = `<div class="owf-form-dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><b>${esc(title)}</b><button type="button" class="owf-form-x" data-form="cancel" aria-label="Close">✕</button></header>
      ${instructions ? `<div class="instructions"><div class="label">What to do</div>${esc(instructions)}</div>` : ''}
      <form class="task-form owf-form" novalidate onsubmit="return false">${formHtml({ task, fields, values, locked })}</form>
      <footer><span class="owf-form-msg muted small"></span><button type="button" data-form="cancel">Cancel</button>
        ${locked ? '' : '<button type="button" class="primary" data-form="complete">Complete</button>'}</footer></div>`;
    document.body.appendChild(box);
    const form = box.querySelector('form'), msg = box.querySelector('.owf-form-msg');
    wireForm(form);
    const close = () => { box.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc_);
    box.addEventListener('click', async e => {
        const act = e.target.closest('[data-form]')?.dataset.form;
        if (act === 'cancel' || e.target === box) return close();
        if (act !== 'complete') return;
        if (!checkForm(form)) { msg.textContent = 'Not completed: fill in the fields marked.'; return; }
        msg.textContent = 'Completing…';
        try { const answer = await completeTask(task, formValues(form)); close(); onDone?.(answer); }
        catch (error) { msg.textContent = `Not completed: ${error.message}`; }
    });
    form.querySelector('input:not([type=hidden]), select')?.focus();
    return { close };
}
