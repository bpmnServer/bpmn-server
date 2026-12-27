// @features: labels
// Labels in the pages (docs/design/labels.md): each case's and task's label, filled in from its model when the page
// is shown: My work's Tasks and Cases lists, and the instance page; and the lists' filter by label.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, exitIfAlone } from '../support/webApp.mjs';

const MODEL = 'Claim';
const SOURCE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
    id="D_Claim" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Claim" isExecutable="true" camunda:label="Client: \${Client = data.clientId} · Order: \${Order = data.orderNo}">
    <bpmn:startEvent id="S"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Approve" camunda:candidateGroups="manager"
        camunda:label="Amount: \${Amount = data.amount}" camunda:endLabel="Approved by \${completedBy}">
      <bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:userTask id="Pay" name="Pay" camunda:candidateGroups="manager"><bpmn:incoming>f2</bpmn:incoming><bpmn:outgoing>f3</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="E"><bpmn:incoming>f3</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="Approve" /><bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="Pay" />
    <bpmn:sequenceFlow id="f3" sourceRef="Pay" targetRef="E" />
  </bpmn:process>
</bpmn:definitions>`;

let web, manager, admin, instanceId;
test.before(async () => {
    web = await startWebApp({ isolated: true });
    fs.writeFileSync(path.join(web.definitionsPath, MODEL + '.bpmn'), SOURCE);
    [manager, admin] = await Promise.all([web.login('manager'), web.login('admin')]);
    instanceId = (await web.bpmnServer.engine.start(MODEL, { clientId: 'abc', orderNo: 1234, amount: 240 }, null, 'staff')).id;
    await web.bpmnServer.engine.start(MODEL, { clientId: 'zeta', orderNo: 77, amount: 10 }, null, 'staff');
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test("the lists: each case's label, and each task's with its case's", async () => {
    const mine = (await manager.get('/dashboard')).text;
    const tasksOf = html => html.slice(html.indexOf('id="tasks"'), html.indexOf('id="cases"'));
    const casesOf = html => html.slice(html.indexOf('id="cases"'), html.indexOf('id="start-events"'));
    // Cases: the process, then the case's label
    assert.match(casesOf(mine), /<th data-key="@case">Case<\/th>/);
    assert.match(casesOf(mine), /Claim<\/a><\/td>\s*<td>Client: abc · Order: 1234<\/td>/, 'Process, Case');
    // Tasks: the task with its own label under its name, then its case's
    assert.match(tasksOf(mine), /Approve<\/a>\s*<div class="task-label">Amount: 240<\/div><\/td>\s*<td>Client: abc · Order: 1234<\/td>\s*<td>Claim<\/td>/, "the task's own label, then its case's");
});

test("My work: a task's own label under its name, its case's in the Case column", async () => {
    const mine = (await manager.get('/dashboard')).text;
    // the headings sort the list (routes/listView.ts)
    assert.match(mine, /<th data-key="@task"><a class="sort-heading" href="[^"]*">Task<\/a><\/th>\s*<th data-key="@case">Case<\/th>\s*<th data-key="@process"><a class="sort-heading" href="[^"]*">Process<\/a><\/th>/);
    assert.match(mine, /Approve<\/a>\s*<div class="task-label">Amount: 240<\/div><\/td>\s*<td>Client: abc · Order: 1234<\/td>\s*<td>Claim<\/td>/);
});

test('the filter by label: the bar offers the named values; Tasks and Cases each filter their own list', async () => {
    const tasksOf = html => html.slice(html.indexOf('id="tasks"'), html.indexOf('id="cases"'));
    const casesOf = html => html.slice(html.indexOf('id="cases"'), html.indexOf('id="start-events"'));
    const mine = (await manager.get('/dashboard')).text;
    assert.match(tasksOf(mine), /<form class="label-filter"/);
    assert.match(casesOf(mine), /<form class="label-filter"/);
    assert.equal((mine.match(/<form class="label-filter"/g) ?? []).length, 2, 'a bar for each list');
    assert.match(mine, /<option value="Client" title="Claim: data.clientId">Client<\/option>/);

    // the tasks' filter: only that list
    const tasks = (await manager.get('/dashboard?field=Client&op=contains&value=ZET')).text;
    assert.match(tasksOf(tasks), /Amount: 10<\/div><\/td>\s*<td>Client: zeta · Order: 77/);
    assert.doesNotMatch(tasksOf(tasks), /Client: abc · Order: 1234/, 'the other task left out');
    assert.match(casesOf(tasks), /Client: abc · Order: 1234/, 'Cases not filtered');
    assert.match(tasks, /× Clear/);
    assert.match(tasksOf((await manager.get('/dashboard?search=1234')).text), /Client: abc · Order: 1234/, 'search everything, a number');
    assert.match(tasksOf((await manager.get('/dashboard?search=no-such-value')).text), /No tasks to show/);

    // the cases' filter: only that list
    const cases = (await manager.get('/dashboard?case_field=Client&case_op=contains&case_value=ZET')).text;
    assert.match(casesOf(cases), /Client: zeta · Order: 77/);
    assert.doesNotMatch(casesOf(cases), /Client: abc · Order: 1234/, 'the other case left out');
    assert.match(tasksOf(cases), /Client: abc · Order: 1234/, 'Tasks not filtered');
    assert.match(casesOf((await manager.get('/dashboard?case_search=no-such-value')).text), /No cases to show/);

    // both at once
    const both = (await manager.get('/dashboard?field=Client&value=zeta&case_field=Client&case_value=abc')).text;
    assert.doesNotMatch(tasksOf(both), /Client: abc · Order: 1234/);
    assert.doesNotMatch(casesOf(both), /Client: zeta · Order: 77/);

    // an exact match, and Field Any: the value is looked for in every field
    const exact = (await manager.get('/dashboard?field=Order&op=is&value=77')).text;
    assert.match(tasksOf(exact), /Client: zeta · Order: 77/);
    assert.doesNotMatch(tasksOf(exact), /Client: abc · Order: 1234/);
    const any = (await manager.get('/dashboard?field=&op=contains&value=77')).text;
    assert.match(tasksOf(any), /Client: zeta · Order: 77/);
    assert.doesNotMatch(tasksOf(any), /Client: abc · Order: 1234/, 'Any with a value filters too');
});

test("the instance page: the case's label, and an ended task's end label under its name", async () => {
    await web.bpmnServer.engine.invoke({ id: instanceId, 'items.elementId': 'Approve' }, {}, 'manager');
    const page = (await admin.get(`/instanceDetails?id=${instanceId}`)).text;
    assert.match(page, /class="instance-subtitle">Client: abc · Order: 1234 · Claim</);
    assert.match(page, /Approve\s*<div class="item-label">Approved by manager<\/div>/);
    assert.doesNotMatch(page, /Pay\s*<div class="item-label">/, 'a task with no label of its own: none');
    const [stored] = await web.bpmnServer.dataStore.findInstances({ id: instanceId }, 'full');
    assert.equal(stored.label, undefined, 'nothing stored');
});
