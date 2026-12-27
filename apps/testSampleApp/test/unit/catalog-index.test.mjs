// @features: catalog
// The catalog's index (docs/design/catalog.md): a models folder compiled into catalog.index.json by reading files only.
// Each model's summary, features, parts, its scenarios' logs (test-cases/: current, out of date, none), its files with
// their hashes; `by` tables; an unchanged model taken from the earlier index; the command, and its --check.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCatalogIndex, updateCatalogIndex, readCatalogIndex, catalogSignature, CATALOG_INDEX_FILE } from '../../../../packages/bpmn-web/dist/catalog/catalogIndex.js';
import { fingerprint } from '../../../../packages/bpmn-web/dist/testing/testCases.js';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/bpmn-web/dist/catalog/cli.js');

const model = (id, attrs = '', inner = '') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" id="D_${id}" targetNamespace="t">
  <bpmn:process id="${id}" isExecutable="true" ${attrs}>
    <bpmn:documentation>What ${id} does.</bpmn:documentation>
    <bpmn:startEvent id="S" /><bpmn:userTask id="T" ${inner} /><bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="T" /><bpmn:sequenceFlow id="f2" sourceRef="T" targetRef="E" />
  </bpmn:process>
</bpmn:definitions>`;

function folderWith() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-catalog-index-'));
    const put = (file, content) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), content); };
    const leave = model('Leave', 'name="Leave request" owf:category="HR" owf:keywords="leave, approval"', 'owf:policy="Approval, Missing"');
    put('leave.bpmn', leave);
    put('leave.feature', 'Feature: leave\n  Scenario: Approved\n    When x\n  Scenario: Rejected\n    When y\n  Scenario Outline: Many\n    When z\n');
    put('leave.mocks.js', 'function lookupBalance() { return { days: 3 }; }\n');
    put('policies/Approval.rules', 'Policy: Approval\n');
    put('policies/Approval.rules.feature', 'Feature: Approval\n');
    const log = (scenario, hash, ok = true) => JSON.stringify({ format: 'owf-test-case', version: 1, model: 'leave', scenario, ranAt: '2026-12-20T09:12:00Z', ok, modelHash: hash, instance: { id: 'i', items: [] }, source: leave });
    put('test-cases/leave/Approved.json', log('Approved', fingerprint(leave)));
    put('test-cases/leave/Rejected.json', log('Rejected', 'an older model', false));
    put('invoice.bpmn', model('Invoice', 'owf:category="Finance" owf:keywords="invoices, approval"'));
    put('notes.txt', 'not a model');
    return { dir, put };
}

test('a models folder\'s index: each model\'s summary, features, parts, its scenarios\' logs, its files; the by tables', () => {
    const { dir } = folderWith();
    const index = buildCatalogIndex(dir);
    assert.equal(index.format, 'owf-catalog-index');
    assert.deepEqual(Object.keys(index.models), ['invoice', 'leave']);
    const leave = index.models.leave;
    assert.deepEqual([leave.title, leave.description, leave.category, leave.keywords], ['Leave request', 'What Leave does.', 'HR', ['leave', 'approval']]);
    assert.ok(leave.features.includes('User task'), leave.features.join());
    assert.deepEqual(leave.parts, { tests: 3, logs: 1, policies: ['Approval'], mocks: true, diagram: false }, 'only the policies the folder has');
    assert.deepEqual(leave.scenarios, {
        Approved: { log: 'current', ok: true, ranAt: '2026-12-20T09:12:00Z' },
        Rejected: { log: 'out of date', ok: false, ranAt: '2026-12-20T09:12:00Z' },
        Many: { log: 'none' },
    });
    assert.deepEqual(Object.keys(leave.files), ['leave.bpmn', 'leave.feature', 'leave.mocks.js', 'policies/Approval.rules', 'policies/Approval.rules.feature',
        'test-cases/leave/Approved.json', 'test-cases/leave/Rejected.json']);
    assert.ok(Object.values(leave.files).every(h => /^[0-9a-f]{40}$/.test(h)));
    assert.equal(index.models.invoice.title, 'invoice', 'no name: its file\'s');
    assert.deepEqual(index.models.invoice.scenarios, {});
    assert.deepEqual(index.by.keyword.approval, ['invoice', 'leave']);
    assert.deepEqual(index.by.category, { Finance: ['invoice'], HR: ['leave'] });
    assert.deepEqual(index.by.policy, { Approval: ['leave'] });
    assert.deepEqual(index.by.feature['User task'], ['invoice', 'leave']);
});

test('built again: an unchanged model taken from the earlier index; a changed one read again; when, kept if nothing changed', () => {
    const { dir, put } = folderWith();
    const first = buildCatalogIndex(dir);
    const again = buildCatalogIndex(dir, first);
    assert.equal(again.models.leave, first.models.leave, 'the same entry, not parsed again');
    assert.equal(again.built, first.built);
    put('invoice.bpmn', model('Invoice', 'owf:category="Finance" owf:keywords="invoices"'));
    const changed = buildCatalogIndex(dir, again);
    assert.equal(changed.models.leave, first.models.leave);
    assert.notEqual(changed.models.invoice, first.models.invoice);
    assert.deepEqual(changed.by.keyword.approval, ['leave']);
    // a log saved again (the tests ran) changes the model's entry
    put('test-cases/leave/Many.json', JSON.stringify({ format: 'owf-test-case', scenario: 'Many', ranAt: 'now', ok: true, modelHash: fingerprint(fs.readFileSync(path.join(dir, 'leave.bpmn'), 'utf8')) }));
    const logged = buildCatalogIndex(dir, changed);
    assert.equal(logged.models.leave.scenarios.Many.log, 'current');
    assert.equal(logged.models.leave.parts.logs, 2);
});

test('the file: written only when what it says changed; its signature changes with any file of the folder', () => {
    const { dir, put } = folderWith();
    const signature = catalogSignature(dir);
    let result = updateCatalogIndex(dir, { check: true });
    assert.deepEqual([result.changed, result.models], [true, ['invoice', 'leave']]);
    assert.equal(fs.existsSync(path.join(dir, CATALOG_INDEX_FILE)), false, '--check writes nothing');
    result = updateCatalogIndex(dir);
    const written = fs.readFileSync(path.join(dir, CATALOG_INDEX_FILE), 'utf8');
    assert.equal(readCatalogIndex(dir).built, result.index.built);
    assert.equal(catalogSignature(dir), signature, 'the index file is not part of it');
    assert.equal(updateCatalogIndex(dir).changed, false);
    assert.equal(fs.readFileSync(path.join(dir, CATALOG_INDEX_FILE), 'utf8'), written, 'not written again');
    put('policies/Approval.rules', 'Policy: Approval\n\nRule: changed\n');
    assert.notEqual(catalogSignature(dir), signature);
    assert.deepEqual(updateCatalogIndex(dir, { check: true }).models, ['leave']);
});

test('the command: bpmn-web-catalog index [folder] [--check]', () => {
    const { dir, put } = folderWith();
    const run = (...args) => {
        try { return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe' }) }; }
        catch (error) { return { code: error.status, out: String(error.stderr) + String(error.stdout) }; }
    };
    let r = run('index', dir, '--check');
    assert.equal(r.code, 1);
    assert.match(r.out, /catalog\.index\.json is out of date: invoice, leave/);
    r = run('index', dir);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /catalog\.index\.json written \(2 models\)/);
    assert.equal(run('index', dir, '--check').code, 0);
    put('leave.feature', 'Feature: leave\n  Scenario: Approved\n    When x\n');
    r = run('index', dir, '--check');
    assert.equal(r.code, 1);
    assert.match(r.out, /out of date: leave/);
    assert.equal(run('index', path.join(dir, 'no-such-folder')).code, 2);
    assert.equal(run('nothing').code, 2);
    assert.equal(run('--help').code, 0);
});
