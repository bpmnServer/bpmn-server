import type { IAppDelegate, IServiceProvider } from '../interfaces/common.js';
import type { IExecution } from '../interfaces/engine.js';
import { Item } from './Item.js';
import { moddleOptions} from '../elements/js-bpmn-moddle.js';
import path from 'node:path';
import { readAppContract, APP_CONTRACT_FILE } from './AppContract.js';
import type { IAppContract } from './AppContract.js';
import { addToOutbox, throwerFrom } from './Outbox.js';

class DefaultAppDelegate implements IAppDelegate {
    server;
    /** The application's functions, as a class (appServices.<method>): its method names, for checks without a context. */
    appServicesClass?: new (context: any) => any;


    constructor(server) {
        this.server = server;
        let self = this;
        server.listener.on('all', async function ({ context, event }) {
            await self.executionEvent(context, event);
        });
    }

    /**
     * The application's contract, its declarative part (docs/design/app-contract.md): its app-contract.json (the
     * configuration's appContract, else the working folder's), or null when it has none. An application may build it
     * in code instead.
     */
    describe(): IAppContract | null {
        const file = this.server?.configuration?.appContract ?? path.resolve(APP_CONTRACT_FILE);
        return readAppContract(file).contract;
    }

    async getServicesProvider(context): Promise<IServiceProvider>  {
        return this as unknown as IServiceProvider;
    }

    startUp(options) {
        console.log('server started..');
    }

    sendEmail(to, msg, body) {
        throw Error("sendEmail must be implemented by AppDelegate");
    }

    get moddleOptions() {
        return this.server?.configuration?.moddleOptions ?? moddleOptions;
    }

    async executionStarted(execution: IExecution) {

    }

    async executionEvent(context,event) {

    }

    /**
     *  is called when a event throws a message
     * 
     * @param messageId
     * @param data
     * @param messageMatchingKey
     * @param item
     */
    async messageThrown(messageId, data, messageMatchingKey: any , item: Item) {
        const msgId = item.node.messageId;
        item.log("Message Issued" + msgId);
        // in a step: kept in the instance's outbox, saved with its state, delivered after its save (engine/Outbox.ts): a
        // receiver never acts on a state of the thrower that was not saved, and a stop between the two loses nothing
        const execution = (item as any).token?.execution;
        if (execution?.instance) {
            addToOutbox(execution, { kind: 'message', itemId: item.id, data: { messageId: msgId, data, matchingKey: messageMatchingKey, thrower: throwerFrom(execution, item) } });
            return;
        }
        // issue it back for others to receive
        const resp = await item.context.engine.throwMessage(msgId, data, messageMatchingKey, item);
        if (resp && resp.instance) {
            item.log(" invoked another process " + resp.instance.id + " for " + resp.instance.name);
        }
        else {
            // an outbox, when one is registered, keeps it for delivery (docs/design/communication-interaction.md); else the delegate's own hook
            const outgoing = this.server?.registrations?.outgoing;
            if (outgoing) await outgoing({ kind: 'message', id: messageId, data, matchingKey: messageMatchingKey, item });
            else await this.issueMessage(messageId, data);
        }
    }
    /**
     * 
     * is called when an event throws a message that can not be answered by another process
     * 
     * @param messageId
     * @param data
     */
    async issueMessage(messageId, data, context?: { key?: string; matchingKey?: any; thrower?: any }) {

    }
    async issueSignal(signalId, data, context?: { key?: string; matchingKey?: any; thrower?: any }) {

    }
    async signalThrown(signalId, data, messageMatchingKey: any, item: Item) {

        item.log("Signal Issued" + signalId);
        // issue it back for others to receive

        // in a step: its own instance's items now (the same step, the same save); the others after its save, through its
        // outbox (engine/Outbox.ts)
        const execution = (item as any).token?.execution;
        if (execution?.instance) {
            await item.context.engine.throwSignal(signalId, data, messageMatchingKey, item, { ownOnly: true });
            addToOutbox(execution, { kind: 'signal', itemId: item.id, data: { signalId, data, matchingKey: messageMatchingKey, thrower: throwerFrom(execution, item) } });
            return;
        }
        // throwSignal answers what it reached: a list (started instances' ids, invoked items' { instanceId, itemId })
        const resp = await item.context.engine.throwSignal(signalId, data, messageMatchingKey, item);
        const reached = Array.isArray(resp) ? resp : [];
        if (reached.length) {
            item.log(" signal " + signalId + " reached " + reached.length + " instance(s)");
        }
        else {
            const outgoing = this.server?.registrations?.outgoing;
            if (outgoing) await outgoing({ kind: 'signal', id: signalId, data, matchingKey: messageMatchingKey, item });
            else await this.issueSignal(signalId, data);
        }
    }
    async serviceCalled(serviceName, data, item: Item) {
        item.log("Service called:"+serviceName+data);

    }

}

export { DefaultAppDelegate }


