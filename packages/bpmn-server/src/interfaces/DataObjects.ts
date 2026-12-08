import { ITEM_STATUS, } from './Enums.js';

interface IItemData {
    /** its inputs (input parameters), kept while it waits */
    input?: any;
    /** a repeating timer: which firing this is, from 0, and how many there are to be */
    timerCount?: number;
    timerRepeat?: number | string;
    id: string;            // System generated unique Id
    itemKey: string;        // application assigned key to call the item by
    elementId: string;   // bpmn element
    name: string;       // name of bpmn element
    type: string;       // bpmn element type
    instanceId: string;   // Instance Id of the item
    processName?: string;
    tokenId: any;         // execution Token
    userName: any;
    startedAt: any;
    endedAt: any;
    seq: any;
    timeDue: Date;
    status: ITEM_STATUS;
    statusDetails?:object;
    data?: any;
    messageId;
    signalId;
    vars;
    output;
    assignee;
    candidateGroups;
    candidateUsers;
    /** what decided the assignment: the task's policy and its rule, or who reassigned it (addons/assignment/AssignmentPolicy.ts) */
    assignment?: { policy?: string; rule?: number; userName?: string };
    dueDate;
    followUpDate;
    priority;

}
interface IInstanceData {
    id;
    tenantId?: string;
    name;
    status;
    version;
    startedAt;
    endedAt;
    saved;
    data;
    items;
    source;
    logs;
    tokens;
    loops;
    parentItemId;   // used for subProcess Calls
    svg?;
    flags?: IInstanceFlags;
    /**
     * What this instance's steps send, saved with its state (engine/Outbox.ts): messages and signals to other instances,
     * notifications, item snapshots. Delivered after the save; an entry delivered is taken out by the outbox.
     */
    outbox?: IOutboxEntry[];
    /** The keys of the messages this instance has taken (the last ones): a second delivery of one is not applied again. */
    appliedMessages?: string[];
}

/** One thing an instance sends, kept in its `outbox` until delivered (engine/Outbox.ts). */
interface IOutboxEntry {
    /** unique, stable across retries: what a receiver deduplicates on */
    key: string;
    /** who delivers it: a handler registered for the kind (registrations.addOutboxHandler); `message` and `signal` the engine's */
    kind: string;
    data: any;
    /** when it was made */
    at: string;
    itemId?: string;
    /**
     * the request it was made in (3.9): its correlation id and trace id, so its delivery, now or by a later pass, carries the
     * same trace on (`traceparent`, `X-Correlation-Id`) and the receiver's logs find the request that caused it. For finding,
     * never for deduplication (`key` is that)
     */
    correlation?: { id: string; traceId: string };
}

/** An instance's own settings, given to engine.start (options.flags) and saved with it; unset, the data store's apply. */
interface IInstanceFlags {
    /** Services a test stubbed for this instance: they stay uncalled if it outlives the test. */
    stubbed?: string[];
    /** a save point at each save, so engine.restart can go back to any of its items (dataStore.enableSavePoints) */
    savePoints?: boolean;
    /** its log lines kept and saved (dataStore.saveLogs) */
    saveLogs?: boolean;
    /** the one element it runs: started at it (engine.start's startNodeId), it ends when that element is done */
    only?: string;
}



interface IDefinitionData {
    name: any;
    processes: Map<any, any>;
    rootElements: any;
    nodes: Map<any, any>;
    flows: any[];
    source: any;
    logger: any;
    accessRules: any[];
}


interface IElementData {
    id: any;
    type: any;
    name: any;
    behaviours: Map<any, any>;
}

interface IFlowData {

}

interface IEventData {
    elementId: string;
    processId: string;
    type;
    name;
    subType;
    signalId?: string;
    messageId?: string;
    // timer info
    expression;
    expressionFormat; // cron/iso
    referenceDateTime; //        start time of event   or last time timer ran
    maxRepeat;
    repeatCount;
    timeDue?: Date;
    lane?: string;
    candidateGroups?;
    candidateUsers?;

}
interface IBpmnModelData {
    name;
    source;
    svg;
    processes: IProcessData[];
    events: IEventData[];
    saved;
    //    parse(definition: IDefinition);
}
interface IProcessData {
    id;
    name;
    isExecutable;
    candidateStarterGroups;
    candidateStarterUsers;
    historyTimeToLive;
    isStartableInTasklist;
}
export { IItemData, IInstanceData , IInstanceFlags, IOutboxEntry, IDefinitionData, IElementData, IFlowData , IBpmnModelData, IProcessData, IEventData }
