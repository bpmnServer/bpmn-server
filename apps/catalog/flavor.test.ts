// The catalog site's flavor (ui-flavor.json): what the host app at /ui/app/ shows, as configuration only. It is a
// flavor by the framework's schema's keys (bpmn-web's copy of @omnibuilder/ui), and names OWF's own plugins, each there, with
// the settings its manifest knows.   node --import tsx --test flavor.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = import.meta.dirname, WEB = path.join(ROOT, '../../packages/bpmn-web');
const json = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const framework = /UI_FRAMEWORK = '([^']+)'/.exec(fs.readFileSync(path.join(WEB, 'src/routes/ui.ts'), 'utf8'))![1];

test('ui-flavor.json is a flavor, its home and header its plugins\', each of OWF\'s own plugins with settings its manifest knows', () => {
    const flavor = json(path.join(ROOT, 'ui-flavor.json'));
    const schema = json(path.join(WEB, 'ui/vendor/omnibuilder-ui', framework, 'schemas/flavor.schema.json'));
    // the schema's keys, and each plugin entry's (a name, or { id, url, settings })
    for (const key of Object.keys(flavor)) assert.ok(key in schema.properties, `${key}: not a key of a flavor`);
    for (const key of schema.required ?? []) assert.ok(key in flavor, `${key}: a flavor needs it`);
    const entry = schema.properties.plugins.items.oneOf[1];
    for (const p of flavor.plugins) if (typeof p !== 'string') for (const key of Object.keys(p)) assert.ok(key in entry.properties, `a plugin's ${key}: not a key of its entry`);
    assert.ok(schema.properties.layout.enum ? schema.properties.layout.enum.includes(flavor.layout) : true);
    const ids: string[] = flavor.plugins.map((p: any) => typeof p === 'string' ? p : p.id);
    assert.deepEqual(ids, ['catalog', 'welcome']);
    for (const p of flavor.plugins) {
        const id = typeof p === 'string' ? p : p.id;
        const manifest = json(path.join(WEB, 'ui/plugins', id, 'plugin.json'));
        assert.equal(manifest.id, id);
        for (const key of Object.keys(p.settings ?? {})) assert.ok(key in (manifest.settings ?? {}), `${id}: ${key} is not a setting it has`);
    }
    assert.equal(flavor.home, 'catalog');
    assert.deepEqual(flavor.regions.header, ['welcome.about']);
    assert.equal(flavor.plugins[1].settings.next, 'catalog', 'the welcome opens the catalog');
});
