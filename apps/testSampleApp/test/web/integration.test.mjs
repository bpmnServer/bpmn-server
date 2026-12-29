// @features: integration-page
// The Settings page (/dashboard/settings, routes/integration.ts): an area for each part of the server, then one for
// each add-on (its manifest's settings, on or off), each with its state and its settings. An administrator changes
// every setting, a designer the design-side ones, nobody else opens it.
// A change goes to the server's .env (here a file of the test's own), the one before kept as .env.bak; a secret is
// never shown; a setting the environment gives is not changed here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startWebApp, why, API_KEY, exitIfAlone } from '../support/webApp.mjs';

let web, admin, designer, staff;
const envText = () => fs.existsSync(web.envFile) ? fs.readFileSync(web.envFile, 'utf8') : '';
const messageOf = res => decodeURIComponent(new URL(res.location, web.base).searchParams.get('message') ?? '');

test.before(async () => {
    web = await startWebApp({ isolated: true });
    fs.writeFileSync(web.envFile, '# the server\'s settings\nMODEL_HISTORY=true\n');
    [admin, designer, staff] = await Promise.all([web.login('admin'), web.login('designer'), web.login('staff')]);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('administrators and designers open it, with every area: the server\'s, then each add-on\'s; an end user may not', async () => {
    assert.equal((await staff.get('/dashboard/settings')).status, 403);
    for (const who of [admin, designer]) {
        const res = await who.get('/dashboard/settings');
        assert.equal(res.status, 200, why(res));
        // the overview: a card for each point, saying what it has in a few words, and linking to its page
        for (const id of ['contract', 'roles', 'application', 'connectors', 'api', 'environment', 'database', 'secure', 'keys', 'runs', 'email'])
            assert.ok(res.text.includes(`<a class="integration-card" href="/dashboard/settings/${id}" id="${id}">`), `${who.userName} sees ${id}`);
        // an add-on's card: whether it is on (read only), its title linking to its area, where it is turned on or off;
        // Extended Forms is part of Model Options, and AI Agents an add-on
        for (const id of ['policies', 'modeling', 'ai'])
            assert.match(res.text, new RegExp(`<div class="integration-card" id="${id}" data-addon="${id}"><h2><span class="integration-state is-on"[^>]*>●</span><a href="/dashboard/settings/${id}">`), `${who.userName} sees ${id}`);
        assert.ok(!res.text.includes('data-addon="forms"'), 'Extended Forms: no card of its own');
        assert.ok(!res.text.includes('id="models"') && !res.text.includes('data-addon="labels"'), 'Models and forms, and Labels: on Model Options');
        // two groups (routes/integration.ts, SETTINGS_GROUPS): the project's, the same in every environment, with the add-ons;
        // then this environment's, this server only (.env)
        const group = id => res.text.split(`<h2 class="integration-group" id="${id}">`)[1]?.split('<h2 class="integration-group"')[0] ?? '';
        const ids = html => [...html.matchAll(/class="integration-card"[^>]* id="([^"]+)"/g)].map(m => m[1]);
        const project = ids(group('group-project'));
        assert.deepEqual(project.slice(0, 4), ['contract', 'application', 'connectors', 'roles']);
        // Models and forms, and Labels: on the Model Options page, no card of their own
        assert.deepEqual([...project.slice(4)].sort(), ['ai', 'endpoints', 'itemsync', 'messaging', 'modeling', 'policies']);
        // your application's account (API_SERVICE_USER_*) is this environment's; so is every .env setting: the models' and
        // connectors', the add-ons' (Add-ons here) and the rest (Advanced)
        assert.deepEqual(ids(group('group-environment')), ['environment', 'database', 'secure', 'keys', 'api', 'runs', 'email', 'models-env', 'addons-env', 'advanced']);
        assert.ok(res.text.indexOf('id="group-project"') < res.text.indexOf('id="group-environment"'), 'the project first');
        assert.match(res.text, /<h2 class="integration-group" id="group-project">Project<\/h2>/);
        assert.match(res.text, /<h2 class="integration-group" id="group-environment">This environment(: \w+)?<\/h2>/);
        assert.ok(group('group-project').includes('<a href="/dashboard/settings/policies">Policies</a><span class="integration-tag">add-on</span>'), 'an add-on says so');
        // a card says what its area is, in a few words; what it has is on its page (the delegate's name: below)
        assert.doesNotMatch(res.text, /data-setting=/, 'no settings on the overview');
        assert.ok(!res.text.includes(API_KEY), 'the service key is not shown');
        // a point's page: what it has, its main settings, the rest under More settings
        const app = await who.get('/dashboard/settings/application');
        assert.equal(app.status, 200, why(app));
        assert.match(app.text, /<code>(TestDelegate|AppDelegate)<\/code>/);
        assert.doesNotMatch(app.text, /data-setting="APP_ENV"/, "the environment is this environment's area");
        const env = await who.get('/dashboard/settings/environment');
        assert.match(env.text, /data-setting="APP_ENV"[\s\S]*<summary>More settings \(\d+\)<\/summary>[\s\S]*data-setting="APP_ENV_LABEL"/);
        assert.ok(!(await who.get('/dashboard/settings/secure')).text.includes(API_KEY), 'the service key is not shown');
    }
    // the menu has it for both; the page's address before 3.7.5 leads to it
    assert.ok((await designer.get('/dashboard')).text.includes('href="/dashboard/settings"'));
    const old = await admin.get('/dashboard/integration/api');
    assert.equal(old.status, 301);
    assert.equal(old.location, '/dashboard/settings/api');
});

test('a designer changes the design-side settings; they go to .env, applied on restart', async () => {
    await designer.get('/dashboard/settings');      // the page first, as a browser: its form's CSRF token
    // this environment's: Models and connectors here
    const res = await designer.post('/dashboard/settings/models-env', { FORM_RULES: 'false' });
    assert.equal(res.status, 302, why(res));
    assert.match(messageOf(res), /Saved to \.env: FORM_RULES\. It applies when the server restarts/);
    // the Model Options add-on's setting: this environment's too, on Add-ons here
    const history = await designer.post('/dashboard/settings/addons-env', { MODEL_HISTORY: '' });
    assert.match(messageOf(history), /Saved to \.env: MODEL_HISTORY\./);
    const text = envText();
    assert.match(text, /^FORM_RULES=false$/m);
    assert.doesNotMatch(text, /MODEL_HISTORY/, 'emptied: back to its default');
    assert.match(text, /# the server's settings/, 'the rest of .env is kept');
    assert.ok(fs.readFileSync(web.envFile + '.bak', 'utf8').includes('FORM_RULES=false'), 'the one before is kept');
    assert.equal(process.env.FORM_RULES, undefined, 'the running server is unchanged until it restarts');
    assert.equal(new URL(res.location, web.base).pathname, '/dashboard/settings/models-env', 'back to its page');
    // its page before 3.8 is Model Options' section, Forms and checks, which says where its settings are now
    const moved = await designer.get('/dashboard/settings/models');
    assert.equal(moved.status, 302);
    assert.match(moved.location, /^\/dashboard\/settings\/modeling/);
    const options = (await designer.get('/dashboard/settings/modeling')).text;
    assert.doesNotMatch(options, /data-setting=/, 'no .env setting on a project page');
    assert.match(options, /href="\/dashboard\/settings\/models-env">This environment › Models and connectors here/);
    assert.match(options, /href="\/dashboard\/settings\/addons-env#section-model-options">This environment › Add-ons here/);
    const page = (await designer.get('/dashboard/settings/models-env')).text;
    assert.match(page, /data-setting="FORM_RULES"[\s\S]*?restart to apply/);
});

test('a designer may not change an administrator\'s setting, even by posting it', async () => {
    const before = envText();
    const res = await designer.post('/dashboard/settings/runs', { SCRIPT_SANDBOX: 'true' });
    assert.match(messageOf(res), /Nothing saved\. .*SCRIPT_SANDBOX.*not changed here/);
    assert.equal(envText(), before);
    assert.equal((await staff.post('/dashboard/settings/models-env', { FORM_RULES: 'true' })).status, 403);
});

test('an administrator: values checked against the schema; a secret generated, never shown; the environment\'s left alone', async () => {
    let res = await admin.post('/dashboard/settings/keys', { API_RATE_LIMIT: 'lots' });
    assert.match(messageOf(res), /Nothing saved\. .*API_RATE_LIMIT.*a number/);

    res = await admin.post('/dashboard/settings/keys', { 'generate:SECRETS_KEY': 'on' });
    assert.match(messageOf(res), /Saved to \.env: SECRETS_KEY/);
    const key = envText().match(/^SECRETS_KEY=([0-9a-f]+)$/m)?.[1];
    assert.equal(key?.length, 48, envText());
    assert.ok(!(await admin.get('/dashboard/settings/keys')).text.includes(key), 'the new key is not shown');

    // API_KEY is the environment's here (not in .env): shown as set, not changed
    const page = (await admin.get('/dashboard/settings/keys')).text;
    assert.match(page, /data-setting="API_KEY"[\s\S]*?set outside \.env/);
    assert.ok(!page.includes(API_KEY), 'the service key is not shown');
    res = await admin.post('/dashboard/settings/keys', { API_KEY: 'another-key-of-at-least-24-chars' });
    assert.match(messageOf(res), /Nothing saved\. .*API_KEY.*not changed here/);
    assert.doesNotMatch(envText(), /^API_KEY=/m);

    assert.equal((await admin.post('/dashboard/settings/nowhere', {})).status, 404);
    assert.equal((await admin.get('/dashboard/settings/nowhere')).status, 404);
});

const cardOf = (page, name) => page.split(`data-addon="${name}">`)[1].split('Open →')[0];

test('the add-ons: each card says on or off; an administrator turns one off on its page, saved to app-config.json', async () => {
    const area = async (who = admin) => (await who.get('/dashboard/settings/policies')).text;
    let page = (await admin.get('/dashboard/settings')).text;
    assert.match(cardOf(page, 'policies'), /aria-label="On"/, 'on: no app-config.json');
    assert.doesNotMatch(cardOf(page, 'policies'), /Turn off/, 'the card is read only: the switch is on its page');
    assert.match(await area(), />on<[\s\S]*?action="\/dashboard\/settings\/add-ons\/policies"[\s\S]*?Turn off/, 'its switch on its page');
    assert.doesNotMatch(await area(designer), /Turn off/, 'a designer has no switch');
    // a designer may not change them, even by posting
    let res = await designer.post('/dashboard/settings/add-ons/policies', { on: 'false' });
    assert.match(messageOf(res), /Only an administrator/);
    assert.ok(!fs.existsSync(web.appConfigFile));
    // off: saved, the others kept on, and the running server unchanged until it restarts
    res = await admin.post('/dashboard/settings/add-ons/policies', { on: 'false' });
    assert.match(messageOf(res), /Saved to app-config\.json: policies off\. It applies when the server restarts/);
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')).addOns, ['-policies'], 'what differs from the defaults');
    assert.match(await area(), />on<[\s\S]*?restart to apply[\s\S]*?Turn on/);
    // and on again: the file's other settings kept; a part's name of before 3.8 is Policies
    fs.writeFileSync(web.appConfigFile, JSON.stringify({ addOns: ['-security', '-labels'], mine: 1 }));
    res = await admin.post('/dashboard/settings/add-ons/labels', { on: 'true' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['-policies'] });
    fs.writeFileSync(web.appConfigFile, JSON.stringify({ addOns: ['-policies'], mine: 1 }));
    res = await admin.post('/dashboard/settings/add-ons/policies', { on: 'true' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: [] });
    res = await admin.post('/dashboard/settings/add-ons/messaging', { on: 'true' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['messaging'] }, 'one off by default: named');
    res = await admin.post('/dashboard/settings/add-ons/messaging', { on: 'false' });
    assert.doesNotMatch(await area(), /restart to apply/, 'as the server runs: nothing to restart for');
    assert.equal((await admin.post('/dashboard/settings/add-ons/nothing', { on: 'true' })).status, 404);
    // all at once, as before (an application's own page may post it)
    res = await admin.post('/dashboard/settings/add-ons', { 'addon:policies': 'on' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['-labels', '-forms', '-modeling', '-ai'] });
});

test('each add-on its own area: on or off, what it has; its manifest\'s settings this environment\'s, on Add-ons here and on its page', async () => {
    await admin.get('/dashboard/settings');
    const policies = await admin.get('/dashboard/settings/policies');
    assert.equal(policies.status, 200, why(policies));
    // its settings are this environment's: on Add-ons here, under its name; shown on its own page too, saved through Add-ons here
    const here = (await admin.get('/dashboard/settings/addons-env')).text;
    for (const name of ['NOTIFICATIONS', 'RULES_POLL_SECONDS', 'HUNG_AFTER_MINUTES']) {
        assert.ok(policies.text.includes(`data-setting="${name}"`), `on its own page: ${name}`);
        assert.ok(here.includes(`data-setting="${name}"`), `the Policies add-on's ${name}, on Add-ons here`);
    }
    assert.match(policies.text, /<h3>Its settings, in this environment \(3\)<\/h3><form class="integration-form" method="post" action="\/dashboard\/settings\/addons-env"><input type="hidden" name="_csrf" value="[^"]*"\/><input type="hidden" name="_back" value="policies"\/>/);
    const saved = await admin.post('/dashboard/settings/addons-env', { _back: 'policies', HUNG_AFTER_MINUTES: '15' });
    assert.equal(new URL(saved.location, web.base).pathname, '/dashboard/settings/policies', 'back to its page');
    assert.match(messageOf(saved), /Saved to \.env: HUNG_AFTER_MINUTES\./);
    assert.match(here, /<h3 id="section-policies">Policies<\/h3>[\s\S]*?data-setting="NOTIFICATIONS"/);
    assert.match(policies.text, /href="\/dashboard\/settings\/addons-env#section-policies">This environment › Add-ons here/);
    // what it is, in parts (its manifest's details), its brief as the intro; what it reads in a model
    assert.match(policies.text, /<p class="dash-intro">Who does each task, by when, and who is told\.<\/p>/);
    assert.match(policies.text, /<dl class="integration-parts"><dt>What a policy is<\/dt>[\s\S]*?<dt>When<\/dt><dd><ul><li>/);
    assert.match(policies.text, /<h3>What it reads in a model \(\d+\)<\/h3><p class="integration-attributes"><code>owf:policy<\/code>/);
    // an add-on with no parts: its paragraph, as before
    assert.match((await admin.get('/dashboard/settings/messaging')).text, /<p class="dash-intro">[^<]{80,}<\/p>/);
    // a setting another area of this environment has is not repeated: AI_ACCESS is Sign-in and security's
    assert.ok(!here.includes('data-setting="AI_ACCESS"'), 'AI_ACCESS once, on Sign-in and security');
    assert.ok(here.includes('data-setting="AI_GUIDE"'));
    // email is this environment's (Email); SECURITY_POLICY is no longer offered (it still works in .env)
    for (const name of ['EMAIL', 'SECURITY_POLICY'])
        assert.ok(!policies.text.includes(`data-setting="${name}"`), `not on Policies: ${name}`);
    assert.ok((await admin.get('/dashboard/settings/email')).text.includes('data-setting="EMAIL"'), 'email: its own area');
    assert.match(policies.text, />on</);
    // the policies are Design's: a link there, not a list
    assert.ok(policies.text.includes('href="/dashboard/design#policies"'), 'its policies: in Design');
    assert.doesNotMatch(policies.text, /<dt>Policies<\/dt>/, 'no list of them here');
    // how the notifications go out: the delegate's notify, or kept
    assert.match(policies.text, /<h3>Notifications<\/h3>[\s\S]*?class="dash-badge[^"]*">(sent|kept)</);
    assert.ok(!(await admin.get('/dashboard/settings/application')).text.includes('data-setting="NOTIFICATIONS"'), 'not the server\'s');
    const res = await admin.post('/dashboard/settings/addons-env', { NOTIFICATIONS: 'record' });
    assert.match(messageOf(res), /Saved to \.env: NOTIFICATIONS\./);
    assert.match(envText(), /^NOTIFICATIONS=record$/m);
    // its doc page, in a new tab: on its area and its card
    assert.match(policies.text, /<a class="integration-docs" href="https:\/\/bpmnserver\.github\.io\/bpmn-server\/add-ons\/policies\/" target="_blank" rel="noopener">/);
    assert.match(cardOf((await admin.get('/dashboard/settings')).text, 'modeling'), /href="https:\/\/bpmnserver\.github\.io\/bpmn-server\/add-ons\/[\w-]+\/" target="_blank"/);
    // its card says what it is in a few words, before the models using it
    assert.match(cardOf((await admin.get('/dashboard/settings')).text, 'policies'), /<p class="integration-brief">Who does each task, by when, and who is told\.<\/p>/);
    // Labels: a section of Model Options, its page before 3.8 leads there
    const labels = await admin.get('/dashboard/settings/labels');
    assert.equal(labels.status, 302);
    assert.match(labels.location, /^\/dashboard\/settings\/modeling/);
    // what were areas of their own before: Policies' now
    for (const [was, now] of [['notifications', 'policies'], ['assignment', 'policies'], ['notification', 'policies'], ['security', 'policies'], ['forms', 'modeling']]) {
        const old = await admin.get('/dashboard/settings/' + was);
        assert.equal(old.status, 301);
        assert.equal(old.location, '/dashboard/settings/' + now);
    }
});

// This environment's areas (docs/design/configuration-inventory.md §8): sign-in, keys, what runs here; the settings that
// decide a permission for everyone are not offered, and the overview says the effective configuration in plain words.
test('this environment: sign-in, keys and what runs here, each its area, with a warning for a combination that is not safe', async () => {
    const has = async (area, names) => {
        const page = (await admin.get('/dashboard/settings/' + area)).text;
        for (const name of names) assert.ok(page.includes(`data-setting="${name}"`), `${name} is on ${area}`);
        return page;
    };
    const secure = await has('secure', ['SESSION_SECRET', 'AI_ACCESS', 'REQUIRE_AUTHENTICATION', 'security']);
    // not offered (routes/integration.ts, NOT_OFFERED): they still work in .env
    for (const name of ['DISABLE_SIGNUP', 'SIGNUP_VERIFY_EMAIL', 'SIGNUP_GROUPS', 'ALLOW_INSECURE_NO_AUTH'])
        assert.ok(!secure.includes(`data-setting="${name}"`), `${name}: not offered`);
    assert.ok(!(await admin.get('/dashboard/settings/api')).text.includes('data-setting="API_SERVICE_TENANT_ID"'), 'the tenant: not offered');
    await has('keys', ['API_KEY', 'SECRETS_KEY', 'API_RATE_LIMIT']);
    await has('runs', ['SCRIPT_SANDBOX', 'TIMERS']);
    await has('environment', ['APP_ENV', 'SERVE', 'SITE_NAME']);
    await has('advanced', ['ENGINE_TIMEOUT_MS', 'LOCK_STALE_AFTER_MS', 'API_TRACE', 'BODY_LIMIT']);
    // these take a right from everyone (the roles' table says what is left): shown, changed in .env only
    // (ENFORCE_SECURITY is Security policies' row, read only when it is false: below)
    for (const name of ['DISABLE_ADMIN', 'DISABLE_DESIGN', 'READ_ONLY']) {
        const row = secure.split(`data-setting="${name}"`)[1]?.split('</tr>')[0] ?? '';
        assert.match(row, /in \.env only: it takes a right from everyone/, `${name}: shown, read only`);
        assert.ok(!row.includes(`name="${name}"`), `${name}: no field`);
    }
    const res = await admin.post('/dashboard/settings/secure', { DISABLE_ADMIN: 'true' });
    assert.match(messageOf(res), /Nothing saved\. .*DISABLE_ADMIN.*not changed here/, 'nor by posting it');
    // no .env setting on a project area: each is this environment's
    // (an add-on's page shows its own too, saved through Add-ons here: above)
    for (const area of ['contract', 'application', 'connectors', 'roles', 'modeling', 'itemsync'])
        assert.doesNotMatch((await admin.get('/dashboard/settings/' + area)).text, /data-setting=/, `no .env setting on ${area}`);
    // and they are not on the project's areas
    const models = (await admin.get('/dashboard/settings/models')).text;
    assert.ok(!models.includes('data-setting="SCRIPT_SANDBOX"'), "what a model may run is this environment's");
    const application = (await admin.get('/dashboard/settings/application')).text;
    assert.ok(!application.includes('data-setting="READ_ONLY"'));

    // the overview's summary: this server signs people in, so it is not the open one
    const overview = (await admin.get('/dashboard/settings')).text;
    const at = overview.indexOf('id="secure"');
    const card = overview.slice(at, at + 900);
    assert.match(card, /Sign-in: required/, 'it says who may reach it');
    assert.doesNotMatch(card, /anyone reaching this server administers it/, 'no warning: sign-in is required here');
});

// Settings that are one thing (routes/integration.ts, COMPOSITES): Database, HTTPS and Security policies, each one row
// with its own fields, saved as the variables they are; All settings, every one of this environment on one page.
test('Database, HTTPS and Security policies: one row each, saved as their variables; All settings on one page', async () => {
    const { compositeFields, compositeView } = await import('bpmn-web');
    // the fields, as the variables
    // DATABASE, whatever the kind; MONGO_DB_URL and MONGO_DB_NAME, its old names, cleared
    const old = { MONGO_DB_URL: '', MONGO_DB_NAME: '' };
    assert.deepEqual(compositeFields({ 'database:kind': 'sqlite', 'database:file': './data/x.sqlite', MONGO_DB_URL: 'mongodb://h/db' }).body,
        { 'database:kind': 'sqlite', 'database:file': './data/x.sqlite', DATABASE: 'sqlite:./data/x.sqlite', ...old });
    assert.deepEqual(compositeFields({ 'database:kind': 'memory' }).body, { 'database:kind': 'memory', DATABASE: 'memory', ...old });
    assert.deepEqual(compositeFields({ 'database:kind': 'mongodb', MONGO_DB_URL: 'mongodb://h/db' }).body, { 'database:kind': 'mongodb', DATABASE: 'mongodb://h/db', ...old });
    assert.equal(compositeFields({ 'database:kind': 'mongodb', MONGO_DB_URL: 'mongodb://h:27017', MONGO_DB_NAME: 'app' }).body.DATABASE, 'mongodb://h:27017/app', 'its name, in the address');
    assert.match(compositeFields({ 'database:kind': 'mongodb', MONGO_DB_URL: '' }, { DATABASE: 'sqlite:./x' }).problems[0], /MongoDB needs its address/);
    assert.deepEqual(compositeFields({ 'database:kind': 'mongodb', MONGO_DB_URL: '' }).problems, [], 'none in .env, none given: nothing changes');
    assert.match(compositeFields({ 'database:kind': 'sqlite', 'database:file': '' }).problems[0], /SQLite needs its file/);
    assert.deepEqual(compositeFields({ 'https:shown': '1', SSL_CERT_PATH: 'c', SSL_KEY_PATH: 'k' }).body, { 'https:shown': '1', HTTPS: '', SSL_CERT_PATH: '', SSL_KEY_PATH: '' },
        'off: its files cleared (set, they are HTTPS on)');
    assert.deepEqual(compositeFields({ 'https:shown': '1', HTTPS: 'true', SSL_CERT_PATH: 'c', SSL_KEY_PATH: 'k' }).body, { 'https:shown': '1', HTTPS: '', SSL_CERT_PATH: 'c', SSL_KEY_PATH: 'k' },
        'on: the files, HTTPS=true (its old way) cleared');
    assert.match(compositeFields({ 'https:shown': '1', HTTPS: 'true', SSL_CERT_PATH: 'c' }).problems[0], /certificate file and its key file/);
    assert.equal(compositeFields({ 'security:kind': 'default' }).body.SECURITY_POLICY, 'default');
    assert.equal(compositeFields({ 'security:kind': 'none' }).body.SECURITY_POLICY, 'off');
    assert.equal(compositeFields({ 'security:kind': 'models' }).body.SECURITY_POLICY, '');
    assert.match(compositeFields({ 'security:kind': 'off' }).problems[0], /Security policies:/, 'the rules off: in .env only');
    // what each says it is now
    const row = (name, value, more = {}) => ({ name, value, fileValue: value, source: value ? '.env' : 'default', editable: true, ...more });
    assert.equal(compositeView('database', [row('DATABASE', 'sqlite:./d.sqlite'), row('MONGO_DB_URL', ''), row('MONGO_DB_NAME', '')]).now, 'SQLite · ./d.sqlite');
    assert.equal(compositeView('database', [row('DATABASE', ''), row('MONGO_DB_URL', 'mongodb://h:1/x'), row('MONGO_DB_NAME', 'y')]).now, 'MongoDB · mongodb://h:1/x · y');
    assert.match(compositeView('https', [row('HTTPS', ''), row('SSL_CERT_PATH', ''), row('SSL_KEY_PATH', '')]).now, /^off \(default\)/);
    const off = compositeView('security', [row('SECURITY_POLICY', 'default'), row('ENFORCE_SECURITY', 'false', { editable: false })]);
    assert.equal(off.kind, 'off');
    assert.equal(off.editable, false, 'the rules off: read only here');

    // the pages: one row for each, its variables named, its members no row of their own
    const environment = (await admin.get('/dashboard/settings/environment')).text;
    assert.match(environment, /<tr class="integration-composite" data-setting="https" data-composite="https"/);
    assert.match(environment, /<code>HTTPS · SSL_CERT_PATH · SSL_KEY_PATH<\/code>/);
    for (const name of ['HTTPS', 'SSL_CERT_PATH', 'SSL_KEY_PATH']) assert.ok(!environment.includes(`data-setting="${name}"`), `${name}: in HTTPS's row`);
    assert.match((await admin.get('/dashboard/settings/database')).text, /data-setting="database"[\s\S]*?<code>DATABASE · MONGO_DB_URL · MONGO_DB_NAME<\/code>/);
    const secure = (await admin.get('/dashboard/settings/secure')).text;
    assert.match(secure, /data-setting="security"[\s\S]*?name="security:kind" value="models" checked/);
    // saved as the variables
    let res = await admin.post('/dashboard/settings/environment', { 'https:shown': '1', HTTPS: 'true', SSL_CERT_PATH: '/etc/ssl/a.pem', SSL_KEY_PATH: '/etc/ssl/a.key' });
    assert.match(messageOf(res), /Saved to \.env: .*SSL_CERT_PATH/);
    assert.doesNotMatch(envText(), /^HTTPS=/m, 'the files say it is on');
    assert.match(envText(), /^SSL_CERT_PATH=\/etc\/ssl\/a\.pem$/m);
    res = await admin.post('/dashboard/settings/environment', { 'https:shown': '1', HTTPS: 'true', SSL_CERT_PATH: '', SSL_KEY_PATH: '' });
    assert.match(messageOf(res), /Nothing saved\. HTTPS: on, it needs its certificate file and its key file/);
    res = await admin.post('/dashboard/settings/environment', { 'https:shown': '1' });
    assert.doesNotMatch(envText(), /^(HTTPS|SSL_CERT_PATH)=/m, 'off: its files cleared');
    res = await admin.post('/dashboard/settings/secure', { 'security:kind': 'default' });
    assert.match(envText(), /^SECURITY_POLICY=default$/m);
    res = await admin.post('/dashboard/settings/secure', { 'security:kind': 'models' });
    assert.doesNotMatch(envText(), /^SECURITY_POLICY=/m);

    // All settings: every one of this environment, under its area, with the filters; a setting not offered is not there
    const all = await admin.get('/dashboard/settings/all?q=port');
    assert.equal(all.status, 200, why(all));
    for (const area of ['Environment', 'Database', 'Sign-in and security', 'Keys', 'Email', 'Advanced', 'Add-ons here › Policies'])
        assert.ok(all.text.includes(`<section class="integration-section" data-section="${area}">`), `All settings: ${area}`);
    for (const name of ['SITE_PROFILE', 'APP_ENV', 'API_KEY', 'SMTP_URL', 'LOCK_MAX_TRIES', 'NOTIFICATIONS']) assert.ok(all.text.includes(`data-setting="${name}"`), `All settings: ${name}`);
    assert.ok(!all.text.includes('data-setting="DISABLE_SIGNUP"'), 'not offered: not on All settings either');
    assert.match(all.text, /<button class="integration-chip is-on" type="button" data-show="all" aria-pressed="true">All<\/button>/);
    assert.match(all.text, /class="form-control input-sm integration-filter-text" type="search" value="port"/, 'the search asked for, in its field');
    res = await admin.post('/dashboard/settings/all', { LOCK_MAX_TRIES: '7' });
    assert.match(messageOf(res), /Saved to \.env: LOCK_MAX_TRIES\./);
    assert.equal(new URL(res.location, web.base).pathname, '/dashboard/settings/all');
    // every page has the areas on its side, and the search
    for (const page of [all.text, secure, (await admin.get('/dashboard/settings')).text]) {
        assert.match(page, /<nav class="settings-side" aria-label="Settings areas"><form class="settings-find" method="get" action="\/dashboard\/settings\/all"/);
        assert.match(page, /href="\/dashboard\/settings\/all"><span>All settings<\/span><span class="settings-count">\d+<\/span>/);
    }
    // a value not set says what it is then
    assert.match(environment, /data-setting="PORT"[\s\S]*?<span class="dash-muted">3000 \(default\)<\/span>|data-setting="PORT"[\s\S]*?<code>\d+<\/code>/);
});

// What each role may do, on the Security area (routes/integration.ts, rolePermissions): the server's own groups, the
// application's roles, and the restrictions that take a right from everyone.
test('Roles and permissions lists what each role may do, and what a restriction takes from everyone', async () => {
    const { rolePermissions } = await import('bpmn-web');

    // as this server runs: sign-in required, nothing disabled
    const now = rolePermissions(['Employee', 'Manager', 'ADMIN']);
    assert.deepEqual(now.permissions.map(p => p.id), ['user', 'designer', 'administrator'], 'the three columns');
    const row = (name) => now.roles.find(r => r.name === name);
    // PUBLIC (not signed in) and User (the catch-all) and SYSTEM are always rows; then the application's
    assert.deepEqual(now.roles.map(r => r.name), ['PUBLIC', 'User', 'SYSTEM', 'Employee', 'Manager', 'ADMIN']);
    assert.deepEqual(row('PUBLIC').has, { user: false, designer: false, administrator: false }, 'not signed in: nothing');
    assert.equal(row('User').has.user, true, 'anyone signed in');
    assert.equal(row('User').has.administrator, false);
    assert.equal(row('SYSTEM').has.administrator, true, 'the server itself');
    assert.equal(row('Employee').has.administrator, false, "an application's role holds nothing more by default");
    assert.equal(row('ADMIN').has.administrator, true, 'a name this server matches on');
    assert.ok(row('ADMIN').byDefault.includes('administrator'), 'by default, because of its name');
    // every row is editable, the server's own included: a tick decides it either way
    assert.ok(now.roles.every(r => r.editable), 'every row can be changed');

    // what the contract says wins over the default, in both directions
    const granted = rolePermissions(['Manager', 'ADMIN'],
        new Map([['Manager', ['user', 'designer']], ['ADMIN', ['user']]]));
    const g = (name) => granted.roles.find(r => r.name === name);
    assert.equal(g('Manager').has.designer, true, 'given to a role whose name says nothing');
    assert.equal(g('ADMIN').has.administrator, false, 'and taken from one whose name would have given it');

    // a restriction takes the right from everyone, administrators included, and says which setting did it
    const was = { a: process.env.DISABLE_ADMIN, r: process.env.READ_ONLY, q: process.env.REQUIRE_AUTHENTICATION };
    try {
        process.env.DISABLE_ADMIN = 'true';
        process.env.READ_ONLY = 'true';
        const off = rolePermissions(['Employee', 'ADMIN']);
        assert.ok(off.restrictions.some(w => w.includes('DISABLE_ADMIN')), 'the restriction is named');
        // the column is off for every role, the name-matched ones included, and says which setting did it
        assert.equal(off.permissions.find(p => p.id === 'administrator').off, 'DISABLE_ADMIN');
        assert.equal(off.roles.find(r => r.name === 'ADMIN').has.administrator, false, 'not even ADMIN');

        // no sign-in: everyone is an administrator, shown as a role of its own so it is not invisible
        process.env.DISABLE_ADMIN = ''; process.env.READ_ONLY = '';
        process.env.REQUIRE_AUTHENTICATION = 'false';
        const open = rolePermissions([]);
        // what the server does today: anyone reaching it is an administrator. Said as it is, with a warning.
        assert.equal(open.roles.find(r => r.name === 'PUBLIC').has.administrator, true);
        assert.ok(open.restrictions.some(w => w.includes('REQUIRE_AUTHENTICATION')), 'and it is called out');
    } finally {
        process.env.DISABLE_ADMIN = was.a ?? ''; process.env.READ_ONLY = was.r ?? '';
        process.env.REQUIRE_AUTHENTICATION = was.q ?? '';
    }

    // and Roles and permissions draws it; Sign-in and security does not
    assert.doesNotMatch((await admin.get('/dashboard/settings/secure')).text, /What each role is allowed to do/);
    const page = (await admin.get('/dashboard/settings/roles')).text;
    assert.match(page, /What each role is allowed to do/);
    // the server's own rows, then this application's; a checkbox where the row may be changed
    for (const row of ['PUBLIC', 'User', 'SYSTEM', 'Employee', 'Manager'])
        assert.match(page, new RegExp(`data-role="${row}"`), `${row} is a row`);
    // every cell is a checkbox: the application's roles and the server's own rows alike
    assert.match(page, /name="may:Manager:designer"/, "an application's role is editable");
    assert.match(page, /name="may:SYSTEM:administrator"/, "and so are the server's own rows");
    assert.match(page, /name="may:PUBLIC:user"/, 'PUBLIC too');
    assert.match(page, /name="may:Manager:user"/, 'the User column as well');
});

// Saving the table: every tick is kept, the server's own rows included, and the page cannot lock its administrator out.
test('the permissions table saves every row, and refuses to leave nobody an administrator', async () => {
    const page = (await admin.get('/dashboard/settings/roles')).text;
    const csrf = /name="_csrf" value="([^"]+)"/.exec(page)[1];
    const post = (form) => admin.post('/dashboard/settings/secure/permissions', { _csrf: csrf, ...form });
    const rolesOf = () => {
        const file = path.join(web.definitionsPath, 'app-contract.json');
        return Object.fromEntries((JSON.parse(fs.readFileSync(file, 'utf8')).roles ?? [])
            .map(r => [r.name, r.permissions ?? []]));
    };

    // a tick on each kind of row: the server's own (SYSTEM, PUBLIC, User) and the application's
    await post({
        'may:SYSTEM:user': 'on', 'may:SYSTEM:designer': 'on', 'may:SYSTEM:administrator': 'on',
        'may:User:user': 'on', 'may:Manager:user': 'on', 'may:Manager:designer': 'on',
    });
    const saved = rolesOf();
    assert.deepEqual(saved.SYSTEM, ['user', 'designer', 'administrator'], "the server's own rows are saved too");
    assert.deepEqual(saved.User, ['user']);
    assert.deepEqual(saved.PUBLIC, [], 'unticked is a decision, not a silence');
    assert.deepEqual(saved.Manager, ['user', 'designer'], 'the User column is saved, not dropped');

    // nobody left to administer it: refused, and nothing written
    const before = JSON.stringify(rolesOf());
    const refused = await post({ 'may:Manager:user': 'on' });
    assert.match(decodeURIComponent(refused.location), /at least one role must be an administrator/);
    assert.match(refused.location, /^\/dashboard\/settings\/roles\?/, 'back to Roles and permissions, where the table is');
    assert.equal(JSON.stringify(rolesOf()), before, 'nothing was written');
});

test('Settings\' areas as a tree (ui/tree.js, B54): each group, its areas, an area\'s sections; the plain links kept without it', async () => {
  const page = await admin.get('/dashboard/settings');
  assert.equal(page.status, 200);
  const data = page.text.match(/id="settings-tree"[^>]*data-tree="([^"]*)"/);
  assert.ok(data, 'the tree\'s data on the page');
  const nodes = JSON.parse(data[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  assert.ok(nodes.length && nodes.every(g => g.id.startsWith('group:') && g.children.length), 'groups, each with its areas');
  assert.ok(nodes.flatMap(g => g.children).every(p => p.href === '/dashboard/settings/' + p.id), 'each area its page');
  assert.match(page.text, /mountTree/);
  assert.match(page.text, /class="settings-nav-item"/, 'the links without the tree');
  assert.equal((await admin.get('/ui/tree.js')).status, 200);
});

// Fewer settings (runtime/siteSettings.ts): an old name the site still sets is shown, read only, with what replaces it;
// setting the new one takes the old one out of .env.
test('an old name in .env: shown with its new name, read only; the new name saved takes it out', async () => {
    const before = envText();
    try {
        fs.writeFileSync(web.envFile, before + 'EMAIL_ENABLE=false\nSMTP_HOST=mail.example\n');
        const page = (await admin.get('/dashboard/settings/email')).text;
        assert.match(page, /data-setting="EMAIL"/);
        assert.match(page, /data-setting="EMAIL_ENABLE"[\s\S]*?EMAIL_ENABLE: its old name, still read/);
        assert.match(page, /data-setting="SMTP_HOST"/, 'each old name set: shown');
        assert.ok(!page.includes('data-setting="SMTP_PORT"'), 'one not set: not shown');
        assert.ok(!/name="EMAIL_ENABLE"/.test(page), 'read only: no field');
        const res = await admin.post('/dashboard/settings/email', { EMAIL: 'log' });
        assert.match(messageOf(res), /Saved to \.env: .*EMAIL/);
        assert.match(envText(), /^EMAIL=log$/m);
        assert.doesNotMatch(envText(), /^EMAIL_ENABLE=/m, 'its old name taken out');
        assert.match(envText(), /^SMTP_HOST=mail\.example$/m, "another setting's old name: kept");
    }
    finally { fs.writeFileSync(web.envFile, before); }
});
