// @features: settings-schema
// A sample's .env.example is made from the settings schema (scripts/settings.mjs), so it can not drift from it: the lines
// between its two markers are the schema's, the lines above are the sample's own, and a setting that is going is in neither.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exampleText, run } from '../../../../scripts/settings.mjs';

const example = fs.readFileSync(new URL('../../../sampleApp/.env.example', import.meta.url), 'utf8');

test('the sample\'s .env.example is up to date with the schema (npm run features makes it)', () => {
  assert.deepEqual(run(true), []);
});

test('making it again changes nothing', () => {
  assert.equal(exampleText(example), example);
});

test('a setting already written above the markers is not repeated, and one that is going is not listed', () => {
  const names = [...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map(m => m[1]);
  assert.equal(names.length, new Set(names).size, 'no setting twice');
  for (const gone of ['SERVE', 'DEMO_MODE', 'API_SERVICE_USER_NAME', 'API_SERVICE_USER_GROUPS'])
    assert.ok(!names.includes(gone), gone + ' is not in an example');
});

test('a hand-written example gets the generated lines, keeping its own', () => {
  const own = '# mine\nPORT=4000\nSERVE=both\n\n# --- Operations (all optional)\n#OLD=1\n';
  const made = exampleText(own);
  assert.match(made, /^# mine\nPORT=4000\n\n# --- from here/);
  assert.ok(!/SERVE=/.test(made) && !/#OLD=/.test(made));
  assert.match(made, /#TIMERS=true/);
  assert.equal(exampleText(made), made);
});
