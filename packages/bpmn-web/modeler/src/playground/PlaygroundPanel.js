// The Playground tab (3.9): JavaScript or FEEL of this model tried on data, without changing anything real. Its data is a
// working copy, on the left: one of this model's test scenarios' (the Test tab's: its last run's case as it ran, with its
// steps; one not run yet, its start data), one of its recent cases', or typed. What is written runs on that copy, in the
// place chosen (the case, one of its steps: its scope and those above it): its value, if it has one, and its impact (what
// it changes), the copy then showing the changes, so the next try goes on from there; Back to its data starts again. The
// case is never changed. The element selected on the diagram gives its condition or script (Use ...). Evaluated by the
// server (POST /dashboard/playground), JavaScript in its sandbox; a service it calls is not called.
import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { createPlaygroundEditor } from './PlaygroundEditor.js';
import { drawDataTree, pathText } from './DataTree.js';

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
const json = url => fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : null).catch(() => null);

/** What an element of the model gives to try: a flow's condition, a script task's script, a completion condition. */
export function expressionOf(element) {
    const bo = element && getBusinessObject(element);
    if (!bo) return null;
    if (is(element, 'bpmn:SequenceFlow') && bo.get('conditionExpression')) {
        const c = bo.get('conditionExpression'), body = String(c.get('body') ?? '').trim();
        const feel = /feel/i.test(c.get('language') ?? '') || body.startsWith('=');
        return body ? { expression: body, language: feel ? 'feel' : 'javascript', what: `the condition of ${bo.name || bo.id}` } : null;
    }
    if (is(element, 'bpmn:ScriptTask') && bo.get('script'))
        return { expression: String(bo.get('script')), language: 'javascript', what: `the script of ${bo.name || bo.id}` };
    const completion = bo.get?.('completionCondition');
    if (completion?.get?.('body'))
        return { expression: String(completion.get('body')), language: String(completion.get('body')).trim().startsWith('=') ? 'feel' : 'javascript', what: `the completion condition of ${bo.name || bo.id}` };
    return null;
}

export default class PlaygroundPanel {
    constructor(config, eventBus, injector) {
        this._config = config || {};
        // the model's names (form fields, outputs) and the services, for completion: the properties panel's
        this._scriptContext = injector.get('scriptContext', false);
        this._root = document.querySelector(this._config.container);
        this._built = false;
        this._selected = null;
        this._caseId = null;        // the case chosen (a scenario's run, or one of the model's): the place
        this._start = null;         // the copy as it was before the first run (the case's, the scenario's, typed): Back to its data
        if (!this._root) return;
        eventBus.on('selection.changed', ({ newSelection }) => {
            this._selected = expressionOf(newSelection?.[0]);
            this._showSelected();
            this._focus(newSelection?.[0]);
        });
    }

    show() { if (!this._root) return; if (!this._built) this._build(); this._loadWhere(); }
    hide() { /* the dock shows one tab: nothing to stop */ }

    _build() {
        this._built = true;
        const where = el('select', { class: 'pg-where', 'aria-label': 'Where', onchange: () => { this._chosen = true; this._whereChanged(); } },
            el('option', { value: '' }, 'Data I give'));
        const step = el('select', { class: 'pg-step', 'aria-label': 'Step', hidden: true, onchange: () => { this._flowFocus = null; this._drawStep(); } });
        // the step chosen (or the element selected on the diagram): its status, input, output, who has it, when
        const stepView = el('details', { class: 'pg-step-view', hidden: true, open: true });
        const data = el('textarea', { class: 'pg-data', rows: 10, spellcheck: 'false', 'aria-label': 'Data (JSON): a working copy' }, '{\n  \n}');
        const back = el('button', { type: 'button', class: 'pg-back', hidden: true, onclick: () => this._back() }, 'Back to its data');
        // the copy as a table (a tree: an object's or a list's names under it) or as JSON (to edit)
        const tree = el('div', { class: 'pg-tree-host' });
        const asTable = el('button', { type: 'button', class: 'pg-view', 'aria-pressed': 'true', onclick: () => this._view('table') }, 'Table');
        const asJson = el('button', { type: 'button', class: 'pg-view', 'aria-pressed': 'false', onclick: () => this._view('json') }, 'JSON');
        data.addEventListener('input', () => { this._changed = new Set(); });
        // the case's record: save points, outbox, inbox
        const record = el('details', { class: 'pg-record', hidden: true });
        const language = el('select', { 'aria-label': 'Language' }, el('option', { value: 'javascript' }, 'JavaScript'), el('option', { value: 'feel' }, 'FEEL'));
        const box = el('div', { class: 'pg-expression bpmn-server-code-editor' });
        // completing this, data (the copy's names now, at any depth), instance, log(), the services: Ctrl+Space
        const expression = createPlaygroundEditor({ parent: box, label: 'Expression or script',
            placeholder: "data.days > 5 ? 'HR' : 'manager'      or      if (data.days > 10) data.approver = 'HR';      log('days', data.days)",
            source: () => this._completionSource(),
            keys: { run: () => this.run(), older: () => this._step(-1), newer: () => this._step(1) } });
        language.addEventListener('change', () => expression.setLanguage(language.value === 'feel'));
        const older = el('button', { type: 'button', class: 'pg-hist', title: 'What you ran before (Alt+↑)', onclick: () => this._step(-1) }, '‹');
        const newer = el('button', { type: 'button', class: 'pg-hist', title: 'What you ran after (Alt+↓)', onclick: () => this._step(1) }, '›');
        const histAt = el('span', { class: 'pg-muted pg-hist-at' });
        const use = el('button', { type: 'button', class: 'pg-use', hidden: true, onclick: () => this._useSelected() });
        const out = el('pre', { class: 'pg-out' }, 'Its value, and what it changes, appear here. The case is not changed: it runs on the copy on the left.');
        const changes = el('div', { class: 'pg-changes' });
        const names = el('p', { class: 'pg-names' });
        Object.assign(this, { $stepView: stepView, $tree: tree, $asTable: asTable, $asJson: asJson, $record: record, $older: older, $newer: newer, $at: histAt, $where: where, $step: step, $data: data, $back: back, $language: language, $expression: expression, $use: use, $out: out, $changes: changes, $names: names });
        this._root.replaceChildren(el('div', { class: 'playground-panel' },
            el('div', { class: 'pg-col' }, el('label', {}, 'Where'), where, step, stepView,
                el('div', { class: 'pg-row' }, el('label', { class: 'pg-data-label' }, 'Its data: a working copy'), asTable, asJson, back), tree, data, record),
            el('div', { class: 'pg-col' },
                el('div', { class: 'pg-row' }, language, use),
                box,
                el('div', { class: 'pg-row' }, el('button', { type: 'button', class: 'primary', onclick: () => this.run() }, 'Run'), older, newer, histAt,
                    el('span', { class: 'pg-muted' }, 'Ctrl+Enter · Ctrl+Space completes, Tab picks · on the copy, in the sandbox; a service is not called · log(), alert() and console.log() show under the result')),
                out, changes, names,
                // what a model's script has, as it has it: this is the step (item only for older scripts)
                el('p', { class: 'pg-names pg-can' }, 'You can use: ',
                    ...[['this', 'the step chosen: this.data, this.assignee, this.candidateGroups, this.dueDate, this.input, this.output, this.itemKey… (with no step, the case)'],
                        ['data', 'the data: the working copy, as the step reads it'], ['instance', 'the case: instance.id, instance.name, instance.status, instance.data'],
                        ['input', "the step's input"], ['output', "the step's output"], ['log()', 'a line under Output; alert(), debug() and console.log() the same'],
                        ['appServices', 'the services: not called here, they give undefined']]
                        .map(([n, title]) => el('code', { class: 'pg-name', title, onclick: () => this._insertText(n) }, n))))));
        this._showSelected();
        this._showAt();
        this._view(localStorage.getItem('owf.playground.view') === 'json' ? 'json' : 'table');
    }

    // ---- the working copy: as a table (a tree) or as JSON
    _setData(text) {
        this.$data.value = text;
        if (this._viewing === 'table') this._drawData();
    }
    _view(which) {
        if (which === 'table' && this._parse() === undefined) which = 'json';     // not JSON (being typed): edit it first
        this._viewing = which;
        try { localStorage.setItem('owf.playground.view', which); } catch { }
        this.$asTable.setAttribute('aria-pressed', String(which === 'table'));
        this.$asJson.setAttribute('aria-pressed', String(which === 'json'));
        this.$data.hidden = which !== 'json';
        this.$tree.hidden = which !== 'table';
        if (which === 'table') this._drawData();
    }
    _parse() {
        try { return JSON.parse(this.$data.value || '{}'); } catch { return undefined; }
    }
    _drawData() {
        const value = this._parse();
        if (value === undefined) { this.$tree.replaceChildren(el('p', { class: 'pg-muted' }, 'Not JSON: see it as JSON to correct it.')); return; }
        this._open ??= new Set();
        drawDataTree(this.$tree, value, { open: this._open, changed: this._changed ?? new Set(),
            onPick: path => this.$expression.insert(pathText(path, { feel: this.$language.value === 'feel' })) });
    }

    // ---- the focus: the element selected on the diagram, in the case chosen: its last step (a flow: whether it was taken)
    _focus(element) {
        if (!element || !this._case || !this.$step) return;
        const id = element.id;
        if (element.type === 'bpmn:SequenceFlow') {
            this._flowFocus = { id, name: element.businessObject?.name || id, taken: (this._case.flows ?? []).filter(f => f.elementId === id) };
            this._drawStep();
            return;
        }
        this._flowFocus = null;
        const steps = this._case.items.filter(i => i.elementId === id);
        if (!steps.length) { this._flowFocus = { id, name: element.businessObject?.name || id, none: true }; this._drawStep(); return; }
        const last = steps.reduce((a, b) => ((b.detail?.seq ?? 0) >= (a.detail?.seq ?? 0) ? b : a));
        this.$step.value = last.id;
        this._drawStep();
    }
    _drawStep() {
        const view = this.$stepView;
        if (!view) return;
        const f = this._flowFocus;
        if (f) {
            const said = f.none ? `${f.name} has not run in this case.`
                : f.taken.length ? `The flow ${f.name} was taken${f.taken.length > 1 ? ` ${f.taken.length} times` : ''} (step ${f.taken.map(t => t.seq).join(', ')}).`
                : `The flow ${f.name} was not taken in this case.`;
            view.replaceChildren(el('summary', {}, 'Focus'), el('p', { class: 'pg-muted' }, said));
            view.hidden = false;
            return;
        }
        const chosen = this._case?.items.find(i => i.id === this.$step.value);
        if (!chosen) { view.hidden = true; return; }
        const host = el('div', { class: 'pg-tree-host' });
        drawDataTree(host, chosen.detail ?? {}, { open: new Set(), depth: 1,
            onPick: path => this.$expression.insert('this.' + pathText(path).replace(/^data\.?/, '')) });
        view.replaceChildren(el('summary', {}, `This step: ${chosen.label}`), host);
        view.hidden = false;
    }

    // ---- a case's record: its save points (the data at each step), its outbox (what it sent), its inbox (what came in)
    async _loadRecord(id) {
        const box = this.$record;
        box.hidden = true;
        if (!id) return;
        const r = await json('/dashboard/playground/case/' + encodeURIComponent(id) + '/record');
        if (!r || r.error) return;
        const pane = el('div', { class: 'pg-record-pane' });
        const tabs = el('div', { class: 'pg-row pg-record-tabs' });
        const showTree = (value, extra) => { const host = el('div'); drawDataTree(host, value, { open: new Set() }); pane.replaceChildren(...(extra ? [extra] : []), host); };
        const views = {
            [`Save points (${r.savePoints.length})`]: () => {
                if (!r.savePoints.length) { pane.replaceChildren(el('p', { class: 'pg-muted' }, r.savePointsOn ? 'None kept yet.' : 'This case keeps none: save points are on with the data store\'s enableSavePoints, or the case\'s flags.savePoints.')); return; }
                const pick = el('select', { 'aria-label': 'Save point' }, ...r.savePoints.map((p, i) => el('option', { value: String(i) }, p.label)));
                const use = el('button', { type: 'button', title: 'Its data as the working copy', onclick: () => { this._start ??= this.$data.value; this._setData(show(r.savePoints[Number(pick.value)].data)); this.$back.hidden = false; } }, 'Use its data');
                // a field followed through the save points: its value at each step, where it changed marked
                const follow = el('div', { class: 'pg-follow' });
                const valueAt = (data, path) => path.reduce((v, k) => (v === null || typeof v !== 'object' ? undefined : v[k]), data);
                const followField = path => {
                    const name = pathText(path).replace(/^data\.?/, '') || '(the data)';
                    let before;
                    const rows = r.savePoints.map((p, i) => {
                        const value = valueAt(p.data, path), text = value === undefined ? '—' : JSON.stringify(value);
                        const changed = i > 0 && JSON.stringify(value) !== JSON.stringify(before);
                        before = value;
                        return el('tr', { class: changed ? 'pg-follow-changed' : '' }, el('td', {}, p.label), el('td', {}, el('code', {}, text)), el('td', {}, changed ? 'changed here' : i === 0 ? 'first' : ''));
                    });
                    follow.replaceChildren(el('div', { class: 'pg-row' }, el('b', {}, `${name}, step by step`),
                            el('button', { type: 'button', onclick: () => this.$expression.insert(pathText(path)) }, 'Insert its path'),
                            el('button', { type: 'button', onclick: () => follow.replaceChildren() }, 'Close')),
                        el('table', { class: 'pg-tree' }, el('tr', {}, el('th', {}, 'Save point (step)'), el('th', {}, 'Value'), el('th', {}, '')), ...rows));
                };
                const draw = () => {
                    const host = el('div');
                    drawDataTree(host, r.savePoints[Number(pick.value)].data, { open: new Set(), onPick: followField });
                    pane.replaceChildren(el('div', { class: 'pg-row' }, pick, use, el('span', { class: 'pg-muted' }, 'A name: follow it through the steps')), host, follow);
                };
                pick.addEventListener('change', draw);
                draw();
            },
            [`Outbox (${r.outbox.pending.length} pending, ${r.outbox.sent.length} sent)`]: () => showTree({ pending: r.outbox.pending, sent: r.outbox.sent }),
            [`Inbox (${r.inbox.length})`]: () => showTree(r.inbox),
        };
        for (const [title, draw] of Object.entries(views))
            tabs.append(el('button', { type: 'button', onclick: () => { for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.textContent === title)); draw(); } }, title));
        box.replaceChildren(el('summary', {}, 'Its record: save points, outbox, inbox'), tabs, pane);
        box.hidden = false;
        tabs.firstChild.click();
    }

    _showSelected() {
        if (!this.$use) return;
        this.$use.hidden = !this._selected;
        if (this._selected) this.$use.textContent = `Use ${this._selected.what}`;
    }
    _useSelected() {
        const s = this._selected; if (!s) return;
        this.$expression.value = s.expression; this._setLanguage(s.language);
        this.$expression.focus();
    }

    async _loadWhere() {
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
        if (this.$where.value !== keep || !this._loaded) this._whereChanged();
    }
    /** Where: a test scenario's (its last run's case as it ran, or its start data), a case's, or data typed here. */
    async _whereChanged() {
        this._loaded = true;
        let id = this.$where.value;
        this._caseId = null; this._case = null; this._start = null; if (this.$stepView) this.$stepView.hidden = true; this.$step.hidden = true; this.$back.hidden = true; this._changed = new Set();
        this._loadRecord(null);
        if (id.startsWith('scenario:')) {
            const sc = this._scenarios?.[Number(id.slice(9))];
            id = sc?.runs?.[0]?.instanceId ?? '';
            if (!id) {      // not run yet: its start data
                this._setData(show(sc?.start?.data ?? {}));
                return;
            }
        }
        if (!id) { this._setData('{\n  \n}'); return; }
        const c = await json('/dashboard/playground/case/' + encodeURIComponent(id));
        if (!c) { this.$out.textContent = 'The case can not be read.'; return; }
        this._caseId = id;
        this._case = c;
        this._flowFocus = null;
        this.$step.replaceChildren(el('option', { value: '' }, "The case's data"), ...c.items.map(i => el('option', { value: i.id }, i.label)));
        this.$step.hidden = false;
        this._setData(show(c.data));
        this._loadRecord(id);
        this._drawStep();
    }
    _back() {
        if (this._start != null) this._setData(this._start);
        this._start = null;
        this.$back.hidden = true;
        this.$changes.replaceChildren();
    }

    async run() {
        this._remember();
        this._start ??= this.$data.value;
        const body = { expression: this.$expression.value, language: this.$language.value, data: this.$data.value };
        if (this._caseId) { body.instanceId = this._caseId; body.itemId = this.$step.value || undefined; }
        this.$out.textContent = '…';
        this.$changes.replaceChildren();
        try {
            const res = await fetch('/dashboard/playground', { method: 'POST', credentials: 'same-origin',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'x-csrf-token': token() }, body: JSON.stringify(body) });
            const r = await res.json();
            if (!r.ok) { this.$out.textContent = 'Error: ' + (r.error || 'it could not be run'); return; }
            const lines = [];
            if (r.value !== undefined) lines.push('= ' + show(r.value));
            lines.push(r.changes.length ? `It changes ${r.changes.length}: the copy on the left shows them.` : 'It changes nothing.');
            lines.push('', `${r.ms} ms · ${r.language === 'feel' ? 'FEEL' : 'JavaScript'} · on ${r.place} · the case is not changed`);
            if (r.servicesNotCalled.length) lines.push('Not called (the Playground calls no service): ' + r.servicesNotCalled.join(', '));
            // what it said: console.log, log, alert, debug, in order
            if (r.logs?.length) lines.push('', 'Output:', ...r.logs.map(line => '  ' + line));
            this.$out.textContent = lines.join('\n');
            if (r.changes.length) {
                this.$changes.replaceChildren(el('table', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Was'), el('th', {}, 'Is now, on the copy')),
                    ...r.changes.map(c => el('tr', {}, el('td', {}, el('code', {}, c.name)), el('td', {}, el('code', {}, show(c.before))), el('td', {}, el('code', {}, show(c.after)))))));
                this._changed = new Set(r.changes.map(c => String(c.name)));
                if (r.data) { this._setData(show(r.data)); this.$back.hidden = false; }
            }
            this._names = r.names;
            this.$names.replaceChildren(...(r.names.length ? ['Names here: ', ...r.names.map(n => el('code', { class: 'pg-name', title: 'Insert', onclick: () => this._insert(n) }, n))] : []));
        } catch (error) { this.$out.textContent = 'Error: ' + error.message; }
    }
    // ---- the history: what was run, newest last, kept by the browser for this model (the last 50); ‹ › step through it
    get _historyKey() { return 'owf.playground.history.' + this._config.processName; }
    _history() { try { return JSON.parse(localStorage.getItem(this._historyKey)) ?? []; } catch { return []; } }
    _remember() {
        const entry = { expression: this.$expression.value, language: this.$language.value };
        if (!entry.expression.trim()) return;
        const list = this._history().filter(h => h.expression !== entry.expression || h.language !== entry.language);
        list.push(entry);
        try { localStorage.setItem(this._historyKey, JSON.stringify(list.slice(-50))); } catch { }
        this._pos = null;
        this._showAt();
    }
    _step(dir) {
        const list = this._history();
        if (!list.length) return;
        // from what is in the box (not run yet): the newest is one back
        const at = this._pos ?? list.length;
        const to = Math.min(list.length - 1, Math.max(0, at + dir));
        if (to === at && this._pos != null) return;
        this._pos = to;
        this.$expression.value = list[to].expression; this._setLanguage(list[to].language);
        this._showAt();
    }
    _showAt() {
        const n = this._history().length;
        this.$at.textContent = n ? (this._pos != null ? `${this._pos + 1} of ${n}` : `${n} before`) : '';
        this.$older.disabled = !n || this._pos === 0;
        this.$newer.disabled = this._pos == null || this._pos >= n - 1;
    }

    _setLanguage(language) {
        this.$language.value = language;
        this.$expression.setLanguage(language === 'feel');
    }
    /** What completion knows now: the working copy (as typed), the model's names, the services. */
    _completionSource() {
        let data = {};
        try { data = JSON.parse(this.$data.value || '{}') ?? {}; } catch { /* being typed: its names when it reads again */ }
        const modelFields = [...new Set([...(this._scriptContext?.dataFields?.() ?? []), ...(this._names ?? [])])];
        return { data, modelFields, services: this._scriptContext?.services ?? [], feel: this.$language.value === 'feel' };
    }
    /** Puts text in the box where the cursor is. */
    _insertText(text) { this.$expression.insert(text); }
    _insert(name) { this.$expression.insert(this.$language.value === 'feel' ? name : 'data.' + name); }
}
PlaygroundPanel.$inject = ['config.playground', 'eventBus', 'injector'];
