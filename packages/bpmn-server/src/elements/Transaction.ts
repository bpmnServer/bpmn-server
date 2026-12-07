import { Node } from './Node.js';

import { Token, TOKEN_TYPE } from '../engine/Token.js';
import { BPMN_TYPE, ITEM_STATUS, NODE_ACTION, NODE_SUBTYPE } from '../interfaces/Enums.js'

import { Process } from './Process.js';
import { IExecution } from '../interfaces/engine.js';
import { EXECUTION_STATUS } from '../interfaces/Enums.js';
import { Item } from '../engine/Item.js';
import { SubProcess } from './Tasks.js';

//NO_import { DecisionTable } from 'dmn-engine';

class Transaction extends SubProcess {
    get requiresWait() { return true; }       

    async end(item,cancel:Boolean=false) {
        //console.log('trans ending');
        super.end(item,cancel);

    }
    get isTransaction() { return true;}
    /**
     * Cancel Transaction
     *  is called by Throw Cancel Event
     *  
     *  1.  Aborts any started items in the transaction
     *  2.  Compensate any completed items
     *  
     * @param item
     */
    static async Cancel(transaction) {
        await Transaction.Compensate(transaction);

   }
    /**
     * Compensate Transaction
     *  is called by Throw Compensate Event
     *  this is called outside of the transaction
     *  
     *  1.  Compensate any completed items
     *  
     * @param item
     */
    /** A completed item compensated: its compensation boundary events fired (their handlers run). Whether it had one. */
    static async compensateItem(item: Item): Promise<boolean> {
        const toFire = [];
        (item.node.attachments ?? []).forEach(event => { if (event.subType == NODE_SUBTYPE.compensate) toFire.push(event); });
        for (const event of toFire) {
            const newToken = await Token.startNewToken(TOKEN_TYPE.BoundaryEvent, item.token.execution, event, null, item.token, item, null);
            await newToken.execution.signalItem(newToken.currentItem.id, null);
        }
        return toFire.length > 0;
    }
    static async Compensate(transItem) {

        try {

        if (transItem.node.isTransaction!==true)
            return;
        
        let trans = transItem.node as Transaction;
        let items = trans.getItems(transItem);


        for (let i = 0; i < items.length; i++) {
            let item: Item = items[i];
            //console.log(" checking item ", item.elementId, item.status);
            if (item.status == ITEM_STATUS.end) {

                let evnts = item.node.attachments;
                let toFire = [];
                if (evnts) {
                    evnts.forEach((event, key) => {
                        //console.log(item.elementId, 'event', event.subType);
                        if (event.subType == NODE_SUBTYPE.compensate) {
                            //console.log("--- firing event", event.id);
                            toFire.push(event);
                        }
                    });
                    for (let ev = 0; ev < toFire.length; ev++) {
                        //console.log(ev);
                        let newToken=await Token.startNewToken(TOKEN_TYPE.BoundaryEvent, item.token.execution, toFire[ev], null, item.token, item, null);
                        //console.log('New Token', newToken.status, newToken.currentItem.id, newToken.currentItem.status);
                        await newToken.execution.signalItem(newToken.currentItem.id,null);
                    }

                }
            }
        }
        }
        catch(exc) {
            console.log(exc);
        }

    }
    getNodes() {
        return this.childProcess.childrenNodes;
    }

    getItemsForToken(token) {

        let items = [];
        token.childrenTokens.forEach(t => {
            t.path.forEach(it => {
                if (it.node.type !== BPMN_TYPE.SequenceFlow)
                    items.push(it);
            });
            items = items.concat(this.getItemsForToken(t));
        });

        return items;
    }

    public getItems(item) {

        return this.getItemsForToken(item.token);
    }

    async start(item): Promise<NODE_ACTION> {
        return super.start(item);
    }
}


export {Transaction }