// Every test file of these folders in one process, on one app and one database (test/support/webApp.mjs): each file a
// suite of its own, so its before and after hooks run around its own tests, in turn. Starting an app, a database and its
// users for each file was most of a run's time.
//
//   node --import tsx test/all.mjs test/web test/ui      (or TEST_FOLDERS=test/web,test/ui)
//   TEST_ONLY=menu,api-v3 ...                                  only the files whose name has "menu" or "api-v3"
import fs from 'node:fs';
import path from 'node:path';
import { describe, before, after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runTogether, startSharedWebApp, stopSharedWebApp } from './support/webApp.mjs';

runTogether();
const folders = process.argv.slice(2).length ? process.argv.slice(2)
    : (process.env.TEST_FOLDERS ?? '').split(',').map(f => f.trim()).filter(Boolean);
if (!folders.length) throw new Error('the folders to run: node --import tsx test/all.mjs test/web test/ui');
const only = process.env.TEST_ONLY?.split(',');

// the one app first, before any file is defined: the environment every file finds has its settings
await startSharedWebApp();

for (const folder of folders)
    for (const file of fs.readdirSync(folder).filter(f => /\.test\.(mjs|ts)$/.test(f) && (!only || only.some(o => f.includes(o)))).sort())
        describe(`${path.basename(folder)}/${file}`, async () => {
            // the environment as the file found it, put back when it is done: what its hooks and tests set stays its own
            // (put back after the file's own after hooks: registered after them, it runs after them)
            let saved;
            before(() => { saved = { ...process.env }; });
            await import(pathToFileURL(path.resolve(folder, file)).href);
            after(() => {
                for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
                Object.assign(process.env, saved);
            });
        });

after(async () => {
    await stopSharedWebApp();
    // TEST_HANDLES=1: what is still open once all is stopped (what would keep the process alive)
    if (process.env.TEST_HANDLES) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const handles = process._getActiveHandles().map(h => h.constructor?.name + (h.remotePort ? ` ->${h.remotePort}` : '') + (h._idleTimeout > 0 ? ` ${h._idleTimeout}ms` : ''));
        fs.writeSync(2, `open at the end: ${JSON.stringify(handles)} ${JSON.stringify(process.getActiveResourcesInfo())}\n`);
    }
    // what a late call opened after its app stopped (the store opens a new client when asked after close()) does not
    // keep the run from ending: let go of it, so the run ends and says how it went
    for (const handle of process._getActiveHandles()) if (handle !== process.stdout && handle !== process.stderr) handle.unref?.();
});
