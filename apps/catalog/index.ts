// The process catalog's site: bpmn-web serving the catalog repository's models read only (its catalog page, at /ui/),
// to anyone, signed in or not. The catalog repository holds the content only (processes/, policies/); this app reads
// a checkout of it (CATALOG_PATH), copies its models into the folder the engine reads (sync.ts) and copies them again
// when the checkout changes, so a pull shows up by itself.
// npm start: the site. Settings in .env (.env.example): each has a default for a catalog site on this machine.
import 'dotenv/config';      // first: .env's settings win over the defaults below
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { start } from 'bpmn-web';
import { catalogPath, servedPath, sync, watch } from './sync.js';

const ROOT = import.meta.dirname;

// a catalog site: a visitor not signed in reads the catalog (and nothing else); a designer or administrator signs in
process.env.GUEST_ACCESS ??= 'true';
// the shell: the catalog is the home page, and a guest has no menu
process.env.UI_SHELL ??= path.join(ROOT, 'ui-shell.json');
// no database server needed: the site keeps its users and sessions in a file
process.env.DATABASE ??= `sqlite:${path.join('.served', 'catalog.db')}`;
// where Contribute opens a pull request
process.env.CATALOG_REPO_URL ??= 'https://github.com/omniWorkflow/catalog';
process.env.PORT ??= '3110';
// the sessions' secret: SESSION_SECRET in .env, else one made here at the first start and kept (.served/, not committed)
if (!process.env.SESSION_SECRET) {
    const file = path.join(ROOT, '.served', 'session-secret');
    if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    }
    process.env.SESSION_SECRET = fs.readFileSync(file, 'utf8').trim();
}

const catalog = catalogPath();
const copied = await sync(catalog);
console.log(`catalog: ${copied.models} models and ${copied.policies} policies${copied.testCases ? `, ${copied.testCases} test cases` : ""} from ${catalog}; versions kept: ${copied.kept} of models, ${copied.keptPolicies} of policies`);
if (process.env.CATALOG_WATCH !== 'false')
    watch(catalog, r => console.log(`catalog: copied again, ${r.models} models and ${r.policies} policies${r.testCases ? `, ${r.testCases} test cases` : ""}; versions kept: ${r.kept} of models, ${r.keptPolicies} of policies`));

await start({
    config: { definitionsPath: servedPath + path.sep },
    // the web pages only: a catalog site offers no REST API
    api: false,
    ui: true,
});
