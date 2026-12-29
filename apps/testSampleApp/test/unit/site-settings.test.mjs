// @features: settings
// Fewer settings to write (runtime/siteSettings.ts): a site's profile gives its settings, old names are still read, and
// what follows from other settings is worked out; a value the site sets always wins.
import test from 'node:test';
import assert from 'node:assert/strict';

const { applySiteSettings, givenBy, oldNamesInUse, forgetSiteSettings, PROFILES, smtpParts } =
  await import('../../../../packages/bpmn-web/dist/runtime/siteSettings.js');
const run = env => { forgetSiteSettings(); const problems = applySiteSettings(env); return { env, problems }; };

test('a profile gives its settings their values; one the site sets wins; an unknown profile says so', () => {
  const { env, problems } = run({ SITE_PROFILE: 'try', SIGNUP_GROUPS: 'TRIAL' });
  assert.deepEqual(problems, []);
  assert.equal(env.GUEST_ACCESS, 'viewer');
  assert.equal(env.SIGNUP_VERIFY_EMAIL, 'true');
  assert.equal(env.REQUIRE_AUTHENTICATION, 'true');
  assert.equal(env.EMAIL_ENABLE, 'true');
  assert.equal(env.ENFORCE_SECURITY, 'true', "the try site's security rules on");
  assert.equal(env.SIGNUP_GROUPS, 'TRIAL', 'set: kept');
  assert.equal(givenBy('GUEST_ACCESS'), 'the profile (try)');
  assert.equal(givenBy('SIGNUP_GROUPS'), undefined);
  for (const name of Object.keys(PROFILES)) assert.deepEqual(run({ SITE_PROFILE: name }).problems, [], name);
  const unknown = run({ SITE_PROFILE: 'staging' });
  assert.match(unknown.problems[0], /SITE_PROFILE=staging is not a profile/);
  assert.equal(unknown.env.APP_ENV, undefined, 'none applied');
});

test('the catalog and production profiles: a production server refuses open settings (NODE_ENV from APP_ENV)', async () => {
  const { checkBootConfig } = await import('../../../../packages/bpmn-web/dist/runtime/bootConfig.js');
  const catalog = run({ SITE_PROFILE: 'catalog', SESSION_SECRET: 's' }).env;
  assert.deepEqual([catalog.READ_ONLY, catalog.TIMERS, catalog.SERVICE_TASKS, catalog.GUEST_ACCESS, catalog.NODE_ENV], ['true', 'false', 'false', 'true', 'production']);
  assert.deepEqual([catalog.SCRIPT_SANDBOX, catalog.SCRIPT_SANDBOX_SERVICES], ['on', 'false'], 'one for several: it and what it stands for');
  assert.deepEqual(checkBootConfig(catalog, { api: false, ui: true }).warnings, [], 'scripts sandboxed: no warning');
  assert.deepEqual(checkBootConfig(catalog, { api: false, ui: true }).errors, []);
  const open = run({ APP_ENV: 'production', REQUIRE_AUTHENTICATION: 'false', SESSION_SECRET: 's', API_KEY: 'k' }).env;
  assert.equal(givenBy('NODE_ENV'), 'APP_ENV');
  assert.match(checkBootConfig(open).errors.join(' '), /REQUIRE_AUTHENTICATION=false in production/);
  assert.equal(run({ APP_ENV: 'test' }).env.NODE_ENV, undefined, 'only production');
  assert.equal(run({ APP_ENV: 'production', NODE_ENV: 'development' }).env.NODE_ENV, 'development', 'set: kept');
});

test('one setting for several: AUTH, SIGNUP, EMAIL, SCRIPT_SANDBOX; set by the site, it wins over its old names', () => {
  const t = run({ AUTH: 'off-insecure', SIGNUP: 'verify', EMAIL: 'log', SCRIPT_SANDBOX: 'with-services' }).env;
  assert.deepEqual([t.REQUIRE_AUTHENTICATION, t.ALLOW_INSECURE_NO_AUTH, t.DISABLE_SIGNUP, t.SIGNUP_VERIFY_EMAIL, t.EMAIL_ENABLE, t.EMAIL_LOG, t.SCRIPT_SANDBOX_SERVICES],
    ['false', 'true', 'false', 'true', 'false', 'emails.log', 'true']);
  assert.equal(givenBy('REQUIRE_AUTHENTICATION'), 'AUTH');
  // the new name over its old one
  const both = run({ AUTH: 'on', REQUIRE_AUTHENTICATION: 'false' });
  assert.equal(both.env.REQUIRE_AUTHENTICATION, 'true');
  assert.deepEqual(Object.keys(oldNamesInUse()), ['REQUIRE_AUTHENTICATION']);
  // a value not one of them
  assert.match(run({ AUTH: 'maybe' }).problems[0], /AUTH=maybe is not one of on, off, off-insecure/);
  assert.equal(run({ EMAIL: 'log', EMAIL_LOG: 'mail.txt' }).env.EMAIL_LOG, 'mail.txt', 'its own file kept');
});

test("SCRIPT_SANDBOX's values, as the engine and the start's checks read them", async () => {
  const { runSetting } = await import('../../../../packages/bpmn-web/dist/runtime/runSettings.js');
  for (const [value, on] of [['on', true], ['with-services', true], ['true', true], ['off', false], ['false', false]])
    assert.equal(runSetting('SCRIPT_SANDBOX', { SCRIPT_SANDBOX: value }), on, value);
  assert.equal(runSetting('SCRIPT_SANDBOX_SERVICES', run({ SCRIPT_SANDBOX: 'on' }).env), false);
  assert.equal(runSetting('SCRIPT_SANDBOX_SERVICES', run({ SCRIPT_SANDBOX: 'with-services' }).env), true);
});

test("a profile's values give way to the site's own, under its new name or an old one", () => {
  const own = run({ SITE_PROFILE: 'try', REQUIRE_AUTHENTICATION: 'false', ALLOW_INSECURE_NO_AUTH: 'true' }).env;
  assert.deepEqual([own.REQUIRE_AUTHENTICATION, own.ALLOW_INSECURE_NO_AUTH], ['false', 'true'], 'the old names: kept');
  assert.equal(run({ SITE_PROFILE: 'try', SIGNUP: 'open' }).env.SIGNUP_VERIFY_EMAIL, 'false', 'the new name: kept');
});

test('renamed settings are still read, and said; the new name set wins', () => {
  const { env } = run({ CONNECTORS_KEY: 'k1', CATALOG_SITE_URL: 'https://catalog.example' });
  assert.deepEqual([env.SECRETS_KEY, env.CATALOG_URL], ['k1', 'https://catalog.example']);
  assert.deepEqual(oldNamesInUse(), { CONNECTORS_KEY: 'SECRETS_KEY', CATALOG_SITE_URL: 'CATALOG_URL' });
  assert.equal(givenBy('SECRETS_KEY'), 'CONNECTORS_KEY (its old name)');
  assert.equal(run({ CONNECTORS_KEY: 'old', SECRETS_KEY: 'new' }).env.SECRETS_KEY, 'new');
});

test('what follows from other settings: the database, the mail server, HTTPS, secure cookies', () => {
  assert.equal(run({ DATABASE: 'mongodb://db:27017/try' }).env.MONGO_DB_URL, 'mongodb://db:27017/try');
  assert.equal(run({ DATABASE: 'memory' }).env.MONGO_DB_URL, 'memory');
  assert.equal(run({ DATABASE: 'sqlite:./x.sqlite' }).env.MONGO_DB_URL, undefined);
  assert.equal(run({ DATABASE: 'mongodb://a/b', MONGO_DB_URL: 'mongodb://c/d' }).env.MONGO_DB_URL, 'mongodb://a/b', 'the new name wins');

  const mail = run({ SMTP_URL: 'smtps://sender%40example.com@smtp.gmail.com' }).env;
  assert.deepEqual([mail.SMTP_HOST, mail.SMTP_PORT, mail.SMTP_SECURE, mail.SMTP_USER], ['smtp.gmail.com', '465', 'true', 'sender@example.com']);
  assert.equal(mail.EMAIL_ENABLE, undefined, 'sent only when EMAIL=send says so');
  assert.deepEqual(smtpParts('smtp://mail.example:2525'), { SMTP_HOST: 'mail.example', SMTP_PORT: '2525', SMTP_SECURE: 'false' });
  const withPassword = run({ SMTP_URL: 'smtp://me:secret@mail.example' });
  assert.match(withPassword.problems[0], /password goes in SMTP_PASSWORD/);
  assert.equal(withPassword.env.SMTP_HOST, undefined, 'not used');
  assert.match(run({ SMTP_URL: 'mail.example' }).problems[0], /is not a mail server/);

  assert.equal(run({ SSL_CERT_PATH: 'c.pem', SSL_KEY_PATH: 'k.pem' }).env.HTTPS, 'true');
  assert.equal(run({ SSL_CERT_PATH: 'c.pem' }).env.HTTPS, undefined);
  assert.equal(run({ SITE_URL: 'https://try.example', APP_ENV: 'test' }).env.SECURE_COOKIES, 'true');
  assert.equal(run({ SITE_URL: 'https://try.example' }).env.SECURE_COOKIES, undefined, 'no environment declared: as before');
  assert.equal(run({ SITE_URL: 'https://try.example', APP_ENV: 'development' }).env.SECURE_COOKIES, undefined);
  assert.equal(run({ SITE_URL: 'http://localhost:3000' }).env.SECURE_COOKIES, undefined);
  assert.equal(run({ SITE_URL: 'https://try.example', APP_ENV: 'production', SECURE_COOKIES: 'false' }).env.SECURE_COOKIES, 'false', 'set: kept');
});

test('run again (start() does, after an application sets its defaults): what is still unset only', () => {
  forgetSiteSettings();
  const env = { SITE_PROFILE: 'catalog', AUTH: 'on' };
  applySiteSettings(env);
  env.TIMERS = 'true';            // the application's own
  applySiteSettings(env);
  assert.equal(env.TIMERS, 'true');
  assert.equal(env.READ_ONLY, 'true');
  assert.equal(env.REQUIRE_AUTHENTICATION, 'true');
});

test("the docs' table of profiles is the code's, and every setting a profile or an old name names is in the schema", async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync(new URL('../../../../docs/docs/settings.md', import.meta.url), 'utf8');
  const schema = JSON.parse(fs.readFileSync(new URL('../../../../packages/bpmn-web/settings/settings.schema.json', import.meta.url), 'utf8')).properties;
  for (const [name, p] of Object.entries(PROFILES)) {
    const row = '| `' + name + '` | ' + p.about + ' | ' + Object.entries(p.values).map(([k, v]) => '`' + k + '=' + v + '`').join(' ') + ' |';
    assert.ok(page.includes(row), `settings.md: the ${name} profile as the code has it:\n${row}`);
    for (const setting of Object.keys(p.values)) assert.ok(schema[setting], `${name}: ${setting} is a setting`);
  }
  assert.deepEqual(schema.SITE_PROFILE.enum, Object.keys(PROFILES));
  const { REPLACED, ONE_FOR_SEVERAL } = await import('../../../../packages/bpmn-web/dist/runtime/siteSettings.js');
  for (const name of Object.keys(ONE_FOR_SEVERAL)) assert.ok(schema[name], `${name} is a setting`);
  // the schema marks each old name the code reads as one (x-replaced-by: the setting, or the one that stands for it)
  for (const old of Object.keys(REPLACED)) assert.ok(schema[old]?.['x-replaced-by'], `${old}: x-replaced-by in the schema`);
});
