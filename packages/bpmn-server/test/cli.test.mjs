// @features: bpmn-server-cli, new-app, service-call
// The command line: `bpmn-server verify <file-or-folder>... [--json]`, run as a user would run it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { PROCESSES } from './helpers.mjs';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

function broken() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-cli-'));
  const file = path.join(dir, 'broken.bpmn');
  const source = fs.readFileSync(path.join(PROCESSES, 'expense-approval.bpmn'), 'utf8');
  fs.writeFileSync(file, source.replace(/targetRef="ApproveExpense"/, 'targetRef="NoSuchTask"'));
  return file;
}

test('verify: a valid model passes, exit code 0', () => {
  const r = run('verify', path.join(PROCESSES, 'expense-approval.bpmn'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /expense-approval\.bpmn: 0 errors/);
});

test('verify: a folder checks every model in it', () => {
  const r = run('verify', PROCESSES);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const name of fs.readdirSync(PROCESSES).filter(f => f.endsWith('.bpmn')))
    assert.ok(r.stdout.includes(name), `${name} reported`);
});

test('verify: a model with errors lists them, exit code 1', () => {
  const r = run('verify', broken());
  assert.equal(r.status, 1);
  assert.match(r.stdout, /broken\.bpmn: [1-9]\d* errors/);
  assert.match(r.stdout, /error/);
});

test('verify --json: the results as JSON', () => {
  const r = run('verify', broken(), '--json');
  assert.equal(r.status, 1);
  const [result] = JSON.parse(r.stdout);
  assert.equal(result.valid, false);
  assert.ok(result.errors > 0 && result.issues.some(i => i.severity === 'error'));
});

test('verify: a missing path is an error; no arguments prints the usage', () => {
  const missing = run('verify', 'no-such-file.bpmn');
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /not-found/);
  const none = run();
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: bpmn-server verify/);
  assert.equal(run('--help').status, 0);
});

// init: an application on bpmn-server and bpmn-web, written without installing anything
function init(...args) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-init-')), 'app');
  const r = run('init', dir, '--yes', '--no-install', ...args);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  return { dir, r, read, exists: file => fs.existsSync(path.join(dir, file)) };
}

test('init: the Hello application by default, with no application of anyone in it', () => {
  const app = init('--port', '3050');
  assert.ok(app.exists('processes/Hello.bpmn'));
  for (const gone of ['hr', 'processes/Leave Application.bpmn', 'delegates/appServices.ts', 'app-contract.json'])
    assert.ok(!app.exists(gone), `not in a new application: ${gone}`);
  const files = fs.readdirSync(app.dir, { recursive: true }).map(String).filter(f => !/node_modules/.test(f));
  const text = files.filter(f => /\.(ts|js|json|bpmn|md|env)$/.test(f) && fs.statSync(path.join(app.dir, f)).isFile()).map(f => app.read(f)).join(' ');
  assert.ok(!/HR_URL|hrConnector|HR application/.test(text), 'no HR in it');
});

test('init --sample: the sample application, on MongoDB with sign-in', () => {
  const app = init('--sample', '--port', '3050');
  for (const file of ['package.json', '.env', '.gitignore', 'README.md', 'docker-compose.yml', 'tsconfig.json', 'index.ts',
    'settings/config.ts', 'delegates/appDelegate.ts', 'delegates/appServices.ts', 'connectors/echo.json',
    'processes/Hello.bpmn', 'processes/Buy Used Car.bpmn', 'processes/Leave Application.bpmn'])
    assert.ok(app.exists(file), file);
  // the sample's tests come with it (npm test: every model's .feature); nothing installed
  assert.ok(app.exists('test/features.ts'), "the models' tests");
  assert.ok(!app.exists('node_modules'), 'no node_modules');
  assert.match(app.read('.gitignore'), /^api-trace\.jsonl$/m, 'the API trace (API_TRACE) is not committed');
  const env = app.read('.env');
  assert.match(env, /^MONGO_DB_URL=mongodb:\/\/localhost:27017\/app$/m);
  assert.match(env, /^SERVE=both$/m);
  assert.match(env, /^REQUIRE_AUTHENTICATION=true$/m);
  assert.match(env, /^API_KEY=[0-9a-f]{48}$/m);
  assert.match(env, /^SECRETS_KEY=[0-9a-f]{48}$/m, 'the key the server encrypts its stored secrets with');
  assert.match(env, /^PORT=3050$/m);
  const pkg = JSON.parse(app.read('package.json'));
  assert.equal(pkg.name, 'app');
  assert.match(pkg.dependencies['bpmn-server'], /^\^\d/, 'the published bpmn-server, not the workspace\'s "*"');
  assert.match(pkg.dependencies['bpmn-web'], /^\^\d/);
  assert.equal(pkg.dependencies['bpmn-mcp'], pkg.dependencies['bpmn-web'], 'released together, not the workspace\'s "*"');
  assert.equal(pkg.scripts.mcp, 'bpmn-mcp');
  const { bpmn } = JSON.parse(app.read('.mcp.json')).mcpServers;
  assert.deepEqual([bpmn.command, ...bpmn.args], ['node', 'node_modules/bpmn-mcp/src/index.mjs']);
  assert.doesNotMatch(app.read('.mcp.json'), /KEY/, 'the keys stay in .env');
  assert.ok(pkg.dependencies.axios && pkg.dependencies.dayjs, 'the sample application\'s own dependencies');
  assert.equal(pkg.dependencies['mongodb-memory-server'], undefined);
  assert.equal(pkg.scripts.start, 'tsx index.ts');
  assert.equal(pkg.scripts.test, 'tsx test/features.ts');
  assert.ok(!app.exists('services.json'), 'the services are read from the delegate when the server starts');
  assert.match(app.read('README.md'), /^# app$/m, 'titled with the application\'s name');
  assert.match(app.r.stdout, /docker compose up -d/);
  assert.equal(run('verify', path.join(app.dir, 'processes')).status, 0, 'the sample models pass');
});

test('init: --memory, --no-auth and --api-only', () => {
  const app = init('--memory', '--no-auth', '--api-only');
  const env = app.read('.env');
  assert.match(env, /^MONGO_DB_URL=memory$/m);
  assert.match(env, /^SERVE=api$/m);
  assert.match(env, /^REQUIRE_AUTHENTICATION=false$/m);
  assert.match(env, /^ENFORCE_SECURITY=false$/m);
  assert.ok(JSON.parse(app.read('package.json')).dependencies['mongodb-memory-server']);
  assert.ok(!app.exists('docker-compose.yml'), 'no MongoDB to run');
  assert.doesNotMatch(app.r.stdout, /npm run setup|docker compose/);
});

test('init --minimal: a Hello application', () => {
  const app = init('--minimal', '--port', '3050', '--ui-only');
  for (const file of ['package.json', '.env', '.gitignore', 'README.md', 'tsconfig.json',
    'src/index.ts', 'src/config.ts', 'src/appDelegate.ts', 'processes/Hello.bpmn'])
    assert.ok(app.exists(file), file);
  // Hello comes with its tests: run every model's tests, and Hello is one of them, not a model without any
  assert.match(app.read('processes/Hello.feature'), /@start process:Hello/);
  assert.ok(!app.exists('connectors'), 'not the sample application');
  assert.ok(app.exists('test/services.test.ts'), 'the sample that tries one service at a time, with no case');
  assert.match(app.read('test/services.test.ts'), /callService/);
  for (const file of ['test/app.ts', 'test/services.features.ts', 'test/services/services.feature']) assert.ok(app.exists(file), file);
  assert.match(app.read('test/services/services.feature'), /@call service:greet/);
  assert.match(app.read('README.md'), /test\/services\.test\.ts/);
  assert.equal(JSON.parse(app.read('package.json')).scripts.start, 'tsx src/index.ts');
  assert.equal(JSON.parse(app.read('package.json')).scripts.test, 'tsx test/features.ts', 'npm test runs the models\' tests');
  assert.ok(app.read('test/features.ts').includes('runFeature'));
  assert.equal(JSON.parse(app.read('package.json')).dependencies['bpmn-mcp'], undefined, '--ui-only: no REST APIs for it');
  assert.equal(JSON.parse(app.read('package.json')).scripts.mcp, undefined);
  assert.ok(!fs.existsSync(path.join(app.dir, '.mcp.json')));
  assert.match(app.read('src/index.ts'), /api: false,[\s\S]*ui: true,/);
  assert.match(app.read('README.md'), /docker compose up -d[\s\S]*npm start[^\n]*http:\/\/localhost:3050/);
  assert.doesNotMatch(app.read('README.md'), /npm run setup/, 'npm start prepares the database: no separate step');
  assert.equal(run('verify', path.join(app.dir, 'processes')).status, 0, 'the Hello model passes');
});

test('init: conflicting options and a folder in use are refused', () => {
  assert.equal(run('init', 'x', '--memory', '--mongo', 'mongodb://h/db').status, 2);
  assert.equal(run('init', 'x', '--api-only', '--ui-only').status, 2);
  const app = init();
  const again = run('init', app.dir, '--yes', '--no-install');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /not empty/);
});
