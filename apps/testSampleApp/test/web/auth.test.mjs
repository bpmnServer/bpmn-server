// @features: menu-workbench, users
// Authentication and authorization of the UI and the APIs, as they behave today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, PASSWORD, ADMIN_API_KEY, exitIfAlone, why } from '../support/webApp.mjs';

let web;
test.before(async () => { web = await startWebApp(); });
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('UI pages redirect anonymous visitors to the login page', async () => {
  const anonymous = web.client();
  for (const url of ['/home', '/dashboard', '/tasks', '/instanceDetails?id=x', '/model/list', '/account']) {
    const res = await anonymous.get(url);
    assert.equal(res.status, 302, url);
    assert.match(res.location, /\/login$/, url);
  }
});

test('the welcome page: the site\'s address, for visitors too, with Sign in', async () => {
  const res = await web.client().get('/');
  assert.equal(res.status, 200, why(res));
  assert.match(res.text, /class="dash-card wide welcome-text"/);
  assert.match(res.text, /href="\/login">Sign in</);
  assert.doesNotMatch(res.text, /href="\/dashboard\/design">Design</, 'no places for a visitor');
});

test('the welcome page: a signed-in person\'s places, as their role allows', async () => {
  const staff = await web.login('staff');
  const text = (await staff.get('/')).text;
  assert.match(text, /href="\/dashboard">My work</);
  assert.doesNotMatch(text, /href="\/dashboard\/admin">Administration</);
  assert.doesNotMatch(text, /href="\/login">Sign in</);
});

test('public account pages render', async () => {
  const anonymous = web.client();
  for (const url of ['/login', '/signup', '/forgot']) {
    const res = await anonymous.get(url);
    assert.equal(res.status, 200, url);
  }
  assert.match((await anonymous.get('/login')).text, /name=["']?userName/);
});

test('signing in goes back to the page that asked for it, not to a page seen since that did not need a person', async () => {
  const client = web.client();
  // the page that needs a person: sends to /login, and is where signing in goes back to
  const asked = await client.get('/dashboard/design?tab=models');
  assert.equal(asked.status, 302);
  assert.match(asked.location, /\/login$/);
  // a page that needs nobody (an application's own sign-in or welcome page is one too): not kept
  await client.get('/forgot');
  await client.get('/login');
  const signedIn = await client.post('/login', { userName: 'designer', password: PASSWORD });
  assert.equal(signedIn.status, 302);
  const back = new URL(signedIn.location, web.base);
  assert.equal(back.pathname + back.search, '/dashboard/design?tab=models');

  // nothing asked for: the person's home, not the last page seen signed out
  const other = web.client();
  await other.get('/forgot');
  await other.get('/login');
  const home = await other.post('/login', { userName: 'designer', password: PASSWORD });
  assert.equal(home.status, 302);
  assert.doesNotMatch(home.location, /forgot|login/);
});

test('a sign-in form sent again after signing in goes home, not to a 403', async () => {
  const client = web.client();
  await client.get('/login');
  // the token the login page gave, before signing in started a new session
  const before = decodeURIComponent(client.cookies.get('_csrf'));
  const signedIn = await client.post('/login', { userName: 'designer', password: PASSWORD });
  assert.equal(signedIn.status, 302);
  const again = await client.post('/login', { userName: 'designer', password: PASSWORD, _csrf: before });
  assert.equal(again.status, 303, why(again));
  assert.equal(new URL(again.location, web.base).pathname, '/dashboard/design', 'their home');

  // not signed in: the form again, saying why
  const other = web.client();
  await other.get('/login');
  const stale = await other.post('/login', { userName: 'designer', password: PASSWORD, _csrf: 'not-the-token' });
  assert.equal(stale.status, 303, why(stale));
  assert.match(stale.location, /\/login$/);
  assert.match((await other.get('/login')).text, /The page had expired/);
});

test('a sign-in form without a user name or password says so, not a server error', async () => {
  const client = web.client();
  await client.get('/login');
  const res = await client.post('/login', { password: PASSWORD });
  assert.equal(res.status, 302, why(res));
  assert.match(res.location, /\/login$/);
  assert.match((await client.get('/login')).text, /User name cannot be blank/);
  const noPassword = await client.post('/login', { userName: 'designer' });
  assert.equal(noPassword.status, 302, why(noPassword));
  assert.match((await client.get('/login')).text, /Password cannot be blank/);
});

test('a wrong password does not log in', async () => {
  const client = web.client();
  await client.get('/login');
  const res = await client.post('/login', { userName: 'staff', password: 'wrong' });
  assert.equal(res.status, 302);
  assert.match(res.location, /\/login$/);
  assert.equal((await client.get('/dashboard')).status, 302, 'still anonymous');
});

test('users log in, see their home (My work for staff), and log out', async () => {
  const staff = await web.login('staff');
  const to = await staff.get('/home');
  assert.equal(to.status, 302);
  assert.match(to.location, /\/dashboard$/);
  const home = await staff.get('/dashboard');
  assert.equal(home.status, 200);
  assert.match(home.text, /My work/);
  const out = await staff.get('/logout');
  assert.equal(out.status, 302);
  assert.equal((await staff.get('/dashboard')).status, 302, 'logged out');
});

test('admin-only actions refuse regular users', async () => {
  const staff = await web.login('staff');
  assert.equal((await staff.get('/setUser')).status, 403);
  assert.equal((await staff.post('/resetData', {})).status, 403);
  assert.equal((await staff.post('/deleteInstance', { id: 'x' })).status, 403);
});

test('the admin user can reach admin actions', async () => {
  const admin = await web.login('admin');
  // its form is on the tasks page, which it goes back to
  const res = await admin.get('/setUser');
  assert.equal(res.status, 303, why(res));
  assert.match(res.location, /\/tasks$/);
});

test('APIs require the API key', async () => {
  const none = await web.client().get('/api2/status');
  assert.equal(none.status, 401);
  const wrong = await web.api('GET', '/api2/status', undefined, 'not-the-key');
  assert.equal(wrong.status, 401);
  assert.equal((await web.api('GET', '/api2/status')).status, 200);
  assert.equal((await web.api('GET', '/api/status')).status, 200);
});

test('model administration over the API needs the admin key', async () => {
  assert.equal((await web.api('GET', '/admin/api2/model/list')).status, 401, 'runtime key is refused');
  const list = await web.api('GET', '/admin/api2/model/list', undefined, ADMIN_API_KEY);
  assert.equal(list.status, 200);
});

test('the runtime API does not expose model administration', async () => {
  const res = await web.api('POST', '/api2/model/delete', { name: 'leave-request' });
  assert.notEqual(res.status, 200);
});

test('unknown API paths answer 404 JSON', async () => {
  for (const [url, key] of [['/api2/no-such-route', undefined], ['/api/no/such', undefined], ['/admin/api2/nope', ADMIN_API_KEY]]) {
    const res = await web.api('GET', url, undefined, key);
    assert.equal(res.status, 404, url);
    assert.match(res.body.errors, /No API route/, url);
  }
  // without a key the key check answers first
  assert.equal((await web.client().get('/api2/no-such-route')).status, 401);
});

test('signup creates a user who can log in', async () => {
  const client = web.client();
  await client.get('/signup');
  const res = await client.post('/signup', { userName: 'newcomer', email: 'newcomer@test.local', password: PASSWORD, confirmPassword: PASSWORD });
  assert.equal(res.status, 302, res.text.slice(0, 200));
  const login = await web.login('newcomer');
  const home = await login.get('/home');
  assert.equal(home.status, 302, 'to their home');
  assert.equal((await login.get(home.location.replace(web.base, ''))).status, 200);
});

test('state-changing requests without the CSRF token are refused', async () => {
  const admin = await web.login('admin');
  admin.sendCsrf = false;
  for (const [url, form] of [['/resetData', {}], ['/model/rename', { processName: 'leave-request', newName: 'x' }], ['/account/profile', { email: 'a@b.c' }]]) {
    const res = await admin.post(url, form);
    assert.equal(res.status, 403, `${url}: ${res.status}`);
  }
  const names = (await web.bpmnServer.definitions.getList()).map(m => m.name ?? m);
  assert.ok(names.includes('leave-request'), 'nothing renamed');
});

test('a token from another session is refused', async () => {
  const admin = await web.login('admin');
  const other = await web.login('staff');
  admin.sendCsrf = false;
  const res = await admin.post('/resetData', { _csrf: decodeURIComponent(other.cookies.get('_csrf')) });
  assert.equal(res.status, 403);
});

test('the login form needs the token too', async () => {
  const client = web.client();
  await client.get('/login');
  client.sendCsrf = false;
  const res = await client.post('/login', { userName: 'staff', password: PASSWORD });
  // refused: not signed in, sent back to the form (an expired page's, not a bare 403)
  assert.equal(res.status, 303, why(res));
  assert.match(res.location, /\/login$/);
  assert.equal((await client.get('/dashboard')).status, 302, 'still anonymous');
});

test('pages carry the token for forms and scripts', async () => {
  const admin = await web.login('admin');
  const home = await admin.get('/dashboard');
  assert.match(home.text, /<meta name="csrf-token" content="[^"]+"/);
  assert.match(home.text, /\/javascripts\/csrf\.js/);
  const assign = await admin.get('/model/rename/leave-request');
  assert.match(assign.text, /name="_csrf" value="[^"]+"/);
});

test('API-key requests need no CSRF token', async () => {
  const res = await web.api('POST', '/api2/engine/start', { name: 'leave-request', data: {} });
  assert.equal(res.status, 200);
  assert.ok(res.body.id);
});
