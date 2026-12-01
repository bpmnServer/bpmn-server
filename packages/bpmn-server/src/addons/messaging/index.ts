/**
 * The messaging add-on (docs/design/communication-interaction.md): an outbox for the messages and signals a model throws that no
 * process receives, and an inbox for what comes in from outside, both written in the instance's own transaction. Off until an
 * application names it in app-config.json (`{ "addOns": ["messaging"] }`): it runs on MongoDB on a replica set (its transactions),
 * and refuses to start on any other store rather than run with a weaker guarantee. It depends on the engine only (its registration points), no other add-on.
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
            // MongoDB on a replica set, or it does not start: the outbox must be written with the state, in one transaction
            if (typeof store?.transaction !== 'function' || typeof store.transactionsSupported !== 'function')
                throw new Error('The messaging add-on runs on MongoDB (a replica set): this server\'s store is not MongoDB. Set DATABASE to MongoDB, or take messaging out of app-config.json');
            if (!(await store.transactionsSupported()))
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
