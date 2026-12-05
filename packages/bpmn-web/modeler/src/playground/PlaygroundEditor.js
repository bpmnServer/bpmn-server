// The Playground's box (3.9): CodeMirror, as the properties panel's code fields, completing what a model's script has
// there (playgroundNames): `this` (the step), data, instance, input, output, log(), the services; and, after `data.`,
// `this.data.` or `instance.data.`, the names the working copy has now, at any depth, with their values, and those the
// model names (form fields, outputs). FEEL: the data's names bare. Ctrl+Space asks for them; Tab or Enter picks one.
import { EditorState, Compartment, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderText } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from '@codemirror/language';
import { autocompletion, closeBrackets, completionKeymap, acceptCompletion, completionStatus } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';

/** The step's fields, as the engine's item has them (this.x). */
export const STEP_FIELDS = [
    ['data', "its data: the working copy, as the step reads it"], ['input', 'its input'], ['output', 'its output'],
    ['id', 'its id'], ['itemKey', 'its key'], ['elementId', 'the element it runs'], ['name', 'its name'], ['type', 'its element type'],
    ['status', 'wait, end, cancelled…'], ['assignee', 'who has it'], ['candidateGroups', 'the groups offered it'],
    ['candidateUsers', 'the users offered it'], ['dueDate', 'when due'], ['followUpDate', 'when to follow up'], ['priority', 'its priority'],
    ['startedAt', 'when it started'], ['endedAt', 'when it ended'], ['userName', 'who completed it'], ['vars', 'its variables']
];
const CASE_FIELDS = [['id', "the case's id"], ['name', 'the process'], ['status', 'running, end…'], ['data', 'its data: the working copy']];

/** What can be named at the top, in JavaScript. */
export const GLOBALS = [
    ['this', 'the step chosen (with no step, the case)', 'keyword'], ['data', 'the data: the working copy', 'variable'],
    ['instance', 'the case', 'variable'], ['input', "the step's input", 'variable'], ['output', "the step's output", 'variable'],
    ['log', 'log(...): a line under Output', 'function'], ['alert', 'the same as log()', 'function'], ['debug', 'the same as log()', 'function'],
    ['console', 'console.log(...): the same as log()', 'variable'], ['appServices', 'the services: not called here', 'variable']
];

const typeOf = v => v === null ? 'null' : Array.isArray(v) ? `list of ${v.length}` : typeof v;
const preview = v => { const s = JSON.stringify(v); return s === undefined ? '' : s.length > 40 ? s.slice(0, 39) + '…' : s; };

/** The value at a dotted path of an object ('' is the object), or undefined. */
function at(object, path) {
    let value = object;
    for (const part of path ? path.split('.') : []) {
        if (value === null || typeof value !== 'object') return undefined;
        value = value[part];
    }
    return value;
}

/** The members of a value: its keys, with their type and a preview. */
function membersOf(value, extra = []) {
    const options = [];
    const seen = new Set();
    if (value && typeof value === 'object' && !Array.isArray(value))
        for (const [name, v] of Object.entries(value)) {
            seen.add(name);
            options.push({ label: name, type: typeof v === 'function' ? 'function' : 'property', detail: typeOf(v), info: preview(v) });
        }
    for (const name of extra) if (!seen.has(name)) options.push({ label: name, type: 'property', detail: 'the model names it', boost: -1 });
    return options;
}

/**
 * The completion source. `source()` gives what is known now: { data (the working copy, parsed), modelFields (names),
 * services ([{ name, kind, description }]), feel (boolean) }.
 */
export function playgroundCompletions(source) {
    return context => {
        const word = context.matchBefore(/[\w$]+(?:\.[\w$]*)*$/) || context.matchBefore(/[\w$]*$/);
        if (!word || (word.from === word.to && !context.explicit)) return null;
        const { data = {}, modelFields = [], services = [], feel = false } = source();
        const text = word.text, dot = text.lastIndexOf('.');
        if (dot < 0) {
            // FEEL reads the data's names bare; JavaScript through data (and this, instance…)
            const options = feel ? membersOf(data, modelFields)
                : GLOBALS.map(([label, detail, type]) => ({ label, detail, type, ...(type === 'function' ? { apply: label + '(' } : {}) }));
            return { from: word.from, options, validFor: /^[\w$]*$/ };
        }
        const base = text.slice(0, dot), from = word.from + dot + 1;
        const one = (options) => options.length ? { from, options, validFor: /^[\w$]*$/ } : null;
        if (feel) return one(membersOf(at(data, base)));
        // data.a.b, this.data.a.b, instance.data.a.b: the working copy at that path
        const inData = base.match(/^(?:this\.data|item\.data|instance\.data|data)(?:\.(.+))?$/);
        if (inData) return one(membersOf(at(data, inData[1] ?? ''), inData[1] ? [] : modelFields));
        if (base === 'this' || base === 'item') return one(STEP_FIELDS.map(([label, detail]) => ({ label, detail, type: 'property' })));
        if (base === 'instance') return one(CASE_FIELDS.map(([label, detail]) => ({ label, detail, type: 'property' })));
        if (base === 'console') return one([{ label: 'log', detail: 'a line under Output', type: 'function', apply: 'log(' }]);
        if (base === 'appServices' || base.startsWith('appServices.')) {
            const prefix = base === 'appServices' ? '' : base.slice('appServices.'.length) + '.';
            return one(services.filter(s => s.name.startsWith(prefix) && !s.name.slice(prefix.length).includes('.'))
                .map(s => ({ label: s.name.slice(prefix.length), detail: s.kind || '', info: s.description, type: 'function' })));
        }
        return null;
    };
}

/**
 * A box with a `value`, `focus()`, `insert(text)` and `setLanguage(feel)`, as the Playground uses its textarea.
 * `keys`: { run(), older(), newer() }.
 */
export function createPlaygroundEditor({ parent, placeholder, label, source, keys }) {
    const language = new Compartment();
    const view = new EditorView({
        parent,
        state: EditorState.create({
            doc: '',
            extensions: [
                Prec.highest(keymap.of([
                    { key: 'Mod-Enter', run: () => { keys.run(); return true; } },
                    { key: 'Alt-ArrowUp', run: () => { keys.older(); return true; } },
                    { key: 'Alt-ArrowDown', run: () => { keys.newer(); return true; } },
                    // Tab picks the completion shown (as Enter does); with none shown, Tab indents
                    { key: 'Tab', run: view => completionStatus(view.state) === 'active' ? acceptCompletion(view) : false }
                ])),
                history(),
                keymap.of([indentWithTab, ...completionKeymap, ...defaultKeymap, ...historyKeymap]),
                language.of(javascript()),
                syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
                bracketMatching(),
                closeBrackets(),
                autocompletion({ override: [playgroundCompletions(source)], activateOnTyping: true }),
                EditorView.lineWrapping,
                placeholder ? placeholderText(placeholder) : [],
                EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' })
            ]
        })
    });
    return {
        view,
        get value() { return view.state.doc.toString(); },
        set value(text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: String(text ?? '') } }); },
        focus() { view.focus(); },
        insert(text) {
            const { from, to } = view.state.selection.main;
            view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
            view.focus();
        },
        setLanguage(feel) { view.dispatch({ effects: language.reconfigure(feel ? [] : javascript()) }); }
    };
}
