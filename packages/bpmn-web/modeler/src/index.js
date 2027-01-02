// The bpmn-web model editor: bpmn-js with the properties panel shaped for bpmn-server.
// The page (src/views/modeler.pug) provides #js-canvas, #js-properties-panel, #js-panel-resizer, the save
// buttons, the dock under the canvas (#js-dock: the Problems, Report, Test and History tabs) and the model as JSON in #model-source. window.saveDiagramFunct(option) saves, as it did in the
// classic modeler (hosts and tests call it).
import 'bpmn-js/dist/assets/diagram-js.css';
import { withoutRunMarks } from './simulation/simulation.js';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import 'bpmn-js-element-templates/dist/assets/element-templates.css';
import '@bpmn-io/element-template-chooser/dist/element-template-chooser.css';
import './modeler.css';
import './report/report.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, CamundaPlatformPropertiesProviderModule } from 'bpmn-js-properties-panel';
import CamundaBehaviorsModule from 'camunda-bpmn-js-behaviors/lib/camunda-platform';
import { ElementTemplatesPropertiesProviderModule } from 'bpmn-js-element-templates';
import ElementTemplateChooserModule from '@bpmn-io/element-template-chooser';
import { moddleExtensions, upgradeToOwf } from './moddle.js';
import BpmnServerPropertiesModule from './properties/index.js';
import PoliciesModule from './addons/policies/index.js';
import LabelsModule from './addons/labels/index.js';
import FormsModule from './addons/forms/index.js';
import ProblemsModule from './problems/index.js';
import ReportModule from './report/index.js';
import TestModule from './testing/index.js';
import { setupNavigation } from './navigation.js';
import ElementBehaviour from './properties/ElementBehaviour.js';
import DecisionsModule from './decisions/index.js';
import ConnectorsModule from './connectors/index.js';
import LintRulesModule from './lint/index.js';
import HistoryModule from './history/index.js';
import PlaygroundModule from './playground/index.js';

const page = document.getElementById('modeler-page');
const { processName, userName } = page.dataset;
const canvasElement = document.getElementById('js-canvas');
const status = document.getElementById('js-save-status');

/** What the page says the editor offers (views/modeler.pug): element templates only with ELEMENT_TEMPLATES=on. */
const options = (() => { try { return JSON.parse(document.getElementById('modeler-options')?.textContent || '{}'); } catch { return {}; } })();
const templateModules = options.elementTemplates ? [ElementTemplatesPropertiesProviderModule, ElementTemplateChooserModule] : [];
// the add-ons that are on bring their parts of the editor (docs/design/add-ons.md); one that is off brings none
const addOnsOn = options.addOns ?? ['assignment', 'notification', 'security', 'labels', 'forms', 'modeling', 'ai'];
const addOnOn = name => addOnsOn.includes(name);
// the policies' panel groups (User assignment, Who can start, Policies): with any of the three policies' add-ons
const addOnModules = [...(['assignment', 'notification', 'security', 'policies'].some(addOnOn) ? [PoliciesModule] : []), ...(addOnOn('labels') ? [LabelsModule] : []), ...(addOnOn('forms') ? [FormsModule] : [])];

const modeler = new BpmnModeler({
    container: canvasElement,
    propertiesPanel: { parent: '#js-properties-panel' },
    additionalModules: [
        BpmnPropertiesPanelModule,
        BpmnPropertiesProviderModule,
        CamundaPlatformPropertiesProviderModule,
        CamundaBehaviorsModule,
        ...templateModules,
        BpmnServerPropertiesModule,
        ...addOnModules,
        ProblemsModule,
        ReportModule,
        ...(addOnOn('modeling') ? [TestModule] : []),
        DecisionsModule,
        ConnectorsModule,
        LintRulesModule,
        HistoryModule,
        PlaygroundModule,
        { __init__: ['elementBehaviour'], elementBehaviour: ['type', ElementBehaviour] }
    ],
    report: { container: '#js-report', processName, addOnsOff: options.addOns ? (options.manifests ?? []).filter(m => !options.addOns.includes(m.name)) : [] },
    history: { container: '#js-history', processName },
    // the Playground tab: an expression of this model tried on data or one of its cases, nothing changed (3.9)
    playground: { container: '#js-playground', processName },
    // what the selected element does, above the properties panel
    elementBehaviour: { parent: '#js-properties-panel' },
    scriptContext: { servicesUrl: '/model/services' },
    decisions: { url: '/model/decisions' },
    connectors: { url: '/model/connectors' },
    lint: { url: '/model/lint-rules', button: '#js-lint-rules-open' },
    // tests run the saved model: save the editor's changes first
    test: { container: '#js-test', processName, userName, save: () => saveIfChanged(), showDiagram: () => setDockFull(false) },
    problems: { list: '#js-problems', counts: '#js-problems-counts', status: '#js-problems-status', url: '/model/verify', processName },
    moddleExtensions
});
window.bpmnModeler = modeler;
window.BPMNModeler = modeler;     // the classic modeler's name for it, used by hosts

// the model and element drop-downs; the properties panel opens what is set
setupNavigation(modeler, { processName, header: document.querySelector('.modeler-header'), panel: '#js-properties-panel' });


let changed = false;
modeler.on('commandStack.changed', () => {
    changed = true;
    if (status.textContent === 'Saved')
        showStatus('Unsaved changes');
});
// the History tab loaded a saved version into the editor: it is a change, until saved
modeler.on('model.restored', ({ version }) => {
    changed = true;
    showStatus(`Version ${version} restored: unsaved`);
});
window.addEventListener('beforeunload', event => {
    if (changed) {
        event.preventDefault();
        event.returnValue = '';
    }
});

function showStatus(text, isError = false) {
    status.textContent = text;
    status.classList.toggle('error', isError);
}

// ---- layout: the panel beside the canvas, resizable and collapsible, remembered per browser

const STORAGE_KEY = 'bpmn-web.modeler.panel';
const MIN_WIDTH = 260;

function loadPanelState() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}
function savePanelState(state) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // no storage (private window): the layout just isn't remembered
    }
}

const panelState = { width: 360, collapsed: false, dockHeight: 220, dockCollapsed: false, dockTab: 'problems', ...loadPanelState() };
const maxWidth = () => Math.max(MIN_WIDTH, Math.floor(page.clientWidth * 0.6));

function applyPanelState() {
    const width = Math.min(Math.max(panelState.width, MIN_WIDTH), maxWidth());
    page.style.setProperty('--panel-width', width + 'px');
    page.classList.toggle('panel-collapsed', panelState.collapsed);
    modeler.get('canvas').resized();
}

const resizer = document.getElementById('js-panel-resizer');
resizer.addEventListener('pointerdown', down => {
    if (down.target.closest('button') || panelState.collapsed)
        return;
    resizer.setPointerCapture(down.pointerId);
    const startX = down.clientX, startWidth = panelState.width;
    page.classList.add('resizing');
    const move = event => {
        panelState.width = Math.min(Math.max(startWidth + startX - event.clientX, MIN_WIDTH), maxWidth());
        applyPanelState();
    };
    const up = () => {
        resizer.removeEventListener('pointermove', move);
        page.classList.remove('resizing');
        savePanelState(panelState);
    };
    resizer.addEventListener('pointermove', move);
    resizer.addEventListener('pointerup', up, { once: true });
});
document.getElementById('js-panel-toggle').addEventListener('click', () => {
    panelState.collapsed = !panelState.collapsed;
    applyPanelState();
    savePanelState(panelState);
});
window.addEventListener('resize', applyPanelState);
// an issue opens its field: show the panel if it is hidden
modeler.on('problems.reveal', () => {
    if (panelState.collapsed) {
        panelState.collapsed = false;
        applyPanelState();
        savePanelState(panelState);
    }
});

// The diagram stays fitted while the canvas changes size (the window, the panel, the Problems list),
// until the user pans or zooms.
let fitted = false, fitting = false;
modeler.on('canvas.viewbox.changing', () => {
    if (!fitting)
        fitted = false;
});
new ResizeObserver(() => {
    modeler.get('canvas').resized();
    if (fitted)
        fitDiagram();
}).observe(canvasElement);

// ---- the dock under the canvas: Problems and Report tabs, resizable and collapsible, remembered per browser

const dock = document.getElementById('js-dock');
const MIN_DOCK = 80;
const maxDock = () => Math.max(MIN_DOCK, Math.floor(page.clientHeight * 0.7));

// History only when the server keeps it (MODEL_HISTORY)
const DOCK_TABS = ['problems', 'report', 'test', 'history', 'playground'].filter(name => document.getElementById(`js-tab-${name}`));

// Full window: the dock over the whole page, until asked back (Esc); not remembered, the editor opens on its diagram
let dockFull = false;
function setDockFull(full) {
    if (full === dockFull) return;
    dockFull = full;
    if (full) panelState.dockCollapsed = false;
    applyDockState();
}

function applyDockState() {
    const tab = DOCK_TABS.includes(panelState.dockTab) ? panelState.dockTab : 'problems';
    dock.classList.toggle('full', dockFull);
    const fullButton = document.getElementById('js-dock-full');
    fullButton.textContent = dockFull ? '⤡ Back to the editor' : '⤢ Full window';
    fullButton.setAttribute('aria-pressed', String(dockFull));
    dock.style.setProperty('--dock-height', Math.min(Math.max(panelState.dockHeight, MIN_DOCK), maxDock()) + 'px');
    dock.classList.toggle('collapsed', panelState.dockCollapsed);
    dock.dataset.tab = tab;
    for (const name of DOCK_TABS)
        document.getElementById(`js-tab-${name}`).setAttribute('aria-selected', String(name === tab));
    document.getElementById('js-dock-toggle').setAttribute('aria-expanded', String(!panelState.dockCollapsed));
    for (const [name, view] of [['report', modeler.get('report')], ['test', modeler.get('testPanel', false)], ['history', modeler.get('historyPanel', false)], ['playground', modeler.get('playgroundPanel', false)]]) {
        if (!view) continue;
        if (tab === name && !panelState.dockCollapsed)
            view.show();
        else
            view.hide();
    }
}

function showTab(tab) {
    panelState.dockTab = tab;
    panelState.dockCollapsed = false;      // choosing a tab opens the dock
    applyDockState();
    savePanelState(panelState);
}
document.getElementById('js-tab-problems').addEventListener('click', () => showTab('problems'));
document.getElementById('js-tab-report').addEventListener('click', () => showTab('report'));
document.getElementById('js-tab-test')?.addEventListener('click', () => showTab('test'));
document.getElementById('js-tab-history')?.addEventListener('click', () => showTab('history'));
document.getElementById('js-tab-playground')?.addEventListener('click', () => showTab('playground'));
document.getElementById('js-dock-full').addEventListener('click', () => setDockFull(!dockFull));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && dockFull) setDockFull(false); });
document.getElementById('js-dock-toggle').addEventListener('click', () => {
    dockFull = false;
    panelState.dockCollapsed = !panelState.dockCollapsed;
    applyDockState();
    savePanelState(panelState);
});
document.getElementById('js-print').addEventListener('click', () => window.print());

const dockResizer = document.getElementById('js-dock-resizer');
dockResizer.addEventListener('pointerdown', down => {
    if (panelState.dockCollapsed)
        return;
    dockResizer.setPointerCapture(down.pointerId);
    const startY = down.clientY, startHeight = dock.querySelector('.dock-body').getBoundingClientRect().height;
    page.classList.add('resizing-dock');
    const move = event => {
        panelState.dockHeight = Math.min(Math.max(startHeight + startY - event.clientY, MIN_DOCK), maxDock());
        applyDockState();
    };
    const up = () => {
        dockResizer.removeEventListener('pointermove', move);
        page.classList.remove('resizing-dock');
        savePanelState(panelState);
    };
    dockResizer.addEventListener('pointermove', move);
    dockResizer.addEventListener('pointerup', up, { once: true });
});
window.addEventListener('resize', applyDockState);

/** Fit the whole diagram in view, to the right of the palette rather than under it. */
function fitDiagram() {
    const canvas = modeler.get('canvas');
    const inner = canvas.viewbox().inner;
    if (!inner.width || !inner.height)
        return;
    const palette = canvasElement.querySelector('.djs-palette');
    const box = canvasElement.getBoundingClientRect();
    const margin = 24;
    const left = (palette ? palette.getBoundingClientRect().right - box.left : 0) + margin;
    const scale = Math.min(1, (box.width - left - margin) / inner.width, (box.height - 2 * margin) / inner.height);
    fitting = true;
    try {
        canvas.viewbox({
            x: inner.x - left / scale,
            y: inner.y - margin / scale,
            width: box.width / scale,
            height: box.height / scale
        });
    } finally {
        fitting = false;
    }
    fitted = true;
}

// ---- open and save

/** The configured tasks of the application (GET /model/templates), offered under Template in the panel. */
async function loadTemplates() {
    if (!options.elementTemplates) return;     // off: ELEMENT_TEMPLATES
    try {
        const response = await fetch('/model/templates');
        if (!response.ok)
            throw new Error(`${response.status} ${response.statusText}`);
        const { templates, rejected } = await response.json();
        for (const template of rejected)
            console.warn(`element template ${template.file} left out: ${template.problems.join('; ')}`);
        modeler.get('elementTemplates').set(templates);
    } catch (err) {
        console.error('Could not load the element templates', err);
    }
}

// ---- a model not saved because the visitor must sign in first (a try site): kept in this browser, offered back here
const UNSAVED_KEY = `owf.unsaved:${window.location.pathname}`;
const unsaved = {
    get() { try { return localStorage.getItem(UNSAVED_KEY); } catch { return null; } },
    keep(xml) { try { localStorage.setItem(UNSAVED_KEY, xml); return true; } catch { return false; } },
    drop() { try { localStorage.removeItem(UNSAVED_KEY); } catch { /* none */ } },
};
/** Saving was refused: not signed in (401), or signed in without the right to (403: an address not yet verified). */
function askToSignIn(status, xml) {
    const kept = unsaved.keep(xml);
    const next = encodeURIComponent(window.location.pathname);
    document.getElementById('owf-sign-in')?.remove();
    const box = document.createElement('div');
    box.id = 'owf-sign-in';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Sign in to save');
    box.style.cssText = 'position:fixed;inset:0;background:var(--ui-color-overlay);display:flex;align-items:center;justify-content:center;z-index:1000';
    const links = status === 401
        ? `<a class="btn btn-primary" href="/signup?next=${next}">Create an account</a> <a class="btn btn-outline-secondary" href="/login?next=${next}">Sign in</a>`
        : `<a class="btn btn-primary" href="/account/verify-code?next=${next}">Verify your email address</a>`;
    box.innerHTML = `<div style="background:var(--ui-color-surface-raised);color:var(--ui-color-text);border-radius:8px;padding:22px 24px;max-width:460px;box-shadow:var(--ui-shadow-lg);font-size:15px;line-height:1.5">
        <h4 style="margin:0 0 8px">${status === 401 ? 'Sign in to save your model' : 'Verify your email address to save'}</h4>
        <p style="margin:0 0 14px">${status === 401
            ? 'Models here are saved with your email address. Create an account (we send a code to your email to verify it) or sign in.'
            : 'We sent a code to your email address when you signed up: type it in to start saving.'}
        ${kept ? 'Your changes are kept in this browser: they come back when you return to this page.' : 'This browser can not keep your changes: download the model first.'}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${links} <button class="btn btn-link" type="button" data-close>Not now</button></div></div>`;
    box.querySelector('[data-close]').addEventListener('click', () => box.remove());
    document.body.append(box);
}

async function open() {
    // the visitor's own changes, kept when saving asked them to sign in first: back in the editor, unsaved
    const kept = unsaved.get();
    const xml = kept ?? JSON.parse(document.getElementById('model-source').textContent);
    await loadTemplates();    // before the model: tasks made from a template show it
    applyPanelState();
    applyDockState();
    try {
        const { warnings } = await modeler.importXML(xml);
        if (warnings.length)
            console.warn('import warnings', warnings);
        // OWF's attributes once written as camunda: are owf: now; saved so when the model is next saved
        if (upgradeToOwf(modeler.getDefinitions())) {
            changed = true;
            showStatus('Its OmniWorkflow attributes are now owf: (they were camunda:); saved with the model.');
        }
        if (kept) {
            changed = true;
            showStatus('Your unsaved changes are back: save to keep them.');
        }
        // the catalog's model, opened here unsaved (from-catalog, for a visitor): theirs once they save it
        else if (new URLSearchParams(window.location.search).get('from') === 'catalog') {
            changed = true;
            showStatus('From the catalog, not saved here yet: change it, then save to keep it (saving asks you to sign in).');
        }
        fitDiagram();
        showElementOfAddress();
    } catch (err) {
        if (kept) unsaved.drop();
        showStatus('Could not open the model: ' + err.message, true);
        console.error(err);
    }
}

/**
 * The address's `#element=<id>` (the Design dashboard's links to where a model uses a feature): that element selected
 * and shown, in the sub-process it is drawn in.
 */
function showElementOfAddress() {
    const id = /^#element=(.+)$/.exec(window.location.hash)?.[1];
    if (!id) return;
    const elementId = decodeURIComponent(id);
    const element = modeler.get('elementRegistry').get(elementId);
    if (!element) return showStatus(`No element '${elementId}' in this model`, true);
    const canvas = modeler.get('canvas');
    try {
        const root = canvas.findRoot?.(element);
        if (root && root !== canvas.getRootElement()) canvas.setRootElement(root);
        if (element !== canvas.getRootElement()) canvas.scrollToElement(element);
    } catch { /* shown where it is drawn; the selection says which it is */ }
    modeler.get('selection').select(element);
}

async function saveDiagram(option) {
    try {
        showStatus('Saving…');
        const { xml } = await modeler.saveXML({ format: true });
        // the picture of the model, not of the run the Test tab shows on it
        const svg = withoutRunMarks((await modeler.saveSVG()).svg);
        const response = await fetch(window.location.pathname, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ processId: processName, bpmn: xml, svg })
        });
        if (response.status === 401 || response.status === 403) {
            showStatus('Not saved: sign in to save', true);
            return askToSignIn(response.status, xml);
        }
        if (!response.ok)
            throw new Error(`${response.status} ${response.statusText}`);
        changed = false;
        unsaved.drop();
        showStatus('Saved');
        modeler.get('eventBus').fire('model.saved', { processName });
        if (option === 'run')
            window.open('/execute/' + encodeURIComponent(processName), 'execute')?.focus();
    } catch (err) {
        showStatus('Save failed: ' + err.message, true);
        console.error(err);
    }
}
window.saveDiagramFunct = saveDiagram;

/** Save when the editor has changes; fails when saving does. */
async function saveIfChanged() {
    if (!changed)
        return;
    await saveDiagram();
    if (changed)
        throw new Error('Save the model first: saving failed');
}
document.getElementById('js-save')?.addEventListener('click', () => saveDiagram());
document.getElementById('js-save-run')?.addEventListener('click', () => saveDiagram('run'));
document.getElementById('js-download').addEventListener('click', async () => {
    const { xml } = await modeler.saveXML({ format: true });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    link.download = `${processName}.bpmn`;
    link.click();
    URL.revokeObjectURL(link.href);
});

document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        saveDiagram();
    }
});

open();
