/**
 * The interaction endpoints add-on (docs/design/communication-interaction.md §5): the records live in `wf_endpoints`, the routes
 * (`/e/<token>`) and API v3's `/endpoints` are bpmn-web's, and are there while this add-on is on. Off until an application names it
 * in app-config.json. It depends on the engine only: a deferred endpoint hands what it takes to whatever is registered to receive
 * (`registrations.incoming`, the messaging add-on's inbox when it is on), and acts on the engine directly when nothing is.
 */
import manifest from './addon.json' with { type: 'json' };
import type { IAddOn, IAddOnManifest } from '../../engine/AddOns.js';

export const ENDPOINTS_COLLECTION = 'wf_endpoints';
export const endpointsManifest = manifest as IAddOnManifest;

export const endpointsAddOn: IAddOn = {
    name: 'endpoints',
    register(server) {
        server.registrations.addStartup(async running => {
            const store = running.documentStore ?? running.dataStore?.db;
            const database = (running.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn';
            await store.createIndex(database, ENDPOINTS_COLLECTION, { hash: 1 }, { unique: true });
            await store.createIndex(database, ENDPOINTS_COLLECTION, { id: 1 }, { unique: true });
        });
    },
};
