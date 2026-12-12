// OrangeHRM through the HR demo (server/orangehrm.js), against a stand-in for OrangeHRM: the tokens refreshed on a 401 and
// written back where the sample keeps them, one refresh at a time, a token another refreshed used as it is; the employees as
// the connector gives them; who may call /api/orangehrm.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { OrangeHrm, employeeOf, orangehrmRoutes } from './orangehrm.js';

const ENV = '# the sample\'s .env\nORANGEHRM_CLIENT_ID=client\nORANGEHRM_ACCESS_TOKEN=old\nORANGEHRM_REFRESH_TOKEN=r1\nOTHER=kept\n';
const tempEnv = () => { const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'orangehrm-')), '.env'); fs.writeFileSync(file, ENV); return file; };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const CHEN = { empNumber: 2, employeeId: '0002', firstName: 'Ava', lastName: 'Chen', jobTitle: { title: 'Engineering Manager' }, subunit: { name: 'Engineering' },
  empStatus: { name: 'Full-Time' }, supervisors: [{ empNumber: 1, firstName: 'Ralph', lastName: 'Hanna' }] };

/** A stand-in for OrangeHRM: `valid` is the access token it takes; a refresh gives `fresh` (and r2). */
function orangeHrm({ valid = 'new', fresh = 'new' } = {}) {
  const calls = { refresh: 0, api: [] };
  const fetchImpl = async (url, options = {}) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/oauth2/token')) {
      calls.refresh++;
      await new Promise(r => setTimeout(r, 20));
      return json(200, { access_token: fresh, refresh_token: 'r2', expires_in: 1800 });
    }
    calls.api.push(u.pathname + u.search);
    if (options.headers.Authorization !== `Bearer ${valid}`) return json(401, { error: 'expired' });
    if (u.pathname.endsWith('/pim/employees/2')) return json(200, { data: CHEN });
    if (u.pathname.endsWith('/pim/employees/99')) return json(404, { error: 'not found' });
    return json(200, { data: [CHEN], meta: { total: 1 } });
  };
  return { calls, fetchImpl };
}

test('a 401: the token refreshed once, written back to the file with the new refresh token, its other lines kept', async () => {
  const file = tempEnv(), { calls, fetchImpl } = orangeHrm();
  const api = new OrangeHrm({ envFile: file, url: 'http://ohrm', fetchImpl });
  await Promise.all([api.get('/pim/employees/2'), api.get('/pim/employees/2'), api.get('/pim/employees')]);
  assert.equal(calls.refresh, 1, 'one refresh for the calls that met the 401 together');
  const env = fs.readFileSync(file, 'utf8');
  assert.match(env, /^ORANGEHRM_ACCESS_TOKEN=new$/m);
  assert.match(env, /^ORANGEHRM_REFRESH_TOKEN=r2$/m);
  assert.match(env, /^OTHER=kept$/m);
  assert.match(env, /^# the sample's \.env$/m);
});

test('a token another refreshed meanwhile (the sample\'s script): used, the refresh token not spent again', async () => {
  const file = tempEnv(), { calls, fetchImpl } = orangeHrm({ valid: 'theirs' });
  let first = true;
  const api = new OrangeHrm({ envFile: file, url: 'http://ohrm', fetchImpl: async (url, options) => {
    const answer = await fetchImpl(url, options);
    // the sample refreshes between this call and the refresh it causes
    if (first && answer.status === 401) { first = false; fs.writeFileSync(file, ENV.replace('ORANGEHRM_ACCESS_TOKEN=old', 'ORANGEHRM_ACCESS_TOKEN=theirs')); }
    return answer;
  } });
  const body = await api.get('/pim/employees/2');
  assert.equal(body.data.empNumber, 2);
  assert.equal(calls.refresh, 0);
});

test('no refresh token: an error that says to authorize again', async () => {
  const file = tempEnv(); fs.writeFileSync(file, 'ORANGEHRM_CLIENT_ID=client\nORANGEHRM_ACCESS_TOKEN=old\n');
  const api = new OrangeHrm({ envFile: file, url: 'http://ohrm', fetchImpl: orangeHrm().fetchImpl });
  await assert.rejects(api.get('/pim/employees'), /authorize again/);
});

test('an employee as the connector gives it: flat, its job, department and supervisors by name', () => {
  assert.deepEqual(employeeOf(CHEN), {
    empNumber: 2, employeeId: '0002', firstName: 'Ava', lastName: 'Chen', name: 'Ava Chen', jobTitle: 'Engineering Manager',
    department: 'Engineering', status: 'Full-Time', supervisors: [{ empNumber: 1, name: 'Ralph Hanna' }], terminated: false,
  });
});

test('/api/orangehrm: not set up says so; the key or a signed-in person may call it; employees listed, one found, one not', async () => {
  const saved = { ...process.env };
  const file = tempEnv(), { fetchImpl } = orangeHrm({ valid: 'old' });
  const app = express();
  app.use((req, res, next) => { if (req.get('x-test-user')) req.user = { userName: 'hr' }; next(); });
  orangehrmRoutes(app, new OrangeHrm({ envFile: file, url: 'http://ohrm', fetchImpl }));
  const server = app.listen(0); const base = `http://127.0.0.1:${server.address().port}/api/orangehrm`;
  try {
    delete process.env.ORANGEHRM_ENV_FILE; delete process.env.ORANGEHRM_SERVICE_KEY;
    assert.equal((await fetch(`${base}/employees`)).status, 503);
    assert.equal((await fetch(`${base}/openapi.json`)).status, 200, 'its document is open');

    Object.assign(process.env, { ORANGEHRM_ENV_FILE: file, ORANGEHRM_SERVICE_KEY: 'the key' });
    assert.equal((await fetch(`${base}/employees`)).status, 401);
    assert.equal((await fetch(`${base}/employees`, { headers: { 'x-orangehrm-key': 'wrong' } })).status, 401);
    const listed = await fetch(`${base}/employees?search=Chen`, { headers: { 'x-orangehrm-key': 'the key' } });
    assert.equal(listed.status, 200);
    assert.deepEqual((await listed.json()).employees.map(e => e.name), ['Ava Chen']);
    const one = await fetch(`${base}/employees/2`, { headers: { 'x-test-user': '1' } });
    assert.equal((await one.json()).department, 'Engineering');
    assert.equal((await fetch(`${base}/employees/99`, { headers: { 'x-orangehrm-key': 'the key' } })).status, 404);
    assert.equal((await fetch(`${base}/employees/abc`, { headers: { 'x-orangehrm-key': 'the key' } })).status, 404);
  } finally {
    server.close();
    for (const k of ['ORANGEHRM_ENV_FILE', 'ORANGEHRM_SERVICE_KEY']) if (k in saved) process.env[k] = saved[k]; else delete process.env[k];
  }
});
