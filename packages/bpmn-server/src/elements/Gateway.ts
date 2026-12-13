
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
    // checks to see if a node can reach - has a potential path to - another node
    canReach(node,target) {

        if (node.id==target.id)
            return true;
        let path=this.getPotentialPath(node);

        return path.has(target.id);

    }

    /** Its incoming sequence flows: the flows a join counts (a message flow brings a message, not a branch). */
    get joinFlows() {
        return this.inbounds.filter(f => f.type !== BPMN_TYPE.MessageFlow);
    }
    /** Whether it joins or merges: more than one sequence flow in. An event-based gateway never does: its flows merge. */
    get converges(): boolean {
        return this.joinFlows.length > 1 && this.type !== BPMN_TYPE.EventBasedGateway;
    }

    private reachCache: Map<string, Set<string>>;
    /**
     * The incoming flows of this gateway that a node can reach without passing through it (BPMN 13.3: a path that does
     * not visit the gateway). The walk follows sequence flows, and from an activity the flows of its boundary events
     * too, since a boundary event's flow is a sequence-flow path. The graph does not change once loaded, so each node's
     * answer is kept.
     */
    inboundsReachable(node): Set<string> {
        this.reachCache ??= new Map();
        if (!node) return new Set();
        const cached = this.reachCache.get(node.id);
        if (cached) return cached;
        const reached = new Set<string>();
        if (node.id !== this.id) {
            const seen = new Set<string>([node.id]);
            const stack = [node];
            while (stack.length) {
                const n = stack.pop();
                const flows = [...(n.outbounds ?? []), ...(n.attachments ?? []).flatMap(b => b.outbounds ?? [])];
                for (const f of flows) {
                    if (f.type === BPMN_TYPE.MessageFlow || !f.to) continue;
                    if (f.to.id === this.id) { reached.add(f.id); continue; }
                    if (!seen.has(f.to.id)) { seen.add(f.to.id); stack.push(f.to); }
                }
            }
        }
        this.reachCache.set(node.id, reached);
        return reached;
    }

    /**
     * The incoming flow a token arrived at this gateway by (its id), or null. Recorded on the token as it moves
     * (Token.via) and saved with it. A token saved before 3.8 has none: it is worked out from the token's path, the
     * last flow into this gateway, or the flow from the node it split from.
     */
    arrivedBy(t: Token): string | null {
        const flows = this.joinFlows;
        if (t.via && flows.some(f => f.id === t.via)) return t.via;
        const path = t.path ?? [];
        for (let i = path.length - 1; i >= 0; i--) {
            const id = (path[i] as any)?.elementId ?? path[i]?.element?.id;
            if (!id || id === this.id) continue;
            const flow = flows.find(f => f.id === id) ?? flows.find(f => f.from?.id === id);
            return flow?.id ?? null;
        }
        const origin: any = t.originItem?.node;
        return origin ? (flows.find(f => f.from?.id === origin.id)?.id ?? null) : null;
    }

    /**
     * The other live tokens that bear on this join: those waiting at it, and those on their way that can still reach
     * one of its incoming flows (inboundsReachable). Tokens of the same loop pass only, when in a loop (#233).
     */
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

                    const reaches = token.currentNode.id == this.id || this.inboundsReachable(token.currentNode).size > 0;
                    ex.log(`            ..reaches: ${reaches} - token status: ${token.status} - item status ${token.currentItem.status}` );
                    if (reaches) {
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

    /**
     * Where a join stands as `item`'s token arrives at it, or is looked at again (Execution.checkJoins), by BPMN's rules:
     * - which incoming flows have a token (`occupied`: the arriving token's, and those of the tokens waiting here);
     * - parallel (BPMN 13.3.2): it fires once every incoming flow has a token;
     * - inclusive (BPMN 13.3, table 13.3): it waits for a branch (`pendingTokens`) only while that branch can reach an
     *   incoming flow with no token yet and none that has one; a branch that can only come back round a loop onto a
     *   flow that already has a token is not waited for;
     * - firing, it takes one token from each flow that has one (`consumed`, besides the arriving token); a second token
     *   on the same flow stays, and fires the join again (Execution.checkJoins).
     */
    analyzeConvergingTokens(item: Item) {
        const token = item.token;
        const waitingTokens: Token[] = [];
        const others: Token[] = [];
        for (const t of this.getRelatedTokens(item)) {
            if (t.status == TOKEN_STATUS.end || t.status == TOKEN_STATUS.terminated) continue;
            if (t.currentNode.id == this.id) waitingTokens.push(t);
            else others.push(t);
        }
        // the flows with a token: the arriving one's first, then those waiting here in the order they came
        const occupied = new Map<string, Token[]>();
        const unplaced: Token[] = [];
        for (const t of [token, ...waitingTokens]) {
            const flow = this.arrivedBy(t);
            if (flow) occupied.set(flow, [...(occupied.get(flow) ?? []), t]);
            else if (t !== token) unplaced.push(t);
        }
        const empty = this.joinFlows.map(f => f.id).filter(id => !occupied.has(id));
        let pendingTokens: Token[] = [];
        let ready: boolean;
        if (this.type == BPMN_TYPE.ParallelGateway)
            ready = empty.length == 0;
        else {
            pendingTokens = others.filter(t => {
                const reach = this.inboundsReachable(t.currentNode);
                return empty.some(f => reach.has(f)) && ![...occupied.keys()].some(f => reach.has(f));
            });
            ready = pendingTokens.length == 0;
        }
        // one token from each flow; a token whose flow is not known (saved before 3.8, its path lost) is taken, as before
        const consumed = [...[...occupied.values()].map(list => list[0]).filter(t => t !== token), ...unplaced];

        token.log('Gateway(' + item.element.name + '|' + item.element.id + ').convergeFlows: flows with a token: '
            + [...occupied.keys()].join(',') + ' without: ' + empty.join(',')
            + ' pendingTokens:' + pendingTokens.map(t => t.id).join(',') + ' waitingTokens:' + waitingTokens.map(t => t.id).join(',')
            + ' ready:' + ready);
        return { pendingTokens, waitingTokens, occupied, empty, ready, consumed };
    }

    async start(item: Item): Promise<NODE_ACTION> {

        item.token.log('Gateway(' + item.element.name+'|'+item.element.id + ').start: node.type=' + item.node.type);
        // an event-based gateway never joins: its flows in merge, each arrival waits for its events at once (a loop back
        // into it, after a reminder, a complaint). Joined as a converging gateway, a branch's arrival went on as its parent
        // token, from the item before it, and the event that came first no longer cancelled the others.
        if (!this.converges)
            return;
        item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: Starting a converging gateway, flows in: ' + this.joinFlows.length);
        // Branches arriving together: the one that joined them has ended this one; it does not join again
        if (item.token.status == TOKEN_STATUS.end || item.token.status == TOKEN_STATUS.terminated) {
            item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: token ' + item.token.id + ' was joined already');
            return NODE_ACTION.end;
        }

        // an exclusive merge (BPMN 13.3.2): each token passes through by itself; nothing waits and nothing is cancelled
        if (this.type == BPMN_TYPE.ExclusiveGateway) {
            const onTheirWay = this.getRelatedTokens(item).filter(t => t.status != TOKEN_STATUS.end && t.status != TOKEN_STATUS.terminated);
            if (onTheirWay.length)
                item.token.decision({
                    seq: item.seq, element: `gateway ${label(this)}`, action: 'continues',
                    why: ['merges its flows (exclusive): each branch passes through by itself',
                        `the others are not waited for nor cancelled (at ${[...new Set(onTheirWay.map(t => label(t.currentNode)))].join(', ')})`],
                });
            return this.goOn(item, []);
        }

        const state = this.analyzeConvergingTokens(item);
        if (!state.ready) {
            item.token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: not ready, return NODE_ACTION.wait');
            const names = (ids: string[]) => ids.map(id => label(this.joinFlows.find(f => f.id == id) ?? id)).join(', ');
            const why = this.type == BPMN_TYPE.ParallelGateway
                ? ['joins its branches (parallel): a token on every flow in',
                    `${state.occupied.size} of ${this.joinFlows.length}: waits for ${names(state.empty)}`]
                : ['joins its branches',
                    `waits for ${state.pendingTokens.length} still on the way (at ${[...new Set(state.pendingTokens.map(t => label(t.currentNode)))].join(', ')})`];
            item.token.decision({ seq: item.seq, element: `gateway ${label(this)}`, action: 'waits', why });
            return NODE_ACTION.wait;
        }
        const left = state.waitingTokens.filter(t => !state.consumed.includes(t));
        return this.goOn(item, state.consumed, ['joins its branches: all have arrived',
            ...(left.length ? [`one from each flow; ${left.length} more waiting on a flow already taken: it joins again`] : [])]);
    }

    /**
     * A firing of the join is one item, whichever way it goes on (the arriving token, or the branches' parent): the
     * tokens it takes (`consumed`) end, and the items they waited here with are dropped from their paths, so the
     * instance's items, its log and the Rationale show the join once per firing. The item that goes on (the arriving
     * token's) takes the first arrival's seq and start; its log line reads as that arrival.
     */
    private async takeAsOne(item: Item, consumed: Token[]) {
        const arrivedAs = item.seq;
        const logs: any[] = item.token.execution.instance?.logs ?? [];
        for (const t of consumed) {
            item.token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: ..converging ending token #' + t.id);
            const waited = t.currentItem;
            waited.status = ITEM_STATUS.end;
            await t.end(true);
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
    }

    /**
     * Goes on from a converging gateway, after ending the tokens it took from its flows (`consumed`). When the arriving
     * token is a branch of a split and no other branch of that split is still live (the join its last branch reaches),
     * the branches' parent token goes on from here, as one item. While another branch is still live (it may reach
     * another join, or this one on a later pass), the arriving token goes on by itself, and the parent waits for the
     * join that the last of them reaches.
     */
    async goOn(item: Item, consumed: Token[], why: string[] = null): Promise<NODE_ACTION> {
        const token = item.token;
        const decide = () => { if (why) token.decision({ seq: item.seq, element: `gateway ${label(this)}`, action: 'continues', why }); };
        const parentToken = token.parentToken;
        const live = (t: Token) => t.status != TOKEN_STATUS.end && t.status != TOKEN_STATUS.terminated && !t['joined'];
        const descends = (t: Token) => { for (let p = t.parentToken; p; p = p.parentToken) if (p.id == parentToken.id) return true; return false; };
        const branchesLive = (token.type == TOKEN_TYPE.Diverge && parentToken)
            ? ([...token.execution.tokens.values()] as Token[]).filter(t => t !== token && !consumed.includes(t) && live(t) && descends(t))
            : [];

        // one item for this firing, whichever way it goes on
        await this.takeAsOne(item, consumed);

        if (token.type != TOKEN_TYPE.Diverge || !parentToken || branchesLive.length) {
            if (branchesLive.length)
                token.log('Gateway(' + item.element.name + '|' + item.element.id + ').start: goes on with token ' + token.id
                    + '; branches still live: ' + branchesLive.map(t => t.id).join(','));
            decide();
            return NODE_ACTION.continue;
        }

        // the join its last branch reaches: the parent goes on
        const convergingGatewayCurrentNode = token.currentNode;
        item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: converged! the tokens taken ended');
        decide();
        const oldCurrentToken = item.token;
        // it is ended once the parent has gone on: until then, it is not on its way anywhere
        oldCurrentToken['joined'] = true;

        // the parent token goes on from this item
        item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: converged! restart the parent token from this item! parentToken='+parentToken.id);
        parentToken.status = TOKEN_STATUS.running;
        parentToken.setCurrentNode(convergingGatewayCurrentNode);
        parentToken.via = oldCurrentToken.via;
        item.token = parentToken;
        await parentToken.currentNode.run(item);
        await parentToken.currentNode.continue(item);
        await parentToken.goNext();

        // end the branch's own token
        oldCurrentToken.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: ending current child token ' + oldCurrentToken.id);
        oldCurrentToken.currentItem.status = ITEM_STATUS.end;
        await oldCurrentToken.terminate();

        item.token.log('Gateway(' + item.element.name+'|'+item.element.id +  ').start: all token terminate return NODE_ACTION.end');
        return NODE_ACTION.end;
    }
}


/**
 *  ExclusiveGatway:
 *      outbounds:  only 1 
 *      inbound:    only 1 - 
 * */
class XORGateway extends Gateway {

    /**
     * No flow that holds and no default: the gateway fails as a step does (spec exclusive-no-way-out): its item is
     * `error`, the call fails with the reason, and a retry (after the data is fixed) looks again. The flows that held
     * are kept for getOutbounds, not evaluated twice.
     */
    async run(item: Item): Promise<NODE_ACTION> {
        const ret = await super.run(item);
        if (this.outbounds.some(f => f.type !== BPMN_TYPE.MessageFlow)) {
            const held = await this.flowsThatHold(item);
            if (!held.length) {
                const flows = this.outbounds.filter(f => f.type !== BPMN_TYPE.MessageFlow).map(f => label(f)).join(', ');
                item.token.decision({ seq: item.seq, element: `gateway ${label(this)}`, action: 'has no way out',
                    why: ['none of its conditions held', [flows], 'and it has no default flow'] });
                const error: any = new Error(`Exclusive gateway ${label(this)}: no way out: none of the conditions of ${flows} held, and it has no default flow`);
                error.code = 'NO_WAY_OUT';
                throw error;
            }
            item['held'] = held;
        }
        return ret;
    }
    async getOutbounds(item: Item): Promise<Item[]> {
        const held = item['held'];
        if (!held) return super.getOutbounds(item);
        delete item['held'];
        const chosen = this.choose(held, item);
        this.explain(item, held, chosen);
        return chosen;
    }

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