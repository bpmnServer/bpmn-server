// The short loop for changing OWF while a host runs on it (CONTRIBUTING.md: The short loop): the host runs on this checkout's packages,
// bpmn-server and bpmn-web are rebuilt as you save, and the host restarts when they change. Nothing is packed or installed.
//   node scripts/dev-host.mjs <host folder>        e.g. node scripts/dev-host.mjs ../owf-integration-demo/hr.net/owf-app2
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..');
const host = path.resolve(process.argv[2] ?? '');
if (!process.argv[2] || !fs.existsSync(path.join(host, 'index.ts'))) { console.error('usage: node scripts/dev-host.mjs <host folder with index.ts>'); process.exit(2); }
const run = (cwd, args, label) => {
    const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', env: process.env });
    child.on('exit', code => { console.log(`[${label}] stopped (${code})`); });
    return child;
};
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
const kids = [
    run(path.join(root, 'packages', 'bpmn-server'), [tsc, '--build', '--watch', '--preserveWatchOutput'], 'bpmn-server'),
    run(path.join(root, 'packages', 'bpmn-web'), [tsc, '--build', '--watch', '--preserveWatchOutput'], 'bpmn-web'),
    run(host, [path.join(host, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'watch', '--import', pathToFileURL(path.join(root, 'scripts', 'dev-host-hook.mjs')).href, 'index.ts'], 'host'),
];
const stop = () => { for (const k of kids) k.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
