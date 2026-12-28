// The copy (sync.ts): the catalog's models laid out flat, and their history kept as the engine keeps it, a version each
// time a release changes a model.   node --import tsx --test sync.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ModelHistory } from 'bpmn-server';
import { sync } from './sync.js';

const model = (doc: string) => `<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"><bpmn:process id="P"><bpmn:documentation>${doc}</bpmn:documentation></bpmn:process></bpmn:definitions>`;
const release = (catalog: string, commit: string, files: Record<string, string>) => {
    for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(catalog, f)), { recursive: true }); fs.writeFileSync(path.join(catalog, f), text); }
    fs.writeFileSync(path.join(catalog, 'test-results.json'), JSON.stringify({ catalog: { commit } }));
};

test('each release that changes a model keeps a version of it, by "catalog <release>"; one that does not, none', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-sync-')), catalog = path.join(dir, 'catalog'), into = path.join(dir, 'served');
    try {
        release(catalog, 'aaaaaaa1111', { 'processes/hr/a/a.bpmn': model('one'), 'processes/hr/a/a.md': '---\ntags: [x]\n---\n', 'processes/it/b/b.bpmn': model('b') });
        assert.deepEqual(await sync(catalog, into), { models: 2, policies: 0, testCases: 0, kept: 2, keptPolicies: 0 });
        assert.ok(fs.existsSync(path.join(into, 'a.md')), 'its page beside it');

        release(catalog, 'bbbbbbb2222', { 'processes/hr/a/a.bpmn': model('two') });
        assert.equal((await sync(catalog, into)).kept, 1, 'only the changed one');
        assert.equal((await sync(catalog, into)).kept, 0, 'the same again: nothing');

        const history = new ModelHistory(into);
        assert.deepEqual((await history.list('a')).map(v => [v.version, v.savedBy]), [[2, 'catalog bbbbbbb'], [1, 'catalog aaaaaaa']]);
        assert.match(await history.source('a', 1) ?? '', /one/);
        assert.deepEqual((await history.list('b')).map(v => v.version), [1]);
    }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the policies\' history too: a version of each policy a release changed (policies/.history/<name>/)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-sync-')), catalog = path.join(dir, 'catalog'), into = path.join(dir, 'served');
    try {
        release(catalog, 'aaaaaaa1111', { 'processes/hr/a/a.bpmn': model('one'), 'policies/Who approves.rules': 'Policy: Who approves\n', 'policies/Who approves.rules.feature': 'Feature: x\n' });
        assert.equal((await sync(catalog, into)).keptPolicies, 1, 'the rules, not their tests');
        release(catalog, 'bbbbbbb2222', { 'policies/Who approves.rules': 'Policy: Who approves\n# changed\n' });
        assert.equal((await sync(catalog, into)).keptPolicies, 1);
        assert.equal((await sync(catalog, into)).keptPolicies, 0);
        const history = new ModelHistory(path.join(into, 'policies'));
        assert.deepEqual((await history.list('Who approves')).map(v => [v.version, v.savedBy]), [[2, 'catalog bbbbbbb'], [1, 'catalog aaaaaaa']]);
        assert.ok(fs.existsSync(path.join(into, 'policies', 'Who approves.rules')), 'the policy itself still there');
    }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
