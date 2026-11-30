/**
 * The messaging add-on (docs/design/communication-interaction.md): an outbox for the messages and signals a model throws that no
 * process receives, and an inbox for what comes in from outside, both written in the instance's own transaction. Off until an
 * application names it in app-config.json (`{ "addOns": ["messaging"] }`): it needs a store with transactions, and refuses to start
 * without one rather than run with a weaker guarantee. It depends on the engine only (its registration points), no other add-on.
 */
import manifest from './addon.json' with { type: 'json' };
import type { IAddOn, IAddOnManifest } from '../../engine/AddOns.js';
import { Dispatcher, OUTBOX_COLLECTION, noteOutgoing, outboxTrigger, storeOf } from './Outbox.js';
import { INBOX_COLLECTION, InboxProcessor, inboxTrigger, receiver } from './Inbox.js';
import { connectorAdapter, webhookAdapter } from './adapters.js';

export * from './Outbox.js';
export * from './Inbox.js';
export * from './adapters.js';
export const messagingManifest = manifest as IAddOnManifest;

export const messagingAddOn: IAddOn = {
    name: 'messaging',
    register(server) {
        const registrations = server.registrations;
        registrations.addAdapter(connectorAdapter);
        registrations.addAdapter(webhookAdapter);
        registrations.setOutgoing(message => noteOutgoing(server, message));
        registrations.setIncoming(receiver(server));
        registrations.addSaveTrigger(outboxTrigger(server));
        registrations.addSaveTrigger(inboxTrigger(server));
        let dispatcher: Dispatcher | null = null, processor: InboxProcessor | null = null;
        registrations.addStartup(async (running, options) => {
            const { store, database } = storeOf(running);
            // no quiet downgrade: without a transaction the outbox could not be written with the state
            if (typeof store?.transaction !== 'function')
                throw new Error('The messaging add-on needs a store with transactions: this one has none. Use SQLite, memory, or MongoDB on a replica set, or take messaging out of app-config.json');
            if (typeof store.transactionsSupported === 'function' && !(await store.transactionsSupported()))
                throw new Error('The messaging add-on needs MongoDB transactions, which only a replica set has: run MongoDB as a replica set (a one-node one will do), or take messaging out of app-config.json');
            await store.createIndex(database, OUTBOX_COLLECTION, { key: 1 }, { unique: true });
            await store.createIndex(database, OUTBOX_COLLECTION, { status: 1, nextAt: 1 });
            await store.createIndex(database, INBOX_COLLECTION, { dedupe: 1 }, { unique: true });
            await store.createIndex(database, INBOX_COLLECTION, { status: 1, nextAt: 1 });
            // the loops are for a server that runs (not a test with no background work)
            if (options.cron === false) return;
            dispatcher = new Dispatcher(running); dispatcher.start();
            processor = new InboxProcessor(running); processor.start();
            running.messaging = { dispatcher, processor };
        });
        registrations.addShutdown(() => { dispatcher?.stop(); processor?.stop(); });
    },
};
