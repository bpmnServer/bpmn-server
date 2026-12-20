import { v4 as uuid } from '@lukeed/uuid';
import { ASSIGNMENT_FIELDS } from './AddOns.js';

/** Whether two assignments name the same people: the assignee, and the candidates as lists (text with commas, or one). */
function sameWho(a: Record<string, any>, b: Record<string, any>): boolean {
    const list = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : String(v).split(',')).map(x => String(x ?? '').trim()).filter(Boolean);
    return String(a.assignee ?? '') === String(b.assignee ?? '')
        && JSON.stringify(list(a.candidateUsers)) === JSON.stringify(list(b.candidateUsers))
        && JSON.stringify(list(a.candidateGroups)) === JSON.stringify(list(b.candidateGroups));
}
import { Item } from './Item.js';
import { Token, TOKEN_TYPE  } from './Token.js';
import { Loop} from './Loop.js';
import { Definition } from '../elements/Definition.js';
import { Process } from '../elements/Process.js';
import { CallActivity } from '../elements/Tasks.js';import { EXECUTION_EVENT, TOKEN_STATUS, EXECUTION_STATUS, NODE_ACTION, ITEM_STATUS } from '../interfaces/Enums.js';
import type { IDefinition } from '../interfaces/elements.js';
import type { IInstanceData } from '../interfaces/DataObjects.js';
import type { IExecution } from '../interfaces/engine.js';
import { DataHandler } from './DataHandler.js';
import { ServerComponent } from '../server/ServerComponent.js';
import { InstanceObject } from './Model.js';
import { itemContext, elementContext } from './Context.js';

/**
 *  is accessed two ways:
 *      execute - start process
 *      signal  - invoke a node (userTask, event, etc.) 
 * */
// ---------------------------------------------

class Execution extends ServerComponent implements IExecution {
    instance: InstanceObject;
    tokens = new Map();
    definition: IDefinition;
    process : Process;
    errors;
    item;
    messageMatchingKey;
    worker;
    userName;
    promises = [];
    servicesProvider;
    isLocked: boolean = false;
    options;
    operation;
    svg:string; 

    get id() { return this.instance.id; }
    get name() { return this.instance.name; }
    get status():EXECUTION_STATUS { return this.instance.status;}
    get execution() { return this;} // backward compatible
    // TODO: this is not updated
    action = NODE_ACTION.stop;

    async tillDone() {
        const res = await this.worker;
        return this;
    }
    
    // end move from ExecutionContext;
    get listener() {
        return this.server.listener;
    }


    /**
     * 
     * @param name          process name
     * @param source        bpmn source
     */
    constructor(server,name:string, source , state=null ) {
        super(server);
        if (state == null) {
            this.instance = new InstanceObject();
            this.instance.id = this.getUUID();
            this.instance.name = name;
            this.instance.source = source;
        }
        else
            this.instance = state;

        this.definition = new Definition(name, source, this.server);

    }
    public getNodeById(id)  {
        return this.definition.getNodeById(id);
    }
    public getToken(id: number): Token {
        return this.tokens.get(id);
    }
    /**
     * The conditional events waiting in this case (elements/behaviours/Conditional.ts), checked at the end of an
     * operation, before the case is saved: each whose condition went from false to true fires, in this operation.
     * What one fires can make another hold: checked again until nothing more fires, at most 10 rounds (a loop is
     * logged and stopped). A condition that cannot be evaluated does not fire, and says why.
     */
    /** The conditional events checked now, in the middle of an operation (a step's input applied): not the step's own item. */
    public async checkConditionsNow(skip?: Item) { await this.checkConditions(skip); }
    private async checkConditions(skip?: Item) {
        const label = (el): string => el?.name ? `'${el.name}' (${el.id})` : String(el?.id ?? '?');
        for (let round = 1; round <= 10; round++) {
            const waiting = this.getItems().filter(i => i.status === ITEM_STATUS.wait && (i.node as any)?.conditionalEvent);
            if (!waiting.length) return;
            let fired = 0;
            for (const item of waiting) {
                if (item.status !== ITEM_STATUS.wait || item === skip) continue;      // cancelled by one fired before it; the step being completed
                const cond = (item.node as any).conditionalEvent;
                // camunda:variableName: checked only when that field changed since its last check (it was written
                // with another value); the first check always runs. The field as the condition reads it: the scope's
                // own, else the scopes' above (the chain, data.md), so a loop's run sees the process's field change
                if (cond.variableName) {
                    let now: string;
                    try {
                        const scope = DataHandler.chained(this.instance.data, item.token.dataPath, DataHandler.scopeNames(this.definition)) ?? item.token.data;
                        now = JSON.stringify(scope?.[cond.variableName]) ?? 'undefined';
                    } catch { now = String(Math.random()); }
                    const unchanged = item.conditionWatched !== undefined && item.conditionWatched === now;
                    item.conditionWatched = now;
                    if (unchanged) continue;
                }
                let holds: boolean;
                try { holds = await cond.holds(item); }
                catch (error) {
                    item.token.decision({ seq: item.seq, element: label(item.node), action: 'does not fire',
                        why: ['condition', [cond.expression], `it could not be evaluated: ${error?.message ?? error}`] });
                    continue;
                }
                const was = item.conditionHeld === true;
                item.conditionHeld = holds;
                if (!holds || was) continue;
                item.token.decision({ seq: item.seq, element: label(item.node), action: 'fires: its condition became true',
                    why: ['condition', [cond.expression], cond.explain(item, holds)] });
                const node = item.node, again = cond.repeats, parent = item.token.parentToken ?? item.token;
                await item.token.signal(null);
                fired++;
                // a boundary that does not interrupt waits again, as a repeating timer's: holding true until false again
                if (again && parent.status !== TOKEN_STATUS.end && parent.status !== TOKEN_STATUS.terminated
                    && parent.currentItem?.status === ITEM_STATUS.wait && parent.currentItem.node === node.attachedTo)
                {
                    // a child of the task's token, as when the task started (Node.startBoundaryEvents): the task's end
                    // cancels it; the token that fired has gone on along the event's path
                    const again = await Token.startNewToken(TOKEN_TYPE.BoundaryEvent, this, node, null, parent, parent.currentItem, null, null, true);
                    again.dataPath = item.token.dataPath;
                    await again.execute(null);
                }
                await Promise.all(this.promises);
            }
            if (!fired) return;
        }
        this.log('conditional events: still firing after 10 rounds (a loop): stopped');
    }
    /**
     * A data-only change (docs/design/conditional-events.md): the case's data merged with `data`, no step invoked; its
     * conditional events checked, then saved. How an application changes what a case knows without completing a task.
     */
    public async updateData(inputData: any, userName?: string, options = {}): Promise<IExecution> {
        this.log('Execution(' + this.name + ').updateData: ' + JSON.stringify(inputData));
        this.operation = 'updateData';
        this.process = this.tokens.get(0)?.path[0]?.node.process ?? this.process;
        this.userName = userName;
        this.options = options;
        this.servicesProvider = await this.appDelegate.getServicesProvider();
        this.appendData(inputData, null);
        this.decision({ seq: null, element: 'the case', action: `data updated${userName ? ` by ${userName}` : ''}`, why: [`fields: ${Object.keys(inputData ?? {}).join(', ') || 'none'}`] });
        await this.settle();
        await this.save();
        return this;
    }
    /** An operation's end: its conditional events checked (they may run on), then whether the case ended. */
    private async settle() {
        await this.checkConditions();
        await Promise.all(this.promises);
        await this.checkJoins();
        await this.checkEnd();
    }
    /**
     * A join left waiting that can now go on (issue #299; spec join-nothing-left): a join is looked at when a token
     * arrives at it, but what it waits for can also change without an arrival. An inclusive join waits for the branches
     * that can still reach a flow with no token (Gateway.analyzeConvergingTokens): when the last of them ends somewhere
     * else (an end event on another route, an interrupting boundary event, a cancel), nothing arrives. And a join that
     * took one token from each flow leaves a second token on a flow waiting, to fire it again. Each operation's end
     * (settle and checkEnd) looks at every join still waiting, and one that is ready goes on, as it would have had its last branch
     * arrived (Gateway.start). Again, while one going on frees another. A parallel join is ready only with a token on every flow.
     */
    private async checkJoins() {
        for (let round = 0; round < 20; round++) {
            let parked: Token = null;
            for (const t of [...this.tokens.values()]) {
                const item = t.currentItem, node: any = t.currentNode;
                if (!item || item.status !== ITEM_STATUS.wait || t.status === TOKEN_STATUS.end || t.status === TOKEN_STATUS.terminated) continue;
                // an exclusive merge never waits (each token passes through); an event-based gateway never joins
                if (!node || !/Gateway$/.test(node.type ?? '') || node.type === 'bpmn:ExclusiveGateway') continue;
                if (!node.converges || typeof node.readyToJoin !== 'function') continue;
                // a complex gateway's activation condition is evaluated: async
                if (await node.readyToJoin(item)) { parked = t; break; }
            }
            if (!parked) return;
            const item = parked.currentItem, node: any = parked.currentNode;
            parked.log(`Gateway(${node.name ?? ''}|${node.id}) goes on: it waited for branches still on their way, or a token on a flow already taken; nothing it waits for can still arrive`);
            parked.decision({ seq: item.seq, element: `gateway ${node.name ? `'${node.name}' (${node.id})` : node.id}`, action: 'goes on',
                why: ['it waited for branches still on their way, or a token on a flow already taken', 'nothing it waits for can still arrive'] });
            const ret = await node.start(item);
            // its own join went on through the branches' parent (Diverge); else it goes on from here, as Node.perform would
            if (ret === NODE_ACTION.continue) {
                await node.run(item);
                await node.continue(item);
                await item.token.goNext();
            }
        }
    }
    private async checkEnd() {
        await this.checkJoins();
        let active = 0;
        // an event sub-process still waiting at its start keeps nothing open; one that has started (its handler runs) does,
        // as the main flow does: the case ends when it has (spec event-subprocess-interrupting)
        const waitingToStart = t => t.type === TOKEN_TYPE.EventSubProcess && t.currentNode?.type === 'bpmn:StartEvent';
        this.tokens.forEach(t => {
            if (t.status != TOKEN_STATUS.end
                && t.status != TOKEN_STATUS.terminated
                && !waitingToStart(t))
                active++
        });

        if (active == 0 && this.instance.status != EXECUTION_STATUS.end) {
            await this.end();
        }
    }
    async end() {
        this.log(".execution ended.");
        this.instance.endedAt = new Date();
        this.instance.status = EXECUTION_STATUS.end;
        if (this.instance.parentItemId) {
            await CallActivity.executionEnded(this);
        }
        await this.process.end(this);
        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_end);
    }
    /**
     * 
     * causes the execution to stop from running any further
     * */
    async terminate() {
        // each token terminated before it returns (they were started and not waited for)
        for (const t of [...this.tokens.values()])
            await t.terminate();
    }
    /**
     * 
     * causes the execution to stop from running any further
     * */
    stop() {
        this.tokens.forEach(t =>
        {
            t.stop();
        });

    }
    public async execute(startNodeId = null, inputData = {}, options = {},userName=null) {

        this.log('^ACTION:execute:');
        this.operationBegins({type:'execution', label:'Start Process',
            userName,
            action:'execute',
            name:this.name,
            startNodeId,
            options,
            inputData});
        this.operation='execute';
        this.options=options;
        await this.definition.load();
        this.servicesProvider = await this.appDelegate.getServicesProvider();        

        this.instance.status = EXECUTION_STATUS.running;
        this.appDelegate.executionStarted(this, elementContext(this, undefined, { what: 'started' }));

        
        if (inputData)
            this.instance.data = Object.assign({}, inputData);
        else
            this.instance.data = {};

        this.instance.startedAt = new Date();

        let startNode;
        if (!startNodeId)
            startNode = this.definition.getStartNode();
        else
            startNode = this.getNodeById(startNodeId);
        if (!startNode) {

            this.error("No Start Node");
            return;

        }

        this.process = startNode.process;
        // started by a message or a signal another instance threw (Engine.throwMessage, throwSignal): the Rationale says so
        this.receivedRow(options, startNode.id, startNode.name, null, 'is started by');
        //await this.doExecutionEvent(this, EXECUTION_EVENT.process_loaded);

        await this.doExecutionEvent(this, EXECUTION_EVENT.process_start);

        this.log('..starting at :' + startNode.id);
        let token = await Token.startNewToken(TOKEN_TYPE.Primary,this, startNode, null, null, null, null,inputData,true);

        // start all event sub processes for the process

        const proc = startNode.process;
        await proc.start(this, token);

        await token.execute(inputData);

        await this.checkEnd();
        
        await Promise.all(this.promises);
        this.log('.execute returned');
        await this.doExecutionEvent(this.process, EXECUTION_EVENT.process_wait);

        this.report();
        await Promise.all(this.promises);
        // Deferred tokens (e.g. cross-pool message-flow delivery) settle in this.promises
        // AFTER the checkEnd() above, so re-check completion before saving.
        await this.checkEnd();
        await this.settle();
        await this.save();

    }
    /**
     * @param executionId
     * @param inputData
     * 
     */
    public async assign(executionId, inputData: any, assignment = {}, userName,options={}) {

        this.log('Execution(' + this.name + ').assign: executionId=' + executionId + ' data ' + JSON.stringify(inputData)+' assignment:'+JSON.stringify(assignment));
        this.userName = userName;
        this.operation = 'assign';
        this.options=options;
        this.servicesProvider = await this.appDelegate.getServicesProvider();        
        this.getItems().forEach(i => {
            if (i.id==executionId)
            {
                this.item=i;
            }
        });
        const reassigning = ASSIGNMENT_FIELDS.some(f => f in assignment);
        const before = Object.fromEntries(ASSIGNMENT_FIELDS.map(f => [f, this.item[f]]));
        this.appendData(inputData, this.item, null, assignment);

        // what decided who works on it: a person's change is theirs; a claim (taking an unassigned task oneself) keeps
        // what offered it, and so does the same people again (a form sends every field)
        const after = { ...before, ...Object.fromEntries(ASSIGNMENT_FIELDS.filter(f => f in assignment).map(f => [f, assignment[f]])) };
        const claim = !!this.userName && !before.assignee && assignment['assignee'] === this.userName
            && !ASSIGNMENT_FIELDS.some(f => f !== 'assignee' && f in assignment);
        const why = reassigning && !claim && !sameWho(before, after) ? { userName: this.userName } : undefined;
        await this.assignItem(this.item, assignment, why, this.userName ?? 'the system');

        await this.item.node.validate(this.item);
        this.info(`Task ${this.item.node.name} -${this.item.node.id} Assigned by ${this.userName} to:${JSON.stringify(assignment)}`
            + (reassigning ? ` (it was ${JSON.stringify(before)})` : ''));
        await this.settle();
        await this.save();
        this.log('Execution('+this.name+').assign: finished!');
    }
    /**
     * Who works on a task, changed: the one step for every change, a person's (assign, a claim) or an add-on's as the
     * task starts (an assignment policy). Sets the fields given, records what decided it (`item.assignment`, when `why`
     * is given), and fires `assign`, its details: `before` (who worked on it), `assignment` (the fields given), `why`,
     * `previous` (what had decided it), `changed` (whether who works on it changed), `by` (the person; none for an
     * add-on's as the task starts).
     */
    public async assignItem(item: Item, changes: Record<string, any>, why?: Record<string, any>, by?: string) {
        const before = Object.fromEntries(ASSIGNMENT_FIELDS.map(f => [f, item[f]]));
        const previous = item.assignment;
        Object.keys(changes).forEach(key => { item[key] = changes[key]; });
        if (why) item.assignment = why as any;
        const changed = !sameWho(before, Object.fromEntries(ASSIGNMENT_FIELDS.map(f => [f, item[f]])));
        await item.node.doEvent(item, EXECUTION_EVENT.node_assign, null, { before, assignment: changes, why, previous, changed, by });
    }
    /**
     *
     * invoke scenarios:
     *      itemId
     *      elementId   - but only one is active
     *      elementId   - for a startEvent in a secondary process
     *      
     * @param executionId
     * @param inputData
     * 
     */
    public async signalItem(itemId, inputData:any,userName, options={}) :Promise<IExecution>  {
        this.log('Execution('+this.name+').signalItem: executionId=' + itemId + ' data '+JSON.stringify(inputData));
        this.operation = 'signal';
        this.options=options;
        this.userName=userName;
        let token = null;

        this.servicesProvider = await this.appDelegate.getServicesProvider();        

        // get process
        let firstToken=this.tokens.get(0);
        this.process=firstToken.path[0].node.process;
        //
        this.appDelegate.executionStarted(this, elementContext(this, undefined, { what: 'started' }));
        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_invoke);

        this.tokens.forEach(t => {
            if (t.currentItem && t.currentItem.id == itemId /*&& t.status=='wait' */) {
                this.item = t.currentItem;
                token = t;
            }
        });
        // the item records who completed it (it was created with the user of the call that reached it);
        // a restart only goes back to it
        if (token && userName && !options['restart'])
            token.currentItem.userName = userName;
        this.operationBegins({type:'execution', label: options['timer'] ? 'Timer Fired' : options['restart'] ? 'Restart Item' : 'Invoke Item',
            action:'signalInput',
            id:token.currentNodeId,
            itemId,
            userName,
            options,
            inputData});

        // a message or a signal another instance threw (Engine.throwMessage, throwSignal): the Rationale says so
        if (token) this.receivedRow(options, token.currentItem.elementId, token.currentItem.node?.name, token.currentItem.seq, 'receives');
        if (token) {
            this.log('Execution('+this.name+').signal: .. launching a token signal');

            let result=await token.signal(inputData,options);

            if (options['noWait']==true)
                return this;
            
            this.log('Execution('+this.name+').signalItem: .. signal token is done');
        }   
             
        this.log('Execution('+this.name+').signalItem: returning .. waiting for promises status:' + this.instance.status + " id: " + itemId);
        
        await this.checkEnd();

        await Promise.all(this.promises);


        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_invoked);

        this.log('Execution('+this.name+').signalItem: returned process  status:' + this.instance.status + " id: " + itemId);

        this.report();

        await Promise.all(this.promises);
        // what settles in this.promises (a signal this step threw, caught by another branch: its boundary event's
        // branch) can end the last tokens AFTER the checkEnd() above: checked again before saving, as execute() does.
        // A recall's signal stopped the shipping branch and every token ended, and the case stayed running.
        await this.checkEnd();
        await this.settle();
        await this.save();
        this.log('Execution('+this.name+').signalItem: finished!');

        return this;
    }
    public async signalItem2(itemId) :Promise<IExecution>  {
        this.log('Execution('+this.name+').signalItem2: executionId=' + itemId);
        this.operation = 'signal2';
        let token = null;
        this.tokens.forEach(t => {
            if (t.currentItem && t.currentItem.id == itemId /*&& t.status=='wait' */) {
                this.item = t.currentItem;
                token = t;
            }
        });

        if (token) {
            this.log('Execution('+this.name+').signal2: .. launching a token signal');

            let result=await token.signal2();
            
            this.log('Execution('+this.name+').signalItem2: .. signal token is done');
        }   
             
        this.log('Execution('+this.name+').signalItem: returning .. waiting for promises status:' + this.instance.status + " id: " + itemId);
        await this.checkEnd();

        await Promise.all(this.promises);


        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_invoked);

        this.log('Execution('+this.name+').signalItem: returned process  status:' + this.instance.status + " id: " + itemId);

        this.report();

        await Promise.all(this.promises);
        // what settles in this.promises (a signal this step threw, caught by another branch: its boundary event's
        // branch) can end the last tokens AFTER the checkEnd() above: checked again before saving, as execute() does.
        // A recall's signal stopped the shipping branch and every token ended, and the case stayed running.
        await this.checkEnd();
        await this.settle();
        await this.save();
        this.log('Execution('+this.name+').signalItem: finished!');

        return this;
    }

    /**
     *
     * restarting an already completed instance at a particular node
     *   options.rewind: an instance that has not ended goes back to the node too
     *
     * @param itemId
     * @param inputData
     *
     */

/** Runs a failed item's work again (an item whose status is `error`), and on from it. */
/**
 * A BPMN error raised at a waiting item, as if its step had raised it: an error event that catches it takes it (the step
 * cancelled), else the case is ended as by any uncaught error. A call activity whose called case ended on an uncaught
 * error raises it so (CallActivity.executionEnded): BPMN passes it to the caller.
 */
public async raiseError(itemId, errorCode: string, userName?: string, options: { calledCaseEnded?: boolean } = {}) :Promise<IExecution>  {
    this.log('Execution('+this.name+').raiseError: item ' + itemId + ' ' + errorCode);
    this.operation = 'raiseError';
    this.userName = userName;
    let token: Token = null;
    this.tokens.forEach(t => { if (t.currentItem && t.currentItem.id == itemId) token = t; });
    const item = token?.currentItem;
    if (!item || item.status !== ITEM_STATUS.wait)
        throw new Error(`Item ${itemId} is not waiting: an error is raised only at a waiting item`);
    this.servicesProvider = await this.appDelegate.getServicesProvider();
    this.process = this.tokens.get(0).path[0].node.process;
    this.item = item;
    this.operationBegins({ type: 'execution', label: 'Raise Error', action: 'raiseError', id: item.elementId, itemId, userName });
    // the called case raising it is ending: a boundary that takes the error does not cancel it again (CallActivity.end)
    if (options.calledCaseEnded) item['ending'] = true;
    await token.processError(errorCode, item);
    await this.checkEnd();
    await Promise.all(this.promises);
    this.report();
    await this.settle();
    await this.save();
    return this;
}
public async retry(itemId, userName?: string) :Promise<IExecution>  {
    this.log('Execution('+this.name+').retry: item ' + itemId);
    this.operation = 'retry';
    this.userName = userName;
    let token: Token = null;
    this.tokens.forEach(t => { if (t.currentItem && t.currentItem.id == itemId) token = t; });
    const item = token?.currentItem;
    if (!item || item.status !== ITEM_STATUS.error)
        throw new Error(`Item ${itemId} has not failed: only an item whose status is error can be retried`);
    this.servicesProvider = await this.appDelegate.getServicesProvider();
    this.process = this.tokens.get(0).path[0].node.process;
    this.appDelegate.executionStarted(this, elementContext(this, undefined, { what: 'started' }));
    this.item = item;
    this.operationBegins({ type: 'execution', label: 'Retry Item', action: 'retry', id: item.elementId, itemId, userName });
    await token.retry(item);
    await this.checkEnd();
    await Promise.all(this.promises);
    this.report();
    await this.settle();
    await this.save();
    return this;
}

public async restart(itemId, inputData:any,userName, options={}) :Promise<IExecution>  {

    this.log('Execution('+this.name+').restart: from item: ' + itemId+ ' data '+JSON.stringify(inputData));
    this.operation = 'signal';
    this.options=options;
    this.userName=userName;

    this.log('..restarting at :' + itemId);

    // check if instance has ended
    if (this.instance.status!==EXECUTION_STATUS.end && !options['rewind'])
    {
        this.error("***ERROR*** restart must be for an instance with end status, current instance has status of"+this.instance.status);
    }
    
    this.instance.status=EXECUTION_STATUS.running;
    this.instance.endedAt=null;

    await this.signalItem(itemId,inputData,userName,{restart:true});
    this.log('Execution('+this.name+').restart: finished!');
    
    return this;
}


    public async signalEvent(executionId, inputData:any,userName,options={}) :Promise<IExecution> {
        this.log('Execution('+this.name+').signal: executionId=' + executionId + ' data '+JSON.stringify(inputData));

        this.operationBegins({type:'execution', label:'Invoke Event',
            action:'signalEvent',
            id:executionId,
            userName,
            options,
            inputData});
        this.operation = 'signal';
        this.options=options;
        let token = null;

        this.servicesProvider = await this.appDelegate.getServicesProvider();        
        // the process, as signalItem has it: a token this signals that ends the case ends it (end() reads it)
        this.process = this.tokens.get(0).path[0].node.process;

        this.appDelegate.executionStarted(this, elementContext(this, undefined, { what: 'started' }));
        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_invoke);


        if (!token) {
            this.tokens.forEach(t => {
                if (t.currentNode && t.currentNode.id == executionId /*&& t.status=='wait' */)
                    token = t;
            });
        }

        if (token) {
            this.log('Execution('+this.name+').signal: .. launching a token signal');
            let result=await token.signal(inputData,options);
            this.log('Execution('+this.name+').signal: .. signal token is done');
        }   
             
        else 
            {
            //  checking for node
            let node;
                 // check for startEvent of a secondary process
                const startedNodeId = this.tokens.get(0).path[0].elementId;
                let restart=false;
                if (options['restart'] && options['restart']==true )
                    restart=true;

                if (this.instance.status==EXECUTION_STATUS.end && restart==false)
                    this.error('*** ERROR **** can not start a completed process');

                this.definition.processes.forEach(proc => {

                    let starts=proc.getStartNodes();
                    starts.forEach(start=>{
                        if (start.id !== startedNodeId &&
                            start.id == executionId)
                        {
                            node = this.getNodeById(executionId);
                            this.log('..starting at :' + executionId,this.instance.status);
                        }                        

                    });




                });

                if (node) {
                    if (restart)
                    {
                        this.instance.status=EXECUTION_STATUS.running;
                        this.instance.endedAt=null;
                    }
                    let token = await Token.startNewToken(TOKEN_TYPE.Primary,this, node, null, null, null,null, inputData);
                }
                else { //Error 
                    this.getItems().forEach(i => {
                        if (i.id==executionId)
                        {
                        console.log(`** trying to execute item ${i.id} - ${i.node.id} token ${i.token.id} currentItem ${i.token.currentItem.id}- token current ${i.token.currentNode.id} - token status ${i.token.status}`);
                        }
                    });
                    this.error("*** ERROR *** task id not valid:" + executionId);
                }
        }

        this.log('Execution('+this.name+').signal: returning .. waiting for promises status:' + this.instance.status + " id: " + executionId);
        await Promise.all(this.promises);
        await this.settle();
        await this.save();
        this.log('Execution('+this.name+').signalEvent: finished!');

        return this;

    }


    public async signalRepeatTimerEvent(executionId,prevItem, inputData:any,options={}): Promise<IExecution> {
        this.log('Execution('+this.name+').signalRepeatTimer: executionId=' + executionId + ' data '+JSON.stringify(inputData));
        this.operation = 'signalRepeatTime';
        this.options=options;
        let token = null;

        this.servicesProvider = await this.appDelegate.getServicesProvider();        

        this.appDelegate.executionStarted(this, elementContext(this, undefined, { what: 'started' }));
        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_invoke);


        // from the store, when recovered after a restart: this execution's own item has its node and token
        const previous = prevItem.node ? prevItem : this.getItems().find(item => item.id === prevItem.id);
        // a child of the task's token, as when the task started (Node.startBoundaryEvents): the task's end cancels it;
        // the token that fired has gone on along the event's path (before 3.9 it was its child, and outlived the task)
        let newToken=await Token.startNewToken(TOKEN_TYPE.BoundaryEvent, this,
				previous.node, null, previous.token.parentToken ?? previous.token, previous, null);
           
		let newItem = newToken.currentItem;

         newItem.timerCount = Number(previous.timerCount ?? 0)+1;     // it increments at start

        this.log('Execution('+this.name+').signal: returning .. waiting for promises status:' + this.instance.status + " id: " + executionId);
        await this.checkEnd();

        await Promise.all(this.promises);

        this.log('Execution('+this.name+').signal: returned process  status:' + this.instance.status + " id: " + executionId);

        await this.settle();
        await this.save();
        this.log('Execution('+this.name+').signal: finished!');

        return this;
    }
    async save() {
        // save here :
 
        this.log(`..Saving instance ${this.instance.id}`+JSON.stringify(this.instance.data));
        
        this.logOutcome();
        const state = this.getState();
    
        this['state']=state;

        await this.doExecutionEvent(this,EXECUTION_EVENT.process_saving);

        await this.server.dataStore.saveInstance(state,this.options,this);
        // what this save committed to the outbox, for the engine to deliver once the call releases the instance
        for (const entry of this.instance.outbox ?? [])
            if (!this.outboxHanded.has(entry.key)) { this.outboxHanded.add(entry.key); this.committedOutbox.push(entry); }

        await this.server.logger.saveForInstance(this.instance.id);

    }
    /** The outbox entries saved and not yet handed to the engine to deliver (engine/Outbox.ts). */
    private committedOutbox: any[] = [];
    private outboxHanded = new Set<string>();
    /** What its saves committed to the outbox since last asked: the engine delivers them after releasing the instance. */
    takeCommittedOutbox(): any[] {
        const committed = this.committedOutbox;
        this.committedOutbox = [];
        return committed;
    }
    getItems(): Item[] {
        // each item once: a loop's token with an empty path borrows its first round's item (Token.goNext, issue 186),
        // and it was saved twice, once for each token
        const items = [];
        const seen = new Set<Item>();
        this.tokens.forEach(t => {
            t.path.forEach(i => {
                if (seen.has(i)) return;
                seen.add(i);
                items.push(i);
            })
        }
        );
        
        return items.sort(function (a, b) { return (a.seq - b.seq); });
    }
    getItemsData() {
        const items = [];
        this.getItems().forEach(item => { items.push(item.save()); });
        return items;
    }
    /* 
     * return the execution State as a Json object
     * to be saved for retrieval later and used in restore
     */

    getState() : IInstanceData {
        const tokens = [];
        const loopsMap = new Map();
        const loops = [];
        this.tokens.forEach(t => {
            if (t.loop)
                loopsMap.set(t.loop.id, t.loop);
            tokens.push(t.save());
        });
        loopsMap.forEach(l => {loops.push(l.save()); });

        const items = [];
        this.getItems().forEach(item => { items.push(item.save()); });

        this.instance.items = items;
        this.instance.loops = loops;
        this.instance.tokens = tokens;
   
        this.instance.source = this.definition.source;
        this.instance.svg = this.svg;
   
        
        return this.instance;
    }
    private static findSavePoint(state,itemId) {
        let sps=state['savePoints'];

        for (let key in sps)
        {
            let sp=sps[key];
            for(let j=0;j<sp.items.length;j++) {
                let it=sp.items[j];
                if (it.id==itemId)
                    return sp;
            }
        }
        return null;

    }
    /**
     *  re-enstate the execution from db
     * @param state

     */
    static async restore(server,state: IInstanceData,itemId=null): Promise<Execution> {

        let stateTokens=state.tokens;
        let stateItems=state.items;
        let stateLoops=state.loops;

        if (itemId!==null) {
            let savePoint=Execution.findSavePoint(state,itemId);
            if (savePoint) {
                stateTokens=savePoint.tokens||[];
                stateItems=savePoint.items||[];
                stateLoops=savePoint.loops||[];
            }
            else
                server.logger.error("***Error*** No savePoint found for item "+itemId);
        }
        let source = state.source;
        let svg= state.svg;

        if (!source)
            source = await server.definitions.getSource(state.name);
        if (!svg)
            svg = await server.definitions.getSVG(state.name);

        const execution = new Execution(server, state.name, source,state);
        execution.svg=svg;


        await execution.definition.load();

        const tokenLoops = [];
        const tokens = new Map();
        stateTokens.forEach(t => {
            const token = Token.load(execution, t);
            if (t.loopId!==null)
                tokenLoops.push({ id: t.id, loopId: t.loopId });
            execution.tokens.set(token.id, token);
            tokens.set(token.id, token);
        });

        const loops = new Map();
        // the stored loops stay as stored: a save point may share them, and a live execution in one is saved with it
        stateLoops.forEach(l => {
            const loop = Loop.load(execution, l);
            loops.set(loop.id, loop);
        });

        tokenLoops.forEach(tl => {
            const token = tokens.get(tl.id);
            const loop = loops.get(tl.loopId);
            token.loop = loop;
        });

        // items
        const items = [];
        stateItems.forEach(i => {
            const token = execution.getToken(i.tokenId);
            const item = Item.load(execution, i, token);
            token.path.push(item);
            items.push(item);
            });
        // the next item's seq: after the highest (loading counted the items, and seqs may have gaps: a join's)
        const highest = items.reduce((max, it) => it.seq != null && it.seq > max ? it.seq : max, -1);
        execution.uids['item'] = Math.max(execution.uids['item'] ?? 0, highest + 1);

        // token.originItem

        stateTokens.forEach(t => {
            const token = execution.getToken(t.id);
            if (t.originItem)
                items.forEach(it => {
                    if (it.id == t.originItem)
                        token.originItem = it;
                });
        });
        //execution.doExecutionEvent(this, EXECUTION_EVENT.process_loaded);


        execution.log('.restore completed');

        const proc = execution.definition.getStartNode().process;

        await execution.restored();
        return execution;
    }
    async restored() {
        await this.doExecutionEvent(this,EXECUTION_EVENT.process_restored);
        this.tokens.forEach(t => {
            t.restored();
        });

    }
    async resume() {
        await this.doExecutionEvent(this.process,EXECUTION_EVENT.process_resumed);
        this.tokens.forEach(t => {
            t.resume();});
    }
    reportToken(token:Token,level) {
            
        const branch = token.originItem ? token.originItem.elementId : 'root';
        const parent = token.parentToken ? token.parentToken.id : '-';
        let p='';
        for(var i=0;i<token.path.length;i++)
            {p+=''+token.path[i].node.id+'->'; }
        let loop='';
        if (token.loop)
            loop=' Loop: '+token.loop.id+' key:'+token.itemsKey;
        
        this.log('..'.repeat(level+1)+`token: ${token.id} - ${token.type} - ${token.status}  current: ${token.currentNode.id} from ${branch} child of ${parent} path: ${p} `+loop+' data:'+JSON.stringify(token.data) );

        token.childrenTokens.forEach(t => {
            this.reportToken(t,level+1);
        });

    }
    report() {

        this.log('.Execution Report ----');
        this.log('..Status:' + this.instance.status);
        this.tokens.forEach(token => {
            if (!token.parentToken)
                this.reportToken(token,0);
        });

        let indx = 0;
        const items = this.getItems();
        for (indx = 0; indx < items.length; indx++) {
            const item = items[indx];
            let key='';
            if (item.itemKey!==null)
                key=' key:'+item.itemKey;
            if (item.element.type == 'bpmn:SequenceFlow')
                this.log(`..Item:${indx} -T# ${item.token.id} ${item.element.id} Type: ${item.element.type} status: ${item.status}`);
            else
                this.log(`..Item:${indx} -T# ${item.token.id} ${item.element.id} Type: ${item.element.type} status: ${item.status}  from ${this.formatDate(item.startedAt)} to ${this.formatDate(item.endedAt)} id: ${item.id} ${key}`);
        }
        this.log('.data:');
        this.log(JSON.stringify(this.instance.data));
    }
    formatDate(date)
    {
        if (date && date instanceof Date)
            return (date).toISOString();//.split('T')[0];
        else
            return '';
    }

    uids= {};

    /** The next id of a scope; items are numbered from 1 (their seq), tokens and loops from 0. */
    getNewId(scope: string) {
        if (!this.uids[scope]) {
            this.uids[scope] = scope === 'item' ? 1 : 0;
        }
        return this.uids[scope]++;
    }

    getUUID() {
        return uuid(); //=> '400fa120-5e9f-411e-94bd-2a23f6695704'
    }


    async doExecutionEvent(process,event,eventDetails={}) {
        //this.item = null;
        await this.dispatch(event, eventDetails, null);
    }

    async doItemEvent(item, event,eventDetails={}) {
        this.item = item;
        await this.dispatch(event, eventDetails, item);
    }
    /**
     * The server's listeners, then its lifecycle subscribers (server/Listener.ts); a plain emitter only emits. They are
     * handed the event's context (docs/design/context-object.md): its item's, fixed for it, or the process's.
     */
    private async dispatch(event, eventDetails, item) {
        const context = item ? itemContext(item, { what: event, event, details: eventDetails })
            : elementContext(this, undefined, { what: event, event, details: eventDetails, ...(this.item ? { item: this.item } : {}) });
        const payload = { event, context, eventDetails };
        if (typeof this.listener.dispatch === 'function') return this.listener.dispatch(event, payload);
        this.listener.emit(event, payload);
        this.listener.emit('all', payload);
    }
    /** The instance keeps its log lines only when they are saved (its flags.saveLogs, else dataStore.saveLogs, the default). */
    private get keepLogs(): boolean {
        return this.instance?.flags?.saveLogs ?? this.server?.dataStore?.saveLogs !== false;
    }
    /** The items' status when an operation began: what it changed is its outcome (logOutcome). */
    private statusBefore = new Map<string, string>();
    /** Logs the entry that opens an operation ({"type":"execution",...}), and notes the items' status as it begins. */
    private operationBegins(entry) {
        this.info(JSON.stringify(entry));
        this.statusBefore = new Map(this.getItems().map(item => [item.id, item.status]));
    }
    /**
     * The outcome of what ran since the operation began, or since the last save: the instance's status, the items whose
     * status changed, and the items that wait. {"type":"outcome",...}: the Rationale and the Test tab read it as it is.
     */
    private logOutcome() {
        const items = this.getItems();
        const fact = item => ({ id: item.id, seq: item.seq, elementId: item.elementId, name: item.name ?? '', type: item.type, status: item.status });
        this.info(JSON.stringify({ type: 'outcome', status: this.instance.status,
            changed: items.filter(item => this.statusBefore.get(item.id) !== item.status).map(fact),
            waiting: items.filter(item => item.status === ITEM_STATUS.wait).map(fact) }));
        this.statusBefore = new Map(items.map(item => [item.id, item.status]));
    }
    /** The receiver's row of a thrown message or signal (options.thrown: { kind, name, key, from }): from whom it came. */
    private receivedRow(options, elementId: string, elementName: string, seq: number | null, verb: string) {
        const thrown = options?.['thrown'];
        if (!thrown) return;
        const where = elementName ? `'${elementName}' (${elementId})` : elementId;
        if (thrown.kind === 'condition') {
            this.decision({ seq, element: where, action: 'is started: its condition holds for the data given (evaluateConditions)', why: ['condition', [thrown.name]] });
            return;
        }
        const from = thrown.from ? `${thrown.from.name} at ${thrown.from.elementName ? `'${thrown.from.elementName}' (${thrown.from.elementId})` : thrown.from.elementId}` : 'outside (an API call)';
        const key = thrown.key && Object.keys(thrown.key).length ? `its matching key: ${JSON.stringify(thrown.key)}` : 'no matching key';
        this.decision({ seq, element: where, action: `${verb} ${thrown.kind} '${thrown.name}' from ${from}`, why: [key] });
    }
    private record(entry) {
        if (this.keepLogs) this.instance.logs.push(entry);
    }
    log(...msg) {
        this.record(this.logger.log(...msg));
    }
    logS(...msg) {
        this.record(this.logger.logS(...msg));
    }
    logE(...msg) {
        this.record(this.logger.logE(...msg));
    }
    info(...msg) {
        this.record(this.logger.info(...msg));
    }
    /**
     * Why the engine took a path: kept in the instance's log, as a 'decision' entry. A decision object is written as a block
     * (seq and element, action, why); the entry also keeps its seq, element and action.
     */
    decision(...msg) {
        const d: ExecutionDecision = msg.length === 1 && typeof msg[0] === 'object' && msg[0]?.action ? msg[0] : null;
        const args = d ? [formatDecision(d)] : msg;
        const entry = typeof this.logger.decision === 'function' ? this.logger.decision(...args) : this.logger.info('decision:', ...args);
        if (d && entry && typeof entry === 'object')
            Object.assign(entry, { seq: d.seq, element: d.element, action: d.action });
        this.record(entry);
    }
    error(msg) {
        this.doExecutionEvent(this, EXECUTION_EVENT.process_error);
        this.record(msg);
        this.logger.error(msg);
    }
    appendData(inputData: any,item:Item, dataPath?: any,assignment?:any): void {
    
        DataHandler.appendData(this.instance.data,inputData,item,dataPath,assignment);

    }
    getData(dataPath) {
        return DataHandler.getData(this.instance.data,dataPath);
    }
    // Process not currently used
    
    async processQueue(): Promise<void> {

        while (true) {
            let running=false;
            for(let token of this.tokens.values()) {
                
                if (token.status===TOKEN_STATUS.queued)
                {
                    running=true;
                    await token.execute();
                }
            }
            if (!running)
                break;
        }
    }
}


export { Execution }

/** Why the engine did something at an element: its item's seq, the element, what it did, and the reasons. */
export interface ExecutionDecision {
    seq?: number;
    /** e.g. "flow 'yes' (f1)", "gateway 'Covered?' (Covered)" */
    element: string;
    /** e.g. "taken", "not taken", "takes 'yes' (f1)", "waits", "continues" */
    action: string;
    /** The reasons, a line each; a list is written under the line before it, indented. */
    why?: (string | string[])[];
}

/**
 * A decision as a block:
 *
 *     seq: 3   flow 'repair' (flow_gw1_repair)
 *     action: taken
 *     why:
 *         condition
 *             (item.data.needsRepairs=="Yes") || item.data.needsRepairs
 *         result: true (needsRepairs="Yes")
 */
export function formatDecision(d: ExecutionDecision): string {
    const lines = [`seq: ${d.seq ?? '-'}   ${d.element}`, `action: ${d.action}`];
    if (d.why?.length) {
        lines.push('why:');
        for (const reason of d.why)
            for (const line of Array.isArray(reason) ? reason.map(r => '    ' + r) : [reason])
                lines.push('    ' + line);
    }
    return lines.join('\n');
}
