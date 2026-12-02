/**
 * The messaging add-on (docs/design/communication-interaction.md, "In brief"): an inbox for what comes in from outside, applied once,
 * and the delivery adapters (a connector's operation, a webhook; a queue is a package's) that item sync sends through. The outbox
 * is the engine's (kept in the instance, saved with it; a message no model takes goes to the application's issueMessage), so this
 * runs on every store. Off until an application names it in app-config.json (`{ "addOns": ["messaging"] }`). It depends on the
 * engine only (its registration points), no other add-on.
 */
import manifest from './addon.json' with { type: 'json' };
import type { IAddOn, IAddOnManifest } from 'bpmn-server';
import { storeOf } from './Outbox.js';
import { INBOX_COLLECTION, InboxProcessor, receiver } from './Inbox.js';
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
        // what comes in: kept first, applied by the inbox's processor in the engine outbox's pass (one worker for all)
        registrations.setIncoming(receiver(server));
        const processor = new InboxProcessor(server);
        registrations.addPendingPass(async () => { await processor.tick(); });
        registrations.addStartup(async running => {
            const { store, database } = storeOf(running);
            await store?.createIndex?.(database, INBOX_COLLECTION, { dedupe: 1 }, { unique: true });
            await store?.createIndex?.(database, INBOX_COLLECTION, { status: 1, nextAt: 1 });
            running.messaging = { processor };
        });
    },
};
