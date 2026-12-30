// The policy editor (docs/design/policy-language.md §9): one view, the reader's. The policy is stored marked (<construct>,
// ${variable}, @term, 'concept', "value"); here each element shows without its marks, styled by category, and is one atomic
// piece the cursor steps over. Source shows the marks. Problems come from the server's check (POST …/check), on their line;
// what may come next from its grammar (POST …/complete): as you type, with Ctrl+Space, the + at the cursor and the + of a line.
import { EditorState, Compartment, StateEffect, RangeSetBuilder } from '@codemirror/state';
import { EditorView, Decoration, ViewPlugin, WidgetType, keymap, lineNumbers, gutter, GutterMarker, highlightActiveLine, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { autocompletion, startCompletion, completionKeymap, closeCompletion } from '@codemirror/autocomplete';
import { linter, lintGutter, forceLinting } from '@codemirror/lint';
import { tokenize, KEYWORD, termName, isLookup } from '../../../src/addons/policies/rules/tokens.ts';

const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content;
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(csrf() ? { 'CSRF-Token': csrf() } : {}) }, body: JSON.stringify(body) }).then(r => r.json());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** What a reader sees of a token, its style and its explanation (as routes/policyView.ts notationLines). */
function pieceOf(t, vocabulary) {
    switch (t.t) {
        case 'construct': {
            const c = vocabulary?.constructs.get(t.v.slice(1, -1));
            return c || !vocabulary ? { cls: 'construct', text: t.v.slice(1, -1), title: c ? `${t.v}: ${c.kind}, ${c.owner}. ${c.help}` : t.v } : { cls: 'error', text: t.v, title: `${t.v} is not in the vocabulary` };
        }
        case 'var': return { cls: 'var', text: t.v.slice(2, -1), title: `${t.v}: a context variable` };
        case 'expr': return { cls: 'var', text: t.v.slice(2, -1), title: `${t.v}: an expression, run in the sandbox` };
        case 'prop': {
            // a lookup, @manager-of: one piece, "manager of"
            const name = termName(t);
            const p = vocabulary?.properties.get(name);
            return p || !vocabulary ? { cls: 'prop', text: isLookup(t) ? `${name} of` : name, title: p ? `${t.v}: ${p.help} (${p.owner})` : t.v } : { cls: 'error', text: t.v, title: `${t.v} is not a resource term of the vocabulary` };
        }
        case 'concept': return { cls: 'concept', text: t.v.slice(1, -1), title: `${t.v}: a concept the policy defines` };
        case 'lit': return { cls: 'value', text: t.v.slice(1, -1), title: `${t.v}: a value` };
        default: return null;
    }
}

class PieceWidget extends WidgetType {
    constructor(piece, source) { super(); this.piece = piece; this.source = source; }
    eq(other) { return other.source === this.source && other.piece.cls === this.piece.cls && other.piece.title === this.piece.title; }
    toDOM() {
        const span = document.createElement('span');
        span.className = 'pv-' + this.piece.cls;
        span.textContent = this.piece.text;
        span.title = this.piece.title;
        return span;
    }
    ignoreEvent() { return false; }
}

const vocabularyChanged = StateEffect.define();

/** The reader's view: each marked element a widget (marks hidden), keywords and comments styled. */
function readerView(getVocabulary) {
    const build = view => {
        const b = new RangeSetBuilder();
        const vocabulary = getVocabulary();
        for (const { from, to } of view.visibleRanges) {
            for (let pos = from; pos <= to;) {
                const line = view.state.doc.lineAt(pos);
                const indent = /^\s*/.exec(line.text)[0].length;
                const body = line.text.slice(indent);
                if (body.startsWith('#')) b.add(line.from + indent, line.to, Decoration.mark({ class: 'pv-comment' }));
                else if (body) {
                    const k = KEYWORD.exec(body);
                    let start = 0;
                    if (k) {
                        b.add(line.from + indent, line.from + indent + k[1].length, Decoration.mark({ class: 'pv-kw' }));
                        start = k[1].length;
                        if (/^(Policy:|Rule:|Scope:)$/.test(k[1])) { if (body.length > start) b.add(line.from + indent + start, line.to, Decoration.mark({ class: 'pv-name' })); pos = line.to + 1; continue; }
                    }
                    for (const t of tokenize(body.slice(start))) {
                        const at = line.from + indent + start + t.col;
                        const piece = pieceOf(t, vocabulary);
                        if (piece) b.add(at, at + t.v.length, Decoration.replace({ widget: new PieceWidget(piece, t.v) }));
                        else if (['num', 'dur', 'time'].includes(t.t)) b.add(at, at + t.v.length, Decoration.mark({ class: 'pv-value' }));
                        else if (t.t === 'bad') b.add(at, at + t.v.length, Decoration.mark({ class: 'pv-error', attributes: { title: `"${t.v}" is not understood` } }));
                    }
                }
                pos = line.to + 1;
            }
        }
        return b.finish();
    };
    const plugin = ViewPlugin.fromClass(class {
        constructor(view) { this.decorations = build(view); }
        update(u) { if (u.docChanged || u.viewportChanged || u.transactions.some(t => t.effects.some(e => e.is(vocabularyChanged)))) this.decorations = build(u.view); }
    }, {
        decorations: v => v.decorations,
        provide: p => EditorView.atomicRanges.of(view => view.plugin(p)?.decorations.update({ filter: (f, t, d) => !!d.spec.widget }) ?? Decoration.none),
    });
    return plugin;
}

class PlusMarker extends GutterMarker {
    toDOM() { const s = document.createElement('span'); s.textContent = '+'; s.title = 'What may come next on this line, or after it'; return s; }
}
const plusMarker = new PlusMarker();

/** Mounts the editor: { name, text, onChange, onChecked(answer), onNewTerm(done) }; answers { view, text(), setSource(on), insert(text), refreshVocabulary() }. */
export function mountPolicyEditor(parent, options) {
    const base = '/model/rules-policy/' + encodeURIComponent(options.name);
    let vocabulary = null;
    let newTerm = null;
    const reader = new Compartment();
    let source = false;

    // ---- completion: what the grammar allows here (complete.ts); a choice that leaves more to say asks again
    const strip = s => s.replace(/^[<@'"]|^\$\{/, '').toLowerCase();
    const reopen = view => setTimeout(() => startCompletion(view), 0);
    async function complete(context) {
        const lineText = context.state.doc.lineAt(context.pos);
        const before = lineText.text.slice(0, context.pos - lineText.from);
        if (!context.explicit && !/(?:[<@'"]|\$\{|\w{2})[^\s]*$/.test(before)) return null;
        const answer = await post(base + '/complete', { text: context.state.doc.toString(), offset: context.pos });
        if (context.aborted || !answer || !answer.options) return null;
        const partial = answer.partial || '';
        const typed = strip(partial);
        // the sections in the order the grammar gives them; New last
        const ranks = new Map();
        for (const o of answer.options) if (o.group && !ranks.has(o.group)) ranks.set(o.group, ranks.size);
        const section = name => name ? { name, rank: ranks.get(name) ?? 0 } : undefined;
        const list = answer.options.filter(o => !typed || strip(o.label).includes(typed) || strip(o.insert).includes(typed)).map(o => ({
            label: o.label, detail: o.kind, info: o.help || undefined, section: section(o.group), type: o.kind,
            apply(view, completion, from, to) {
                // an opened ${, ' or " is closed, the cursor left inside; a choice that leaves more to say asks again
                let insert = o.insert;
                const cursor = insert.length;
                if (/\$\{$/.test(insert)) insert += '}';
                else if (/["']$/.test(insert) && (insert.split(insert.slice(-1)).length - 1) % 2 === 1) insert += insert.slice(-1);
                view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + cursor }, userEvent: 'input.complete' });
                if (insert.length === cursor && /[ :]$/.test(insert)) reopen(view);
            },
        }));
        if (context.explicit && (!typed || !list.length)) list.push({ label: 'New term…', detail: 'yours', section: { name: 'New', rank: 1000 }, info: 'a resource term for the application to implement, or a case field', apply: () => newTerm?.() });
        return { from: context.pos - partial.length, options: list, filter: false };
    }

    // ---- the server's check: problems on their line
    const check = linter(async view => {
        const text = view.state.doc.toString();
        const answer = await post(base + '/check', { text });
        options.onChecked?.(answer);
        if (!answer || !answer.problems) return [];
        return answer.problems.map(p => {
            const n = Math.min(Math.max(1, p.line || 1), view.state.doc.lines);
            const line = view.state.doc.line(n);
            return { from: line.from, to: line.to, severity: p.severity === 'error' ? 'error' : 'warning', message: p.message };
        });
    }, { delay: 400 });

    // ---- the + of a line: the next step after it (a new line, its indent), or on an empty line, what goes there
    const linePlus = gutter({
        class: 'cm-policy-plus',
        lineMarker: () => plusMarker,
        domEventHandlers: {
            mousedown(view, block) {
                const line = view.state.doc.lineAt(block.from);
                if (!line.text.trim()) view.dispatch({ selection: { anchor: line.to } });
                else {
                    const indent = /^\s*/.exec(line.text)[0] || (/^(Rule:|Definitions:)/.test(line.text.trim()) ? '  ' : '');
                    view.dispatch({ changes: { from: line.to, insert: '\n' + indent }, selection: { anchor: line.to + 1 + indent.length } });
                }
                view.focus();
                reopen(view);
                return true;
            },
        },
    });

    const view = new EditorView({
        parent,
        state: EditorState.create({
            doc: options.text,
            extensions: [
                lineNumbers(), linePlus, lintGutter(), history(), drawSelection(), highlightActiveLine(),
                keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
                autocompletion({ override: [complete], icons: false, activateOnTypingDelay: 150 }),
                check,
                reader.of(readerView(() => vocabulary)),
                EditorView.lineWrapping,
                EditorView.updateListener.of(u => { if (u.docChanged) options.onChange?.(u.state.doc.toString()); }),
                EditorView.theme({
                    '&': { fontSize: '13px', border: '1px solid var(--ui-color-border)', height: '62vh', minHeight: '420px' },
                    '.cm-scroller': { overflow: 'auto' },
                    '.cm-content': { fontFamily: 'ui-monospace, Consolas, monospace', lineHeight: '1.6' },
                    '.cm-policy-plus .cm-gutterElement': { cursor: 'pointer', color: 'var(--ui-color-text-faint)', padding: '0 4px', fontWeight: '700' },
                    '.cm-policy-plus .cm-gutterElement:hover': { color: 'var(--owf-color-purple)' },
                    '.cm-tooltip-autocomplete ul li[aria-selected]': { background: 'var(--owf-color-purple)' },
                    '.cm-completionSection': { fontSize: '11px', textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ui-color-text-muted)' },
                }),
            ],
        }),
    });

    // ---- the vocabulary: the reader's titles, and a missing term shown as one
    async function refreshVocabulary() {
        const v = await fetch('/model/rules-policy-vocabulary?policy=' + encodeURIComponent(options.name)).then(r => r.json());
        vocabulary = { constructs: new Map(v.constructs.map(c => [c.name, c])), properties: new Map(v.properties.map(p => [p.name, p])), raw: v };
        view.dispatch({ effects: vocabularyChanged.of(null) });
        forceLinting(view);
        return v;
    }

    return {
        view,
        text: () => view.state.doc.toString(),
        /** Source: the marks shown and edited as text; off: the reader's view. */
        setSource(on) {
            source = !!on;
            view.dispatch({ effects: reader.reconfigure(source ? [] : readerView(() => vocabulary)) });
        },
        isSource: () => source,
        insert(text) {
            const { from, to } = view.state.selection.main;
            view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input' });
            view.focus();
            if (/[ :]$/.test(text)) reopen(view);
        },
        /** The + at the cursor. */
        plus() { view.focus(); closeCompletion(view); reopen(view); },
        goToLine(n) {
            const line = view.state.doc.line(Math.min(Math.max(1, n), view.state.doc.lines));
            view.dispatch({ selection: { anchor: line.from, head: line.to }, scrollIntoView: true });
            view.focus();
        },
        refreshVocabulary,
        onNewTerm(fn) { newTerm = fn; },
    };
}

/** The vocabulary as a tree (GET /model/rules-policy-vocabulary: tree), each leaf inserted at the cursor on a click. */
export function renderVocabularyTree(container, tree, onInsert) {
    const node = (n, depth) => n.children
        ? `<details${depth < 1 ? ' open' : ''}><summary>${esc(n.label)}</summary>${n.children.map(c => node(c, depth + 1)).join('')}</details>`
        : `<button type="button" data-insert="${esc(n.insert ?? n.label)}" title="${esc((n.help || '') + (n.owner ? ' (' + n.owner + ')' : ''))}">${esc(n.label)}${n.status === 'requested' ? ' <span class="badge text-bg-warning">requested</span>' : ''}</button>`;
    container.innerHTML = tree.map(n => node(n, 0)).join('');
    container.onclick = e => { const b = e.target.closest('button[data-insert]'); if (b) onInsert(b.dataset.insert); };
}

window.OWFPolicyEditor = { mountPolicyEditor, renderVocabularyTree };
