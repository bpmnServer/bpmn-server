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
        for (const id of ['contract', 'roles', 'application', 'connectors', 'api', 'models'])
            assert.ok(res.text.includes(`<a class="integration-card" href="/dashboard/settings/${id}" id="${id}">`), `${who.userName} sees ${id}`);
        // an add-on's card: whether it is on (read only), its title linking to its area, where it is turned on or off;
        // Extended Forms is part of Model Options, and AI Agents an add-on
        for (const id of ['policies', 'labels', 'modeling', 'ai'])
            assert.match(res.text, new RegExp(`<div class="integration-card" id="${id}" data-addon="${id}"><h2><span class="integration-state is-on"[^>]*>●</span><a href="/dashboard/settings/${id}">`), `${who.userName} sees ${id}`);
        assert.ok(!res.text.includes('data-addon="forms"'), 'Extended Forms: no card of its own');
        // by subject: each group its areas and the add-ons that go with them (routes/integration.ts, SETTINGS_GROUPS)
        const group = id => res.text.split(`<h2 class="integration-group" id="${id}">`)[1]?.split('<h2 class="integration-group"')[0] ?? '';
        const ids = html => [...html.matchAll(/class="integration-card"[^>]* id="([^"]+)"/g)].map(m => m[1]);
        assert.deepEqual(ids(group('group-application')), ['contract', 'application', 'connectors', 'api', 'messaging', 'endpoints', 'itemsync']);
        // the server's own Security area (id="secure") and the Policies add-on (allow and deny, the security tables) together
        assert.deepEqual(ids(group('group-access')), ['roles', 'secure', 'policies']);
        assert.deepEqual(ids(group('group-modeling')), ['models', 'modeling', 'labels', 'ai']);
        assert.ok(res.text.includes('<h2 class="integration-group" id="group-access">Resources and access</h2>'));
        assert.ok(group('group-access').includes('<a href="/dashboard/settings/policies">Policies</a><span class="integration-tag">add-on</span>'), 'an add-on says so');
        // a card says what its area is, in a few words; what it has is on its page (the delegate's name: below)
        assert.doesNotMatch(res.text, /data-setting=/, 'no settings on the overview');
        assert.ok(!res.text.includes(API_KEY), 'the service key is not shown');
        // a point's page: what it has, its main settings, the rest under More settings
        const app = await who.get('/dashboard/settings/application');
        assert.equal(app.status, 200, why(app));
        assert.match(app.text, /<code>(TestDelegate|AppDelegate)<\/code>/);
        assert.match(app.text, /data-setting="APP_ENV"[\s\S]*<summary>More settings \(1\)<\/summary>[\s\S]*data-setting="APP_ENV_LABEL"/);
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
    const res = await designer.post('/dashboard/settings/models', { FORM_RULES: 'false' });
    assert.equal(res.status, 302, why(res));
    assert.match(messageOf(res), /Saved to \.env: FORM_RULES\. It applies when the server restarts/);
    // the Model History add-on's own setting, in its area
    const history = await designer.post('/dashboard/settings/modeling', { MODEL_HISTORY: '' });
    assert.match(messageOf(history), /Saved to \.env: MODEL_HISTORY\./);
    const text = envText();
    assert.match(text, /^FORM_RULES=false$/m);
    assert.doesNotMatch(text, /MODEL_HISTORY/, 'emptied: back to its default');
    assert.match(text, /# the server's settings/, 'the rest of .env is kept');
    assert.ok(fs.readFileSync(web.envFile + '.bak', 'utf8').includes('FORM_RULES=false'), 'the one before is kept');
    assert.equal(process.env.FORM_RULES, undefined, 'the running server is unchanged until it restarts');
    assert.equal(new URL(res.location, web.base).pathname, '/dashboard/settings/models', 'back to its page');
    const page = (await designer.get('/dashboard/settings/models')).text;
    assert.match(page, /data-setting="FORM_RULES"[\s\S]*?restart to apply/);
});

test('a designer may not change an administrator\'s setting, even by posting it', async () => {
    const before = envText();
    const res = await designer.post('/dashboard/settings/secure', { SCRIPT_SANDBOX: 'true' });
    assert.match(messageOf(res), /Nothing saved\. .*SCRIPT_SANDBOX.*not changed here/);
    assert.equal(envText(), before);
    assert.equal((await staff.post('/dashboard/settings/models', { FORM_RULES: 'true' })).status, 403);
});

test('an administrator: values checked against the schema; a secret generated, never shown; the environment\'s left alone', async () => {
    let res = await admin.post('/dashboard/settings/secure', { API_RATE_LIMIT: 'lots' });
    assert.match(messageOf(res), /Nothing saved\. .*API_RATE_LIMIT.*a number/);

    res = await admin.post('/dashboard/settings/connectors', { 'generate:SECRETS_KEY': 'on' });
    assert.match(messageOf(res), /Saved to \.env: SECRETS_KEY/);
    const key = envText().match(/^SECRETS_KEY=([0-9a-f]+)$/m)?.[1];
    assert.equal(key?.length, 48, envText());
    assert.ok(!(await admin.get('/dashboard/settings/connectors')).text.includes(key), 'the new key is not shown');

    // API_KEY is the environment's here (not in .env): shown as set, not changed
    const page = (await admin.get('/dashboard/settings/secure')).text;
    assert.match(page, /data-setting="API_KEY"[\s\S]*?set outside \.env/);
    res = await admin.post('/dashboard/settings/secure', { API_KEY: 'another-key-of-at-least-24-chars' });
    assert.match(messageOf(res), /Nothing saved\. .*API_KEY.*not changed here/);
    assert.doesNotMatch(envText(), /^API_KEY=/m);

    assert.equal((await admin.post('/dashboard/settings/nowhere', {})).status, 404);
    assert.equal((await admin.get('/dashboard/settings/nowhere')).status, 404);
});

const cardOf = (page, name) => page.split(`data-addon="${name}">`)[1].split('Set up')[0];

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
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')).addOns.sort(), ['ai', 'forms', 'labels', 'modeling']);
    assert.match(await area(), />on<[\s\S]*?restart to apply[\s\S]*?Turn on/);
    // and on again: the file's other settings kept; a part's name of before 3.8 is Policies
    fs.writeFileSync(web.appConfigFile, JSON.stringify({ addOns: ['security'], mine: 1 }));
    res = await admin.post('/dashboard/settings/add-ons/labels', { on: 'true' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['policies', 'labels'] });
    fs.writeFileSync(web.appConfigFile, JSON.stringify({ addOns: [], mine: 1 }));
    res = await admin.post('/dashboard/settings/add-ons/policies', { on: 'true' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['policies'] });
    assert.doesNotMatch(await area(), /restart to apply/, 'as the server runs: nothing to restart for');
    assert.equal((await admin.post('/dashboard/settings/add-ons/nothing', { on: 'true' })).status, 404);
    // all at once, as before (an application's own page may post it)
    res = await admin.post('/dashboard/settings/add-ons', { 'addon:policies': 'on' });
    assert.deepEqual(JSON.parse(fs.readFileSync(web.appConfigFile, 'utf8')), { mine: 1, addOns: ['policies'] });
});

test('each add-on its own area: its manifest\'s settings, on or off, what it has', async () => {
    await admin.get('/dashboard/settings');
    const policies = await admin.get('/dashboard/settings/policies');
    assert.equal(policies.status, 200, why(policies));
    for (const name of ['NOTIFICATIONS', 'EMAIL_ENABLE', 'SECURITY_POLICY', 'RULES_POLL_SECONDS', 'HUNG_AFTER_MINUTES'])
        assert.ok(policies.text.includes(`data-setting="${name}"`), `the Policies add-on's ${name}`);
    assert.match(policies.text, />on</);
    assert.match(policies.text, /<dt>Policies<\/dt>/, 'its policies');
    assert.match(policies.text, /<dt>Delivered by<\/dt>/, 'and the notifications they send');
    assert.ok(!(await admin.get('/dashboard/settings/application')).text.includes('data-setting="NOTIFICATIONS"'), 'not the server\'s');
    const res = await admin.post('/dashboard/settings/policies', { NOTIFICATIONS: 'record' });
    assert.match(messageOf(res), /Saved to \.env: NOTIFICATIONS\./);
    assert.match(envText(), /^NOTIFICATIONS=record$/m);
    // its doc page, in a new tab: on its area and its card
    assert.match(policies.text, /<a class="integration-docs" href="https:\/\/bpmnserver\.github\.io\/bpmn-server\/add-ons\/policies\/" target="_blank" rel="noopener">/);
    assert.match(cardOf((await admin.get('/dashboard/settings')).text, 'labels'), /href="https:\/\/bpmnserver\.github\.io\/bpmn-server\/add-ons\/labels\/" target="_blank"/);
    // its card says what it is in a few words, before the models using it
    assert.match(cardOf((await admin.get('/dashboard/settings')).text, 'policies'), /<p class="integration-brief">How work is performed: who does a task, by when, who is told, what happens when it is late, and who may see and do what\.<\/p>/);
    // an add-on with no settings of its own still has its area
    assert.match((await admin.get('/dashboard/settings/labels')).text, /No settings of its own/);
    // what were areas of their own before: Policies' now
    for (const [was, now] of [['notifications', 'policies'], ['assignment', 'policies'], ['notification', 'policies'], ['security', 'policies'], ['forms', 'modeling']]) {
        const old = await admin.get('/dashboard/settings/' + was);
        assert.equal(old.status, 301);
        assert.equal(old.location, '/dashboard/settings/' + now);
    }
});

// The Security area (docs/design/security-profiles.md, the brief's four sections): the settings that were spread over
// the other areas or were only in .env, and the effective configuration said in plain words.
test('the Security area: the three questions, with a warning for a combination that is not safe', async () => {
    const page = (await admin.get('/dashboard/settings/secure')).text;
    // who may reach it, what each may do, the credentials that are not people, what a model may run
    for (const name of ['SESSION_SECRET', 'DISABLE_SIGNUP', 'API_KEY', 'AI_ACCESS', 'SCRIPT_SANDBOX',
        'TIMERS', 'DEMO_MODE'])
        assert.ok(page.includes(`data-setting="${name}"`), `${name} is on the Security page`);
    // what a role is allowed to do is the table's, and these decide it for everyone: not offered as settings here
    for (const name of ['DISABLE_ADMIN', 'DISABLE_DESIGN', 'READ_ONLY', 'ENFORCE_SECURITY',
        'REQUIRE_AUTHENTICATION', 'ALLOW_INSECURE_NO_AUTH', 'SECURITY_POLICY'])
        assert.ok(!page.includes(`data-setting="${name}"`), `${name} is not offered here`);
    // and they are no longer on the areas they were spread over
    const models = (await admin.get('/dashboard/settings/models')).text;
    assert.ok(!models.includes('data-setting="SCRIPT_SANDBOX"'), "what a model may run is the Security area's");
    const application = (await admin.get('/dashboard/settings/application')).text;
    assert.ok(!application.includes('data-setting="READ_ONLY"'), "what people may do is the Security area's");

    // the overview's summary: this server signs people in, so it is not the open one
    const overview = (await admin.get('/dashboard/settings')).text;
    const at = overview.indexOf('id="secure"');
    const card = overview.slice(at, at + 900);
    assert.match(card, /Sign-in required/, 'it says who may reach it');
    assert.doesNotMatch(card, /anyone reaching this server administers it/, 'no warning: sign-in is required here');
});

// What each role may do, on the Security area (routes/integration.ts, rolePermissions): the server's own groups, the
// application's roles, and the restrictions that take a right from everyone.
test('the Security area lists what each role may do, and what a restriction takes from everyone', async () => {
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

    // and the page draws it
    const page = (await admin.get('/dashboard/settings/secure')).text;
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
test('the Security table saves every row, and refuses to leave nobody an administrator', async () => {
    const page = (await admin.get('/dashboard/settings/secure')).text;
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
    assert.equal(JSON.stringify(rolesOf()), before, 'nothing was written');
});
