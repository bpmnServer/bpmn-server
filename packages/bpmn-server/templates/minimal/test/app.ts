// This application in memory, for the tests of its services: its settings and delegate, no database, no timers, the
// models of processes/. Shared by services.test.ts (scenarios in TypeScript) and services.features.ts (scenarios as
// Gherkin, in services/*.feature).
import { BPMNServer, Logger, MemoryDocumentStore, webConfiguration } from 'bpmn-web';
import { config } from '../src/config.js';
import { AppDelegate } from '../src/appDelegate.js';

export async function startApp(): Promise<BPMNServer> {
    const store = new MemoryDocumentStore();
    const logger = () => new Logger({ toConsole: false });
    const configuration = webConfiguration({ ...config, timers: { precision: 1000, pollInterval: 0 }, documentStore: () => store, logger }, AppDelegate);
    const server = new BPMNServer(configuration, logger(), { cron: false });
    await server.ready;
    await server.dataStore.install();
    await server.definitions.rebuild();
    return server;
}
