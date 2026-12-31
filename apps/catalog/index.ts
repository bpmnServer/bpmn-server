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

// a catalog site (SITE_PROFILE=catalog, runtime/siteSettings.ts): a visitor not signed in reads the catalog and nothing
// else; nothing runs or changes, and there is no administration. A setting in .env wins over the profile's
process.env.SITE_PROFILE ??= 'catalog';
// the shell: the catalog is the home page, and a guest has no menu
process.env.UI_SHELL ??= path.join(ROOT, 'ui-shell.json');
// the host app (@omnibuilder/ui at /ui/app/): the site's address opens it; its flavor (ui-flavor.json) is the catalog
// as the home page, the welcome at a first visit, no menu; the shell's own pages (/ui/) stay
process.env.UI_FLAVOR ??= path.join(ROOT, 'ui-flavor.json');
process.env.UI_HOME ??= '/ui/app/';
// no database server needed: the site keeps its users and sessions in a file
process.env.DATABASE ??= `sqlite:${path.join('.served', 'catalog.db')}`;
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
