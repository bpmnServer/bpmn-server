/*
 * The delivery adapters the messaging add-on brings (docs/design/communication-interaction.md §3): a connector's operation, and a
 * webhook. A queue is an adapter a package adds (`registrations.addAdapter`): the contract is `deliver(entry, { server })`, which
 * throws to be retried. Each sends the request's trace on (`traceparent`, `X-Correlation-Id`) and the entry's key (`X-OWF-Key`) for
 * the receiver to deduplicate on, delivery being at least once.
 */
import crypto from 'node:crypto';
import { correlationHeaders } from '../../common/correlation.js';
import type { IDeliveryAdapter } from '../../engine/AddOns.js';

/** A connector's operation (`hr/leaveApproved`): the message's data as its inputs and its body. */
export const connectorAdapter: IDeliveryAdapter = {
    name: 'connector',
    async deliver(entry, { server }) {
        const data = entry.payload?.data ?? {};
        // the operation's parameters by name, and the JSON body (`body`): the data serves for both
        await server.connectors.call(entry.target, { ...data, body: data }, { actingAs: null });
    },
};

/** The address a webhook route names: a URL, or the name of an environment value that holds one (`AUDIT_URL`). */
export function webhookUrl(target: string): string {
    return /^[A-Z][A-Z0-9_]*$/.test(target) ? String(process.env[target] ?? '').trim() : target.trim();
}

/** A webhook: the entry's payload as JSON, signed (`X-OWF-Signature: sha256=<hmac>`) with OUTBOX_WEBHOOK_SECRET, or `<NAME>_SECRET` of the route's name. */
export const webhookAdapter: IDeliveryAdapter = {
    name: 'webhook',
    async deliver(entry) {
        const url = webhookUrl(entry.target);
        if (!/^https?:\/\//i.test(url)) throw new Error(`The webhook '${entry.target}' is not an http or https address`);
        const body = JSON.stringify({ key: entry.key, ...entry.payload });
        const secret = (/^[A-Z][A-Z0-9_]*$/.test(entry.target) ? process.env[`${entry.target}_SECRET`] : undefined) ?? process.env.OUTBOX_WEBHOOK_SECRET;
        const response = await fetch(url, {
            method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000), body,
            headers: {
                'Content-Type': 'application/json', 'X-OWF-Key': String(entry.key ?? entry.id), ...correlationHeaders(), ...(entry.headers ?? {}),
                ...(secret ? { 'X-OWF-Signature': 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex') } : {}),
            },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
    },
};
