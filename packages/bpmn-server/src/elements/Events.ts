import { Node } from './Node.js';
import { Behaviour_names } from './behaviours/BehaviourLoader.js';
import { Loop } from '../engine/Loop.js';
import { TOKEN_TYPE } from '../engine/Token.js';
import { NODE_ACTION, NODE_SUBTYPE } from '../interfaces/Enums.js';
import { Item } from "../engine/Item.js";
import { ITEM_STATUS, TOKEN_STATUS } from '../interfaces/Enums.js';

class Event extends Node {

    hasMessage() {
        return this.getBehaviour(Behaviour_names.MessageEventDefinition);
    }
    hasSignal() {
        return this.getBehaviour(Behaviour_names.SignalEventDefinition);
    }
    hasTimer() {
        return this.getBehaviour(Behaviour_names.TimerEventDefinition);
    }
    /**
     * 
     * 	using token: check if fromEventBasedGateway;	if yes cancel all other events
     * 	
     * @param item
     */
    async start(item: Item): Promise<NODE_ACTION> {
        return super.start(item);
    }

    async end(item: Item,cancel: Boolean=false) {

        return await super.end(item,cancel);
    }
    get canBeInvoked() { return true; }

    /**
     * is called by 
     *  -   boundaryEvent (intrupting)
     *  -   Error,Cancel Event
     *  -   End event (abort)
     *  
     * 
     * @param item the curremt event item 
     */
    static async terminate(item) {

        if (!item.token.parentToken)
            return;
        item.token.log('BoundaryEvent(' + item.node.id + ').run: isCancelling .. parentToken: '+item.token.parentToken.id);
        // the activity it interrupts is cancelled (so it does not run on), and when. Only that activity: on a sub-process,
        // its token's current item is what is inside it (a flow already taken, a step): that ran, or is cancelled as its
        // token ends; the sub-process's own item is cancelled below. (A flow into an error end event was recorded cancelled.)
        const interrupted = item.token.parentToken.currentItem;
        if (interrupted && interrupted.node === item.node.attachedTo) {
            const wasWaiting = interrupted.status === ITEM_STATUS.wait;
            interrupted.status = ITEM_STATUS.cancelled;
            if (!interrupted.endedAt) interrupted.endedAt = new Date();
            if (wasWaiting) await interrupted.node.interrupted(interrupted);
        }
        /* fix bug #86
        */
        item.status = ITEM_STATUS.end;
        // it fired: its own end (Node.end, with its end listeners and output) still runs, where a cancel does not
        item['fired'] = true;

        if (!item.endedAt) {
            item.endedAt = new Date();
        }

        // check for loop:
        if (item.node.attachedTo.loopDefinition)
            {   // cancel all items of the loop

                await Loop.cancel(item);
            }
        //
        let pToken=item.token.parentToken;  // to be terminated 

        if (pToken.type==TOKEN_TYPE.SubProcess && pToken.parentToken && pToken.parentToken.type==TOKEN_TYPE.Instance)
                await pToken.parentToken.terminate();
        else 
                await item.token.parentToken.terminate();
                
        if (item.token.parentToken.originItem && item.token.parentToken.originItem.elementId==item.node.attachedTo.id) { // finding the attached item
            await item.token.parentToken.originItem.node.end(item.token.parentToken.originItem,true);
        }
   
    }    
}

class CatchEvent extends Event {

    get isCatching(): boolean { return true; } 

    /** A link catch event (spec link-event): its throw's token goes on through it, nothing to wait for. */
    get isLink(): boolean {
        return !!this.def?.eventDefinitions?.some(d => d.$type === 'bpmn:LinkEventDefinition');
    }
    get requiresWait() {
        return !this.isLink;
    }
    get canBeInvoked() {
        return !this.isLink;
    }

    async start(item: Item): Promise<NODE_ACTION> {
        return super.start(item);
    }
}
class BoundaryEvent extends Event {

    get isCatching(): boolean { return true; } 

    isCancelling: boolean;
    constructor(id, process, type, def) {
        super(id, process, type, def);

        this.isCancelling = true;
        if ((typeof this.def['cancelActivity'] !=='undefined') && (this.def['cancelActivity'] === false))
            this.isCancelling=false;

    }
    get requiresWait() {
        return true; 
    }
    get canBeInvoked() {
        return true; 
    }

    async start(item: Item): Promise<NODE_ACTION> {
        return await super.start(item);
    }
    async run(item: Item): Promise<NODE_ACTION> {

        //if (item.token.parentToken && (item.token.parentToken.currentItem.status == ITEM_STATUS.end))   // in cancelling mode
        //    return;   why would I call run if am cancelling?
        var ret=await super.run(item);

        // a compensation boundary event never interrupts: its activity is done; it runs the activity's handler
        if (this.isCancelling && this.subType !== NODE_SUBTYPE.compensate) {
            
            item.token.status=TOKEN_STATUS.terminated;
            await Event.terminate(item);
            item.token.status=TOKEN_STATUS.wait;
            
            //  current token is already terminated in the above logic, we need to restore it
            item.token.status=TOKEN_STATUS.running;
        }

        return ret;
    }
}
class ThrowEvent extends Event {

    /**
     * 
     * 	using token: check if fromEventBasedGateway;	if yes cancel all other events
     */

    get isCatching(): boolean { return false; } 

    async start(item: Item): Promise<NODE_ACTION> {
        return await super.start(item);
    }
    async run(item: Item): Promise<NODE_ACTION> {

        return NODE_ACTION.end;
    }
}

class EndEvent extends Event {

    get isCatching(): boolean { return false; } 
    async end(item: Item,cancel) {

        let subProcessToken=item.token.getSubProcessToken();
        if (subProcessToken && item.status !== ITEM_STATUS.end && item.status !== ITEM_STATUS.cancelled)
        {
            // reached, it ends its sub-process, which cancels what is left there: not this end event (Node.end)
            if (!cancel) item['ending'] = true;
            await subProcessToken.end(cancel, item.token);
        }
        
        // reached, an end event has done all it does: when what is left is cancelled while it runs (a branch beside it
        // ended the sub-process), it is still recorded as ended, not cancelled (the flow is as before)
        const reached = cancel == true && item.status === ITEM_STATUS.start;
        const ret = await super.end(item,cancel);
        if (reached && item.status === ITEM_STATUS.cancelled)
            item.status = ITEM_STATUS.end;
        return ret;
    }
}
class StartEvent extends Event {
    constructor(id, process, type, def) {
        super(id, process, type, def);
        this.candidateGroups= this.def.$attrs["camunda:candidateGroups"];
        this.candidateUsers = this.def.$attrs["camunda:candidateUsers"];
        if (this.def.$attrs && this.def.$attrs["camunda:initiator"]) {
            this.initiator = this.def.$attrs["camunda:initiator"];
        }
    }
    async start(item: Item): Promise<NODE_ACTION> {

        if (this.initiator)
            {
            item.token.data[this.initiator]=item.userName;
            }
        return await super.start(item);
    }

    get isCatching(): boolean { return true; }

    /** An event sub-process's start that interrupts its scope: BPMN's default, and an error start always does. */
    get interrupts(): boolean {
        if (!(this.process as any)?.def?.triggeredByEvent) return false;
        return this.subType === NODE_SUBTYPE.error || this.def.isInterrupting !== false;
    }
    async run(item: Item): Promise<NODE_ACTION> {
        const ret = await super.run(item);
        if (item.token.type == TOKEN_TYPE.EventSubProcess && this.interrupts)
            await StartEvent.interruptScope(item);
        return ret;
    }
    /**
     * An interrupting event sub-process started (spec event-subprocess-interrupting, -error-interrupts): what else runs
     * in its scope is cancelled, the branches of the main flow and the other event sub-processes' starts; the handler
     * goes on, and the scope completes when it does.
     */
    static async interruptScope(item: Item) {
        const token = item.token, scope = token.parentToken;
        // in the scope: below its token (the whole case when the scope is the process); the handler's own tokens not
        const within = (t, top) => { for (let p = t.parentToken; p; p = p.parentToken) if (p === top) return true; return false; };
        // not a token at an end event: it is ending (the error end event that threw what this start catches, among them),
        // and cancelling it would end its sub-process, this handler with it
        const others = [...token.execution.tokens.values()].filter((t: any) => t !== token && !within(t, token)
            && (!scope || within(t, scope)) && t.currentNode?.type !== 'bpmn:EndEvent'
            && t.status !== TOKEN_STATUS.end && t.status !== TOKEN_STATUS.terminated);
        // in a sub-process, its own token carries its main flow: that step is cancelled, the token stays (the
        // sub-process), and completes when the handler ends (EndEvent.end)
        const own = scope && scope.status !== TOKEN_STATUS.end && scope.status !== TOKEN_STATUS.terminated
            && scope.currentItem && scope.currentItem.node?.type !== 'bpmn:SubProcess'
            && (scope.currentItem.status === ITEM_STATUS.wait || scope.currentItem.status === ITEM_STATUS.start) ? scope.currentItem : null;
        if (!others.length && !own) return;
        token.decision({
            seq: item.seq, element: `start ${item.node.name || item.node.id}`, action: 'interrupts its scope',
            why: [item.node.subType === NODE_SUBTYPE.error ? 'an error start always interrupts' : 'an interrupting event sub-process (isInterrupting)',
                `cancelled: ${[own, ...others.map(t => t.currentItem)].filter(Boolean).map(i => i.node?.id).join(', ')}`],
        });
        for (const t of others) await t.terminate();
        if (own) {
            const wasWaiting = own.status === ITEM_STATUS.wait;
            own.status = ITEM_STATUS.cancelled;
            if (!own.endedAt) own.endedAt = new Date();
            if (wasWaiting) await own.node.interrupted(own);
            scope.status = TOKEN_STATUS.wait;
        }
    }
}

export {Event,StartEvent, EndEvent , CatchEvent,ThrowEvent , BoundaryEvent}