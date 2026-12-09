
import { Execution } from '../engine/Execution.js';
import { Token, TOKEN_TYPE } from '../engine/Token.js';
import { type IBehaviour, Behaviour } from './behaviours/Behaviour.js';
import { NODE_ACTION, FLOW_ACTION, EXECUTION_EVENT, TOKEN_STATUS, ITEM_STATUS } from '../interfaces/Enums.js';
import { Node } from './Node.js';
import { BPMN_TYPE } from './NodeLoader.js';
import { Item } from '../engine/Item.js';
import { label } from './Flow.js';


// ---------------------------------------------


/*
 * how do i know when to converge pending tokens:
 *  1.  multi potential inbounds
 *  2.  how many tokens are active that branched off from the corresponding gateway:
 *      a) find the corresponding gateway??
 *            
 *      b) check all brnaches that passed through this gateway
 *      c) check if any still active (other than the calling one)
 *      
 *  Using the calling token: is a child , did it branch from a gateway - take it
 *              did it have a child branching from the gateway
 *              
 */
class Gateway extends Node {

    /**
      * 
      * @param item
      */
    /*  rule: DefaultFlow will only fire if no other flows are valid
     */
    async getOutbounds(item: Item): Promise<Item[]> {
        const held = await this.flowsThatHold(item);
        const chosen = this.choose(held, item);
        this.explain(item, held, chosen);
        return chosen;
    }

    /** Which of its flows the gateway takes, of those that hold (an exclusive gateway: one). */
    choose(held: Item[], item: Item): Item[] {
        return held;
    }

    /** The decision in words, for the instance's log: the flows taken and why, for a gateway that chooses. */
    explain(item: Item, held: Item[], chosen: Item[]) {
        const flows = this.outbounds.filter(f => f.type !== BPMN_TYPE.MessageFlow);
        if (flows.length < 2) return;
        const names = (list) => list.map(f => label(f.element ?? f)).join(', ');
        const defaultFlow = this.def.default ? flows.find(f => f.id === this.def.default.id) : null;
        const takesDefault = defaultFlow && chosen.some(c => c.element?.id === defaultFlow.id);
        const decide = (action: string, why: (string | string[])[]) =>
            item.token.decision({ seq: item.seq, element: `gateway ${label(this)}`, action, why });
        if (!chosen.length)
            decide('takes no flow', ['none of its conditions held', [names(flows)], 'and it has no default flow']);
        else if (takesDefault)
            decide(`takes its default flow ${label(defaultFlow)}`, ['none of the conditions of its other flows held', [names(flows.filter(f => f !== defaultFlow))]]);
        else if (chosen.length < held.length)
            decide(`takes ${names(chosen)}`, [`the conditions of ${names(held)} held`, 'an exclusive gateway takes one, the first']);
        else
            decide(`takes ${names(chosen)}`, [
                chosen.length < flows.length ? `of ${names(flows)}` : 'all its flows',
                ...(defaultFlow ? [`its default flow ${label(defaultFlow)} only when no other holds`] : []),
            ]);
    }

    /** The outgoing flows whose conditions hold; the default flow when none does. */
    async flowsThatHold(item: Item): Promise<Item[]> {

        if (this.def.default) {

            let defaultFlow;
            const outbounds = [];
            for(const flow of this.outbounds) {
                if (flow.id == this.def.default.id) {
                    defaultFlow = flow;
                }
                else {
                    let flowItem = new Item(flow, item.token);
                    if (await flow.run(flowItem) == FLOW_ACTION.take)
                        outbounds.push(flowItem);
                }
            }

            if (outbounds.length == 0 && defaultFlow) {
                let flowItem = new Item(defaultFlow, item.token);
                outbounds.push(flowItem)
            }
            item.token.log('..return outbounds' + outbounds.length);
            return outbounds;
        }
        else
            return super.getOutbounds(item);

    }

    /// Returns a list of node_ids of all potential (future) path for a given node
    getPotentialPath(node,path=null)  {
        if (path==null) 
            path=new Map();
        for (var i = 0; i < node.outbounds.length; i++) {
            let flow = node.outbounds[i];
            let toNode=flow.to;
            if (!path.has(toNode.id)) {
                path.set(toNode.id,toNode);
                this.getPotentialPath(toNode,path);
            }
        }
        return path;
    }
    /**
     * Whether a node races to `target`: reaches it without passing anything that comes after `target` (downstream of
     * it). A branch that reaches an exclusive merge only that way gets there by a loop, on a later pass (forward to the
     * join after the merge, round the rework loop, back): it is not racing to the merge, and the merge does not cancel it.
     * Branches racing to it, each through its own steps and joins before it, are cancelled as before (the first to arrive
     * goes on). Engine-semantics review 2026-12-06, Q29: a parallel branch beside an exclusive merge that a rework loop
     * reaches had its waiting task ended, and the join after the merge went on with one branch.
     */
    racesTo(node, target): boolean {
        const after = this.getPotentialPath(target);
        const seen = new Set<string>();
        const walk = (n): boolean => {
            if (!n || seen.has(n.id)) return false;
            seen.add(n.id);
            if (n.id == target.id) return true;
            if (n !== node && after.has(n.id)) return false;
            return (n.outbounds ?? []).some(flow => walk(flow.to));
        };
        return walk(node);
    }
    // checks to see if a node can reach - has a potential path to - another node
    canReach(node,target) {

        if (node.id==target.id)
            return true;
        let path=this.getPotentialPath(node);

        return path.has(target.id);

    }

    /** The incoming flow a token arrived on at this gateway (EXPERIMENT, #298). */
    arrivedBy(t: Token): string | null {
        // by ids: a flow item's element is not always the flow itself (a token read back keeps only its id)
        const path = t.path ?? [];
        for (let i = path.length - 1; i >= 0; i--) {
            const id = (path[i] as any)?.elementId ?? path[i]?.element?.id;
            if (!id || id == this.id) continue;
            const flow = this.inbounds.find(f => f.id == id) ?? this.inbounds.find(f => f.from?.id == id);
            return flow?.id ?? null;
        }
        const origin: any = t.originItem?.node;
        return origin ? (this.inbounds.find(f => f.from?.id == origin.id)?.id ?? null) : null;
    }
    /** The incoming flows of this gateway a node reaches without passing it (EXPERIMENT, #298). */
    incomingReached(node): Set<string> {
        const reached = new Set<string>(), seen = new Set<string>();
        const stack = [node];
        while (stack.length) {
            const n = stack.pop();
            for (const f of (n?.outbounds ?? [])) {
                if (f.to?.id == this.id) { reached.add(f.id); continue; }
                if (f.to && !seen.has(f.to.id)) { seen.add(f.to.id); stack.push(f.to); }
            }
        }
        return reached;
    }
    getRelatedTokens(item: Item) {
        let related=[];
        var ex=item.token.execution;

        ex.log(`Gateway.getRelatedTokens: for ${item.token.id}` );
        ex.tokens.forEach(token => {
            const branch = token.originItem ? token.originItem.elementId : 'root';
            const parent = token.parentToken ? token.parentToken.id : '-';
            let p='';
            for(var i=0;i<token.path.length;i++)
                {p+=''+token.path[i].node.id+'->'; }
            ex.log(`        ..token: ${token.id} - ${token.status} - ${token.type} current: ${token.currentNode.id} from ${branch} child of ${parent} path: ${p} ` );

            // a token left at a flow split into branches (a sub-process's own token, kept to end it): its branches are
            // the tokens on their way, not it. It made the join's walk fail inside a sub-process whose branches ran at once
            if (token.currentItem && !(token.currentNode as any)?.outbounds) {
                ex.log(`            ..not on its way: ${token.id} is at a flow (it split)`);
            }
            else if (token.currentItem)
            {
                // a running token whose item has ended is on its way to its next node: still to arrive
                if ( (token.id != item.token.id) &&
                    ((token.currentItem.status != ITEM_STATUS.end && token.currentItem.status != ITEM_STATUS.terminated && token.currentItem.status != ITEM_STATUS.cancelled)
                        || (token.status == TOKEN_STATUS.running && !token['joined']))) {

                    let canReach=this.canReach(token.currentNode,this);
                    ex.log(`            ..canReach: ${canReach} - token status: ${token.status} - item status ${token.currentItem.status}` );
                    if (canReach) {
                        // fix to bug #233 -- gateway mixes incoming flow for loops
                        //  loops need to be split by using keys
                        //  Rule: gateway inside a loop only waits of the loop flows
                      if (token.itemsKey!==null && item.token.itemsKey!==null) 
                        {
                        if ((item.token.itemsKey+'.'+token.itemsKey).startsWith(token.itemsKey+'.'))
                        related.push(token);
                        }
                      else  // normal case no keys
                        related.push(token);
                    } 
                        
                }
            }
        });

        related.forEach(t=>{
            ex.log(`    .. related token: ${t.id} ${t.status} ${t.itemsKey}` );
        });
        return related;
    }

    analyzeConvergingTokens(item: Item) {
        const waitingTokens: Token[] = [];
        const pendingTokens: Token[] = [];
        const token=item.token;
        const related= this.getRelatedTokens(item);

        related.forEach(t=>{
            if (t.status != TOKEN_STATUS.end && t.status != TOKEN_STATUS.terminated) {
                if ((t.currentNode.id == this.id)) {
                    token.log('Gateway(' +item.element.name+'|'+item.element.id + ').convergeFlows: ... child token '+ t.id+' in current gateway => add to waitingTokens currentNode=' + t.currentNode.id);
                    waitingTokens.push(t);
                } else {
                    token.log('Gateway(' +item.element.name+'|'+item.element.id + ').convergeFlows: ... adding to pendingTokens '+ t.id+' node' + t.currentNode.id+' target '+this.id);
                    pendingTokens.push(t);
                }
            }
        });

        // EXPERIMENT (discussion #298): BPMN's table 13.3 for an inclusive join, switched on by OWF_GATEWAY_RULES=bpmn
        if (process.env.OWF_GATEWAY_RULES === 'bpmn' && this.type == BPMN_TYPE.InclusiveGateway) {
            const occupied = new Set([this.arrivedBy(token), ...waitingTokens.map(t => this.arrivedBy(t))].filter(Boolean));
            const before = pendingTokens.length;
            const keep = pendingTokens.filter(t => {
                const reached = this.incomingReached(t.currentNode);
                const toEmpty = [...reached].some(f => !occupied.has(f));
                const toOccupied = [...reached].some(f => occupied.has(f));
                return toEmpty && !toOccupied;
            });
            pendingTokens.length = 0;
            pendingTokens.push(...keep);
            if (keep.length != before) token.log(`Gateway(${this.id}) BPMN 13.3: not waited for: ${before - keep.length}`);
        }

        waitingTokens.forEach(t => {
            token.log('Gateway(' +item.element.name+'|'+item.element.id +  ').convergeFlows: ... waitingTokens token id:' + t.id + ' currentNode.id:' + t.currentNode.id);
        });
        token.log('Gateway(' +item.element.name+'|'+item.element.id + ').convergeFlows: '
            +'  pendingTokens:' + pendingTokens.length 
            +'  waitingTokens:' + waitingTokens.length );

        return { pendingTokens, waitingTokens};

    }

    async start(item: Item): Promise<NODE_ACTION> {

        item.token.log('Gateway(' + item.element.name+'|'+item.element.id + ').start: node.type=' + item.node.type);
        // an event-based gateway never joins: its flows in merge, each arrival waits for its events at once (a loop back
        // into it, after a reminder, a complaint). Joined as a converging gateway, a branch's arrival went on as its parent
        // token, from the item before it, and the event that came first no longer cancelled the others.
        // EXPERIMENT (discussion #298): with OWF_GATEWAY_RULES=bpmn an exclusive merge lets each token through on its own
        const passThrough = process.env.OWF_GATEWAY_RULES === 'bpmn' && this.type == BPMN_TYPE.ExclusiveGateway;
        if (this.inbounds.length > 1 && this.type !== BPMN_TYPE.EventBasedGateway && !passThrough) { // converging .....
            item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: Starting a converging gateway this.inbounds.length=' + this.inbounds.length);
            // Branches arriving together: the one that joined them has ended this one; it does not join again
            if (item.token.status == TOKEN_STATUS.end || item.token.status == TOKEN_STATUS.terminated) {
                item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: token ' + item.token.id + ' was joined already');
                return NODE_ACTION.end;
            }

            let result = this.analyzeConvergingTokens(item);
            // an exclusive merge cancels only the branches racing to it: one that must pass a join first is not racing
            if (this.type == BPMN_TYPE.ExclusiveGateway) {
                const racing = result.pendingTokens.filter(t => this.racesTo(t.currentNode, this));
                if (racing.length < result.pendingTokens.length)
                    item.token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: not cancelled (a join first): '
                        + result.pendingTokens.filter(t => !racing.includes(t)).map(t => t.id).join(','));
                result.pendingTokens = racing;
            }
            // EXPERIMENT (discussion #298): with OWF_GATEWAY_RULES=bpmn a parallel join waits for a token on every flow
            // into it (BPMN 13.3.2), not for the live tokens that can reach it: one cancelled on its way leaves it waiting
            if (process.env.OWF_GATEWAY_RULES === 'bpmn' && this.type == BPMN_TYPE.ParallelGateway) {
                const occupied = new Set([this.arrivedBy(item.token), ...result.waitingTokens.map(t => this.arrivedBy(t))].filter(Boolean));
                if (occupied.size < this.inbounds.length) {
                    item.token.decision({
                        seq: item.seq, element: `gateway ${label(this)}`, action: 'waits',
                        why: ['joins its branches (parallel)', `a token on every flow in: ${occupied.size} of ${this.inbounds.length}`],
                    });
                    return NODE_ACTION.wait;
                }
                result.pendingTokens = [];
            }
            // wait for pending tokens
            if (result.pendingTokens.length > 0) {
                if (this.type == BPMN_TYPE.ExclusiveGateway) {

                    item.token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: cancel other pendingTokens.length=' + result.pendingTokens.length);
                    for (const t of [...result.pendingTokens]) {
                        item.token.log("..cancel ending token #" + t.id);
                        t.currentItem.status = ITEM_STATUS.end;
                        await t.terminate();
                    }
                    item.token.decision({
                        seq: item.seq, element: `gateway ${label(this)}`, action: 'continues',
                        why: ['joins its branches (exclusive): the first to arrive goes on',
                            `the others are cancelled (at ${[...new Set(result.pendingTokens.map(t => label(t.currentNode)))].join(', ')})`],
                    });

                }
                else {
                    item.token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: result.pendingTokens.length = ' + result.pendingTokens.length + ' > 0 return NODE_ACTION.wait');
                    const at = [...new Set(result.pendingTokens.map(t => label(t.currentNode)))].join(', ');
                    item.token.decision({
                        seq: item.seq, element: `gateway ${label(this)}`, action: 'waits',
                        why: ['joins its branches', `waits for ${result.pendingTokens.length} still on the way (at ${at})`],
                    });
                    return NODE_ACTION.wait;
                }
            }
            else if (item.token.type==TOKEN_TYPE.Diverge){
                // No pending tokens
                let parentToken = item.token.parentToken;
                let convergingGatewayCurrentNode = item.token.currentNode;

                item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: let us converge now waitingTokens.length=' + result.waitingTokens.length);
                item.token.log('..let us converge now ');
                // The gateway is one item: the branches that waited here gave theirs; this one, which goes on, takes the
                // first one's seq and start (when the first branch arrived), and theirs are dropped
                const arrivedAs = item.seq;
                const logs: any[] = item.token.execution.instance?.logs ?? [];
                for (const t of result.waitingTokens) {
                    item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: ..converging ending token ' + t.id);
                    item.token.log("..converging ending token #" + t.id);
                    const waited = t.currentItem;
                    waited.status = ITEM_STATUS.end;
                    await t.end(true);
                    //await t.terminate();
                    if (waited !== item && waited.node?.id === this.id) {
                        if (waited.seq != null && (item.seq == null || waited.seq < item.seq)) item.seq = waited.seq;
                        if (waited.startedAt && (!item.startedAt || waited.startedAt < item.startedAt)) item.startedAt = waited.startedAt;
                        const at = t.path.indexOf(waited);
                        if (at >= 0) t.path.splice(at, 1);
                    }
                }
                // the log as one item: this branch's start is its arrival at the gateway
                if (item.seq !== arrivedAs) {
                    const action = (seq, what) => `{"seq":${seq},"type":'${this.type}',"id":'${this.id}',"action":'${what}'}`;
                    const started = logs.findIndex(l => l?.message === action(arrivedAs, 'Started'));
                    if (started >= 0) logs[started].message = action(item.seq, 'Arrived');
                }

                
                // -------------------------------------------------------------------------------------------------
                // Create a new Token at converging  gateway
                // -------------------------------------------------------------------------------------------------
                //item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: Creating a new Token at converging  gateway ..... ');
                //await Token.startNewToken(TOKEN_TYPE.Primary,item.token.execution, item.token.currentNode, null, item.token, item, null);
                //item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: new Token created ');

                item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: converged! all waiting tokens ended');
                item.token.decision({ seq: item.seq, element: `gateway ${label(this)}`, action: 'continues', why: ['joins its branches: all have arrived'] });

                const oldCurrentToken = item.token;
                // it is ended once the parent has gone on: until then, it is not on its way anywhere
                oldCurrentToken['joined'] = true;

                // -------------------------------------------------------------------------------------------------
                // Move the waiting token at diverging gateway
                // -------------------------------------------------------------------------------------------------
                if (parentToken) {
                    item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: converged! restart the parent token from this item! parentToken='+parentToken.id);
                    //item.token.moveToCurrentNode()
                    parentToken.status = TOKEN_STATUS.running;
                    parentToken.setCurrentNode(convergingGatewayCurrentNode);
                    item.token = parentToken;
                    //await item.token.signal(null);
                    const ret = await parentToken.currentNode.run(item);
                    let result = await parentToken.currentNode.continue(item);
                    result = await parentToken.goNext();
                
                            
                    // -------------------------------------------------------------------------------------------------
                    // end current token
                    // -------------------------------------------------------------------------------------------------
                    oldCurrentToken.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: ending current child token ' + oldCurrentToken.id);
                    oldCurrentToken.currentItem.status = ITEM_STATUS.end;
                    await oldCurrentToken.terminate();
                
                    item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: all token terminate return NODE_ACTION.end');
                    return NODE_ACTION.end;
                }
            }
            else { // there are still pending tokens need to be cancelled or ended
                for (const t of [...result.waitingTokens]) {
                    item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: ..converging ending token ' + t.id);
                    t.currentItem.status = ITEM_STATUS.end;
                    await t.end(true);
                }
               return NODE_ACTION.continue;
        }

        }
    }

    
}

/**
 *  ExclusiveGatway:
 *      outbounds:  only 1 
 *      inbound:    only 1 - 
 * */
class XORGateway extends Gateway {

    choose(held: Item[], item: Item): Item[] {
        if (held.length > 1) {
            item.token.log('..XORGateway : removed other outbounds , took the first');
            return [held[0]];
        }
        return held;
    }

}
/**
 * trick here is once one event is met all others must be cancelled
 * 
 * How will I know?
 *      when one of my events is fired shoudl I subscribe to the event or get directly notified?
 * */
class EventBasedGateway extends Gateway {
    working = false;
    listener;

    restored(item: Item) {
        super.resume(item);
    }
    async run(item: Item): Promise<NODE_ACTION> {
        return NODE_ACTION.end;
    }
    async cancelAllBranched(endingItem: Item) {
        if (this.working)
            return;
        this.working = true;
        const self = this;

        for (const token of [...endingItem.token.execution.tokens.values()]) {

            if (token.status == TOKEN_STATUS.wait && token.currentItem.id != endingItem.id) {
                if (token.originItem && token.originItem.node.id == self.id)
                     {

                    endingItem.token.log(`..EventBasedGateway:<${self.id}>-- cancelling  ${token.currentNode.id} `);
                    endingItem.token.decision({
                        seq: endingItem.seq, element: `event-based gateway ${label(self)}`, action: `cancels ${label(token.currentNode)}`,
                        why: [`${label(endingItem.node)} happened first`],
                    });

                    await token.terminate();
                }
            }
        }
        this.working = false;
    }
}

export {Gateway,XORGateway , EventBasedGateway }