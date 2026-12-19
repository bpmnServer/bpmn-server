import { Execution } from "./Execution.js";
import { ITEM_STATUS } from '../interfaces/Enums.js';
import type { IItem } from '../interfaces/engine.js';
import type { IItemData } from '../interfaces/DataObjects.js';
import { Element } from '../elements/Element.js';
import { Node } from '../elements/Node.js';
import { Token } from "./Token.js";

/** A task's inputs as they are saved: a map input (camunda:map, a Map) an object, at any depth. */
function plainInput(value: any): any {
    if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [k, plainInput(v)]));
    if (Array.isArray(value)) return value.map(plainInput);
    if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plainInput(v)]));
    return value;
}
class Item implements IItem {
    id;                 
    itemKey: string; // Used for multi-instance
    element: Element;   
    token : Token;      
    seq;
    userName;
    startedAt;              // dateTime Started
    endedAt = null;
    instanceId;
    input = {};
    output = {};
    vars = {};
    assignee;
    candidateGroups;
    candidateUsers;
    /** what decided the assignment: the task's policy and its rule, or who reassigned it (addons/assignment/AssignmentPolicy.ts) */
    assignment?: { policy?: string; rule?: number; userName?: string };
    dueDate;
    followUpDate;
    priority;
    status: ITEM_STATUS;
    statusDetails:object;
    log(...msg) { return this.token.log(msg); }
    get data() { return this.token.data; }
    set data(val) { this.token.appendData(val,this); }
    setData(val) { this.token.appendData(val,this); }
    get options() { return this.token.execution.options;  }
    get context() { return this.token.execution; }
    get elementId() { return this.element.id; }
    get name() {
        return this.element.name;
    }
    get tokenId() {
        return this.token.id;
    }
    get type() {
        return this.element.type;
    }
    get node() : Node {
        return this.element as Node;
    }
    // timer
    timeDue: Date;
    /** a conditional event's: whether its condition held at the last check (elements/behaviours/Conditional.ts) */
    conditionHeld?: boolean;
    /** A conditional event with camunda:variableName: that field's value at its last check (JSON), to check it again only when it changed. */
    conditionWatched?: string;
    timerCount;

    messageId;
    signalId;

    constructor(element, token, status = ITEM_STATUS.start) {
        this.id = token.execution.getUUID();
        this.seq = token.execution.getNewId('item');

        this.messageId= element.messageId;
        this.signalId=element.signalId;

        this.element = element;
        this.token = token;
        this.status = status;
        this.userName = token.execution.userName;

        this.itemKey=token.itemsKey;//token.dataPath;


    }
    save() : IItemData {

        return {
            id: this.id, seq: this.seq, itemKey: this.itemKey, tokenId: this.token.id, elementId: this.elementId, name: this.name,
            status: this.status, statusDetails: this.statusDetails, userName: this.userName, startedAt: this.startedAt, endedAt: this.endedAt, type: this.type, timeDue: this.timeDue,
            /*data: null ,*/ vars: this.vars, output:this.output, instanceId: this.instanceId,
            // its inputs (its input parameters), kept while it waits: read back by another server or after a restart
            // (spec io-input-readback); a map input saved as an object
            ...(this.input && Object.keys(this.input).length ? { input: plainInput(this.input) } : {}),
            messageId: this.messageId, signalId: this.signalId,
            assignee:this.assignee,
            candidateGroups:this.candidateGroups,
            candidateUsers:this.candidateUsers,
            ...(this.assignment ? { assignment: this.assignment } : {}),
            dueDate:this.dueDate,
            followUpDate:this.followUpDate,
            timerCount: this.timerCount, timerRepeat: this['timerRepeat'],
            ...(this.conditionHeld !== undefined ? { conditionHeld: this.conditionHeld } : {}),
            // a complex gateway's first phase: whether it waits for reset, and the flows it took from (ComplexGateway)
            ...((this as any).complex !== undefined ? { complex: (this as any).complex } : {}),
            ...(this.conditionWatched !== undefined ? { conditionWatched: this.conditionWatched } : {}),
            priority:this.priority
        };

    }
    static load(execution: Execution, dataObject: IItemData, token) {
        const el = execution.getNodeById(dataObject.elementId);
        const item = new Item(el, token, dataObject.status);
        item.id = dataObject.id;
        item.itemKey = dataObject.itemKey;
        item.seq = dataObject.seq;
        item.userName = dataObject.userName;
        item.startedAt = dataObject.startedAt;
        item.endedAt = dataObject.endedAt;
        item.timeDue = dataObject.timeDue;
        // how far a repeating timer has got, for the server that recovers it
        item.timerCount = dataObject.timerCount;
        item['timerRepeat'] = dataObject.timerRepeat;
        item.conditionHeld = (dataObject as any).conditionHeld;
        if ((dataObject as any).complex !== undefined) (item as any).complex = (dataObject as any).complex;
        item.conditionWatched = (dataObject as any).conditionWatched;
        item.statusDetails = dataObject.statusDetails;
        item.messageId= dataObject.messageId;
        item.input = (dataObject as any).input ?? {};
        item.signalId= dataObject.signalId;
        item.assignee= dataObject.assignee;
        item.candidateGroups=dataObject.candidateGroups;
        item.candidateUsers=dataObject.candidateUsers;
        item.assignment=dataObject.assignment;
        item.dueDate=dataObject.dueDate;
        item.followUpDate=dataObject.followUpDate;
        item.priority=dataObject.priority;
        item.vars = dataObject.vars;
        item.output=dataObject.output;
        return item;
    }
}

export {Item}