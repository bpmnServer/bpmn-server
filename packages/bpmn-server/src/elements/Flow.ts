
import { Execution } from '../engine/Execution.js';
import { Token, TOKEN_TYPE } from '../engine/Token.js';
import { type IBehaviour, Behaviour } from './behaviours/Behaviour.js';
import { ScriptHandler } from '../engine/ScriptHandler.js';
import { NODE_ACTION, FLOW_ACTION, EXECUTION_EVENT, TOKEN_STATUS, ITEM_STATUS } from '../interfaces/Enums.js';
import type { IFlow } from '../interfaces/elements.js';

import { Item } from '../engine/Item.js';
import { Element } from './Element.js';
import { Node } from './Node.js';
import type { IExecution } from '../interfaces/engine.js';

/** An element in a decision's words: 'Name' (Id), or Id. */
export const label = (element): string => element?.name ? `'${element.name}' (${element.id})` : String(element?.id ?? '?');

/** The values of the data an expression reads (data.x, $data.x.y, item.data.z): "x=1, y=\"a\"". */
export function valuesRead(expression, data): string {
    const paths = new Set<string>();
    for (const m of String(expression ?? '').matchAll(/\bdata\.([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)/g))
        paths.add(m[1]);
    if (!paths.size) return '';
    const valueAt = (path: string) => path.split('.').reduce((v, k) => v == null ? undefined : v[k], data);
    const text = [...paths].map(p => `${p}=${JSON.stringify(valueAt(p)) ?? 'undefined'}`).join(', ');
    return ` (${text.length > 300 ? text.slice(0, 300) + '…' : text})`;
}

class Flow extends Element implements IFlow {
    from: Node;
    to: Node;
    def;
    isMessageFlow = false;
    constructor(id, type, from, to, def) {
        super();
        this.id = id;
        this.type = type;
        this.from = from;
        this.to = to;
        this.def = def;
        this.name = def.name;
        this.isFlow = true;
    }
    describe() {

        if (this.def.conditionExpression) {
            // conditionExpression:{"$type":"bpmn:Expression","body":"true"}
            let expression = this.def.conditionExpression.body;
            return [['condition: ' , expression]];
        }
        else
            return [];
    }
    /**
     * ```xml
     * <Rule> if flow has a condition, it must be evaluated and if result is true flow will continue
     *  otherwise, flow will be discarded.
     * </Rule> 
     * ```
     * @param item
     */
    async run(item: Item) {
        item.token.log('Flow(' + this.name +'|'+ this.id + ').run: from='+this.from.name+' to=' + this.to.name + " find action... " );
        let action = FLOW_ACTION.take;
        let result = await this.evaluateCondition(item);
        if (this.def.conditionExpression) {
            const expression = this.def.conditionExpression.body;
            item.token.decision({
                seq: item.seq, element: `flow ${label(this)}`, action: result === true ? 'taken' : 'not taken',
                why: [`from ${label(this.from)} to ${label(this.to)}`, 'condition', [expression], `result: ${result === true}${valuesRead(expression, item.token.data)}`],
            });
        }
        if (result !== true) {
            action = FLOW_ACTION.discard;
            item.token.execution.doItemEvent(item, EXECUTION_EVENT.flow_discard,{flow:this.id});
        }
        else
        {
            // its own listeners (camunda:executionListener event="take"), on the step it leaves (spec flow-take-listener)
            const scripts = this.takeScripts;
            for (let s = 0; s < scripts.length; s++)
                await item.context.scriptHandler.executeScript(item, scripts[s], `take-${this.id}` + (scripts.length > 1 ? `-${s + 1}` : ''));
            item.token.execution.doItemEvent(item, EXECUTION_EVENT.flow_take,{flow:this.id});
            item.token.info(`{"seq":${item.seq},"type":'${this.type}',"id":'${this.id}',"action":'Taken'}`);


            item.token.log('(Flow:'+this.id+')Flow(' + this.name +'|'+ this.id + ').run: going to ' + this.to.id + " action : " + action);
        }

        return action;
    }
    async end(item) {
        
    }
    /** The scripts of its execution listeners on `take` (a flow's only event: `take` when left out). */
    get takeScripts(): string[] {
        const scripts: string[] = [];
        for (const ext of this.def?.extensionElements?.values ?? []) {
            if (ext.$type !== 'camunda:executionListener' || (ext.event && ext.event !== 'take')) continue;
            for (const child of ext.$children ?? [])
                if (child.$body && String(child.$body).trim()) scripts.push(child.$body);
        }
        return scripts;
    }
    async evaluateCondition(item) {
        // conditionExpression:{"$type":"bpmn:Expression","body":"true"}
        if (this.def.conditionExpression) {
            //console.log('flow definition ',this.def);
            let expression = this.def.conditionExpression.body;
            item.token.log('..conditionExpression:' + JSON.stringify(expression));
            item.token.log(JSON.stringify(item.token.data));
            const handler = item.context.scriptHandler;
            let result = handler.evaluateCondition
                ? await handler.evaluateCondition(item, expression, this.def.conditionExpression.language)
                : await handler.evaluateExpression(item, expression, 'condition');
            item.token.log('..conditionExpression:' + expression + " result: " + result);
            return result;
        }
        return true;
    }
    async execute(item) {

    }
}
// ---------------------------------------------
/**
* ```xml
* <Rule>MessageFlow: can only be sent to active node in waiting
 * or to a start event
* </Rule>
* ```
* */
class MessageFlow extends Flow {
    isMessageFlow = true;

    async execute(item: Item) {
        item.token.log('..MessageFlow -' + this.id + ' going to ' + this.to.id);

        const execution:IExecution = item.token.execution;
        let token = null;

        execution.tokens.forEach(t => {
            if (t.currentNode && t.currentNode.id == this.to.id)
                token = t;
        });
        if (token) {
            item.token.log('    signalling token:' + token.id );
            execution.promises.push(token.signal(null));

        }
        else {
            item.token.log('    signalling new token:');
            execution.promises.push(Token.startNewToken(TOKEN_TYPE.Primary,execution, this.to, null, null, null, null));
        }
    }

}
export { Flow , MessageFlow}