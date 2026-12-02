// The policies an element attaches (owf:policy="Approval, Field service"): one kind of policy since 3.8, for who does a
// task, by when, who is told, what happens when it is late, and who may see and do what (docs/design/work-rules-syntax.md).
// Each is policies/<Name>.rules in the models folder, opened (or made) on its own page with its tests. A pool's are its
// process's. The decision tables of before (owf:assignmentPolicy, owf:securityPolicy, owf:notificationPolicy) are shown
// only where a model still names them.
import { useService } from 'bpmn-js-properties-panel';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { getBusinessObject, is } from 'bpmn-js/lib/util/ModelUtil';
import { request } from '../../testing/common.js';

const ATTRIBUTE = 'owf:policy';

// ---- the policies of the models folder, read once a page and again when it gets the focus back
let names = null;
const listeners = new Set();
async function loadPolicies() {
    try {
        const { policies } = await request('GET', '/model/policies?kind=rules');
        names = (policies || []).map(p => p.name);
    }
    catch { names = []; }
    listeners.forEach(fn => fn());
}
if (typeof window !== 'undefined') window.addEventListener('focus', () => { if (names) loadPolicies(); });

function usePolicyNames() {
    const [, setVersion] = useState(0);
    useEffect(() => {
        const changed = () => setVersion(v => v + 1);
        listeners.add(changed);
        if (!names) loadPolicies();
        return () => listeners.delete(changed);
    }, []);
    return names;
}

export const openRulesPolicy = name => window.open(`/model/rules-policy/${encodeURIComponent(name)}`, `rules-policy-${name}`);

/** The attached names, as a list: `Approval, Field service`. */
export const attachedOf = value => String(value || '').split(',').map(v => v.trim()).filter(Boolean);

const ownerOf = bo => is(bo, 'bpmn:Participant') ? bo.get('processRef') : bo;

function PoliciesField({ element, id }) {
    const modeling = useService('modeling');
    const translate = useService('translate');
    const list = usePolicyNames();
    const bo = getBusinessObject(element);
    const owner = ownerOf(bo);
    const attached = attachedOf(owner?.get(ATTRIBUTE));
    const set = values => {
        const value = values.length ? values.join(', ') : undefined;
        if (is(bo, 'bpmn:Participant')) modeling.updateModdleProperties(element, owner, { [ATTRIBUTE]: value });
        else modeling.updateProperties(element, { [ATTRIBUTE]: value });
    };
    const add = event => {
        const name = event.target.value;
        event.target.value = '';
        if (name && !attached.includes(name)) set([...attached, name]);
    };
    const create = () => {
        const name = (window.prompt('Name of the new policy (policies/<name>.rules):', '') || '').trim();
        if (!name) return;
        if (!attached.includes(name)) set([...attached, name]);
        openRulesPolicy(name);
    };
    const move = (i, by) => {
        const next = [...attached];
        const [one] = next.splice(i, 1);
        next.splice(i + by, 0, one);
        set(next);
    };
    const available = (list ?? []).filter(n => !attached.includes(n));
    const isProcess = is(owner, 'bpmn:Process');
    return <div class="bio-properties-panel-entry bpmn-server-policies" data-entry-id={id}>
        <label class="bio-properties-panel-label">{translate('Policies')}</label>
        {/* data-value: the attribute as written, as the panel's read-only values are marked (the readable test reads them) */}
        <ul class="bpmn-server-policies-list" data-value={attached.join(', ')}>
            {attached.map((name, i) => <li key={name} data-policy={name}>
                <span class="bpmn-server-policy-name">{name}{list && !list.includes(name) ? ' (not found)' : ''}</span>
                <button type="button" class="bpmn-server-policy-open" onClick={() => openRulesPolicy(name)}>{list && !list.includes(name) ? 'Make' : 'Open'}</button>
                {i > 0 ? <button type="button" class="bpmn-server-policy-up" title="Listed first wins when two decide the same thing" onClick={() => move(i, -1)}>↑</button> : null}
                <button type="button" class="bpmn-server-policy-remove" title="Detach" onClick={() => set(attached.filter(n => n !== name))}>×</button>
            </li>)}
        </ul>
        <div class="bpmn-server-policy-actions">
            <select class="bpmn-server-policy-add" onChange={add} disabled={!available.length}>
                <option value="">{list ? (available.length ? translate('Attach a policy…') : translate('No other policy')) : translate('Reading…')}</option>
                {available.map(name => <option value={name}>{name}</option>)}
            </select>
            <button type="button" class="bpmn-server-policy-new" onClick={create}>New policy</button>
        </div>
        <div class="bio-properties-panel-description">{isProcess
            ? translate("For every task of the process, and its case's events (started, ended, cancelled, hung) and who may see its cases")
            : translate('Who does it, by when, who is told, what happens when it is late, who may complete it: policies/<Name>.rules; one listed first wins')}</div>
    </div>;
}

/** The Policies entry of a user task or a process (a pool's: its process's). */
export function policiesEntries(element) {
    return [{ id: is(element, 'bpmn:UserTask') ? 'task-policies' : 'process-policies', element, component: PoliciesField }];
}

/** Whether the element (or a pool's process) still names a decision table of before 3.8 (`owf:<kind>Policy`). */
export function namesOld(element, attribute) {
    const owner = ownerOf(getBusinessObject(element));
    return !!owner?.get?.(attribute);
}
