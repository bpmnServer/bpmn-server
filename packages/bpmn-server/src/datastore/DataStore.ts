import { MongoDB, databaseName } from './MongoDB.js';
import { DataHandler } from '../engine/DataHandler.js';
import { Execution } from '../engine/Execution.js';
import type { IInstanceData, IItemData } from '../interfaces/DataObjects.js';
import type { IDataStore, FindParams, FindResult } from '../interfaces/datastore.js';
import type { IBPMNServer } from '../interfaces/server.js';

import { ObjectId, Document, WithId } from 'mongodb';

import { ServerComponent } from '../server/ServerComponent.js';


import { InstanceLocker } from './InstanceLocker.js';
import type { IDocumentStore, ILockManager } from '../interfaces/storage.js';
import { DuplicateKeyError } from '../interfaces/storage.js';

import { QueryTranslator } from './QueryTranslator.js';
import { registrationsOf } from '../engine/AddOns.js';
import { Aggregate} from './Aggregate.js'
import { DocumentPager } from './DocumentPager.js';

 
class DataStore extends ServerComponent  implements IDataStore {

	/**
	 * The instances' indexes for the common queries, made by {@link install} besides `id`, `items.id` and `tag.process`.
	 * An item query is one `$elemMatch` on `items` (QueryTranslator), so a compound index on two item fields is used
	 * whole: `items.status` first, since few instances have waiting items once many have ended.
	 */
	static readonly QUERY_INDEXES: Record<string, 1 | -1>[] = [
		{ "items.status": 1, "items.elementId": 1 },	// the waiting items of an element; counts of waiting
		{ "items.status": 1, "items.type": 1 },			// task lists: the waiting user tasks
		{ name: 1, status: 1 },							// a process's instances, running or ended
		{ status: 1 },									// counts by status
	];

	dbConfiguration;
	/** The storage adapter: the server's shared `documentStore`, else this data store's own MongoDB connection. */
	db: IDocumentStore | any;
	private readonly ownsDb: boolean;

	execution: Execution;
	isModified = false;
	isRunning = false;
	inSaving = false;
	promises = [];
	locker: ILockManager;
	/** A save point at each save (engine.restart goes back to one); an instance's flags.savePoints overrides it. */
	enableSavePoints=false;
	saveLogs=true;
	saveSource=true;

	constructor(server: IBPMNServer) {
		super(server);

		// The collection names are MongoDB's settings, kept for every adapter (a non-MongoDB configuration need not give them).
		this.dbConfiguration = this.configuration.database?.MongoDB ?? { db: 'bpmn' };
		if (!this.dbConfiguration.Instance_collection)
			this.dbConfiguration.Instance_collection='wf_instances';
		if (!this.dbConfiguration.Locks_collection)
			this.dbConfiguration.Locks_collection='wf_locks';
		if (!this.dbConfiguration.Archive_collection)
			this.dbConfiguration.Archive_collection='wf_archive';
		// One database for the instances, the archive and the locks (see databaseName).
		if (!this.dbConfiguration.db)
			this.dbConfiguration.db = databaseName(this.dbConfiguration);


		this.ownsDb = !server.documentStore;
		this.db = server.documentStore ?? new MongoDB(this.dbConfiguration, this.logger);
		const locks = this.configuration.locks ?? {};
		this.locker = new InstanceLocker(() => this.db, { database: this.dbConfiguration.db, collection: this.dbConfiguration.Locks_collection,
			owner: this.configuration.serverId, retryDelay: locks.retryDelay, maxTries: locks.maxTries, staleAfter: locks.staleAfter, logger: this.logger });

	}
	/*monitorExecution(execution: Execution) {
		this.execution = execution;
		const listener = execution.listener;
	} */

	async save(instance,options={}) {
		return await this.saveInstance(instance,options);
	}
	async loadInstance(instanceId,options={}) {

		const recs = await this.findInstances({ id: instanceId }, 'full');
		if (recs.length == 0) {

			this.logger.error("Instance is not found for this item");
			return null;
		}
		const instanceData = recs[0];

//		this.logger.log(" instance obj found" + instanceData.id);

		return { instance: instanceData, items: this.getItemsFromInstances([instanceData]) };
	}
	/*
	Since MongoDB returns the wholde doc (all items), we have to filter only what user asked for 
	and transform the data 
*/
	private getItemsFromInstances(instances, condition = null,trans=null) {
		const items = [];
		instances.forEach(instance => {
			instance.items.forEach(i => {
				let pass = true;
				if (trans)
					pass = trans.filterItem(i, condition);

				if (pass) {
					let data;
					if (instance.tokens?.[i.tokenId]) {
						let dp=instance.tokens[i.tokenId].dataPath;
						if (dp!=='')
							data=DataHandler.getData(instance.data,dp);
						else
							data=instance.data;
					}
					else 
						data=instance.data
					i['processName'] = instance.name;
					i['instanceData'] = instance.data;
					i['data'] = data;
					i['instanceId'] = instance.id;
					i['instanceVersion'] = instance.version;
					items.push(i);
				}
			});
		});
		return items.sort(function (a, b) { return (a.seq - b.seq); });
	}


	// save instance to DB
	static seq = 0;
	async saveInstance(instance,options={},execution?) {
//		this.logger.log("Saving...");

		// Each save is one version: 0 when first saved, one more on each later save; saved as it is.
		instance.version = instance.version == null ? 0 : instance.version + 1;

		let saveObject=
			{	version: instance.version,tenantId: instance.tenantId,startedAt: instance.startedAt,endedAt: instance.endedAt, status: instance.status, saved: instance.saved,
				tokens: instance.tokens, items: instance.items, loops: instance.loops, name: instance.name,
				data: instance.data , parentItemId: instance.parentItemId
			};

			// the instance's flags, else the data store's settings
			if ((instance.flags?.saveLogs ?? this.saveLogs)===true)
				saveObject['logs'] = instance.logs;
			if (instance.flags)
				saveObject['flags'] = instance.flags;
			// its actors, as the policies' add-ons keep them (instance.actors)
			if (instance.actors)
				saveObject['actors'] = instance.actors;
			// what its steps send (engine/Outbox.ts), and the messages it has taken: with the state, in the same write
			if (instance.outbox)
				saveObject['outbox'] = instance.outbox;
			if (instance.appliedMessages)
				saveObject['appliedMessages'] = instance.appliedMessages;

			if ((instance.flags?.savePoints ?? this.enableSavePoints)===true && instance.items.length>0) {
				let lastItem=instance.items[instance.items.length-1].id;

				let savePoint={id:lastItem,items:instance.items,loop:instance.loops,tokens:instance.tokens,data:instance.data}
		
				saveObject['savePoints']=instance.savePoints;
				if (!saveObject['savePoints'])
					saveObject['savePoints']={};
				saveObject['savePoints'][lastItem]=savePoint;
			}

		// the write, on the store or on a transaction of it: a new instance is inserted, a saved one updated. Repeatable (a transaction may be retried).
		const isNew = !instance.saved;
		const savedAt = isNew ? new Date() : instance.saved;
		const write = async (db) => {
			if (isNew) {
				saveObject['saved'] = savedAt;
				saveObject['id']=instance.id;

				if (this.saveSource===true)
				{
					saveObject['source'] = instance.source;
					saveObject['svg'] = instance.svg;
				}

				await db.insert(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, [saveObject]);
			}
			else {
				await db.update(this.dbConfiguration.db, this.dbConfiguration.Instance_collection,
					{ id: instance.id },
					{
						$set: saveObject
					});
			}
		};

		// what add-ons registered to run in this save's transaction (an outbox's entries, item sync's snapshots): written with the instance, or not at all
		const triggers = registrationsOf(this.server).saveTriggers;
		if (triggers.length) {
			if (typeof this.db.transaction !== 'function')
				throw new Error('Something registered to run inside the instance\'s save needs MongoDB transactions (a replica set): this store has none');
			await this.db.transaction(async tx => {
				await write(tx);
				for (const trigger of triggers) await trigger(tx, instance, execution);
			});
		}
		else
			await write(this.db);
		if (isNew) instance.saved = savedAt;

		this.logger.log('..DataStore:saving Complete');

	}

	async findItem(query): Promise <IItemData> {
		let results = await this.findItems(query);
		if (results.length == 0)
			throw Error(" No items found for " + JSON.stringify(query));
		else if (results.length > 1)
			throw Error(" More than one record found " + results.length + JSON.stringify(query));
		else
			return results[0];

	}
	async findInstance(query, options): Promise<IInstanceData> {

		let results = await this.findInstances(query, options);
		if (results.length == 0)
			throw Error(" No instance found for " + JSON.stringify(query));
		else if (results.length > 1)
			throw Error(" More than one record found " + results.length + JSON.stringify(query));

		const rec = results[0];

		if (!rec.logs)
			rec.logs=[];
		return rec;

	}
	convertObj(obj, cls) {
		return Object.assign(new cls,obj);

    }
	convertColl(coll, cls) {
		if (coll)
		{
		for (let i = 0; i < coll.length; i++) {
			const el = coll[i];
			coll[i] = Object.assign(new cls, el);
			}
		}

    }
	/**
	 * 
	 * @param query 
	 * @param option
	 * 		-'summary'	minimal data
	 * 		- 'full'
	 * 		- {projection,sort} 
	 * @returns 
	 */
	async findInstances(query, option: 'summary' | 'full' | any = 'summary'): Promise<IInstanceData[]>{

		let projection=null;
		let sort=null;

		if (option == 'summary')
			projection = { source: 0, logs: 0 };
		else if (option['projection'])
			projection = option['projection'];
		if (option['sort'])
			sort=option['sort'];
		// at most `limit`, the first after sorting: in the database where the adapter can (a page of a list)
		const limit = Number.isInteger(option?.['limit']) && option['limit'] > 0 ? option['limit'] : undefined;

		var records = await this.db.find(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, query, projection, sort, limit);
		// what the add-ons fill in as an instance is read (engine/AddOns.ts): a case saved before 3.7.5 has no actors
		const readers = registrationsOf(this.server).instanceReaders;
		if (readers.length) for (const record of records) for (const read of readers) {
			try { read(record); } catch { /* a reader that fails leaves the instance as stored */ }
		}
		return limit && records.length > limit ? records.slice(0, limit) : records;
	}
	/**
		* scenario:
		*
		* ```
		* itemId			{ items { id : value } }
		* itemKey			{ items {key: value } }
		* instance, task	{ instance: { id: instanceId }, items: { elementId: value }}
		* message			{ items: { messageId: nameofmessage, key: value } {}
		* status			{ items: {status: 'wait' } }
		* custom: { query: query, projection: projection }
		* ```
		* New approach:
		* just like MongoDB
		* ```
		* itemId			{ items { id : value } }
		* itemKey			{ items {key: value } }
		* instance, task	{  id: instanceId , items.elementId: value }
		* message			{ items.messageId: nameofmessage, key: value } {}
		* status			{ items.status: 'wait' } }
		* custom: { query: query, projection: projection }
		* ```

		* Problem with Mongodb:	`projection $elematch returns only the first record`
	 *
	 * @param query
	 */
	async findItems(query, options: { lean?: boolean } = {}) : Promise<IItemData[]> {
		// let us rebuild the query form {status: value} to >  "tokens.items.status": "wait" 
		const trans = new QueryTranslator('items');
		const result = trans.translateCriteria(query);
		// lean, for a list: the instances' data and tokens are not read (data, instanceData absent)
		const projection = options.lean ? { id: 1, name: 1, version: 1, items: 1 }
			: { id: 1, data: 1, name: 1, version:1, "items": 1 , "tokens":1};
		var records = await this.db.find(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, result, projection);
		// console.log('...find items for query:', query, " translated to :", JSON.stringify(result),  " recs:" , records.length)

		const items=this.getItemsFromInstances(records, result,trans);
		//		this.logger.log('...find items for ' + JSON.stringify(query) + " result :" + JSON.stringify(result) + " instances:" + records.length+ " items: "+items.length);
		return items;
	}

	/** Every document of the instances, archive and locks collections, by collection name: for a backup. */
	async backup(): Promise<Record<string, any[]>> {
		const { db: database, Instance_collection, Archive_collection, Locks_collection } = this.dbConfiguration;
		const collections = {};
		for (const name of [Instance_collection, Archive_collection, Locks_collection])
			collections[name] = await this.db.find(database, name, {});
		return collections;
	}

	/** How many instances match `query` (MongoDB's query language, as {@link findInstances}). */
	async countInstances(query): Promise<number> {
		const { db: database, Instance_collection: collection } = this.dbConfiguration;
		if (typeof this.db.count === 'function')
			return await this.db.count(database, collection, query);
		return (await this.db.find(database, collection, query, { id: 1 })).length;
	}

	/** `svg`: the diagram of that source, kept with it when `saveSource` is on (null: none, so a restore draws the model's); left out, the saved one stays. */
	async updateInstanceSource(instanceId: string, source: string, svg?: string | null): Promise<void> {
		const change: any = { $set: { source } };
		if (svg !== undefined && this.saveSource === true) {
			if (svg) change.$set.svg = svg;
			else change.$unset = { svg: '' };
		}
		await this.db.update(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { id: instanceId }, change);
	}

	/** Marks a saved instance with a tag of the caller's: a field of its own, which the engine's saves leave as it is. */
	/** Adds entries to a saved instance's log (its history), after the others; the engine's saves keep them. The caller holds its lock. */
	async appendLogs(instanceId: string, entries: any[]): Promise<void> {
		for (const entry of entries)
			await this.db.update(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { id: instanceId }, { $push: { logs: entry } });
	}

	async tagInstance(instanceId: string, tag: any): Promise<void> {
		await this.db.update(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { id: instanceId }, { $set: { tag } });
	}

	async close(): Promise<void> {
		if (this.ownsDb) await this.db.close?.();
	}

	async deleteInstances(query) {

		await this.cache.shutdown();
		
		return await this.db.remove(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, query );

	}
	/**
	 * The next number of a counter, for a name and a key (an application's `newCaseId`: `nextSequence('caseId', 'LV-2026')`).
	 * Made with the document store alone: the highest taken, plus one, inserted under a unique index; a server that took the
	 * same number first makes this one try again. So two callers never get one number, on any store.
	 */
	private sequenceIndexed = false;
	async nextSequence(name: string, key: string): Promise<number> {
		const database = this.dbConfiguration.db, collection = this.dbConfiguration.Counters_collection ?? 'wf_counters';
		if (!this.sequenceIndexed) {
			await this.db.createIndex(database, collection, { name: 1, key: 1, n: 1 }, { unique: true });
			this.sequenceIndexed = true;
		}
		for (let attempt = 0; attempt < 50; attempt++) {
			const [last] = await this.db.find(database, collection, { name, key }, { n: 1 }, { n: -1 }, 1);
			const n = (last?.n ?? 0) + 1;
			try {
				await this.db.insert(database, collection, [{ name, key, n, at: new Date() }]);
				return n;
			}
			catch (error) {
				if (!DuplicateKeyError.is(error)) throw error;
			}
		}
		throw new Error(`No number for ${name} ${key}: another server kept taking it`);
	}
	// db.collection.createIndex({ "a.loc": 1, "a.qty": 1 }, { unique: true })
    /**
     * first time installation of DB
     * 
     * creates a new collection and add an index
     * 
     * */
	async install() {
		await this.db.createIndex(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { id: 1 }, { unique: true });
		await this.db.createIndex(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { "items.id": 1 });
		await this.db.createIndex(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, { "tag.process": 1 });
		// what task lists and dashboards ask: the waiting items (by element, by type), a process's instances, counts by
		// status; without them each such query reads every instance, the ended ones too (test/indexes.mongo.test.mjs)
		for (const index of DataStore.QUERY_INDEXES)
			await this.db.createIndex(this.dbConfiguration.db, this.dbConfiguration.Instance_collection, index);
		if (this.locker instanceof InstanceLocker) await this.locker.install();
	}
	
	async archive(query) {
		
        let docs=await this.db.find(this.dbConfiguration.db,this.dbConfiguration.Instance_collection,query,{});

		if (docs.length>0)
			{
				await this.db.insert(this.dbConfiguration.db, this.dbConfiguration.Archive_collection, docs);

				await this.deleteInstances(query);
			}


		console.log('total of ',docs.length,' archived');
	}
	/**
 * MongoDB Pagination class for finding instances in a collection.
 * This module provides a function to retrieve paginated results from a MongoDB collection.	
 * It allows filtering, sorting, and projecting fields in the results.
 * The results can be paginated using a cursor for efficient data retrieval.
 * all the parameters are optional and are passed to the findInstances method.
 * * `sort` fields can be specified as an object with field names as keys and 1 (ascending) or -1 (descending) as values.
 * *   Sort by `_id` in descending order by default.
 * *   Sort field can be a nested field, e.g., `data.caseId`
 * 	*  Sort field can be a numeric or date field.
 * * `filter` is an object that specifies the criteria for filtering the results.
 * * `after` is a string that specifies the cursor for pagination, allowing you to retrieve results after a specific document.	
 * * * `limit` is a number that specifies the maximum number of documents to return in the result set.
 * * * `projection` is an object that specifies which fields to include or exclude in the returned documents.
 * 
 *  *  */

	async find(
	  {
		filter = {},
		after,
		limit = 10,
		sort = { _id: -1 },
		projection,
		lastItem={},
		latestItem={},
		getTotalCount=false
	  }: FindParams
	): Promise<FindResult> {

			// On MongoDB, an aggregation; on any other adapter, the same search over what it finds.
			if (!(this.db instanceof MongoDB))
				return DocumentPager.find(this.db, this.dbConfiguration.db, this.dbConfiguration.Instance_collection,
					{ filter, after, limit, sort, projection, lastItem, latestItem, getTotalCount });
			const aggregate=new Aggregate(this.db,this.configuration,this.dbConfiguration);
			
			return await aggregate.find({
				filter,
				after,
				limit,
				sort,
				projection,
				lastItem,
				latestItem,
				getTotalCount
			});
		}

  }
  

export { DataStore };
