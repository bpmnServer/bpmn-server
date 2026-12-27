import { AsyncLocalStorage } from 'node:async_hooks';
import { Execution, formatDecision, type ExecutionDecision } from '../engine/Execution.js';
import { ServerComponent } from '../server/ServerComponent.js';
import { EXECUTION_EVENT, EXECUTION_STATUS, ITEM_STATUS } from '../interfaces/Enums.js';
import type { IEngine, IUpgradeReport, IUpgradeInstanceReport, IStuckJoin } from '../interfaces/server.js';
import type { IItem } from '../interfaces/engine.js';
import { outboxEntry } from '../engine/Outbox.js';

/** An instance as the Rationale names it: its model, and its case id when it has one. */
const caseName = (instance): string => {
	const caseId = instance?.data?.caseId;
	return `${instance?.name ?? '?'}${caseId != null && caseId !== '' ? ' #' + caseId : ''}`;
};
/** An element as the Rationale names it: 'its name' (its id). */
const elementName = (id: string, name?: string): string => name ? `'${name}' (${id})` : String(id);
/** Who threw it, as the receiver's Rationale says: the throwing instance and element; outside, when no item threw it. */
const throwerOf = (from?: IItem): any => from?.token ? {
	instanceId: from.token.execution.id, name: caseName(from.token.execution.instance), elementId: from.elementId, elementName: from.node?.name,
} : null;
const fromText = (thrower): string => thrower ? `${thrower.name} at ${elementName(thrower.elementId, thrower.elementName)}` : 'outside (an API call)';
/** The key of a message an instance takes (an outbox entry's, an inbox entry's), kept with it: a second delivery is not applied. The last 200. */
const applied = (instance, key: any) => {
	if (!key) return;
	const keys: string[] = Array.isArray(instance.appliedMessages) ? instance.appliedMessages : [];
	if (!keys.includes(String(key))) instance.appliedMessages = [...keys, String(key)].slice(-200);
};
const keyText = (matchingQuery): string => matchingQuery && Object.keys(matchingQuery).length
	? `its matching key: ${JSON.stringify(matchingQuery)}` : 'no matching key';
/** The receivers listed in a thrower's row: the first 10, then how many more. */
const listed = (reached: string[]): string => reached.length > 10 ? `${reached.slice(0, 10).join('; ')}; and ${reached.length - 10} more` : reached.join('; ');

/** Item statuses after which an item is not invoked again. */
const FINAL: string[] = [ITEM_STATUS.end, ITEM_STATUS.terminated, ITEM_STATUS.cancelled, ITEM_STATUS.discard];

/**
 * An engine call on an instance from within a call that already holds it (a service task, a script or
 * a listener calling the engine back on its own instance): refused at once, since it would wait for a
 * lock its own caller holds until the lock's tries ran out.
 */
class ReentrantCallError extends Error {
	readonly code = 'REENTRANT_CALL';
	constructor(readonly instanceId: string) {
		super(`Instance ${instanceId} is already held by the call this one was made from (a service task, script or listener calling the engine back on its own instance): it is not called again until that call returns`);
		this.name = 'ReentrantCallError';
	}
}

/** The instances held by the engine call running now, and by the calls it was made from. */
const held = new AsyncLocalStorage<Set<string>>();
/** The engine's calls: each runs with the instances its callers hold, and adds those it locks. */
const CALLS = ['start', 'restart', 'get', 'cancel', 'assign', 'invoke', 'updateData', 'startRepeatTimerEvent', 'startEvent', 'upgrade'];

/** An invoke of an item that has already ended (completed, terminated, cancelled, discarded). */
class ItemNotWaitingError extends Error {
	readonly code = 'ITEM_NOT_WAITING';
	constructor(readonly itemId: string, readonly status: string) {
		super(`Item ${itemId} is not waiting (it is ${status}): it is not invoked again`);
		this.name = 'ItemNotWaitingError';
	}
}
/**
 * A broadcast (a signal, evaluateConditions) some of whose receivers failed: every receiver was tried (spec
 * broadcast-receiver-fails). `failures` are those that failed, each with its error; `reached` what the call reached.
 */
class BroadcastError extends Error {
	readonly code = 'BROADCAST_FAILED';
	constructor(readonly what: string, readonly failures: { receiver: string, error: any }[], readonly reached: any[]) {
		super(`${what}: ${failures.length} of ${failures.length + reached.length} receivers failed: `
			+ failures.map(f => `${f.receiver} (${f.error?.message ?? f.error})`).join('; '));
		this.name = 'BroadcastError';
	}
}

class Engine extends ServerComponent implements IEngine{

	runningCounter=0;
	callsCounter=0;
	/** Executions handed off with `noWait`, still running. */
	private readonly workers = new Set<Promise<unknown>>();
	private closing = false;
	constructor(server) {

		super(server);
		for (const name of CALLS) {
			const call = this[name].bind(this);
			this[name] = (...args) => held.run(new Set(held.getStore() ?? []), () => call(...args));
		}
    }
	/** From now on, new calls are refused; running ones finish. */
	close() { this.closing = true; }
	/** Waits until no call runs and no handed-off execution is running, or `timeout` ms pass; true when idle. */
	async drain(timeout = 10_000): Promise<boolean> {
		const until = Date.now() + timeout;
		while (this.runningCounter > 0 || this.workers.size > 0) {
			if (Date.now() >= until) return false;
			await new Promise(r => setTimeout(r, 25));
		}
		return true;
	}

	/**
	 *	loads a definitions  and start execution
	 *
	 * @param name		name of the process to start
	 * @param data		input data
	 * @param startNodeId	in process has multiple start node; you need to specify which one
	 */
	async start(name: any,
		data: any = {},
		startNodeId: string = null,
		userName: string=null,
		options = {}): Promise<Execution> {
		this.assertOpen();
		this.runningCounter++;
		this.callsCounter++;
		this.logger.log(`^Action:engine.start ${name}`);

		let execution: Execution;
		let handedOff = false;
		try {
			const definitions = this.definitions;
			const source = await definitions.getSource(name);

			execution = new Execution(this.server,name, source);
			// The caller may name the instance (an application whose record of it shares its id); unique, as any id.
			if (options['instanceId']) execution.instance.id = String(options['instanceId']);
			// the instance's own settings (save points, logs), saved with it
			if (options['flags']) execution.instance.flags = { ...options['flags'] };
			execution.svg = await definitions.getSVG(name);

			if (options['parentItemId']) {
				execution.instance.parentItemId=options['parentItemId'];
			}
			execution.userName = userName;
			execution.operation='start';
			execution.options=options;
			execution.instance.tenantId = options['tenantId'];
			applied(execution.instance, options['messageKey']);

			this.cache.add(execution);

			await this.lock(execution.id);
			execution.isLocked = true;


			if (options['noWait'] == true) {
				this.handOff(execution, execution.execute(startNodeId, this.sanitizeData(data), options));
				handedOff = true;
				return execution;
			}
			else {
				await execution.execute(startNodeId, this.sanitizeData(data), options);
				await this.release(execution);
				this.logger.log(`.engine.start ended for ${name}`);
				return execution;
			}
		}
		catch(exc) {
			return await this.exception(exc,execution);
		}
		finally {
			this.runningCounter--;
			if (!handedOff && execution && execution.isLocked)
				await this.release(execution);
		}

	}

	/** A BPMN error raised at a waiting item (Execution.raiseError): its error event takes it; nothing catching it, the item is `error` and the call fails (spec raise-error-uncaught). */
	public async raiseError(itemQuery, errorCode: string, userName: string = null, options: { calledCaseEnded?: boolean } = {}): Promise<Execution> {
		this.assertOpen();
		this.logger.log(`^Action:engine.raiseError`);
		let execution;
		this.runningCounter++;
		this.callsCounter++;
		try {
			const item = await this.findOneItem(itemQuery);
			execution = await this.restore(item.instanceId);
			await execution.raiseError(item.id, errorCode, userName, options);
			await this.release(execution);
			return execution;
		}
		catch (exc) {
			return await this.exception(exc, execution);
		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}
	}
	/**
	 * Runs a failed item's work again: an item whose status is `error` (its work threw; statusDetails.error says
	 * why), and the instance on from it. One that failed as it started (an input, a listener: statusDetails.failedAt
	 * 'start') runs again from its start.
	 */
	public async retry(itemQuery, userName: string = null): Promise<Execution> {
		this.assertOpen();
		this.logger.log(`^Action:engine.retry`);
		let execution;
		this.runningCounter++;
		this.callsCounter++;
		try {
			const item = await this.findOneItem(itemQuery);
			execution = await this.restore(item.instanceId);
			await execution.retry(item.id, userName);
			await this.release(execution);
			return execution;
		}
		catch (exc) {
			return await this.exception(exc, execution);
		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}
	}

	public async restart(itemQuery, data:any,userName, options={}) :Promise<Execution>  {

		this.assertOpen();
		this.logger.log(`^Action:engine.restart`);
		let execution;
		this.runningCounter++;
		this.callsCounter++;

		try {
			const item = await this.server.dataStore.findItem(itemQuery);

			const instance = await this.server.dataStore.findInstance({id:item.instanceId}, 'summary');

			execution= await this.restore(instance.id,item.id);

			await execution.restart(item.id, this.sanitizeData(data),userName, options);

			await this.release(execution);

			return execution;
		}
		catch (exc) {
			return await this.exception(exc,execution);
		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}


	}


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
	 */
	async get(instanceQuery): Promise<Execution> {

		this.assertOpen();
		this.runningCounter++;
		try {
			let instance = await this.dataStore.findInstance(instanceQuery, 'summary');
			const execution = await this.restore(instance.id);
			await this.release(execution);
			return execution;
		}
		finally {
			this.runningCounter--;
		}
	}
	/**
	 * Cancels a running instance: its tokens are terminated (their waiting items end as
	 * terminated), its timers on this server are cancelled, `process.terminated` is emitted, and it
	 * is saved as `terminated`: never deleted. An instance that has ended or was cancelled before is
	 * left as it is.
	 *
	 * @param instanceQuery		criteria to fetch the instance, as for `get`
	 */
	async cancel(instanceQuery, userName: string = null, options = {}): Promise<Execution> {

		this.assertOpen();
		this.logger.log(`^Action:engine.cancel`);
		let execution;
		this.runningCounter++;
		this.callsCounter++;
		try {
			const instance = await this.dataStore.findInstance(instanceQuery, 'summary');
			execution = await this.restore(instance.id);
			if (execution.instance.status !== EXECUTION_STATUS.end && execution.instance.status !== EXECUTION_STATUS.terminated) {
				execution.userName = userName;
				execution.operation = 'cancel';
				for (const token of [...execution.tokens.values()]) await token.terminate();
				execution.instance.status = EXECUTION_STATUS.terminated;
				execution.instance.endedAt = new Date();
				this.cron.cancelInstance?.(execution.id);
				await execution.doExecutionEvent(execution, EXECUTION_EVENT.process_terminated, { userName, ...options });
				await execution.save();
			}
			this.cache.remove(execution.id);
			await this.release(execution);
			return execution;
		}
		catch (exc) {
			return await this.exception(exc, execution);
		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}
	}
	/**
	 * A case's data changed, no step invoked: merged into its data, its conditional events checked (one that becomes
	 * true fires, in this call), saved. A running case only.
	 *
	 * @param instanceQuery		criteria to fetch the instance, as for `get`
	 * @param data				what to merge into its data
	 */
	async updateData(instanceQuery, data = {}, userName: string = null, options = {}): Promise<Execution> {
		this.assertOpen();
		this.logger.log(`^Action:engine.updateData`);
		let execution;
		this.runningCounter++;
		this.callsCounter++;
		try {
			const instance = await this.dataStore.findInstance(instanceQuery, 'summary');
			execution = await this.restore(instance.id);
			if (execution.instance.status === EXECUTION_STATUS.end || execution.instance.status === EXECUTION_STATUS.terminated)
				throw new Error(`Instance ${instance.id} has ended (${execution.instance.status}): its data is not changed`);
			await execution.updateData(this.sanitizeData(data), userName, options);
			await this.release(execution);
			return execution;
		}
		catch (exc) {
			return await this.exception(exc, execution);
		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}
	}
	/**
	 * Starts each model whose own conditional start event holds for the data given: something the application learned
	 * (an order is late, a sensor reads high), not tied to a case. Each start that holds starts its model once, with
	 * that data; a condition that cannot be evaluated starts nothing (it is logged). `options.models`: only these models.
	 * Camunda's createConditionEvaluation().
	 */
	async evaluateConditions(data = {}, options: { models?: string[] } = {}, userName: string = null): Promise<Execution[]> {
		this.assertOpen();
		this.logger.log(`^Action:engine.evaluateConditions`);
		const clean = this.sanitizeData(data) ?? {};
		const events = (await this.definitions.findEvents({ 'events.subType': 'Conditional' }))
			.filter(event => !options?.models?.length || options.models.includes(event.modelName));
		const started: Execution[] = [];
		const failures: { receiver: string, error: any }[] = [];
		if (!events.length) return started;
		// what a condition reads before there is a case: the data, the application's services (an execution's names)
		const appDelegate = (this.server as any).appDelegate;
		const servicesProvider = await appDelegate?.getServicesProvider?.();
		for (const event of events) {
			let holds = false;
			try {
				const scope = { tokens: new Map(), instance: { data: structuredClone(clean) }, data: structuredClone(clean), appDelegate, servicesProvider, name: event.modelName };
				holds = (await (this.server as any).scriptHandler.evaluateCondition(scope, event.expression, event.expressionFormat)) === true;
			}
			catch (exc) {
				this.logger.log(`..evaluateConditions: ${event.modelName} ${event.elementId}: the condition ${event.expression} cannot be evaluated: ${exc?.message ?? exc}`);
				continue;
			}
			if (!holds) continue;
			const thrown = { kind: 'condition', name: event.expression, key: {}, from: null };
			// one that fails does not keep the rest from starting (spec broadcast-receiver-fails)
			try {
				started.push(await this.start(event.modelName, structuredClone(clean), event.elementId, userName, { thrown }));
			}
			catch (error) {
				failures.push({ receiver: `${event.modelName} at ${event.elementId}`, error });
			}
		}
		if (failures.length) throw new BroadcastError('evaluateConditions', failures, started);
		return started;
	}
	/**
		lock instance
	*/
	private async lock(executionId) {
			const mine = held.getStore();
			if (mine?.has(executionId)) throw new ReentrantCallError(executionId);
			this.logger.log('...locking ..'+executionId);
			await this.lockManager.lock(executionId);
			mine?.add(executionId);

			this.logger.log('   locking complete' + executionId);
	}
	/**
		release instance lock
	*/
	private async release(execution: Execution,id=null) {
		if (id===null)
			id =execution.id;
		this.logger.log('...unlocking ..' + id);
			if (execution)
				execution.isLocked=false;
			held.getStore()?.delete(id);
			await this.lockManager.release(id);
		// what its saves committed to its outbox (engine/Outbox.ts): delivered now, its lock free (a receiver may answer it).
		// A delivery that fails is tried again by the outbox's pass; the call that saved has succeeded either way.
		const committed = execution?.takeCommittedOutbox?.() ?? [];
		if (committed.length)
			await this.server.outbox.deliverAll(id, committed).catch(error => this.logger.log(`outbox of ${id}: ${error?.message ?? error}`));
	}
	/***
		Loads instance into memory for purpose of execution
		Locks instance first if required
		check if in cache
	*/
	private async restore(instanceId,itemId=null): Promise<Execution> {

		// need to load instance first
		let execution;

		await this.lock(instanceId);	// if fails throws exception
		try {
			const instance = await this.dataStore.findInstance({ id: instanceId }, 'full');
			const live = this.cache.getInstance(instance.id);
			if (live) {
				execution = live;
			} else {
				execution = await Execution.restore(this.server, instance, itemId);
				this.cache.add(execution);
				this.logger.log("restore completed: " + instance.saved);
			}
			execution.isLocked = true;
			return execution;
		} catch (error) {
			held.getStore()?.delete(instanceId);
			await this.lockManager.release(instanceId);
			throw error;
		}
	}
	async invokeItem(itemQuery, data = {}): Promise<Execution> {

		return await this.invoke(itemQuery, data);
	}
	/**
	 * update an existing item that is in a wait state with an assignment
	 * can modify data or assignment or both
	 *
	 * -------------------------------------------------
	 *
	 * @param itemQuery		criteria to retrieve the item
	 * @param data
	 */
	async assign(itemQuery, data = {}, assignment = {}, userName: string,options= {}): Promise<Execution> {

		this.assertOpen();
		this.logger.log(`^Action:engine.assign`);
		this.logger.log(itemQuery);
		let execution;

		this.runningCounter++;
		this.callsCounter++;
		try {

			const item = await this.findOneItem(itemQuery);

			execution = await this.restore(item.instanceId);

			await execution.assign(item.id, this.sanitizeData(data), assignment, userName,options);

			await this.release(execution);

			return execution;
		}
		catch (exc) {
			return await this.exception(exc,execution);

		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}

	}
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
	async invoke(itemQuery, data = {}, userName: string = null, options = {}): Promise<Execution> {

		this.assertOpen();
		this.logger.log(`^Action:engine.invoke`);
		this.logger.log(itemQuery);
		let execution;
		let handedOff = false;
		this.runningCounter++;
		this.callsCounter++;

		try {

			const item = await this.findOneItem(itemQuery);

			if (item.status !== 'wait') {
				this.logger.log(`*****Item status is not in wait state ${item.status} ${item.elementId}-${item.processName}`)
            }
			execution = await this.restore(item.instanceId);
			// Read again under the lock: an item another call completed, or cancelled, meanwhile is not invoked twice.
			const current = execution.getItems().find(i => i.id === item.id);
			if (!current || FINAL.includes(current.status))
				throw new ItemNotWaitingError(item.id, current ? current.status : 'missing');
			applied(execution.instance, options['messageKey']);

			await execution.signalItem(item.id, this.sanitizeData(data),userName,options);

			if (options['noWait'] == true) {
				this.logger.log(`.noWait`);
				this.handOff(execution, (async () => {
					await execution.save();
					return execution.signalItem2(item.id);
				})());
				handedOff = true;
				return execution;
			}
			// not needed to signalItem2 since signal() issues goNext()
			this.logger.log(`.engine.continue ended`);

			await this.release(execution);
			return execution;
		}
		catch (exc) {
			return await this.exception(exc,execution);
		}
		finally {
			this.runningCounter--;
			if (!handedOff && execution && execution.isLocked)
				await this.release(execution);
		}
	}
	/**
	 *
	 *	Repeat Timers need to create new Item
	 * @param instanceId
	 * @param elementId
	 * @param data
	 */
	async startRepeatTimerEvent(instanceId, prevItem, data = {},options={}) : Promise<Execution> {

		// not refused while stopping: a repetition goes on with work already running, which a stopping server lets finish
		// need to load instance first
		this.logger.log('startRepeatTimeEvent');
		let execution;
		this.runningCounter++;

		try {

			execution= await this.restore(instanceId);

			await execution.signalRepeatTimerEvent(instanceId,prevItem,this.sanitizeData(data),options);

			await this.release(execution);

			this.logger.log("StartRepeatTimerEvent completed "+execution.isLocked);

			return execution;
		}
		catch (exc) {
			return await this.exception(exc,execution);

		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}
	}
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
	async startEvent(instanceId, elementId, data = {},userName: string = null, options = {}) : Promise<Execution> {

		this.assertOpen();
		// need to load instance first
		this.logger.log('serverinvokeSignal');
		let execution;
		this.runningCounter++;
		this.callsCounter++;

		try {

			execution= await this.restore(instanceId);
			applied(execution.instance, options['messageKey']);

			await execution.signalEvent(elementId, this.sanitizeData(data),userName,options);

			await this.release(execution);

			this.logger.log("Engine.StartEvent completed "+execution.isLocked);

			return execution;
		}
		catch (exc) {
			return await this.exception(exc,execution);

		}
		finally {
			this.runningCounter--;
			if (execution && execution.isLocked)
				await this.release(execution);
		}

	}
	/**
	 * A message has one receiver (a signal is the broadcast): the first waiting item the matching
	 * query finds (an instance waiting for it: a catch event, a receive task, a boundary event), else,
	 * when none waits, a definition whose start event it is, started. A waiting instance is never
	 * passed over for a new one (the upstream tried the start events first).
	 *
	 * @param messageId		the message's name
	 * @param matchingQuery	what narrows the waiting instances (their id, their data)
	 */
	/**
	 * Throws a message: the first instance waiting for it takes it, else a process that starts on it starts. `options`:
	 * `messageKey`, the key of what delivers it (an outbox or inbox entry), kept in the instance that takes it (exactly
	 * once); `thrower`, who threw it, when it is delivered after the thrower's save (the receiver's Rationale says so).
	 */
	async throwMessage(messageId, data = {}, matchingQuery = {}, from?: IItem, options: { messageKey?: string, thrower?: any, said?: (action: string) => void } = {}): Promise<Execution> {

		this.logger.log('..^Action:engine.throwMessage ', messageId,this.sanitizeData(data),matchingQuery);

		if (!messageId)
			return null;
		// the Rationale's rows: the receiver's says from whom (options.thrown), the thrower's whom it reached
		const thrown = { kind: 'message', name: messageId, key: matchingQuery ?? {}, from: throwerOf(from) ?? options.thrower ?? null };
		const messageKey = options.messageKey;
		// the thrower's row: in its step, on its token; delivered after its save (options.thrower), handed back to be added to its history
		const throwerSays = (action: string) => from?.token
			? from.token.decision({ seq: from.seq, element: elementName(from.elementId, from.node?.name), action: `throws message '${messageId}': ${action}`, why: [keyText(matchingQuery)] })
			: options.said?.(`throws message '${messageId}': ${action}`);
		const items = await this.waitingFor('messageId', messageId, matchingQuery);
		if (items.length > 0) {
			const item = items[0];
			this.logger.log('..^Action:engine.throwMessage found target ', item.processName, item.id);
			const reached = await this.invoke({ "items.id": item.id }, this.sanitizeData(data), null, { thrown, messageKey });
			throwerSays(`reaches ${caseName(reached?.instance)} at ${elementName(item.elementId, item.name)}`);
			return reached;
		}
		const events = await this.definitions.findEvents({ "events.messageId": messageId });
		this.logger.log('..findEvents ' + events.length);
		if (events.length > 0) {
			const event = events[0];
			this.logger.log('..^Action:engine.throwMessage starts ', event.modelName, event.elementId);
			const started = await this.start(event.modelName, data, event.elementId, null, { thrown, messageKey });
			throwerSays(`starts ${caseName(started?.instance)} at ${elementName(event.elementId, event.elementName ?? event.name)}`);
			return started;
		}
		this.logger.log('** engine.throwMessage found no instance waiting and no start event for ', messageId, JSON.stringify(matchingQuery));
		throwerSays('reaches none: no instance waits for it, no process starts on it');
		return null;

	}
	/** The items waiting for a message or signal (`kind`: messageId or signalId), the matching query narrowing their instances. */
	async waitingFor(kind: 'messageId' | 'signalId', name: string, matchingQuery = {}) {
		const query = Object.assign({}, matchingQuery ?? {});
		query["items." + kind] = name;
		query["items.status"] = 'wait';
		return this.dataStore.findItems(query);
	}
	/**
	 *
	 * signal/message raise a signal or throw a message
	 *
	 * will seach for a matching event/task given the signalId/messageId
	 *
	 * that can be againt a running instance or it may start a new instance
	 * ----------------------------------------------------------------------------
	 * @param messageId		the id of the message or signal as per bpmn definition
	 * @param matchingQuery	should match the itemKey (if specified)
	 * @param data			message data
	 */
	/**
	 * Throws a signal: starts the models whose start event catches it, and invokes the items waiting for it.
	 * `from` is the item throwing it inside an instance: that instance's own catching items are signalled on its
	 * running execution (an engine call on it would be refused: the throwing call holds it).
	 */
	/**
	 * `options`: `ownOnly`, only the throwing instance's own items (in its step: the rest goes through its outbox);
	 * `excludeInstanceId`, not that instance's (the thrower's, done); `messageKey`, kept in each instance that takes it
	 * (exactly once: one that has it is not signalled again); `thrower`, who threw it, when it is delivered later.
	 */
	async throwSignal(signalId, data = {}, matchingQuery = {}, from?: IItem, options: { ownOnly?: boolean, excludeInstanceId?: string, messageKey?: string, thrower?: any, said?: (action: string) => void } = {}) {

		this.logger.log('..^Action:engine.Throw Signal ',signalId,this.sanitizeData(data),matchingQuery);

		var instances = [];
		if (!signalId)
			return null;
		// the Rationale's rows: each receiver's says from whom (options.thrown), the thrower's whom it reached
		const thrown = { kind: 'signal', name: signalId, key: matchingQuery ?? {}, from: throwerOf(from) ?? options.thrower ?? null };
		const reachedNames: string[] = [];
		// a receiver that fails does not keep the signal from the rest; the call fails after, naming it (spec broadcast-receiver-fails)
		const failures: { receiver: string, error: any }[] = [];
		const messageKey = options.messageKey;
		if (options.ownOnly) {
			const own = from?.token?.execution;
			for (const target of own ? own.getItems().filter(i => i.signalId == signalId && i.status == ITEM_STATUS.wait && i.id != from.id) : []) {
				target.token.decision({ seq: target.seq, element: elementName(target.elementId, target.node?.name),
					action: `receives signal '${signalId}' from ${fromText(thrown.from)}`, why: [keyText(matchingQuery)] });
				own.promises.push(target.token.signal(this.sanitizeData(data)));
				instances.push({ instanceId: own.id, itemId: target.id });
			}
			return instances;
		}

		// need to load instance first
		const eventsQuery = { "events.signalId": signalId };
		const events = await this.definitions.findEvents(eventsQuery);
		this.logger.log('..findEvents '+events.length);
		if (events.length > 0) {
			for (var i = 0; i < events.length; i++) {
				let event = events[i];
				this.logger.log('..^Action:engine.Throw Signal found target', event.modelName, data, event.elementId);
				// delivered again (after a crash): the process it started has it
				if (messageKey && (await this.dataStore.findInstances({ name: event.modelName, appliedMessages: messageKey }, 'summary')).length) continue;

				const at = elementName(event.elementId, event.elementName ?? event.name);
				try {
					var res = await this.start(event.modelName, this.sanitizeData(data), event.elementId, null, { thrown, messageKey });
				}
				catch (error) {
					failures.push({ receiver: `${event.modelName} at ${event.elementId}`, error });
					reachedNames.push(`fails to start ${event.modelName} at ${at}: ${error?.message ?? error}`);
					continue;
				}
				this.logger.log('Signal end data',res.instance.data)
				instances.push(res.instance.id);
				reachedNames.push(`starts ${caseName(res.instance)} at ${at}`);
			}
        }
		let itemsQuery = {};
		if (matchingQuery)
			itemsQuery = Object.assign({}, matchingQuery);

		itemsQuery["items.signalId"] = signalId;
		itemsQuery["items.status"] = 'wait';
		// an instance that took it already (a delivery again) is not signalled again
		if (messageKey) itemsQuery["appliedMessages"] = { $ne: messageKey };

		const own = from?.token?.execution;
		if (own) {
			for (const target of own.getItems().filter(i => i.signalId == signalId && i.status == ITEM_STATUS.wait && i.id != from.id)) {
				this.logger.log(`..throwSignal ${signalId} found target in the throwing instance: ${target.id}`);
				target.token.decision({ seq: target.seq, element: elementName(target.elementId, target.node?.name),
					action: `receives signal '${signalId}' from ${fromText(thrown.from)}`, why: [keyText(matchingQuery)] });
				own.promises.push(target.token.signal(this.sanitizeData(data)));
				instances.push({ instanceId: own.id, itemId: target.id });
				reachedNames.push(`reaches this instance at ${elementName(target.elementId, target.node?.name)}`);
			}
		}
		const items = (await this.dataStore.findItems(itemsQuery)).filter(item => (!own || item.instanceId != own.id) && item.instanceId != options.excludeInstanceId);
		this.logger.log('^Action:engine.throwSignal ' + signalId + ' targets:' + items.length);
		if (items.length > 0) {
			for (var i = 0; i < items.length; i++) {
				let item = items[i];
				this.logger.log(`..throwSignal ${signalId} found target: ${item.processName} ${item.id}`);
			}

			for (var i = 0; i < items.length; i++) {
				let item = items[i];
				this.logger.log('..^Action:engine.Throw Signal found target', item.processName,item.id );
				// an earlier target's path may have ended this one (a terminate end event, an interrupting event)
				try {
					var res=await this.invoke({ "items.id": item.id }, this.sanitizeData(data), null, { thrown, messageKey });
					instances.push({instanceId:res.instance.id,itemId:item.id});
					reachedNames.push(`reaches ${caseName(res.instance)} at ${elementName(item.elementId, item.name)}`);
				}
				catch (err) {
					if (err instanceof ItemNotWaitingError) {
						this.logger.log(`..throwSignal ${signalId}: ${item.id} is no longer waiting`);
						continue;
					}
					failures.push({ receiver: `${item.processName ?? item.instanceId} at ${item.elementId}`, error: err });
					reachedNames.push(`fails at ${elementName(item.elementId, item.name)} of ${item.processName ?? item.instanceId}: ${err?.message ?? err}`);
				}
            }
		}
		const signalSaid = `throws signal '${signalId}': ${reachedNames.length ? listed(reachedNames) : 'reaches none: no instance waits for it, no process starts on it'}`;
		if (from?.token) from.token.decision({ seq: from.seq, element: elementName(from.elementId, from.node?.name), action: signalSaid, why: [keyText(matchingQuery)] });
		else options.said?.(signalSaid);
		if (failures.length) throw new BroadcastError(`signal '${signalId}'`, failures, instances);
		return instances;
	}
	status() {
		return { running: this.runningCounter, calls: this.callsCounter, handedOff: this.workers.size };
	}

	/**
	 * Removes the instances a query matches, each under its lock, so a call running it finishes first, and with its timers,
	 * so nothing fires for it after. What changes an instance is the engine's: its host asks.
	 */
	async deleteInstances(query): Promise<{ deletedCount: number }> {
		this.assertOpen();
		const found = await this.dataStore.findInstances(query, { projection: { id: 1 } });
		let deletedCount = 0;
		for (const { id } of found) {
			await this.lockManager.lock(id);
			try {
				this.cron.cancelInstance?.(id);
				this.cache.remove(id);
				const removed: any = await this.dataStore.deleteInstances({ id });
				deletedCount += Number(removed?.deletedCount ?? removed ?? 0);
			}
			finally {
				await this.lockManager.release(id);
			}
		}
		return { deletedCount };
	}

	/**
	 * Adds decisions to a saved case's history (its log) when no run of it is going (an add-on's timer, a denied request):
	 * each as a run writes one (formatDecision), under the case's lock. False when the store cannot, or the case is not there.
	 */
	async appendDecisions(instanceId: string, decisions: ExecutionDecision[]): Promise<boolean> {
		this.assertOpen();
		if (!instanceId || !decisions?.length || typeof this.dataStore.appendLogs !== 'function') return false;
		await this.lock(instanceId);
		try {
			const entries = decisions.map(d => ({ date: new Date(), message: formatDecision(d), type: 'decision', level: 0, seq: d.seq, element: d.element, action: d.action }));
			await this.dataStore.appendLogs(instanceId, entries);
			return true;
		}
		finally { await this.release(null, instanceId); }
	}

	/**
	 * Adds to a saved instance's outbox when no run of it is going (an add-on's timer: a reminder's notification), under its
	 * lock, then delivers them (engine/Outbox.ts). Each `{ kind, data, key?, itemId? }`. False when the instance is not there.
	 */
	async appendOutbox(instanceId: string, entries: { kind: string; data: any; key?: string; itemId?: string }[]): Promise<boolean> {
		this.assertOpen();
		if (!instanceId || !entries?.length) return false;
		const made = entries.map(e => outboxEntry(e));
		await this.lock(instanceId);
		let added = false;
		try {
			const store: any = this.dataStore;
			added = (await store.db.update(store.dbConfiguration.db, store.dbConfiguration.Instance_collection, { id: instanceId }, { $push: { outbox: { $each: made } } })) > 0;
		}
		finally { await this.release(null, instanceId); }
		if (added) await this.server.outbox.deliverAll(instanceId, made).catch(error => this.logger.log(`outbox of ${instanceId}: ${error?.message ?? error}`));
		return added;
	}

	/** Marks a saved instance with a tag of the caller's (a test's run), as the data store does. */
	async tagInstance(instanceId: string, tag: any): Promise<void> {
		this.assertOpen();
		await this.dataStore.tagInstance(instanceId, tag);
	}

	/** The model's saved diagram, to go with its source onto an upgraded instance; null when it has none. */
	private async modelSVG(model: string): Promise<string | null> {
		try { return (await this.server.definitions.getSVG(model)) || null; }
		catch { return null; }
	}

	/**
	 * Points the saved instances of `model` that have not ended at its current definition source, each under its
	 * instance lock; with `afterNodeIds`, only the instances that have not reached any of them. An ended instance
	 * keeps its source, the record of what ran, as upgradeRunning leaves it.
	 *
	 * @param model
	 * @param afterNodeIds
	 */
    async upgrade(model:string,afterNodeIds:string[]):Promise<string[]|{ errors: any, upgraded?: string[], failed?: { instanceId: string, error: string }[] }> {

		this.assertOpen();	// it changes saved cases: new work, refused while stopping (spec shutdown-finishes)
		let ds=this.server.dataStore;

		// an ended instance keeps the source it ran (R18 engine-upgrade-ended)
		let query={"name":model,"status":{"$nin":[EXECUTION_STATUS.end, EXECUTION_STATUS.terminated]}};

		if (afterNodeIds.length>0) {
			let nors = [];
			afterNodeIds.forEach(node=>{
			nors.push({"items":{"$elemMatch":{"elementId":node}}});
			});
			query["$nor"]=nors;
		}
		let insts=await ds.findInstances(query,{"projection":{"id":1}});

		let source=await this.server.definitions.getSource(model);
		const svg=await this.modelSVG(model);
		this.logger.log(`^Action:engine.upgrade ${model} instances:${insts.length}`);
		const resIds=[];
		// one that cannot be moved (its lock not had, the store refusing) does not keep the rest from moving (spec engine-upgrade-fails)
		const failures: { instanceId: string, error: any }[] = [];
		for (const inst of insts) {
			try { await this.lock(inst.id); }
			catch (error) { failures.push({ instanceId: inst.id, error }); continue; }
			try {
				await ds.updateInstanceSource(inst.id, source, svg);
				resIds.push(inst.id);
			}
			catch (error) { failures.push({ instanceId: inst.id, error }); }
			finally { await this.release(null, inst.id); }
		}
		if (!failures.length) return resIds;
		// as it answered before 3.9.3 (`errors`), now naming each case, and with the ones moved
		const errors = new Error(`${failures.length} of ${insts.length} instances of ${model} not upgraded: `
			+ failures.map(f => `${f.instanceId} (${f.error?.message ?? f.error})`).join('; '));
		return { errors, upgraded: resIds, failed: failures.map(f => ({ instanceId: f.instanceId, error: f.error?.message ?? String(f.error) })) };
	}

	/**
	 * The running instances held at a join that can never go on (BPMN: a parallel join one branch bypassed waits for
	 * ever, as verifyModel's parallel-join-may-wait warns at design time): every item still open in them is a join
	 * waiting, so no step, timer or event is left to bring a token. An instance with anything else open (a step, a
	 * boundary event, a failed step to retry) is not listed: a token may still come. Read only.
	 *
	 * @param query narrows the instances, as findInstances takes it (`{ name: 'Leave' }`)
	 */
	async stuckJoins(query: any = {}): Promise<IStuckJoin[]> {
		const ENDED: string[] = [EXECUTION_STATUS.end, EXECUTION_STATUS.terminated];
		const OPEN: string[] = [ITEM_STATUS.wait, ITEM_STATUS.start, ITEM_STATUS.enter, ITEM_STATUS.error];
		const isJoin = (i) => /Gateway$/.test(i.type ?? '') && i.type !== 'bpmn:EventBasedGateway';
		const instances = await this.server.dataStore.findInstances({ ...query, status: { $nin: ENDED } }, { projection: { id: 1, name: 1, items: 1 } });
		const stuck: IStuckJoin[] = [];
		for (const inst of instances) {
			const open = (inst.items ?? []).filter(i => OPEN.includes(i.status));
			if (!open.length || !open.every(i => isJoin(i) && i.status === ITEM_STATUS.wait)) continue;
			// one entry each join: a join two branches reached has an item for each, waiting; `since` is the first's
			const joins = new Map<string, { elementId: string; name?: string; since?: Date }>();
			for (const i of open) {
				const seen = joins.get(i.elementId);
				if (!seen) joins.set(i.elementId, { elementId: i.elementId, ...(i.name ? { name: i.name } : {}), ...(i.startedAt ? { since: i.startedAt } : {}) });
				else if (i.startedAt && (!seen.since || new Date(i.startedAt) < new Date(seen.since))) seen.since = i.startedAt;
			}
			stuck.push({ instanceId: inst.id, name: inst.name, joins: [...joins.values()] });
		}
		return stuck;
	}

	/**
	 * Moves the instances that have not ended onto their model's current saved source: a model saved again
	 * (with the data store's saveSource, each instance runs the source it started with) reaches the instances
	 * still running, not only those started afterwards. Unlike upgrade(), it needs no node ids and leaves the
	 * ended instances alone: their source is the record of what ran.
	 *
	 * - The saved model must pass verifyModel; one with errors is refused and none of its instances changed.
	 * - An instance on a step (waiting, or part-way) that the new model does not have would be stranded: it is
	 *   left as it is and reported.
	 * - Each instance changes under its instance lock and is checked again once the lock is held; one another
	 *   call holds past the lock wait is reported as busy, to try again.
	 *
	 * @param models  the models to upgrade; none: every model that has instances still running
	 * @param options dryRun: report what would change, change nothing
	 *
	 * Refused while the server stops (close, shutdown), as other new work is; a dry run still answers.
	 */
	async upgradeRunning(models: string[] = [], options: { dryRun?: boolean } = {}): Promise<IUpgradeReport[]> {
		if (!options.dryRun) this.assertOpen();	// a dry run only reads; a real one is new work, refused while stopping
		const { verifyModel } = await import('../elements/verifyModel.js');
		const { Definition } = await import('../elements/Definition.js');
		const ds = this.server.dataStore;
		const ENDED: string[] = [EXECUTION_STATUS.end, EXECUTION_STATUS.terminated];
		const OPEN: string[] = [ITEM_STATUS.wait, ITEM_STATUS.start, ITEM_STATUS.enter];

		if (!models.length) {
			const running = await ds.findInstances({ status: { $nin: ENDED } }, { projection: { name: 1 } });
			models = [...new Set<string>(running.map(i => i.name))].sort();
		}
		const reports: IUpgradeReport[] = [];
		for (const model of models) {
			const report: IUpgradeReport = { model, instances: [] };
			reports.push(report);
			let source: string;
			try {
				source = await this.server.definitions.getSource(model);
			}
			catch (exc) {
				report.refused = `no saved model: ${exc?.message ?? exc}`;
				continue;
			}
			if (!source) {
				report.refused = 'no saved model';
				continue;
			}
			const svg = await this.modelSVG(model);
			const check = await verifyModel(source, this.server, model);
			if (!check.valid) {
				const errors = check.issues.filter(i => i.severity === 'error').map(i => `${i.code}: ${i.message}`);
				report.refused = `the saved model has errors (${errors.slice(0, 3).join('; ')}${errors.length > 3 ? '; …' : ''})`;
				continue;
			}
			// the model's elements, loaded as verifyModel does: no events reach the application
			const definition = new Definition(model, source, {
				logger: this.logger, appDelegate: { moddleOptions: this.server.appDelegate?.moddleOptions },
				listener: { emit: async () => { } },
			} as any);
			await definition.load();
			const exists = (id: string) => !!definition.getNodeById(id) || definition.flows.some(f => f.id === id);
			const judge = (inst): IUpgradeInstanceReport | null => {
				const at = { model, instanceId: inst?.id };
				if (!inst) return { ...at, outcome: 'failed', detail: 'instance not found' };
				if (ENDED.includes(inst.status)) return { ...at, outcome: 'ended' };
				if (inst.source === source) return { ...at, outcome: 'current' };
				const missing = [...new Set<string>(inst.items.filter(i => OPEN.includes(i.status)).map(i => i.elementId))].filter(e => !exists(e));
				if (missing.length) return { ...at, outcome: 'stranded', detail: `on ${missing.join(', ')}, which the saved model does not have` };
				return null;
			};
			const load = async (id: string) => (await ds.findInstances({ id }, { projection: { id: 1, status: 1, source: 1, items: 1 } }))[0];

			const candidates = await ds.findInstances({ name: model, status: { $nin: ENDED } }, { projection: { id: 1 } });
			for (const { id } of candidates) {
				const before = judge(await load(id));
				if (before) { report.instances.push(before); continue; }
				if (options.dryRun) { report.instances.push({ model, instanceId: id, outcome: 'would-upgrade' }); continue; }
				try {
					await this.lock(id);
				}
				catch (exc) {
					report.instances.push({ model, instanceId: id, outcome: 'busy', detail: exc?.message ?? String(exc) });
					continue;
				}
				try {
					const now = judge(await load(id));	// it may have moved on while the lock was awaited
					if (now) { report.instances.push(now); continue; }
					await ds.updateInstanceSource(id, source, svg);
					report.instances.push({ model, instanceId: id, outcome: 'upgraded' });
					this.logger.log(`^Action:engine.upgradeRunning ${model} instance ${id}`);
				}
				catch (exc) {
					report.instances.push({ model, instanceId: id, outcome: 'failed', detail: exc?.message ?? String(exc) });
				}
				finally {
					await this.release(null, id);
				}
			}
		}
		return reports;
	}

	/** The one item `itemQuery` names; none, or more than one, is an error. */
	private async findOneItem(itemQuery) {
		const items = await this.server.dataStore.findItems(itemQuery);
		if (items.length > 1)
			throw new Error(`query produced ${items.length} items, expecting only one: ` + JSON.stringify(itemQuery));
		if (items.length == 0)
			throw new Error("query produced no items for " + JSON.stringify(itemQuery));
		return items[0];
	}
	private assertOpen() {
		if (this.closing) throw new Error('BPMN server is shutting down: no new executions');
	}
	/** Keeps a handed-off execution's worker until it settles (then its lock is released); its rejection stays on `execution.worker`, for whoever awaits it, and is reported. */
	private handOff(execution: Execution, run: Promise<unknown>) {
		const worker = run.finally(() => this.release(execution));
		execution.worker = worker;
		this.workers.add(worker);
		worker.then(() => this.workers.delete(worker), error => { this.workers.delete(worker); this.cache.remove(execution.id); this.report(error); });
	}
	private report(error) {
		if (typeof this.logger.reportError === 'function') this.logger.reportError(error);
		else console.error(error);
	}
	/**
	 * A failed call: reported, the execution dropped from the cache (its state in memory may be
	 * part-way; the next call restores it from the store), `process.exception` emitted, and the
	 * error thrown to the caller as it is (the engine has always thrown here).
	 */
	private async exception(exc,execution): Promise<never> {

		this.report(exc);
		if (execution) {
			this.cache.remove(execution.id);
			try {
				await execution.doExecutionEvent(execution,EXECUTION_EVENT.process_exception, { error: exc });
			}
			catch (listenerError) {
				this.report(listenerError);
			}
		}
		throw exc;

	}
	private sanitizeData(data) {
		return data == null ? {} : JSON.parse(JSON.stringify(data));
	}
}


export { Engine, ItemNotWaitingError, ReentrantCallError, BroadcastError };
