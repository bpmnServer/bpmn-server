// @features: e2e-runner
// The browser test (packages/bpmn-web/src/e2e) run on a small application of its own: it signs in as a person, starts a model,
// sees the task in To do, is refused by the form, completes it, and checks the case; and it writes the evidence. A scenario that
// stubs services is not called a failure when the real ones answer differently, and a step with no mapping is not run.   npm run test:ui
import test from 'node:test';
import { exitIfAlone } from '../support/webApp.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runE2E } from 'bpmn-web';

const here = path.dirname(fileURLToPath(import.meta.url));
const home = path.join(here, '.tmp-e2e');           // inside this project, so `playwright` resolves from here

const page = (body, script = '') => `<!doctype html><html><body>${body}<script>${script}</script></body></html>`;
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

/** A tiny application: /login, To do (/), a start page and a task page, over a fake OWF API at /api/owf. */
function application() {
    const instances = new Map();
    let counter = 0;
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://x');
        const body = await new Promise(resolve => { let s = ''; req.on('data', c => s += c); req.on('end', () => resolve(s ? JSON.parse(s) : {})); });
        const waiting = () => [...instances.values()].flatMap(i => i.items.filter(t => t.status === 'wait').map(t => ({ id: t.id, instanceId: i.id, elementId: t.elementId, name: t.elementId })));
        if (url.pathname === '/login') return res.end(page(
            '<input id="userName"><input id="password" type="password"><button type="submit" onclick="document.cookie=\'u=\'+document.getElementById(\'userName\').value;location=\'/\'">Sign in</button>'));
        if (url.pathname === '/') return res.end(page('<h1>To do</h1><ul id="t"></ul>',
            "fetch('/api/owf/tasks').then(r=>r.json()).then(b=>{t.innerHTML=b.items.map(i=>'<li>'+i.name+'</li>').join('')})"));
        if (url.pathname === '/start') return res.end(page('<h1>Start</h1><button type="submit" id="go">Start</button>',
            `go.onclick=()=>fetch('/api/owf/processes/'+encodeURIComponent(${JSON.stringify(url.searchParams.get('process'))})+'/start',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})`));
        if (url.pathname === '/task') return res.end(page(
            '<div class="g"><label for="days">Days</label><input id="days"></div><div id="err" class="error"></div><button type="submit" id="done">Complete</button>',
            `done.onclick=async()=>{const r=await fetch('/api/owf/tasks/${url.searchParams.get('item')}/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:{days:days.value}})});const b=await r.json();err.textContent=(b.error?.details||[]).map(d=>d.message).join(';')}`));
        if (url.pathname === '/api/owf/tasks') return json(res, 200, { items: waiting() });
        let m;
        if ((m = /^\/api\/owf\/processes\/([^/]+)\/start$/.exec(url.pathname)) && req.method === 'POST') {
            const id = 'i' + (++counter);
            instances.set(id, { id, name: decodeURIComponent(m[1]), status: 'wait', data: {}, items: [{ id: 't' + counter, elementId: 'Request', status: 'wait' }] });
            return json(res, 201, { instance: { id } });
        }
        if ((m = /^\/api\/owf\/tasks\/([^/]+)\/complete$/.exec(url.pathname)) && req.method === 'POST') {
            const instance = [...instances.values()].find(i => i.items.some(t => t.id === m[1]));
            if (Number(body.data.days) > 30) return json(res, 400, { error: { code: 'FORM_INVALID', message: 'not valid', details: [{ field: 'days', rule: 'max', message: 'days is over 30' }] } });
            instance.data.days = Number(body.data.days);
            instance.items[0].status = 'end'; instance.status = 'end';
            return json(res, 200, { task: {}, instance: { id: instance.id } });
        }
        if ((m = /^\/api\/owf\/instances\/([^/]+)$/.exec(url.pathname))) return json(res, 200, instances.get(m[1]));
        res.writeHead(404); res.end();
    });
    return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

const FEATURE = `Feature: Leave
  Scenario: A refused form, then the request is accepted
    When user:u1 @login with role of "Employee"
      And @start process:"Leave" as :leave
      And @invoke element:Request in :leave is refused
        | days | 90 |
      And @invoke element:Request in :leave
        | days | 3 |
    Then @check :leave status is "end"
      And @check :leave data.days is 3

  Scenario: A stubbed answer the real service does not give
    Given @stub service:x with
      """javascript
      return 1;
      """
    When user:u1 @login with role of "Employee"
      And @start process:"Leave" as :leave
    Then @check :leave data.nothing is 1

  Scenario: A step the browser cannot take
    When user:u1 @login with role of "Employee"
      And @wait 3 seconds

  Scenario: A check that is wrong
    When user:u1 @login with role of "Employee"
      And @start process:"Leave" as :leave
    Then @check :leave status is "end"
`;

test('the browser test replays the .feature flows through an application and writes its evidence', async () => {
    fs.rmSync(home, { recursive: true, force: true });
    fs.mkdirSync(path.join(home, 'models'), { recursive: true });
    fs.writeFileSync(path.join(home, 'models', 'Leave.feature'), FEATURE);
    const { server, port } = await application();
    try {
        fs.writeFileSync(path.join(home, 'e2e.config.json'), JSON.stringify({
            features: 'models', evidence: 'evidence', baseUrl: `http://127.0.0.1:${port}`,
            login: { url: '/login', user: '#userName', password: '#password', submit: 'button[type=submit]' },
            users: { Employee: { userName: 'david', password: 'x' } },
            start: '/start?process={process}', task: '/task?item={task}', todo: '/',
            // two scenarios fail at a check on purpose: each waited the default 10 s for the case to get there
            checkTimeoutSec: 1,
        }));
        const { results, evidence } = await runE2E({ configFile: path.join(home, 'e2e.config.json') });
        const by = name => results.find(r => r.name.startsWith(name));

        assert.equal(by('A refused form').status, 'passed', by('A refused form').why);
        assert.equal(by('A stubbed answer').status, 'not run', 'a check that differs from a stub is not a failure');
        assert.match(by('A stubbed answer').why, /stubs service:x/);
        assert.equal(by('A step the browser cannot take').status, 'not run');
        assert.match(by('A step the browser cannot take').why, /no browser mapping/);
        assert.equal(by('A check that is wrong').status, 'failed');
        assert.match(by('A check that is wrong').why, /expected status is "end", found "wait"/);

        // the evidence: a log with each result, a screenshot after each step, the servers' log
        const log = fs.readFileSync(path.join(evidence, 'run.log'), 'utf8');
        assert.match(log, /PASSED\s+Leave :: A refused form/);
        assert.match(log, /1 passed, 1 failed, 2 not run/);
        const shots = fs.readdirSync(path.join(evidence, 'leave', 'a-refused-form-then-the-request-is-accepted'));
        assert.ok(shots.some(f => /^01-signed-in/.test(f)) && shots.some(f => /refused/.test(f)) && shots.some(f => /completed/.test(f)), shots.join(', '));
        assert.ok(fs.existsSync(path.join(evidence, 'servers.log')));
        assert.ok(by('A refused form').evidence.length >= 5);
    }
    finally {
        server.close();
        fs.rmSync(home, { recursive: true, force: true });
        exitIfAlone();
    }
});
