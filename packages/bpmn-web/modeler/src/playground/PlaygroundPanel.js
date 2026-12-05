// The Playground tab (3.9): an expression or a script of this model tried on data, without changing anything. On one of
// this model's test scenarios (the Test tab's: its last run's case as it ran, and its steps; one not run yet, its start
// data), on one of its recent cases and one of its steps (its scope and those above it), or on data typed here. The element selected on the diagram gives its expression: a flow's condition, a script task's script (Use the
// selected element's). Evaluated by the server, on a copy, JavaScript in its sandbox (POST /dashboard/playground);
// a service it calls is not called. The value, what a script would change, the names it could read.
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';

function el(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        if (name === 'class') element.className = value;
        else if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
        else if (value !== undefined && value !== null && value !== false) element.setAttribute(name, value === true ? '' : value);
    }
    element.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
    return element;
}
const show = value => value === undefined ? 'undefined' : JSON.stringify(value, null, 2);
const token = () => document.querySelector('meta[name="csrf-token"]')?.content
    ?? decodeURIComponent((document.cookie.match(/(?:^|; )_csrf=([^;]*)/) ?? [])[1] ?? '');

/** What an element of the model gives to try: a flow's condition, a script task's script, a FEEL value. */
export function expressionOf(element) {
    const bo = element && getBusinessObject(element);
    if (!bo) return null;
    if (is(element, 'bpmn:SequenceFlow') && bo.get('conditionExpression')) {
        const c = bo.get('conditionExpression'), body = String(c.get('body') ?? '').trim();
        const feel = /feel/i.test(c.get('language') ?? '') || body.startsWith('=');
        return body ? { expression: body, language: feel ? 'feel' : 'javascript', kind: 'expression', what: `the condition of ${bo.name || bo.id}` } : null;
    }
    if (is(element, 'bpmn:ScriptTask') && bo.get('script'))
        return { expression: String(bo.get('script')), language: 'javascript', kind: 'script', what: `the script of ${bo.name || bo.id}` };
    const completion = bo.get?.('completionCondition');
    if (completion?.get?.('body'))
        return { expression: String(completion.get('body')), language: String(completion.get('body')).trim().startsWith('=') ? 'feel' : 'javascript', kind: 'expression', what: `the completion condition of ${bo.name || bo.id}` };
    return null;
}

export default class PlaygroundPanel {
    constructor(config, eventBus, selection) {
        this._config = config || {};
        this._selection = selection;
        this._root = document.querySelector(this._config.container);
        this._built = false;
        this._selected = null;
        if (!this._root) return;
        eventBus.on('selection.changed', ({ newSelection }) => {
            this._selected = expressionOf(newSelection?.[0]);
            this._showSelected();
        });
    }

    show() { if (!this._root) return; if (!this._built) this._build(); this._root.hidden = false; this._loadCases(); }
    hide() { /* the dock shows one tab: nothing to stop */ }

    _build() {
        this._built = true;
        const where = el('select', { class: 'pg-where', 'aria-label': 'Where', onchange: () => { this._chosen = true; this._whereChanged(); } },
            el('option', { value: '' }, 'Data I give'));
        const step = el('select', { class: 'pg-step', 'aria-label': 'Step', hidden: true, onchange: () => this._stepChanged() });
        const data = el('textarea', { class: 'pg-data', rows: 8, spellcheck: 'false', 'aria-label': 'Data (JSON)' }, '{\n  \n}');
        const language = el('select', { 'aria-label': 'Language' }, el('option', { value: 'javascript' }, 'JavaScript'), el('option', { value: 'feel' }, 'FEEL'));
        const kind = el('select', { 'aria-label': 'Kind' }, el('option', { value: 'expression' }, 'An expression: its value'), el('option', { value: 'script' }, 'A script: what it would change'));
        const expression = el('textarea', { class: 'pg-expression', rows: 5, spellcheck: 'false', placeholder: "data.days > 5 ? 'HR' : 'manager'",
            onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.run(); } } });
        const use = el('button', { type: 'button', class: 'pg-use', hidden: true, onclick: () => this._useSelected() });
        const out = el('pre', { class: 'pg-out' }, 'The result appears here. Nothing is changed: it runs on a copy.');
        const changes = el('div', { class: 'pg-changes' });
        const names = el('p', { class: 'pg-names' });
        Object.assign(this, { $where: where, $step: step, $data: data, $language: language, $kind: kind, $expression: expression, $use: use, $out: out, $changes: changes, $names: names });
        this._root.replaceChildren(el('div', { class: 'playground-panel' },
            el('div', { class: 'pg-col' }, el('label', {}, 'Where'), where, step, el('label', { class: 'pg-data-label' }, 'Data (JSON)'), data),
            el('div', { class: 'pg-col' },
                el('div', { class: 'pg-row' }, language, kind, use),
                expression,
                el('div', { class: 'pg-row' }, el('button', { type: 'button', class: 'primary', onclick: () => this.run() }, 'Evaluate'), el('span', { class: 'pg-muted' }, 'Ctrl+Enter · on a copy, in the sandbox; a service is not called')),
                out, changes, names)));
        this._showSelected();
    }

    _showSelected() {
        if (!this.$use) return;
        this.$use.hidden = !this._selected;
        if (this._selected) this.$use.textContent = `Use ${this._selected.what}`;
    }
    _useSelected() {
        const s = this._selected; if (!s) return;
        this.$expression.value = s.expression; this.$language.value = s.language; this.$kind.value = s.kind;
        this.$expression.focus();
    }

    async _loadCases() {
        const json = url => fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : null).catch(() => null);
        const name = encodeURIComponent(this._config.processName);
        const [tests, recent] = await Promise.all([json('/model/scenarios/' + name), json('/dashboard/playground/cases?model=' + name)]);
        this._scenarios = tests?.scenarios ?? [];
        const cases = (recent?.cases ?? []).filter(c => !c.test);
        const keep = this.$where.value;
        this.$where.replaceChildren(
            ...(this._scenarios.length ? [el('optgroup', { label: 'Its test scenarios' }, ...this._scenarios.map((sc, i) =>
                el('option', { value: 'scenario:' + i }, `${sc.name}${sc.runs?.[0]?.instanceId ? ` · as it ran${sc.runs[0].ok === false ? ' (failed)' : ''}` : ' · its start data'}`)))] : []),
            ...(cases.length ? [el('optgroup', { label: 'Its cases' }, ...cases.map(c => el('option', { value: c.id }, `${c.label || c.id.slice(0, 8)} · ${c.status}`)))] : []),
            el('option', { value: '' }, 'Data I give'));
        // a test scenario first: the data a test of this model has
        this.$where.value = this._chosen && [...this.$where.options].some(o => o.value === keep) ? keep : this._scenarios.length ? 'scenario:0' : '';
        if (this.$where.value !== keep) this._whereChanged();
    }
    /** Where: a test scenario's (its last run's case as it ran, or its start data), a case's, or data typed here. */
    async _whereChanged() {
        let id = this.$where.value;
        if (id.startsWith('scenario:')) {
            const sc = this._scenarios?.[Number(id.slice(9))];
            const ran = sc?.runs?.[0]?.instanceId;
            if (!ran) {      // not run yet: its start data, to change at will
                this._caseId = null; this.$step.hidden = true; this.$data.readOnly = false;
                this.$data.value = JSON.stringify(sc?.start?.data ?? {}, null, 2);
                return;
            }
            id = ran;
        }
        this._caseId = id || null;
        this.$step.hidden = !id;
        this.$data.readOnly = !!id;
        if (!id) { this.$data.value = '{\n  \n}'; return; }
        const res = await fetch('/dashboard/playground/case/' + encodeURIComponent(id), { credentials: 'same-origin', headers: { accept: 'application/json' } });
        const c = await res.json().catch(() => ({ error: res.statusText }));
        if (!res.ok) { this.$out.textContent = 'The case can not be read: ' + (c.error ?? res.statusText); return; }
        this._case = c;
        this.$step.replaceChildren(el('option', { value: '' }, "The case's data"), ...c.items.map(i => el('option', { value: i.id }, i.label)));
        this.$data.value = JSON.stringify(c.data, null, 2);
    }
    _stepChanged() { /* the server reads the step's scope; the data shown stays the case's */ }

    async run() {
        const body = { expression: this.$expression.value, language: this.$language.value, kind: this.$kind.value };
        if (this._caseId) { body.instanceId = this._caseId; body.itemId = this.$step.value || undefined; }
        else body.data = this.$data.value;
        this.$out.textContent = '…';
        this.$changes.replaceChildren();
        try {
            const res = await fetch('/dashboard/playground', { method: 'POST', credentials: 'same-origin',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'x-csrf-token': token() }, body: JSON.stringify(body) });
            const r = await res.json();
            if (!r.ok) { this.$out.textContent = 'Error: ' + (r.error || 'it could not be evaluated'); return; }
            const lines = [];
            if (r.kind === 'expression' || r.value !== undefined) lines.push('= ' + show(r.value));
            if (r.asScript) lines.push('Run as a script: it is not one expression (if, several statements).');
            if (r.kind === 'script') lines.push(r.changes.length ? `It would change ${r.changes.length} (not applied).` : 'It would change nothing.');
            lines.push('', `${r.ms} ms · ${r.language === 'feel' ? 'FEEL' : 'JavaScript'} · on ${r.place} · ${r.place === 'data' ? 'your data is not changed' : 'the case is not changed'} (a copy was used)`);
            if (r.servicesNotCalled.length) lines.push('Not called (the Playground calls no service): ' + r.servicesNotCalled.join(', '));
            this.$out.textContent = lines.join('\n');
            if (r.changes.length)
                this.$changes.replaceChildren(el('table', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Now'), el('th', {}, 'Would be')),
                    ...r.changes.map(c => el('tr', {}, el('td', {}, el('code', {}, c.name)), el('td', {}, el('code', {}, show(c.before))), el('td', {}, el('code', {}, show(c.after)))))));
            this.$names.replaceChildren(...(r.names.length ? ['Names here: ', ...r.names.map(n => el('code', { class: 'pg-name', title: 'Insert', onclick: () => this._insert(n) }, n))] : []));
        } catch (error) { this.$out.textContent = 'Error: ' + error.message; }
    }
    _insert(name) {
        const box = this.$expression, text = this.$language.value === 'feel' ? name : 'data.' + name;
        const at = box.selectionStart ?? box.value.length;
        box.value = box.value.slice(0, at) + text + box.value.slice(box.selectionEnd ?? at);
        box.focus();
    }
}
PlaygroundPanel.$inject = ['config.playground', 'eventBus', 'selection'];
