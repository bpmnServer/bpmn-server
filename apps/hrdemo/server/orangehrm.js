// OrangeHRM, through the HR demo: its employees under /api/orangehrm, and the connector `orangehrm` models call it
// through. OrangeHRM's API takes OAuth2 tokens that expire (30 minutes) and whose refresh token changes at each refresh;
// a connector holds one fixed key. So the HR application keeps the tokens and refreshes them, and the workflows call it
// with a key of their own (ORANGEHRM_SERVICE_KEY, header x-orangehrm-key), as they call its HR API.
//
// Settings (.env):
//   ORANGEHRM_URL           OrangeHRM's address (default http://localhost:8080)
//   ORANGEHRM_ENV_FILE      the file the OAuth client and its tokens are in (ORANGEHRM_CLIENT_ID, ORANGEHRM_CLIENT_SECRET,
//                           ORANGEHRM_ACCESS_TOKEN, ORANGEHRM_REFRESH_TOKEN): the OrangeHRM sample's .env, written by its
//                           oauth-callback.mjs. A refresh writes the new tokens back there, so the sample's scripts and this
//                           share them (each refresh replaces the refresh token: two copies would put each other out).
//   ORANGEHRM_SERVICE_KEY   the key the workflows call /api/orangehrm with
// Without ORANGEHRM_ENV_FILE and ORANGEHRM_SERVICE_KEY, there is no connector and /api/orangehrm says it is not set up.
import crypto from 'node:crypto';
import fs from 'node:fs';

const openapi = JSON.parse(fs.readFileSync(new URL('./orangehrm.openapi.json', import.meta.url), 'utf8'));

const baseUrl = () => (process.env.ORANGEHRM_URL || 'http://localhost:8080').replace(/\/+$/, '');
const configured = () => !!(process.env.ORANGEHRM_ENV_FILE && process.env.ORANGEHRM_SERVICE_KEY);

/** The KEY=value lines of a .env file, as the sample's scripts write them. */
function readEnv(file) {
  const values = {};
  for (const raw of fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = raw.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || raw.trim().startsWith('#')) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '').trim();
    values[m[1]] = v;
  }
  return values;
}

/** Sets keys in a .env file, keeping its other lines (as the sample's employee-info.mjs does). */
function writeEnv(file, updates) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const [key, value] of Object.entries(updates)) {
    const at = lines.findIndex(line => new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`).test(line));
    if (at === -1) lines.push(`${key}=${value}`); else lines[at] = `${key}=${value}`;
  }
  fs.writeFileSync(file, `${lines.join('\n').replace(/\n+$/, '')}\n`, 'utf8');
}

/** OrangeHRM's API with the tokens in ORANGEHRM_ENV_FILE: refreshed once on a 401, one refresh at a time. */
export class OrangeHrm {
  constructor({ envFile = process.env.ORANGEHRM_ENV_FILE, url = baseUrl(), fetchImpl = fetch } = {}) {
    this.envFile = envFile; this.url = url; this.fetch = fetchImpl; this.refreshing = null;
  }
  tokens() { return readEnv(this.envFile); }
  async refresh(stale) {
    // whoever refreshed since (the sample's script, another request) left a new token: use it, do not spend the refresh token again
    const now = this.tokens();
    if (now.ORANGEHRM_ACCESS_TOKEN && now.ORANGEHRM_ACCESS_TOKEN !== stale) return now.ORANGEHRM_ACCESS_TOKEN;
    if (!now.ORANGEHRM_CLIENT_ID || !now.ORANGEHRM_REFRESH_TOKEN)
      throw Object.assign(new Error('OrangeHRM: no refresh token; authorize again with the sample\'s oauth-callback.mjs'), { status: 502 });
    const answer = await this.fetch(`${this.url}/web/index.php/oauth2/token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token', client_id: now.ORANGEHRM_CLIENT_ID, refresh_token: now.ORANGEHRM_REFRESH_TOKEN,
        ...(now.ORANGEHRM_CLIENT_SECRET ? { client_secret: now.ORANGEHRM_CLIENT_SECRET } : {}),
      }),
    });
    const body = await answer.json().catch(() => null);
    if (!answer.ok || !body?.access_token)
      throw Object.assign(new Error(`OrangeHRM: the token was not refreshed (${answer.status}); authorize again with the sample's oauth-callback.mjs`), { status: 502 });
    writeEnv(this.envFile, {
      ORANGEHRM_ACCESS_TOKEN: body.access_token,
      ...(body.refresh_token ? { ORANGEHRM_REFRESH_TOKEN: body.refresh_token } : {}),
      ...(body.expires_in ? { ORANGEHRM_TOKEN_EXPIRES_IN: body.expires_in } : {}),
    });
    return body.access_token;
  }
  /** GET on OrangeHRM's API (path under /web/index.php/api/v2): its JSON, or an error with the status to answer. */
  async get(path, query = {}) {
    const url = new URL(`${this.url}/web/index.php/api/v2${path}`);
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    const call = token => this.fetch(url, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
    let token = this.tokens().ORANGEHRM_ACCESS_TOKEN;
    let answer = await call(token);
    if (answer.status === 401) {
      this.refreshing ??= this.refresh(token).finally(() => { this.refreshing = null; });
      token = await this.refreshing;
      answer = await call(token);
    }
    const body = await answer.json().catch(() => null);
    if (!answer.ok) throw Object.assign(new Error(`OrangeHRM answered ${answer.status}`), { status: answer.status === 404 || answer.status === 422 ? 404 : 502 });
    return body;
  }
}

/** An OrangeHRM employee as the connector gives it: flat, its names and where it works. */
export function employeeOf(e) {
  const name = person => [person?.firstName, person?.middleName, person?.lastName].filter(Boolean).join(' ');
  return {
    empNumber: e.empNumber,
    employeeId: e.employeeId ?? null,
    firstName: e.firstName ?? null,
    lastName: e.lastName ?? null,
    name: name(e),
    jobTitle: e.jobTitle?.title ?? null,
    department: e.subunit?.name ?? null,
    status: e.empStatus?.name ?? null,
    supervisors: (e.supervisors ?? []).map(s => ({ empNumber: s.empNumber, name: name(s) })),
    terminated: !!e.terminationId,
  };
}

function sameKey(given, key) {
  if (typeof given !== 'string') return false;
  const hash = text => crypto.createHash('sha256').update(text).digest();
  return crypto.timingSafeEqual(hash(given), hash(key));
}

/** The routes under /api/orangehrm: a person signed in to the HR application, or the workflows with ORANGEHRM_SERVICE_KEY. */
export function orangehrmRoutes(app, orangehrm = null) {
  const client = () => orangehrm ??= new OrangeHrm();
  app.use('/api/orangehrm', (req, res, next) => {
    if (req.path === '/openapi.json') return next();
    if (!configured()) return res.status(503).json({ error: 'OrangeHRM is not set up: ORANGEHRM_ENV_FILE and ORANGEHRM_SERVICE_KEY in .env' });
    if (req.user || sameKey(req.get('x-orangehrm-key'), process.env.ORANGEHRM_SERVICE_KEY)) return next();
    res.status(401).json({ error: 'Sign in to the HR application' });
  });
  app.get('/api/orangehrm/openapi.json', (req, res) => res.json(openapi));
  const answer = run => async (req, res) => {
    try { res.json(await run(req)); }
    catch (error) { res.status(error.status ?? 502).json({ error: error.message }); }
  };
  app.get('/api/orangehrm/employees', answer(async req => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const body = await client().get('/pim/employees', { nameOrId: req.query.search, limit, offset: Number(req.query.offset) || 0, model: 'detailed' });
    return { total: body?.meta?.total ?? null, employees: (body?.data ?? []).map(employeeOf) };
  }));
  app.get('/api/orangehrm/employees/:empNumber', answer(async req => {
    if (!/^\d+$/.test(req.params.empNumber)) throw Object.assign(new Error('An employee number is digits'), { status: 404 });
    const body = await client().get(`/pim/employees/${req.params.empNumber}`, { model: 'detailed' });
    return employeeOf(body?.data ?? body);
  }));
}

/** The connector `orangehrm`, when OrangeHRM is set up: added once (a file with the models), its key kept by the engine, encrypted. */
export async function orangehrmConnector(server) {
  if (!configured()) return;
  if (!(process.env.SECRETS_KEY || process.env.CONNECTORS_KEY) && !process.env.ENGINE_AT)
    return console.warn('OrangeHRM: an engine secrets key (SECRETS_KEY) is needed in .env for the workflows to call it');
  const url = process.env.ORANGEHRM_API_BASE_URL || `http://localhost:${process.env.PORT || 3000}/api/orangehrm`;
  const kept = await server.connectors.get('orangehrm');
  if (!kept) await server.connectors.add({ id: 'orangehrm', document: openapi, baseUrl: url });
  else if (kept.baseUrl !== url) await server.connectors.update('orangehrm', { baseUrl: url });
  await server.connectors.setScheme('orangehrm', { type: 'apiKey', in: 'header', name: 'x-orangehrm-key' });
  await server.engine.setConnectorKey('orangehrm', process.env.ORANGEHRM_SERVICE_KEY);
}
