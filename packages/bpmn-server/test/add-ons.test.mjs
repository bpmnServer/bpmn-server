// @features: add-ons
// Add-ons (engine/AddOns.ts, docs/design/add-ons.md): what is built on the engine plugs into its hooks, and the engine
// knows nothing of it. The host (bpmn-web) houses them: Policies (assignment, notification, security and the rules, one
// add-on since 3.8), Labels, Forms, Modeling, AI, each apart from the others. A server has the add-ons its host gives;
// `addOns: () => []` is the engine alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyModel, Configuration } from '../dist/index.js';
import { policyAddOns, policyParts, enabledAddOns, addOnManifests, labelInstances, labelFields } from './with-addons.mjs';
import { makeServer, definitionsFolder } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'src');
/** The host's add-ons (bpmn-web): the engine has none (docs/design/add-ons.md, the decision of 2026-12-01). */
const ADDONS = path.join(HERE, '..', '..', 'bpmn-web', 'src', 'addons');

const sources = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? sources(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []);
const specifiersOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)].map(m => m[1]);
const importsOf = (file) => specifiersOf(file).filter(s => s.startsWith('.')).map(s => path.resolve(path.dirname(file), s));

test('the engine has no add-ons: no addons folder, nothing imports the host, and its default configuration gives none', () => {
    assert.equal(fs.existsSync(path.join(SRC, 'addons')), false, "no add-on in the engine's package");
    const offending = [];
    for (const file of sources(SRC))
        for (const spec of specifiersOf(file))
            if (/^bpmn-web\b|[\\/]bpmn-web[\\/]|addons[\\/]/.test(spec)) offending.push(`${path.relative(SRC, file)} imports ${spec}`);
    assert.deepEqual(offending, []);
    assert.deepEqual(new Configuration({}).addOns(), [], 'the engine alone unless the host gives its add-ons');
    assert.deepEqual(new Configuration({}).addOnManifests(), []);
});

test('an add-on reaches the engine only through its package, and imports no other add-on (Policies: its parts in its own folder)', () => {
    const offending = [];
    const folders = fs.readdirSync(ADDONS, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(ADDONS, e.name));
    const addOns = folders.filter(dir => fs.existsSync(path.join(dir, 'addon.json')));
    assert.deepEqual(addOns.map(dir => path.basename(dir)).sort(), ['ai', 'endpoints', 'forms', 'itemsync', 'labels', 'messaging', 'modeling', 'policies']);
    for (const part of ['assignment', 'notification', 'security', 'rules', 'basics'])
        assert.ok(fs.existsSync(path.join(ADDONS, 'policies', part)) && !fs.existsSync(path.join(ADDONS, 'policies', part, 'addon.json')), `${part}: a part of Policies, no add-on of its own`);
    for (const file of sources(ADDONS))
        for (const target of importsOf(file))
            if (!target.startsWith(ADDONS + path.sep)) offending.push(`${path.relative(ADDONS, file)} reaches out of the add-ons: ${path.relative(ADDONS, target)}`);
    for (const own of addOns)
        for (const file of sources(own))
            for (const target of importsOf(file)) {
                const other = addOns.find(dir => target.startsWith(dir + path.sep));
                if (other && other !== own) offending.push(`${path.relative(ADDONS, file)} imports ${path.relative(ADDONS, target)}`);
            }
    assert.deepEqual(offending, []);
});

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0"
    id="Defs" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Request" isExecutable="true" owf:notificationPolicy="Notices">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Approve" owf:assignmentPolicy="Approval"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Approve" /><bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

const TABLE = (id, hit, outputs, cells) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="d">
  <decision id="${id}" name="${id}">
    <decisionTable hitPolicy="${hit}">
      <input id="i1" label="amount"><inputExpression typeRef="number"><text>amount</text></inputExpression></input>
${outputs.map((o, i) => `      <output id="o${i}" name="${o}" typeRef="string" />`).join('\n')}
      <rule id="r1"><inputEntry><text>-</text></inputEntry>${cells.map(c => `<outputEntry><text>${c}</text></outputEntry>`).join('')}</rule>
    </decisionTable>
  </decision>
</definitions>`;

/** A folder with the model, its assignment policy (to "boss") and its notification policy (tell "everyone"). */
function folder() {
    const dir = definitionsFolder();
    fs.writeFileSync(path.join(dir, 'Request.bpmn'), MODEL);
    fs.mkdirSync(path.join(dir, 'assignment'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'assignment', 'Approval.dmn.xml'), TABLE('Approval', 'FIRST', ['assignee'], ['"boss"']));
    fs.mkdirSync(path.join(dir, 'notification'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'notification', 'Notices.dmn.xml'), TABLE('Notices', 'COLLECT', ['notify', 'template'], ['"everyone"', '"Hello"']));
    return dir;
}

const notifications = (srv) => srv.documentStore.find('bpmn_test', 'wf_notifications', {});

test('a server the host starts has the policies: the task is assigned by its policy, and the notifications are kept', async () => {
    // a server the host starts (here, the test's helpers, as bpmn-web does) has its add-ons
    const { server } = await makeServer({ dir: folder() });
    assert.deepEqual(server.addOns.map(a => a.name), ['policies', 'labels', 'forms', 'modeling', 'ai']);
    const { id } = await server.engine.start('Request', { amount: 1 }, null, 'ann');
    const [instance] = await server.dataStore.findInstances({ id }, 'full');
    assert.equal(instance.items.find(i => i.elementId === 'Approve').assignee, 'boss');
    assert.deepEqual((await notifications(server)).map(n => n.event), ['started', 'assigned'], 'the case started (a table with no event column answers every event), then the task once, as it starts, after its policy: on the engine\'s assign');
    // a person reassigns it: through the same step, so told again; what decided it is theirs now
    const task = instance.items.find(i => i.elementId === 'Approve');
    await server.engine.assign({ 'items.id': task.id }, {}, { assignee: 'bob' }, 'ann');
    let [after] = await server.dataStore.findInstances({ id }, 'full');
    assert.deepEqual(after.items.find(i => i.elementId === 'Approve').assignment, { userName: 'ann' });
    assert.deepEqual((await notifications(server)).map(n => n.event), ['started', 'assigned', 'assigned'], 'the new assignee is told');
    // the same people again (a form sends every field): no one told, and what decided it stays
    await server.engine.assign({ 'items.id': task.id }, {}, { assignee: 'bob' }, 'carl');
    [after] = await server.dataStore.findInstances({ id }, 'full');
    assert.deepEqual(after.items.find(i => i.elementId === 'Approve').assignment, { userName: 'ann' });
    assert.equal((await notifications(server)).length, 3);
    await server.shutdown();
});

test('the engine alone (addOns: () => []): the policies the model names are not asked, and not checked', async () => {
    const dir = folder();
    const { server } = await makeServer({ dir, extra: { addOns: () => [] } });
    const { id } = await server.engine.start('Request', { amount: 1 }, null, 'ann');
    let [instance] = await server.dataStore.findInstances({ id }, 'full');
    const task = instance.items.find(i => i.elementId === 'Approve');
    assert.equal(task.assignee, undefined, 'no policy assigned it');
    assert.equal(task.status, 'wait');
    await server.engine.invoke({ 'items.id': task.id }, {}, 'ann');
    [instance] = await server.dataStore.findInstances({ id }, 'full');
    assert.equal(instance.status, 'end', 'the process runs as BPMN says');
    assert.deepEqual(await notifications(server), [], 'no one told');
    for (const kind of ['assignment', 'notification']) fs.rmSync(path.join(dir, kind), { recursive: true });
    const codes = (await verifyModel(MODEL, server, 'Request')).issues.map(i => i.code);
    assert.ok(!codes.some(c => /policy/.test(c)), codes.join());
    await server.shutdown();
});

test('an application\'s own add-on registers for the engine\'s events: it assigns through the engine as a task starts; one that throws fails nothing', async () => {
    const heard = [];
    const mine = {
        name: 'mine',
        register(server) {
            server.listener.subscribe({
                async onEvent({ type, context, details }) {
                    const item = context.item;
                    if (type === 'start' && item?.elementId === 'Approve') await context.assignItem(item, { assignee: 'mine' });
                    if (['wait', 'assign', 'end'].includes(type) && item?.elementId === 'Approve')
                        heard.push(type === 'assign' ? `assign ${details.before.assignee ?? '-'}>${item.assignee} by ${details.by ?? 'the task'}` : `${type} ${item.assignee}`);
                    if (type === 'process.end') heard.push('process.end');
                },
            });
            server.registrations.addModelCheck({ name: 'mine', verifyNode(check, node, def) { if (node.id === 'Approve') check.add('warning', 'mine', 'Mine', def); } });
        },
    };
    const broken = { name: 'broken', register(server) { server.listener.subscribe({ onEvent() { throw new Error('broken'); } }); } };
    const { server } = await makeServer({ dir: folder(), extra: { addOns: () => [broken, mine] } });
    const { id } = await server.engine.start('Request', { amount: 1 }, null, 'ann');
    let [instance] = await server.dataStore.findInstances({ id }, 'full');
    const task = instance.items.find(i => i.elementId === 'Approve');
    assert.equal(task.assignee, 'mine', 'decided as it starts, saved');
    await server.engine.assign({ 'items.id': task.id }, {}, { assignee: 'bob' }, 'ann');
    await server.engine.invoke({ 'items.id': task.id }, {}, 'bob');
    [instance] = await server.dataStore.findInstances({ id }, 'full');
    assert.equal(instance.status, 'end');
    assert.deepEqual(heard, ['assign ->mine by the task', 'wait mine', 'assign mine>bob by ann', 'end bob', 'process.end']);
    const issues = (await verifyModel(MODEL, server, 'Request')).issues;
    assert.ok(issues.some(i => i.code === 'mine' && i.elementId === 'Approve'));
    assert.ok(!issues.some(i => /policy/.test(i.code)), 'the policies are not this server\'s');
    await server.shutdown();
});

test('a model checked without a server: the add-ons it is given', async () => {
    const dir = folder();
    fs.rmSync(path.join(dir, 'assignment'), { recursive: true });
    const codes = async (options) => (await verifyModel(MODEL, undefined, 'Request', { decisionsFolder: dir, ...options })).issues.map(i => i.code);
    assert.ok(!(await codes({})).includes('assignment-policy-not-found'), 'none: the model alone');
    assert.ok((await codes({ addOns: policyAddOns() })).includes('assignment-policy-not-found'));
});

test("what bpmn-server exported of the add-ons up to 3.7.x is the host's now: bpmn-web exports it, bpmn-server does not", async () => {
    const engine = await import('../dist/index.js');
    const host = await import('../../bpmn-web/dist/addons/index.js');
    const before = ['DEFAULT_SECURITY_POLICY', 'FULL_ACCESS', 'NOTIFICATION_COLLECTION', 'NOTIFICATION_EVENTS', 'NOTIFICATION_FOLDER',
        'NOTIFICATION_OUTPUTS', 'NOTIFICATION_TEMPLATES', 'POLICIES_FOLDER', 'POLICY_FIELDS', 'SECURITY_ACTIONS', 'SECURITY_FOLDER',
        'SecurityPolicy', 'applyPolicy', 'builtInSeeConditions', 'combineSeeConditions', 'deliversNotifications', 'evaluatePolicy',
        'findNotifications', 'notificationPolicyFile', 'notificationPolicyNames', 'notificationTemplateFile',
        'notificationsOf', 'notifyEvent', 'policyFile', 'policyNames', 'reassigned', 'roleUses', 'seeConditionsOfTable'];
    assert.deepEqual(before.filter(name => host[name] === undefined), []);
    assert.deepEqual(before.filter(name => engine[name] !== undefined), []);
    assert.equal(typeof engine.isExpression, 'function', "the engine's own stays");
});

test('app-config.json changes which add-ons are on: a name adds one to the defaults, -name takes a default off @spec:addons-named-add @never:addons-named-add', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-app-config-'));
    const file = path.join(dir, 'app-config.json');
    const DEFAULTS = ['policies', 'labels', 'forms', 'modeling', 'ai'];
    const on = (said, warn = () => {}) => { fs.writeFileSync(file, JSON.stringify({ addOns: said })); return enabledAddOns(file, warn).map(a => a.name); };
    assert.deepEqual(enabledAddOns(file).map(a => a.name), DEFAULTS, 'no file: the defaults');
    assert.deepEqual(on([]), DEFAULTS, 'nothing changed: the defaults');
    assert.deepEqual(on(['endpoints']), [...DEFAULTS, 'endpoints'], 'one named: added, the others kept');
    assert.deepEqual(on(['messaging', 'itemsync']), [...DEFAULTS, 'messaging', 'itemsync']);
    assert.deepEqual(on(['-labels', '-ai']), ['policies', 'forms', 'modeling'], '-name: that default off');
    assert.deepEqual(on(['-policies', '-labels', '-forms', '-modeling', '-ai']), [], 'every default off: none');
    assert.deepEqual(on(['-assignment']), ['labels', 'forms', 'modeling', 'ai'], "a part's name of before 3.8 is Policies");
    const warned = [];
    assert.deepEqual(on(['policies', 'nonsense'], m => warned.push(m)), DEFAULTS);
    assert.match(warned[0], /'nonsense', which is not an add-on/);
    // a list of before 3.9.3, when it was the whole list: what it leaves out is on now, and said so
    assert.match(warned[1], /leaves out labels, modeling, ai: on, as by default/);
    fs.writeFileSync(file, JSON.stringify({ other: 1 }));
    assert.deepEqual(enabledAddOns(file).map(a => a.name), DEFAULTS, 'no addOns: the defaults');
    fs.writeFileSync(file, JSON.stringify({ addOns: 'policies' }));
    assert.throws(() => enabledAddOns(file), /addOns is a list/);
    assert.deepEqual(new Configuration({ appConfig: path.join(dir, 'none.json') }).addOns(), [], "the engine's configuration: none; the host reads app-config.json");
});

test('a model that uses an add-on that is off: a warning for each, naming where; its attributes ignored', async () => {
    const manifests = addOnManifests();
    const policies = manifests.find(m => m.name === 'policies');
    for (const attribute of ['owf:policy', 'owf:assignmentPolicy', 'owf:securityPolicy', 'owf:notificationPolicy'])
        assert.ok(policies.attributes.includes(attribute), attribute);
    const off = (await verifyModel(MODEL, undefined, 'Request', { addOns: [], manifests })).issues.filter(i => i.code === 'add-on-off');
    // one warning for the add-on that is off, naming where the model uses it
    assert.equal(off.length, 1, off.map(i => i.message).join('; '));
    assert.match(off[0].message, /uses Policies \(.*assignmentPolicy on Approve.*\), which is off/);
    assert.match(off[0].message, /notificationPolicy on Request/);
    assert.ok(off.every(i => i.severity === 'warning'));
    const on = await verifyModel(MODEL, undefined, 'Request', { addOns: policyAddOns(), manifests });
    assert.ok(!on.issues.some(i => i.code === 'add-on-off'));
});

test('Labels off: a case is shown by its default, a task by its name; its checks and columns are not asked', async () => {
    const LABELLED = MODEL.replace('<bpmn:process id="Request"', '<bpmn:process id="Request" owf:label="Amount: ${data.amount}"');
    const dir = folder();
    fs.writeFileSync(path.join(dir, 'Request.bpmn'), LABELLED);
    const without = await makeServer({ dir, extra: { addOns: () => policyAddOns() } });
    const { id } = await without.server.engine.start('Request', { amount: 7, caseId: 12 }, null, 'ann');
    let [instance] = await labelInstances(without.server, await without.server.dataStore.findInstances({ id }, 'full'));
    assert.equal(instance.label, 'Request #12', 'its default, not its template');
    assert.deepEqual(await labelFields(without.server, ['Request']), [{ name: 'caseId', model: 'Request', path: 'data.caseId' }]);
    const off = (await verifyModel(LABELLED.replace('${data.amount}', '${data.amount + 1}'), without.server, 'Request')).issues;
    assert.ok(!off.some(i => i.code === 'label-template'), 'its checks are not asked');
    assert.ok(off.some(i => i.code === 'add-on-off' && /Labels \(label on Request\)/.test(i.message)));
    await without.server.shutdown();
    const withLabels = await makeServer({ dir });
    const started = await withLabels.server.engine.start('Request', { amount: 7, caseId: 12 }, null, 'ann');
    [instance] = await labelInstances(withLabels.server, await withLabels.server.dataStore.findInstances({ id: started.id }, 'full'));
    assert.equal(instance.label, 'Amount: 7');
    await withLabels.server.shutdown();
});

test('Forms off: a form field with a list is a plain field; the model is told the add-on is off', async () => {
    const withList = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="Defs" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Pick" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Choose"><bpmn:extensionElements><camunda:formData><camunda:formField id="color" type="string">
      <owf:list source="service:noSuchService" /></camunda:formField></camunda:formData></bpmn:extensionElements>
      <bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Choose" /><bpmn:sequenceFlow id="f2" sourceRef="Choose" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;
    const { server } = await makeServer({ extra: { addOns: () => policyAddOns() } });
    const issues = (await verifyModel(withList, server, 'Pick')).issues;
    assert.ok(issues.some(i => i.code === 'add-on-off' && /Extended Forms \(list\)/.test(i.message)), JSON.stringify(issues.map(i => i.code)));
    assert.ok(!issues.some(i => /^lookup-/.test(i.code)), 'its checks are not asked');
    await server.shutdown();
});

test('the policies are one add-on; each part of before 3.8 still registers alone; the actors there with any of them', async () => {
    for (const alone of policyParts()) {
        const { server } = await makeServer({ dir: folder(), extra: { addOns: () => [alone] } });
        try {
            assert.deepEqual(server.addOns.map(a => a.name), [alone.name]);
            assert.ok(server.registrations.expressionNames.some(n => n.name === 'actors'), `${alone.name}: the actors`);
        }
        finally { await server.shutdown(); }
    }
    // Policies, all its parts: the actors registered once
    const { server } = await makeServer({ dir: folder(), extra: { addOns: () => policyAddOns() } });
    try { assert.equal(server.registrations.expressionNames.filter(n => n.name === 'actors').length, 1); }
    finally { await server.shutdown(); }
});
