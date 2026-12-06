import { Token, TOKEN_TYPE } from './Token.js';
import { Node } from '../elements/Node.js';
import { BPMN_TYPE } from '../elements/NodeLoader.js';
import { Behaviour_names } from '../elements/behaviours/BehaviourLoader.js';
import { LoopBehaviour } from '../elements/behaviours/Loop.js';

import { Execution } from './Execution.js';
import { ScriptHandler } from './ScriptHandler.js';
import { ITEM_STATUS, TOKEN_STATUS } from '../interfaces/Enums.js';
import { DataHandler } from './DataHandler.js';
import { scriptOf } from './Expressions.js';

class Loop {
    id;
    node;
    ownerToken;
    definition: LoopBehaviour;
    sequence;
    dataPath;
    _items: any[];
    completed=1;  // since it is only computed on completion, used to count # completed for parallel loops
    isSequential() { return (this.definition.isSequential()); }
    isStandard() { return (this.definition.isStandard()); }

    constructor(node: Node, token: Token, dataObject?: any) {

        this.node = node;
        this.ownerToken = token;

        this.id = token.execution.getNewId('loop');
        if (dataObject) {
            this.id = dataObject.id;
            this._items = dataObject.items;
            this.completed = dataObject.completed;
            this.sequence = dataObject.sequence;
            this.definition = node.loopDefinition;
            this.endFlag = dataObject.endFlag;
            this.endAsked = dataObject.endAsked;
        }
        else {
            this.definition = node.loopDefinition;
            this.completed = 1;
            this.sequence = 0;
            if (token.dataPath!=='')
                this.dataPath = token.dataPath + '.' + this.node.id;
            else
                this.dataPath = this.node.id;

        }
    }
    save() {
        return {
            id: this.id, nodeId: this.node.id, ownerTokenId: this.ownerToken.id, dataPath: this.dataPath,
            items: this._items, endFlag: this.endFlag, endAsked: this.endAsked,
            completed: this.completed, sequence: this.sequence
        };
    }
    // for Manual Loops:
    endFlag=false;
    /** end() was called: a parallel or sequential loop ends at this round's end, as its completion condition ends it */
    endAsked=false;
    /**
     * Ends the loop: a standard loop at its next round; a parallel or sequential one when the current round ends (a
     * script or listener of that round calls it), the rounds still running cancelled and the loop going on.
     */
    end() {
        this.endAsked=true;
        if (this.isStandard())
            this.endFlag=true;
    }
    static load(execution, dataObject): Loop {

        let node = execution.getNodeById(dataObject.nodeId);
        let ownerToken = execution.getToken(dataObject.ownerTokenId);
        let loop = new Loop(node, ownerToken, dataObject);
        loop.dataPath = dataObject.dataPath;
        loop.sequence = dataObject.sequence;
        loop._items=dataObject.items;
        return loop;

    }
    getKeyName() {
        return 'loopKey';
    }
    async getItems() {
        if (this._items==null) {
            this._items=await this.ownerToken.execution.scriptHandler.evaluateExpression(this.ownerToken,this.definition.collection, 'collection');
            if (Number.isInteger(this._items))
            {
                this._items=[...Array(this._items).keys()];
            }
        }
 
        return this._items;
    }
    async isDone(): Promise<boolean> {
        let items=await this.getItems();
        return (this.sequence > items.length - 1)
    }
    async getNext() {
        let items=await this.getItems();
        if (items.length>this.sequence)
            return items[this.sequence++];
        else
            return null;
    }
    /** A round's key in the loop's data: its element, or its index when the element is an object. */
    roundKey(entry, index: number) {
        return entry !== null && typeof entry === 'object' ? index : entry;
    }
    /** A round's own data: its element under the loop's elementVariable, and its index (loopCounter). */
    roundData(entry, index: number) {
        const name = this.definition.elementVariable;
        return name ? { [name]: entry, loopCounter: index } : {};
    }
    /**
     * After a round: the completion condition, given Camunda's counts (nrOfInstances, nrOfCompletedInstances,
     * nrOfActiveInstances) and `rounds`, each round's data; true: no more rounds. The values are written into
     * the expression, so any script handler (the sandbox too) sees them.
     */
    /**
     * A standard loop after a round: another one? Not when end() was called, its loopMaximum is reached, or its
     * loopCondition no longer holds (BPMN: tested after each round). With neither, only end() ends it, as before. The
     * condition was not read before 3.9: a loop of automatic steps went round for ever.
     */
    async continues(token: Token): Promise<boolean> {
        if (this.endFlag)
            return false;
        const rounds = this.sequence;
        const element = `loop of ${this.node.name ? `'${this.node.name}' (${this.node.id})` : this.node.id}`;
        const max = this.definition.loopMaximum;
        if (max !== undefined && rounds >= max) {
            token.decision({ seq: token.currentItem?.seq, element, action: 'ends', why: ['loopMaximum', `${rounds} of ${max} rounds done`] });
            return false;
        }
        const condition = this.definition.loopCondition;
        if (!condition)
            return true;
        const again = !!(await token.execution.scriptHandler.evaluateCondition(token.currentItem, condition.body, condition.language, 'loopCondition'));
        token.decision({ seq: token.currentItem?.seq, element, action: again ? 'goes round again' : 'ends',
            why: ['loopCondition', [condition.body], `after round ${rounds}`, `result: ${again}`] });
        return again;
    }
    async completes(token: Token): Promise<boolean> {
        const condition = this.definition.completionCondition;
        if (!condition)
            return false;
        const items = await this.getItems();
        const all = DataHandler.getData(token.execution.instance.data, this.dataPath) ?? {};
        const rounds = items.map((entry, i) => all[this.roundKey(entry, i)] ?? {});
        const total = items.length;
        const completed = this.isSequential() ? this.sequence : this.completed - 1;
        const active = this.isSequential() ? 0 : total - completed;
        const code = `((nrOfInstances, nrOfCompletedInstances, nrOfActiveInstances, rounds) => (${scriptOf(condition)}))`
            + `(${total}, ${completed}, ${active}, ${JSON.stringify(rounds)})`;
        const done = !!(await token.execution.scriptHandler.evaluateExpression(token.currentItem, code, 'completionCondition'));
        token.decision({
            seq: token.currentItem?.seq, element: `loop of ${this.node.name ? `'${this.node.name}' (${this.node.id})` : this.node.id}`,
            action: done ? 'completes' : 'goes on',
            why: ['completionCondition', [condition], `${completed} of ${total} rounds done`, `result: ${done}`],
        });
        return done;
    }
    /**
     * 
     * @param token 
     *    
     *  is called before Node execute and before an item is created
     *  
     */
          
    static async checkStart(token) {
        
        const loopDefinition = token.currentNode.loopDefinition;
        if (loopDefinition) {

            if (token.loop && token.loop.node.id == token.currentNode.id) // already assigned a loop
            {
                return true; // go ahead and execute
            }

            /**
             * an item is already created belonging to current token,
             *  this item will not be used in the loop
             */            
            // token.currentItem.status=ITEM_STATUS.end;
            let loop = new Loop(token.currentNode, token);


            if (loopDefinition.isSequential()) {
                // are we starting a new loop or continueing in an exiting one?

                const index = loop.sequence;
                let entry = await loop.getNext();
                let seq = loop.roundKey(entry, index);
                let data = loop.roundData(entry, index);

                let newToken = await Token.startNewToken(TOKEN_TYPE.Instance,token.execution, token.currentNode,
                        loop.dataPath+'.'+seq, token, token.currentItem, loop, data,false,seq);

                return false; // launching new token; stop this one

            }
            else if (loopDefinition.isStandard()) {
                token.log("standard loop");
                // are we starting a new loop or continueing in an exiting one?
                try {

                    let seq = loop.sequence++;//await loop.getNext();
                    let data = {};
                    // a standard loop repeats the step on the case's data (its loopCondition reads what a round set):
                    // its rounds share their token's scope; before 3.9 each had its own (<step>.<n>), unseen by the condition
                    let newToken = await Token.startNewToken(TOKEN_TYPE.Instance, token.execution, token.currentNode, 
                            token.dataPath, token, token.currentItem, loop, data,false,seq);
                }
                catch (exc) {
                    console.log(exc);
                }


                return false; // launching new token; stop this one

            }
            else { // parallel 
                // launch as many tokens as needed
                let seq;
                let items=await loop.getItems();

                if (items) {
                    let tokens=[];
                    for (seq = 0; seq < items.length; seq++) {
                        let entry = items[seq];
                        let key = loop.roundKey(entry, seq);
                        let data = loop.roundData(entry, seq);
                        let newToken = await Token.startNewToken(TOKEN_TYPE.Instance, token.execution, token.currentNode,
                             loop.dataPath+'.'+key , token, token.currentItem, loop, data,true,key);
                        tokens.push(newToken);

                        token.log('created token '+newToken.id+' for ' + entry);

                    }
                    for(let i=0;i<tokens.length;i++)
                    {
                        await tokens[i].execute();
                    }

                }
                else {
                    token.error("loop has no items");
                }

                token.log('..loop: fired all tokens' + seq);
                return false; // launching new tokens; stop this one

            }
        }
        else
            return true; // continue with the normal logic 
    }
    static async cancel(fromItem) {
        // cancel all items of the loop
        if (!fromItem || !fromItem.token.loop)
            return;

        // if loop belongs to my parent - nothing to cancel
        let token=fromItem.token;
        let currentLoop=fromItem.token.loop.id;

        if (token.parentToken && token.parentToken.loop && token.parentToken.loop.id == currentLoop)
            return; // loop belongs to my parent, let him cancel

        let promises=[]
        let tokens=[];

        fromItem.token.log(`..loop.cancel ${currentLoop}`);

        fromItem.token.execution.tokens.forEach(t=>{
            if (t.loop && t.loop.id == currentLoop && t.id !==fromItem.token.id)
                    tokens.push(t);
        });
        // the loop's tokens share one parent: the token at the loop's own item. With no sibling (a loop of
        // one round, #289) it is the cancelled token's parent.
        const loopToken = (tokens.length ? tokens[0] : token).parentToken;
        fromItem.token.log(`..loop.cancel ${currentLoop} - ${tokens.length} other token(s), loop's token ${loopToken?.id} `);
        for(let i=0 ; i < tokens.length;i++) {
            if (tokens[i].status!==TOKEN_STATUS.terminated)
            {
            fromItem.token.log(`..loop.cancel ${currentLoop} - terminating token ${tokens[i].id} `);
            await tokens[i].terminate();
            }
        }        // also cancel the original item 
        if (loopToken) {
            await loopToken.currentNode.end(loopToken.currentItem);
            // the loop cancelled (another branch won an exclusive merge, an interrupting event): its token goes no
            // further. It stayed running, and the instance never ended. A loop that completes (its condition, end())
            // cancels its rounds left too, and its token goes on: it is left as it is.
            if (!fromItem.token.loop.endFlag && loopToken.status !== TOKEN_STATUS.end && loopToken.status !== TOKEN_STATUS.terminated)
                loopToken.status = TOKEN_STATUS.terminated;
        }

        await Promise.all(promises);
    }
    /**
     *  
     * is called just before moving to next item in the flow
     *
     *  checks if there is more items to be executed in the loop
     *  if more items are needed:
     *      execute
     *      return false
     *  returns true only if no loop for the token
     * 
     * @param token 
     * @returns 
     */
    static async checkNext(token: Token) {

        if (token.loop && token.currentNode.id==token.loop.node.id) {
            if (token.loop.isSequential()) {
                // the last round, or the completion condition holds: no more rounds
                if (await token.loop.isDone() || token.loop.endAsked || await token.loop.completes(token)) {

                    // need to converge here ;
                    await token.end();
                    //token.parentToken.currentItem.status=ITEM_STATUS.end;
//                    await token.parentToken.currentNode.end(token.parentToken.currentItem);
                    await token.parentToken.goNext();
                    return false;
                }
                else {
                    await token.currentNode.end(token.currentItem);
                    await token.end();
                    const index = token.loop.sequence;
                    let entry = await token.loop.getNext();
                    let seq = token.loop.roundKey(entry, index);
                    let data = token.loop.roundData(entry, index);
  
                    //token=token.parentToken;
                    let newToken = await Token.startNewToken(TOKEN_TYPE.Instance, token.execution, token.currentNode, 
                            token.loop.dataPath + '.' + seq, token.parentToken, token.parentToken.currentItem, token.loop, data,false,seq);
//                let newToken = await Token.startNewToken(TOKEN_TYPE.Instance,token.execution, token.currentNode, token.loop.dataPath, token, token.currentItem, token.loop, data);

                    return false;
                }
            }
            else if (token.loop.isStandard())
            {
                await token.end();
                if (!(await token.loop.continues(token)))
                {
                    token.loop.endFlag = true;
                    //token.parentToken.currentItem.status=ITEM_STATUS.end;
                    //await token.parentToken.currentNode.end(token.parentToken.currentItem);
                    await token.parentToken.goNext();
                    // the loop's token goes on; this round's does not (it went on too: the step after, twice)
                    return false;
                }
                else 
                {
                    token.loop.completed++;
                    let seq = token.loop.sequence++;//await loop.getNext();
                    let data = {};
 

                        await Token.startNewToken(TOKEN_TYPE.Instance, token.execution, token.currentNode, 
                            token.parentToken.dataPath, token.parentToken, token.currentItem, token.loop, data,false,seq);
                            return false; // no further action

                }
            }
            else { // parallel
                await token.end();
                if (token.loop.endFlag)     // completed by its condition: the rounds left were cancelled
                    return false;
                token.loop.completed++;
                let items = await token.loop.getItems();
                const all = token.loop.completed == items.length + 1;
                if (!all && (token.loop.endAsked || await token.loop.completes(token))) {
                    // end() was called, or the condition holds: the rounds still running are cancelled, the loop goes on
                    token.loop.endFlag = true;
                    for (const t of [...token.execution.tokens.values()])
                        if (t.loop?.id === token.loop.id && t.id !== token.id && t !== token.parentToken
                            && t.status !== TOKEN_STATUS.end && t.status !== TOKEN_STATUS.terminated)
                            await t.terminate();
                    await token.parentToken.goNext();
                    return false;
                }
                if (all) {
                    // need to converge here ;
                          //if (token.parentToken.currentItem)
                          //      await token.parentToken.currentNode.end(token.parentToken.currentItem);
                        await token.parentToken.goNext();
                    return false;
                    if (token.currentNode.type==BPMN_TYPE.SubProcess) {
                        const children = token.childrenTokens;
                        for (let i = 0; i < children.length; i++) {
                            const child = children[i];
                            if (child.type == TOKEN_TYPE.SubProcess) {
                                child.signal({});
                            }
                        }
                    }/*
                    let parent=token.parentToken;
                    if(parent.currentItem)
                        await parent.goNext();
                    else
                        await parent.parentToken.goNext(); */
                    return false;
                }
                return false; // no further action

            }
        }
        return true; // continue with the normal logic 

    }

}
export {Loop}