// @features: users
// GOOGLE_CLIENT_ID: sign in with Google (userAccess/google.ts). GUEST_ACCESS=viewer: visitors look; signing in lets them design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { startWebApp, why, FIXTURES, exitIfAlone } from '../support/webApp.mjs';

const CLIENT = 'test-client.apps.googleusercontent.com';
const SETTINGS = { GOOGLE_CLIENT_ID: CLIENT, GUEST_ACCESS: 'viewer', SIGNUP_GROUPS: 'DESIGNER' };
let web, User, google;

const source = fs.readFileSync(path.join(FIXTURES, 'leave-request.bpmn'), 'utf8');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
const save = (client, name) => client.request('POST', `/model/edit/${name}`, { json: { processId: name, bpmn: source, svg: SVG } });

/** Google's check, stood in for: a credential is the identity it names, as JSON; 'bad' is refused. */
const standIn = {
  async verify(credential) {
    if (credential === 'bad') throw Object.assign(new Error('The Google sign-in signature is wrong.'), { status: 401 });
    return JSON.parse(credential);
  },
};
const signIn = (client, identity) => client.request('POST', '/auth/google', { json: { credential: JSON.stringify(identity) } });

test.before(async () => {
  web = await startWebApp({ env: SETTINGS });
  const dist = new URL('../../../../packages/bpmn-web/dist/userAccess/', import.meta.url).href;
  ({ default: User } = await import(dist + 'models/User.js'));
  google = await import(dist + 'google.js');
  google.useGoogleVerifier(standIn);
});
test.after(async () => {
  google?.useGoogleVerifier(null);
  for (const key of Object.keys(SETTINGS)) delete process.env[key];
  await web?.stop();
  exitIfAlone();
});

test('the sign-in and sign-up pages offer Google only when GOOGLE_CLIENT_ID is set', async () => {
  const page = await web.client().get('/login');
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /accounts\.google\.com\/gsi\/client/);
  assert.ok(page.text.includes(JSON.stringify(CLIENT)));
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.match((await web.client().get('/signup')).text, /google-button/);
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    const plain = await web.client().get('/login');
    assert.doesNotMatch(plain.text, /accounts\.google\.com/);
    const client = web.client();
    await client.get('/login');
    assert.equal((await signIn(client, { subject: '1', email: 'a@gmail.com', name: 'A' })).status, 404);
  }
  finally { process.env.GOOGLE_CLIENT_ID = CLIENT; }
});

test('a viewer guest (GUEST_ACCESS=viewer) looks at everything a designer does, runs models and saves nothing', async () => {
  const visitor = web.client();
  const me = JSON.parse((await visitor.get('/ui/data/me')).text);
  assert.equal(me.guest, true);
  assert.equal(me.viewer, true);
  const list = await visitor.get('/model/list');
  assert.equal(list.status, 200, why(list));
  assert.equal((await visitor.get('/ui/data/workbench')).status, 200);
  const saved = await save(visitor, 'viewers-model');
  assert.equal(saved.status, 401, why(saved));
  assert.equal(saved.body.error.code, 'SIGN_IN');
  assert.ok(!fs.existsSync(path.join(web.definitionsPath, 'viewers-model.bpmn')));
  // running saves no model: a scenario's recording runs; a case asks them to sign in
  const run = await visitor.request('POST', '/model/test/start', { json: { processName: 'leave-request', data: {} } });
  assert.notEqual(run.status, 401, why(run));
  const started = await visitor.request('POST', '/ui/tasks/data/start', { json: { processName: 'leave-request' } });
  assert.equal(started.status, 401, why(started));
  // a form: to the sign-in page
  const form = await visitor.post('/model/new', { name: 'x' });
  assert.equal(form.status, 303, why(form));
  assert.match(form.headers.get('location'), /\/login$/);
  // settings still ask to sign in
  assert.match((await visitor.get('/dashboard/settings')).headers.get('location') ?? '', /\/login$/);
});

test('signing in with Google makes an account (SIGNUP_GROUPS), signs it in, and lets it design', async () => {
  const client = web.client();
  await client.get('/login');
  const res = await signIn(client, { subject: 'g-100', email: 'gtest.ann@gmail.com', name: 'Ann Lee' });
  assert.equal(res.status, 200, why(res));
  assert.equal(res.body.redirect, '/');
  const user = await User.findOne({ googleId: 'g-100' });
  assert.equal(user.userName, 'gtest.ann');
  assert.equal(user.email, 'gtest.ann@gmail.com');
  assert.equal(user.emailVerified, true);
  assert.equal(user.profile.name, 'Ann Lee');
  assert.deepEqual([...user.userGroups], ['DESIGNER']);
  assert.ok(!user.password, 'no password');
  const me = JSON.parse((await client.get('/ui/data/me')).text);
  assert.equal(me.userName, 'gtest.ann');
  assert.equal(me.guest, false);
  const saved = await save(client, 'anns-model');
  assert.equal(saved.status, 200, why(saved));

  // again: the same account, however its email is written now
  const again = web.client();
  await again.get('/login');
  assert.equal((await signIn(again, { subject: 'g-100', email: 'gtest.ann@gmail.com', name: 'Ann' })).status, 200);
  assert.equal(await User.countDocuments({ googleId: 'g-100' }), 1);

  // another Google account with the same part before @: a name of its own
  const other = web.client();
  await other.get('/login');
  assert.equal((await signIn(other, { subject: 'g-101', email: 'gtest.ann@example.com', name: 'Ann Other' })).status, 200);
  assert.equal((await User.findOne({ googleId: 'g-101' })).userName, 'gtest.ann2');
});

test('an existing account with that email is the one signed in, and linked; refused tokens and no sign-up are said', async () => {
  await User.create({ userName: 'boss', email: 'Boss@Example.com', password: 'a-long-password', userGroups: ['ADMIN'] });
  const client = web.client();
  await client.get('/login');
  const res = await signIn(client, { subject: 'g-200', email: 'boss@example.com', name: 'Boss' });
  assert.equal(res.status, 200, why(res));
  const boss = await User.findOne({ userName: 'boss' });
  assert.equal(boss.googleId, 'g-200');
  assert.deepEqual([...boss.userGroups], ['ADMIN']);
  assert.equal(await User.countDocuments({ email: 'boss@example.com' }), 0, 'no second account');

  const refused = web.client();
  await refused.get('/login');
  const bad = await refused.request('POST', '/auth/google', { json: { credential: 'bad' } });
  assert.equal(bad.status, 401, why(bad));
  assert.match(bad.body.error, /signature/);

  process.env.DISABLE_SIGNUP = 'true';
  try {
    const nobody = web.client();
    await nobody.get('/login');
    const none = await signIn(nobody, { subject: 'g-300', email: 'new@gmail.com', name: 'New' });
    assert.equal(none.status, 403, why(none));
    assert.match(none.body.error, /no account for new@gmail\.com/);
    assert.equal(await User.countDocuments({ googleId: 'g-300' }), 0);
  }
  finally { delete process.env.DISABLE_SIGNUP; }
});

test("Google's ID token is checked: its signature by Google's keys, our client id, expiry, a verified email", async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const now = 1_800_000_000;
  const sign = (claims, kid = 'k1', key = privateKey) => {
    const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const body = `${part({ alg: 'RS256', kid, typ: 'JWT' })}.${part(claims)}`;
    return `${body}.${createSign('RSA-SHA256').update(body).sign(key).toString('base64url')}`;
  };
  const claims = { iss: 'https://accounts.google.com', aud: CLIENT, sub: 's1', email: 'Pat@Gmail.com', email_verified: true, name: 'Pat', iat: now - 10, exp: now + 3600 };
  let fetched = 0;
  const keys = async () => { fetched++; return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 }); };
  const verifier = new google.GoogleIdTokenVerifier(CLIENT, keys, () => now);
  assert.deepEqual(await verifier.verify(sign(claims)), { subject: 's1', email: 'pat@gmail.com', name: 'Pat' });
  await verifier.verify(sign(claims));
  assert.equal(fetched, 1, "Google's keys kept");

  const refusedFor = async (token, pattern) => assert.rejects(verifier.verify(token), pattern);
  await refusedFor(sign({ ...claims, aud: 'someone-else' }), /another site/);
  await refusedFor(sign({ ...claims, exp: now - 1 }), /expired/);
  await refusedFor(sign({ ...claims, email_verified: false }), /not verified/);
  await refusedFor(sign({ ...claims, iss: 'https://evil.example' }), /another site/);
  await refusedFor(sign(claims, 'k1', generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey), /signature/);
  await refusedFor(sign(claims, 'k9'), /key Google does not list/);
  await refusedFor('not.a-token', /not valid/);
  await refusedFor(undefined, /sent nothing/);
});
