import type { Connectors } from '../connectors/Connectors.js';
import type { ILogger, IConfiguration, IAppDelegate } from './common.js';
import type { IDataStore, IModelsDatastore } from './datastore.js';
import type { IExecution, IItem, IScriptHandler } from './engine.js';
import type { EventEmitter } from 'eventemitter3';
import type { EventEmitter as NodeEventEmitter } from 'events';
import type { IDocumentStore, ILockManager } from './storage.js';
import type { IAddOn } from '../engine/AddOns.js';

interface IBPMNServer {

    engine: IEngine;
    listener: EventEmitter | NodeEventEmitter;
    configuration: IConfiguration;
    logger: ILogger;
    definitions: IModelsDatastore;
    appDelegate: IAppDelegate;
    dataStore: IDataStore;
    cache: ICacheManager;
    cron: ICron;
    /** The lock port the engine uses: the configuration's `locker`, else the data store's. */
    locker?: ILockManager;
    /** The storage adapter the configuration's `documentStore` supplied, shared by the data stores; absent for the MongoDB default. */
    documentStore?: IDocumentStore;
    scriptHandler?: IScriptHandler;
    /** The connectors an administrator added: REST APIs that service tasks call (camunda:connector). */
    connectors?: Connectors;
    /** What the tests running in here replace. */
    testStubs?: any;
    /** The models' mocks: services answered by JavaScript beside the model, outside production only (engine/Mocks.ts). */
    mocks?: any;
    /** What is built on the engine and plugs into its hooks (engine/AddOns.ts): by default the policies. */
    addOns?: IAddOn[];

}

interface IServerComponent {
    server: IBPMNServer;
    configuration: IConfiguration;
    logger: ILogger;
    cron: any;
    cache;
    appDelegate: IAppDelegate;
    engine: any;
    dataStore: IDataStore;
    scriptHandler: IScriptHandler;
    definitions;

}

interface IEngine {
    /**
     *	loads a definitions  and start execution
     *
     * @param name		name of the process to start
     * @param data		input data
     * @param startNodeId	in process has multiple start node; you need to specify which one
     */
    start(name: any, data?: any, startNodeId?: string, userName?: string, options?: any): Promise<IExecution>;
    /**
     * restores an instance into memeory or provides you access to a running instance
     *
     * this will also resume execution
     *
     * @param instanceQuery		criteria to fetch the instance
     *
     * query example:
     * 
     * ```jsonl
     * { id: instanceId}
     * { data: {caseId: 1005}}
     * { items.id : 'abcc111322'}
     * { items.itemKey : 'businesskey here'}
     * ```
     *
     */
    get(instanceQuery: any): Promise<IExecution>;
    /**
     * Continue an existing item that is in a wait state
     *
     * -------------------------------------------------
     * 
     * scenario:
     * 
     * ```
     * itemId 	{itemId: value }
     * itemKey 	{itemKey: value}
     * instance,task	{instanceId: instanceId, elementId: value }
     * ```
     *
     * @param itemQuery		criteria to retrieve the item
     * @param data
     */
    invoke(itemQuery: any, data: {}, userName?: string, options?: {}): Promise<IExecution>;

    assign(itemQuery: any, data: {}, assignment: {}, userName: string,options?:{}): Promise<IExecution>;


	startRepeatTimerEvent(instanceId, prevItem: IItem, data: {},options?:{}) : Promise<IExecution>;

    /** Removes the instances a query matches, each under its lock and with its timers. */
    deleteInstances(query: any): Promise<{ deletedCount: number }>;
    /** Marks a saved instance with a tag of the caller's. */
    tagInstance(instanceId: string, tag: any): Promise<void>;
    /**
     * Adds decisions to a saved case's history (its log), when no run of it is going: a timer of an add-on fired, a request
     * denied. Each is written as a run writes one (Execution.decision): its step (seq, element), its action, why. Under the
     * case's lock; called from within a run of the same case it throws (that run's execution.decision is the way there).
     */
    appendDecisions(instanceId: string, decisions: { seq?: number; element: string; action: string; why?: (string | string[])[] }[]): Promise<boolean>;
    /** Adds to a saved instance's outbox outside a run of it (an add-on's timer), under its lock, then delivers them (engine/Outbox.ts). */
    appendOutbox(instanceId: string, entries: { kind: string; data: any; key?: string; itemId?: string }[]): Promise<boolean>;

    /**
     *
     * Invoking an event (usually start event of a secondary process) against an existing instance
     * or
     * Invoking a start event (of a secondary process) against an existing instance
     * ----------------------------------------------------------------------------
     *	 instance,task
     *```
     *	{instanceId: instanceId, elementId: value }
     *```

     *
     * @param instanceId
     * @param elementId
     * @param data
     */
    startEvent(instanceId: any, elementId: any, data?: {},userName?: string,options?:{}): Promise<IExecution>;
    /**
     *
     * signal/message raise a signal or throw a message
     *
     * will seach for a matching event/task given the signalId/messageId
     *
     * that can be againt a running instance or it may start a new instance
     * ----------------------------------------------------------------------------
     * @param messageId		the id of the message or signal as per bpmn definition
     * @param matchingKey	should match the itemKey (if specified)
     * @param data			message data
     */
    //signal(messageId: any, matchingKey: any, data?: {}): Promise<IExecution>;
    /** `from`: the item throwing it, in an instance; the Rationale says whom it reached, and each receiver from whom. */
    throwMessage(messageId, data: {}, matchingQuery: {}, from?: IItem): Promise<IExecution>;
    /** A data-only change to a running case: its conditional events are checked. */
    updateData(instanceQuery, data?: {}, userName?: string, options?): Promise<IExecution>;
    /** Starts each model whose own conditional start event holds for the data given. */
    evaluateConditions(data?: {}, options?: { models?: string[] }, userName?: string): Promise<IExecution[]>;
    throwSignal(signalId, data: {}, matchingQuery: {}, from?: IItem);
    /** Runs a failed item's work again (an item whose status is `error`), and the instance on from it. */
    /** A BPMN error raised at a waiting item: its error event takes it, else the case ends (a called case's uncaught error, passed up). */
    raiseError(itemQuery, errorCode: string, userName?: string, options?: { calledCaseEnded?: boolean }): Promise<IExecution>;
    retry(itemQuery, userName?: string): Promise<IExecution>;
    restart(itemQuery, data:any,userName, options) :Promise<IExecution>;
    /** Cancels a running instance: terminated and saved, never deleted. */
    cancel(instanceQuery: any, userName?: string, options?: {}): Promise<IExecution>;

    /** The ids moved; when any could not be: `errors` (an Error naming each), `upgraded` (those moved), `failed` (each, and why). */
    upgrade(model:string,afterNodeIds:string[]):Promise<string[]|{ errors: any, upgraded?: string[], failed?: { instanceId: string, error: string }[] }>;
    /** Moves the instances that have not ended onto their model's current saved source (see Engine.upgradeRunning). */
    upgradeRunning(models?: string[], options?: { dryRun?: boolean }): Promise<IUpgradeReport[]>;
    /** The running instances held at a join that can never go on: nothing else in them is open (see Engine.stuckJoins). */
    stuckJoins(query?: any): Promise<IStuckJoin[]>;

}

/** An instance held at joins that nothing can reach any more. */
interface IStuckJoin {
    instanceId: string;
    name: string;
    /** the joins waiting: each gateway, its name, since when */
    joins: { elementId: string; name?: string; since?: Date }[];
}

/** What upgradeRunning did with an instance. */
type IUpgradeOutcome = 'upgraded' | 'would-upgrade' | 'current' | 'ended' | 'stranded' | 'busy' | 'failed';

interface IUpgradeInstanceReport {
    model: string;
    instanceId: string;
    outcome: IUpgradeOutcome;
    detail?: string;
}

interface IUpgradeReport {
    model: string;
    /** why none of the model's instances was considered: no saved model, or one with errors */
    refused?: string;
    instances: IUpgradeInstanceReport[];
}

interface ICron {

	checkTimers(duration?);
	start();
	startTimers();
	stop?(): void;

}


interface ICacheManager {
    list();
    /** The live execution of an instance this cache holds, or null/undefined. */
    getInstance(instanceId): IExecution | null | undefined;
    add(execution: IExecution);
    remove(instanceId);
    shutdown();
}


export { IBPMNServer , IEngine , ICron ,ICacheManager , IServerComponent, IUpgradeOutcome, IUpgradeInstanceReport, IUpgradeReport, IStuckJoin }