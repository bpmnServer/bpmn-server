
import { Behaviour } from './Behaviour.js';
import { Item } from "../../engine/Item.js";
import { NODE_SUBTYPE } from '../../interfaces/Enums.js';
import { ITEM_STATUS, NODE_ACTION, TOKEN_STATUS } from '../../interfaces/Enums.js';
import { Node } from "../Node.js";
import { Event } from '../Events.js';
import { Transaction } from '../Transaction.js';

class CancelEventBehaviour extends Behaviour {
    init() {
        this.node.subType = NODE_SUBTYPE.cancel;

    }
    async run(item: Item) {

        await Event.terminate(item);
        //  current token is already terminated in the above logic, we need to restore it
        item.status=ITEM_STATUS.wait;
        item.token.status=TOKEN_STATUS.running;

    }    
    async start(item: Item) {
        item.log("staring an Cancel Event " + this.node.isCatching);
        if (this.node.isCatching) {
            return NODE_ACTION.wait;
        }
        else {  // throw a message
            item.log("Cancel Event is throwing a TransactionCancel");

            // the transaction this ends: its own token, or up through those between (a gateway adds one)
            let scope = item.token;
            while (scope && (scope.originItem?.node as any)?.isTransaction !== true) scope = scope.parentToken;
            let transItem = scope?.originItem ?? item.token.parentToken.originItem;
  
            await item.token.processCancel(item);      // find the event and invoke it
            
            await Transaction.Cancel(transItem);
            // its way out is the cancel boundary event's token: the one that waited on the transaction has nothing left to do,
            // and left waiting it would keep the instance running with every item ended
            if (transItem.token.status === TOKEN_STATUS.wait)
                transItem.token.status = TOKEN_STATUS.terminated;

            return NODE_ACTION.error;
        }

    }

    describe() {
            return [['CancelTransaction', ``]];
    }
}
class CompensateEventBehaviour extends Behaviour {
    init() {
        this.node.subType = NODE_SUBTYPE.compensate;

    }
    async start(item: Item) {
        item.log("staring an Error Events " + this.node.isCatching);
        if (this.node.isCatching) {
            return NODE_ACTION.continue;
        }
        else {  // throw a message
            item.log("Compensate Event");
            const exec = item.token.execution;
            const ref = this.TransactionId;
            const done = (i: Item) => i.status == ITEM_STATUS.end && i !== item && (i.node?.attachments ?? []).some(e => e.subType == NODE_SUBTYPE.compensate);
            // what it compensates (BPMN 10.5.6): the activity it names (a transaction: its steps, as before; another
            // activity: its own completed runs); naming none, every completed activity of its own scope that can be,
            // the latest done first
            let targets: Item[];
            const named = ref ? (exec.getItems() as Item[]).filter(i => i.node?.id == ref) : [];
            const transaction = named.find(i => (i.node as any)?.isTransaction === true);
            if (transaction) { await Transaction.Compensate(transaction); return NODE_ACTION.continue; }
            if (ref) targets = named.filter(done);
            else targets = (exec.getItems() as Item[]).filter(i => done(i) && i.node.process === item.node.process);
            targets.sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0));
            item.token.decision({ seq: item.seq, element: item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id,
                action: targets.length ? 'compensates' : 'compensates nothing',
                why: [ref ? `the activity it names: ${ref}` : 'every completed activity of its scope', targets.length ? `compensated: ${targets.map(i => i.node.name || i.node.id).join(', ')}` : 'none was completed with a compensation handler'] });
            for (const target of targets) await Transaction.compensateItem(target);

            return NODE_ACTION.continue;
        }

    }

    get TransactionId() {
        if (this.definition['activityRef'])
            return this.definition['activityRef']['id'];
    }
    describe() {
            return [['Compensate', ``]];
    }
}


export { CompensateEventBehaviour , CancelEventBehaviour}