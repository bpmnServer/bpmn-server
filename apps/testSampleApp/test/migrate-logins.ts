// Once, for the scenarios written before 2027-01-02: each model's feature gets who does its person's steps
// (user:<name> @login), as a model's tests now act as a person through the API (bpmn-web testing/actions.ts); the data
// no form has is listed, to be fixed by hand.   tsx test/migrate-logins.ts [--dry] [model …]
process.env.APP_ENV ??= 'test';
import { BPMNServer, Logger, MemoryDocumentStore, webConfiguration, migrateFolder } from 'bpmn-web';
import { config } from '../settings/config.js';
import { AppDelegate } from '../delegates/appDelegate.js';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const only = args.filter(a => a !== '--dry');
const store = new MemoryDocumentStore();
const logger = () => new Logger({ toConsole: false });
const configuration = webConfiguration({ ...config(), timers: { precision: 1000, pollInterval: 0 }, documentStore: () => store, logger }, AppDelegate);
const log = console.log;
console.log = console.info = console.debug = () => { };
const server = new BPMNServer(configuration, logger(), { cron: false });
await server.ready;
await server.dataStore.install();
await server.definitions.rebuild();
const results = await migrateFolder(server, configuration.definitionsPath, { write: !dry, only });
for (const r of results) {
    if (!r.added && !r.refused.length && !r.conflicts.length) continue;
    log(`${r.file}: ${r.added} login(s)${r.conflicts.length ? `; lines needing two people: ${r.conflicts.join(', ')}` : ''}`);
    for (const x of r.refused) log(`   line ${x.line}: ${x.message}`);
}
log(`${results.reduce((n, r) => n + r.added, 0)} logins in ${results.filter(r => r.added).length} files; ${results.reduce((n, r) => n + r.refused.length, 0)} steps with data no form has`);
await server.shutdown?.();
process.exit(0);
