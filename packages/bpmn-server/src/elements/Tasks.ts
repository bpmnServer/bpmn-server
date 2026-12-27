
import { runningDecisionContext } from '../engine/DecisionContext.js';
import { owfAttribute, legacyAttributes } from './owfAttributes.js';
import { Node } from './Node.js';

import { Token, TOKEN_TYPE } from '../engine/Token.js';
import { BPMN_TYPE, ITEM_STATUS, NODE_ACTION, TOKEN_STATUS } from '../interfaces/Enums.js'

import { Process } from './Process.js';
import { IExecution } from '../interfaces/engine.js';
import { EXECUTION_STATUS } from '../interfaces/Enums.js';
import { Item } from '../engine/Item.js';
import { ScriptHandler } from '../engine/ScriptHandler.js';
import { expressionScript, templateParts, evaluateTemplate, feelValue } from '../engine/Expressions.js';
import { camunda8Attribute, zeebeExtension } from './camunda8.js';
import type { IAppDelegate, IServiceProvider } from '../interfaces/common.js';

import { DMNEngine } from '../dmn/DMNEngine.js';
import { ConnectorError } from '../connectors/Connectors.js';
import { ConnectorBehaviour } from './behaviours/Connector.js';
import { Behaviour_names } from './behaviours/BehaviourLoader.js';
import { itemContext } from '../engine/Context.js';

// ---------------------------------------------
class ScriptTask extends Node {
    async run(item): Promise<NODE_ACTION> {

        if (this.def.script) {
            item.token.log('executing script task');
            item.token.log(this.def.script);
            let ret=await item.context.scriptHandler.executeScript(item, this.def.script, 'script');
            if (ret && ret.escalation) {
                await item.token.processEscalation(ret.escalation,item);
            }
            if (ret && ret.bpmnError) {
                await item.token.processError(ret.bpmnError,item);
            }
        }
        else {
            // Camunda 8's script task: a FEEL expression and the variable its result goes to
            // (<zeebe:script expression="=sum(for l in lines return l.amount)" resultVariable="total"/>)
            const zeebe = zeebeExtension(this.def, 'script');
            const expression = zeebe && String(zeebe.expression ?? zeebe.$attrs?.expression ?? '').trim();
            const variable = zeebe && String(zeebe.resultVariable ?? zeebe.$attrs?.resultVariable ?? '').trim();
            if (expression) {
                const feel = feelValue(expression) ?? expression;
                const value = await (item.context.scriptHandler as ScriptHandler).evaluateFeel(item, feel);
                item.token.log(`script task (FEEL): ${feel}${variable ? ` → ${variable} = ${JSON.stringify(value)}` : ''}`);
                if (variable) item.data[variable] = value;
            }
        }
        return NODE_ACTION.end;
    }
}
/**
 * ```ts
 *      foo[method]();
 *      
 *      await this.token.appDelegate[serviceName](data);
 *      
 *      
 *      service signature:
 *              output= service (input,context)
 * ```
 */
/** What callService answers when the service is not called (stubbed by an ended test, or services do not run here). */
const SKIPPED = Symbol('skipped');
/** The common mock file (engine/Mocks.ts): the last to answer, after the host's service. */
const COMMON_MOCKS_FILE = 'common.mocks.js';

/**
 * A mock's answer to a service call (engine/Mocks.ts): the model's own (`<model>.mocks.js`) or the common one
 * (`common.mocks.js`), outside production only. `found` false when that file has no mock of the name. The run's
 * decisions say which mock answered.
 */
async function mockAnswer(item: Item, file: 'model' | 'common', serviceName: string): Promise<{ found: boolean; output?: any }> {
    const mocks = item.token.execution.server?.mocks;
    if (!mocks || !serviceName) return { found: false };
    const name = file === 'model' ? `${item.token.execution.name}.mocks.js` : COMMON_MOCKS_FILE;
    const answer = await mocks.answer(name, serviceName, item.input, item.data, { log: (text: string) => item.log(text) });
    if (!answer.found) return answer;
    item.log(`mock ${name} answered ${serviceName}: ${JSON.stringify(answer.output)}`);
    item.token.decision({
        seq: item.seq, element: `service task ${item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id}`, action: `answered by a mock: ${name}`,
        why: [file === 'model' ? `the model's mocks have ${serviceName}` : `no service ${serviceName} here; the common mocks have it`, 'mocks answer outside production only'],
    });
    return answer;
}
/**
 * Calls the service a name says for an item, as a service task does: a test's stub, else the application's service of
 * that name (a name with dots one service's first, else a path), else the delegate's serviceCalled. Its answer;
 * SKIPPED (item.output set to {}) when it is not called.
 */
async function callService(item: Item, serviceName: string): Promise<any> {
    const appDelegate: IAppDelegate = item.token.execution.appDelegate;

    // let output = await item.node.getOutput(item);

    let ret;

    // a test's stub stands for the service: it calls nothing, so it runs wherever service tasks do not
    const stub = (await item.token.execution.server.testStubs?.of(item.token.execution))?.services?.[serviceName];

    // the model's mock comes next: after the scenario's stub, before the host's service (docs/design/model-mocks.md)
    if (!stub) {
        const mocked = await mockAnswer(item, 'model', serviceName);
        if (mocked.found) return mocked.output;
    }

    // stubbed by a test that has ended, or by an engine since restarted: its instance goes on, and does not reach the real service
    if (!stub && item.token.execution.instance.flags?.stubbed?.includes(serviceName)) {
        item.token.decision({
            seq: item.seq, element: `service task ${item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id}`, action: 'ends with no output',
            why: [`a test stubbed the service ${serviceName} for this instance`, 'that test has ended, and the real service is not called'],
        });
        item.output = {};
        return SKIPPED;
    }

    if (!stub && item.context.configuration?.runServiceTasks === false) {
        // no host service runs here: the common mock is the next to answer
        const mocked = await mockAnswer(item, 'common', serviceName);
        if (mocked.found) return mocked.output;
        item.token.decision({
            seq: item.seq, element: `service task ${item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id}`, action: 'ends with no output',
            why: [`a real server calls ${serviceName ? `the service ${serviceName}` : 'its service'} here`, 'service tasks do not run on this server'],
        });
        item.output = {};
        return SKIPPED;
    }

    item.log("invoking service:" + serviceName + " input:" + JSON.stringify(item.input));

    // the context of this call (docs/design/context-object.md): what the service and the delegate are handed
    const context = itemContext(item, { what: serviceName, input: item.input });
    const servicesProvider= stub ? null : await appDelegate.getServicesProvider(item.token.execution, context);

    let obj = servicesProvider;

    let method: CallableFunction | undefined;
    // The object the service is a method of: it is called as its method (`this` is it).
    let owner: IServiceProvider | undefined;
    // a name with dots that is one service's (a Camunda job type: io.camunda.agenticai:aiagent:1) is that service;
    // else each part is a step into the provider (hr.recordLeave)
    if (obj && serviceName && typeof obj[serviceName] === 'function') {
        method = obj[serviceName] as CallableFunction;
        owner = obj;
    }
    else if (obj && serviceName)  {
        const serviceNamePathPart = serviceName.split('.');
        for (var i = 0; i <= serviceNamePathPart.length - 1; i++) {
            const pathPart = serviceNamePathPart[i];
            if (typeof obj[pathPart] === 'function') {
                method = obj[pathPart] as CallableFunction;
                owner = obj;
            } else if (typeof obj[pathPart] === 'object') {
                obj = obj[pathPart] as IServiceProvider;
            }
        }
    }

    if (stub) {
        // a stub's code runs in a context of its own: its answer copied into this one, as a real service's would be (FEEL's
        // string() did not take an object made there: "not implemented: string(literal)")
        ret = await stub(item.input, item.data);
        try { if (ret !== null && typeof ret === 'object') ret = structuredClone(ret); } catch { /* not cloneable: as it is */ }
    } else if (typeof method === 'function') {
        ret = await (method as Function).call(owner, item.input, context);
    } else {
        // the host has no service of that name: the common mock, else the delegate's serviceCalled
        const mocked = await mockAnswer(item, 'common', serviceName);
        if (mocked.found) return mocked.output;
        ret = await appDelegate['serviceCalled'](item.input, item.context, item, context);
    }

        return ret;
}

class ServiceTask extends Node {
    get serviceName() {
        if (this.def.implementation && typeof this.def.implementation!=='undefined') {
            return this.def.implementation;
        }
        else if (this.def.delegateExpression) {
            return this.def.delegateExpression;
        }
        // a model from Camunda names a job for its workers: the job's type is the service's name
        // (docs/design/model-metadata-and-camunda-jobs.md, 2), so the application's service of that name runs, and a test stubs it
        return this.jobType;
    }
    /** The job a model from Camunda names: Camunda 8's zeebe:taskDefinition type, or Camunda 7's external topic. */
    get jobType(): string | undefined {
        const values = this.def.extensionElements?.values ?? [];
        const zeebe = values.find(v => /(^|:)taskDefinition$/i.test(String(v.$type ?? '')));
        const type = zeebe && (zeebe.type ?? zeebe.$attrs?.type);
        if (typeof type === 'string' && type.trim()) return type.trim();
        const topic = this.def.$attrs?.['camunda:topic'] ?? this.def.topic;
        return typeof topic === 'string' && topic.trim() ? topic.trim() : undefined;
    }
    /** The task's camunda:connector, when it calls a connector instead of a service. */
    get connector(): ConnectorBehaviour | undefined {
        return this.getBehaviour(Behaviour_names.CamundaConnector);
    }

    /**
     * A connector's operation called with the connector's inputs; the response is the output. A status other than
     * 2xx raises the BPMN error HTTP_<status> (a boundary error event catches it), as a service's bpmnError does.
     */
    async runConnector(item: Item, connector: ConnectorBehaviour): Promise<NODE_ACTION> {
        const what = `${item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id}`;
        // the model's mock of the connector (by its id) answers before the connector (docs/design/model-mocks.md)
        const mocked = await mockAnswer(item, 'model', connector.connectorId);
        if (mocked.found) {
            item.output = mocked.output;
            return NODE_ACTION.end;
        }
        if (item.context.configuration?.runServiceTasks === false) {
            item.token.decision({
                seq: item.seq, element: `service task ${what}`, action: 'ends with no output',
                why: [`a real server calls the connector ${connector.connectorId} here`, 'connectors do not run on this server'],
            });
            item.output = {};
            return NODE_ACTION.end;
        }
        const connectors = item.token.execution.server?.connectors;
        // the host has no such connector: the common mock answers, when it has one (docs/design/model-mocks.md)
        const connectorOf = String(connector.connectorId ?? '').split('/')[0];
        if (!connectors || !(await connectors.get(connectorOf).catch(() => undefined))) {
            const common = await mockAnswer(item, 'common', connector.connectorId);
            if (common.found) {
                item.output = common.output;
                return NODE_ACTION.end;
            }
        }
        if (!connectors)
            throw new Error(`service task ${what}: this server has no connectors`);
        try {
            const { output } = await connectors.call(connector.connectorId, item.input ?? {}, { log: line => item.log(line), actingAs: (item.token.execution as any).user?.userName ?? item.token.execution.userName });
            item.output = output;
        }
        catch (error) {
            if (!(error instanceof ConnectorError))
                throw error;
            item.log(error.message);
            item.token.decision({
                seq: item.seq, element: `service task ${what}`, action: `raises the BPMN error ${error.code}`,
                why: [`the connector ${connector.connectorId} answered HTTP ${error.status}`],
            });
            item.output = { status: error.status, error: error.body };
            await item.token.processError(error.code, item);
        }
        return NODE_ACTION.end;
    }

    async run(item: Item): Promise<NODE_ACTION> {

        // a service that asked its task to wait (item.context.action = NODE_ACTION.wait) is answered by the task's invoke:
        // its data is the answer, the service not called again (spec service-wait)
        if (item.status == ITEM_STATUS.wait)
            return NODE_ACTION.end;
        item.context.action = null;
        item.context.item = item;
        const connector = this.connector;
        if (connector)
            return this.runConnector(item, connector);
        const ret = await callService(item, this.serviceName);
        if (ret === SKIPPED)
            return NODE_ACTION.end;
        item.log("service returned " + ret);
        item.output = ret;
        item.log('service '+ this.serviceName+' completed-output:' + ret + item.output);
        // await item.node.setInput(item,ret);

        if (ret && ret.escalation) {
            await item.token.processEscalation(ret.escalation,item);
        }
        if (ret && ret.bpmnError) {
            await item.token.processError(ret.bpmnError,item);
        }


        if (item.context.action && item.context.action == NODE_ACTION.wait) {

            return item.context.action;
        }

        return NODE_ACTION.end;
    }
    describe() {

        let desc = super.describe();
        desc.push([`Service Delegate`,` ${this.serviceName}`]);
        return desc;
    }
}
//    <bpmn2:businessRuleTask id="Task_1" name="Vacation" camunda:decisionRef="Vacation" camunda:resultVariable="vacation">
/**
 * Evaluates the decision camunda:decisionRef names, in the models folder: the file `<ref>.dmn.xml`, or a decision
 * with that id. Its inputs are read from the instance data and the task's input parameters (which take precedence);
 * the result is the task's output, saved in the data by output parameters or camunda:resultVariable, shaped by
 * camunda:mapDecisionResult (singleEntry, singleResult, collectEntries or resultList) when that is set.
 * A model from Camunda 8 names it with zeebe:calledDecision (decisionId, resultVariable), and its result is shaped as
 * Camunda 8 shapes it: one rule's one output, its value; several outputs, an object; several rules, a list of them.
 */
class BusinessRuleTask extends ServiceTask {
    /** Camunda 8's zeebe:calledDecision, when the model has it. */
    get calledDecision(): any { return zeebeExtension(this.def, 'calledDecision'); }
    get decisionRef(): string {
        const c8 = this.calledDecision;
        return camundaAttr(this.def, 'decisionRef') || String(c8?.decisionId ?? c8?.$attrs?.decisionId ?? '').trim();
    }
    get resultVariable(): string {
        const c8 = this.calledDecision;
        return camundaAttr(this.def, 'resultVariable') || String(c8?.resultVariable ?? c8?.$attrs?.resultVariable ?? '').trim();
    }
    get mapDecisionResult(): string { return camundaAttr(this.def, 'mapDecisionResult'); }

    async run(item): Promise<NODE_ACTION> {
        const token: Token = item.token;
        const ref = this.decisionRef;
        if (!ref) {
            token.log('..business rule task has no decision (camunda:decisionRef); nothing evaluated');
            return NODE_ACTION.end;
        }
        const folder = token.execution.server.configuration.definitionsPath;
        const found = await DMNEngine.find(folder, ref);
        token.log(`..invoking business rule ${ref}: decision '${found.decision.name}' in ${found.filePath}`);
        // the services its cells call read the decision's context (kind dmn, from this item's) by currentContext()
        const dmn = await new DMNEngine({ log: message => token.log(message), listInputs: true, from: itemContext(item) }).load(found.filePath, found.decision.id);

        // the names every expression reads (engine/DecisionContext.ts): the data in its scope, the task's prepared inputs,
        // who acts, the actors, the application's services and facts
        const context = await runningDecisionContext(item, { kind: 'decision', name: ref, task: this.id });
        const result = await dmn.evaluateAsync(context);
        item.output = this.mapResult(result);
        if (this.resultVariable)
            token.data[this.resultVariable] = item.output;
        token.log(`..business rule ${ref} evaluated: ${JSON.stringify(item.output)}`);
        return NODE_ACTION.end;
    }

    /** The result as camunda:mapDecisionResult asks for it. */
    mapResult(result) {
        const list = result === null || result === undefined ? [] : Array.isArray(result) ? result : [result];
        const single = (what: string) => {
            if (list.length > 1)
                throw new Error(`Decision '${this.decisionRef}': mapDecisionResult ${what} needs one result; ${list.length} rules matched.`);
            return list.length ? list[0] : null;
        };
        const firstValue = (r) => r && typeof r === 'object' ? Object.values(r)[0] : r;
        // Camunda 8: an output of its own is its value; several stay an object; several rules, a list
        if (!this.mapDecisionResult && this.calledDecision && !camundaAttr(this.def, 'decisionRef')) {
            const shaped = (r) => r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length === 1 ? Object.values(r)[0] : r;
            return Array.isArray(result) ? (result.length === 1 ? shaped(result[0]) : result.map(shaped)) : shaped(result);
        }
        switch (this.mapDecisionResult) {
            case 'singleEntry': return firstValue(single('singleEntry'));
            case 'singleResult': return single('singleResult');
            case 'collectEntries': return list.map(firstValue);
            case 'resultList': return list;
            default: return result;
        }
    }

    describe() {
        const desc = super.describe().filter(([label]) => label !== 'Service Delegate');
        desc.push(['Decision', this.decisionRef || '(none)']);
        if (this.resultVariable) desc.push(['Result variable', this.resultVariable]);
        if (this.mapDecisionResult) desc.push(['Result mapping', this.mapDecisionResult]);
        return desc;
    }
}

/** A camunda: attribute, whether or not the Camunda descriptors are loaded. */
function camundaAttr(def, name: string): string {
    return (def && def.$attrs && def.$attrs['camunda:' + name]) || (def && def[name]) || '';
}
class SendTask extends ServiceTask {

    get isCatching(): boolean { return false; }
    /** A send task naming a message sends it (its message behaviour, as it starts); with no service of its own, that is all. */
    async run(item: Item): Promise<NODE_ACTION> {
        if (this.def.messageRef && !this.def.implementation && !this.def.delegateExpression && !this.jobType && !this.connector)
            return NODE_ACTION.end;
        return super.run(item);
    }
    /*
    async run(item): Promise<NODE_ACTION> {

        if (this.def.script) {
            item.token.log(this.def.script);
            await item.token.execution.appDelegate.scopeJS(item, this.def.script);
        }
        return NODE_ACTION.end;
    } */
}

/**
 * A user task's attribute (`camunda:<attr>`), evaluated: an expression, a `#` script, else its text with its `${...}`
 * parts filled in (a text with commas a list). Null when the task has none. For the task's own attributes, and for the
 * add-ons that read others (who works on it).
 */
export async function taskAttribute(item, def, attr: string, isDate = false): Promise<{ value: any } | null> {
    // Camunda 7's attribute, else Camunda 8's (zeebe:assignmentDefinition, zeebe:taskSchedule, zeebe:priorityDefinition)
    const exp = def?.$attrs?.['camunda:' + attr] ?? camunda8Attribute(def, attr);
    if (!exp) return null;
    let value;
    if (feelValue(exp) !== null)        // Camunda 8's FEEL: =["legal", "finance"], =requester
        value = await item.context.scriptHandler.evaluateCondition(item, exp, undefined, attr);
    else if (expressionScript(exp) !== null)
        value = await item.context.scriptHandler.evaluateExpression(item, exp, attr);
    else if (exp.startsWith('#'))
        value = await item.context.scriptHandler.executeScript(item, 'return ' + exp.substring(1), attr);
    else {
        // a text with ${...} parts is filled in first: group-${data.region}, ${data.a},${data.b}
        const text = templateParts(exp) ? await evaluateTemplate(item.context.scriptHandler, item, exp) : exp;
        value = text.includes(',') ? text.split(',') : text;
    }
    if (isDate) value = new Date(value);
    item.token.log('..setting attribute ' + attr + ' exp: ' + exp + '=' + value);
    return { value };
}

class UserTask extends Node {

    async start(item: Item): Promise<NODE_ACTION> {
        // the task's own: when it is due, its follow-up, its priority. Who works on it (assignee, candidates, the
        // lane's group) is an add-on's, as the task starts (addons/assignment, Execution.assignItem)
        for (const [attr, isDate] of [['dueDate', true], ['followUpDate', true], ['priority', false]] as const) {
            const found = await taskAttribute(item, this.def, attr, isDate);
            if (found) item[attr] = found.value;
        }
        return await super.start(item);
    }
    describe() {
        let attrs = ["assignee","candidateGroups", "candidateUsers", "label", "endLabel", "dueDate", "followUpDate", "priority"];
        let desc = super.describe();

        attrs.forEach(attr => {
            let val = owfAttribute(this.def, attr) ?? camunda8Attribute(this.def, attr);
            if (val)
                desc.push([attr, val]);
        });
        // the OWF attributes the engine doesn't read itself: an add-on's (owf:assignmentPolicy, owf:notificationPolicy)
        const shown = new Set(attrs);
        const others = [...Object.keys(this.def?.$attrs ?? {}).filter(k => k.startsWith('owf:')).map(k => k.slice(4)), ...legacyAttributes(this.def)];
        for (const attr of new Set(others))
            if (!shown.has(attr) && owfAttribute(this.def, attr) != null)
                desc.push([attr, owfAttribute(this.def, attr)]);
        return desc;
    }
    get requiresWait() { return true; }
    get canBeInvoked() { return true; }
}
class ReceiveTask extends Node {

    get isCatching(): boolean { return true; } 
    get requiresWait() { return true; }
    get canBeInvoked() { return true; }
}

class SubProcess extends Node {
    childProcess: Process;
    get requiresWait() { return true; }
    get canBeInvoked() { return false; }

    async start(item): Promise<NODE_ACTION> {

        const token = item.token;

        token.log('..executing a sub process item:' + item.id );
        const startNode = this.childProcess.getStartNodes()[0];

        item.status = ITEM_STATUS.wait;

        // its data is its parent's, as Camunda's: a loop's or a multi-instance's run is already a scope of its own
        // (token.dataPath, Loop.ts); a sub-process run once has none (until 3.8 it had: data[<its id>])
        const dp = token.dataPath;

        const newToken = await Token.startNewToken(TOKEN_TYPE.SubProcess, token.execution,
                startNode, dp, token, item, null, null, true);

        await this.childProcess.start(token.execution,newToken);

        await this.startBoundaryEvents(item, newToken);
        // while it starts, a child that ends does not signal this item (Token.end): this start goes on, once.
        // (It did both: the parent went on twice, and a gateway after it failed on its second pass.)
        item['starting'] = true;
        try {
            await newToken.execute(null);
        }
        finally {
            delete item['starting'];
        }

        // An interrupting boundary event fired during the synchronous child execution
        // has terminated the child token; the subprocess must not take its outgoing
        // sequence flow.
        if (newToken.status === TOKEN_STATUS.terminated || item.status === ITEM_STATUS.cancelled)
            return NODE_ACTION.end;
        if (newToken.status === TOKEN_STATUS.end) {     // done within its start: on
            item.status = ITEM_STATUS.start;
            return NODE_ACTION.continue;
        }
        if (item.status == ITEM_STATUS.wait)
            return NODE_ACTION.wait;
        else
            return NODE_ACTION.continue;
    }
}
/**
 * ad hoc behaviour:
 *  on `start of subprocess`:
 *      all nodes without in-flow will be started; user-tasks, timers, script/service tasks etc.
 *  on `end of subprocess`:
 *      all nodes that didn't finish, will be terminated
 *  To `end subprocess`:
 *  1.  any node can have flow to `end-event`
 *  2.  model can have an Exclusive-Gateway to terminate the subprocess at particular point
 *  3   a signal or message can be sent by a script
 */
class AdHocSubProcess extends Node {
    childProcess: Process;
    get requiresWait() { return true; }
    get canBeInvoked() { return false; }

    /** Camunda 8's job for the ad hoc sub-process itself (an AI agent): its zeebe:taskDefinition type, a service's name. */
    get jobType(): string | undefined {
        const type = zeebeExtension(this.def, 'taskDefinition');
        const value = type && (type.type ?? type.$attrs?.type);
        return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    }
    /** Camunda 8's zeebe:adHoc: activeElementsCollection, outputCollection, outputElement. */
    get adHoc(): { activeElementsCollection?: string; outputCollection?: string; outputElement?: string } {
        const z = zeebeExtension(this.def, 'adHoc');
        const read = (name: string) => { const v = z && (z[name] ?? z.$attrs?.[name]); return typeof v === 'string' && v.trim() ? v.trim() : undefined; };
        return { activeElementsCollection: read('activeElementsCollection'), outputCollection: read('outputCollection'), outputElement: read('outputElement') };
    }

    /**
     * Offers every activity without an incoming flow at once, each on its own token. The ad hoc sub-process
     * completes when all of them are done, when one reaches an end event, or when its completionCondition holds
     * after one is done (adHocTokenEnded). As Camunda 8: with zeebe:adHoc activeElementsCollection, only the
     * elements it lists; with a job of its own (zeebe:taskDefinition: an AI agent), the job first, and the elements its
     * answer activates (runJob). With ordering="Sequential", one at a time: the first in the model's order, the next
     * when it is done (spec adhoc-sequential).
     */
    async start(item): Promise<NODE_ACTION> {
        const token = item.token;
        token.log('..executing an ad hoc sub process item:' + item.id);

        item.status = ITEM_STATUS.wait;

        await this.childProcess.start(token.execution, token);
        await this.startBoundaryEvents(item, token);

        // while it starts, its activities that end do not signal this item (adHocTokenEnded): when they complete it
        // within this start, this start goes on, once (as SubProcess.start). It did both: an agent whose tools ran at
        // once went on twice, the second time from the flow it had already taken.
        item['starting'] = true;
        try {
            if (this.jobType) {
                if (await this.runJob(item))
                    item.status = ITEM_STATUS.start;     // done at once: it goes on as a task would
            }
            else {
                let nodes = await this.candidates(item, true);
                if (this.sequential && nodes.length > 1) {
                    token.decision({ seq: item.seq, element: `ad hoc sub-process ${this.id}`, action: `starts ${nodes[0].id}`,
                        why: ['ordering: Sequential, one at a time in the model\'s order', `then: ${nodes.slice(1).map(n => n.id).join(', ')}`] });
                    nodes = nodes.slice(0, 1);
                }
                if (nodes.length)
                    await this.activate(item, nodes.map(node => ({ node })));
                else
                    item.status = ITEM_STATUS.start;
            }
        }
        finally {
            delete item['starting'];
        }

        if (item.status == ITEM_STATUS.wait)
            return NODE_ACTION.wait;
        else
            return NODE_ACTION.continue;
    }
    /** BPMN's ordering: Sequential runs one activity at a time; Parallel, the default, all at once. */
    get sequential(): boolean { return this.def.ordering === 'Sequential'; }
    /**
     * The activities it starts without a flow: those with no incoming flow, in the model's order, or, with zeebe:adHoc
     * activeElementsCollection, those it lists (said in the trace when told).
     */
    async candidates(item: Item, tell = false): Promise<Node[]> {
        const collection = this.adHoc.activeElementsCollection;
        if (!collection)
            return this.getAdHocNodes();
        const ids = await item.token.execution.scriptHandler.evaluateCondition(item, collection, undefined, 'activeElementsCollection');
        const wanted = new Set((Array.isArray(ids) ? ids : [ids]).filter(id => id != null).map(String));
        const nodes = this.childProcess.childrenNodes.filter(n => wanted.has(n.id));
        if (tell)
            item.token.decision({ seq: item.seq, element: `ad hoc sub-process ${this.id}`, action: `activates ${nodes.map(n => n.id).join(', ') || 'nothing'}`,
                why: ['activeElementsCollection', [collection], `result: ${JSON.stringify(ids)}`] });
        return nodes;
    }
    /** Sequential: the candidates not started yet in this run (its tokens keep where they started, also read back). */
    async notStarted(item: Item): Promise<Node[]> {
        const started = new Set(item.token.getChildrenTokens().filter(t => t.type == TOKEN_TYPE.AdHoc).map(t => t.startNodeId));
        return (await this.candidates(item)).filter(n => !started.has(n.id));
    }
    /** Starts these activities, each on its own token, with its variables (Camunda's activateElements' variables). */
    async activate(item: Item, which: { node: Node; variables?: any }[]) {
        const token = item.token;
        const tokens = [];
        for (const { node, variables } of which)
            tokens.push(await Token.startNewToken(TOKEN_TYPE.AdHoc, token.execution, node, token.dataPath, token, item, null,
                variables && typeof variables === 'object' ? variables : null, true));
        for (const adHoc of tokens)
            await adHoc.execute(null);
    }
    /**
     * The ad hoc sub-process's own job (Camunda 8, an AI agent): the service its type names, called again each time
     * the elements it activated are done. Its answer is the item's output (its zeebe:output mapping reads it); a
     * Camunda job result's activateElements (each an elementId, or { elementId, variables }) are started; none, or
     * isCompletionConditionFulfilled, and it is done (true).
     */
    async runJob(item: Item): Promise<boolean> {
        const ret = await callService(item, this.jobType);
        if (ret === SKIPPED)
            return true;
        item.output = ret;
        if (ret?.bpmnError) {
            await item.token.processError(ret.bpmnError, item);
            return false;
        }
        const result = ret?.result && typeof ret.result === 'object' ? ret.result : ret;
        const asked = Array.isArray(result?.activateElements) ? result.activateElements : [];
        const which = asked.map(e => typeof e === 'string' ? { elementId: e } : e)
            .map(e => ({ node: this.childProcess.childrenNodes.find(n => n.id === e?.elementId), variables: e?.variables }))
            .filter(e => e.node);
        const done = !which.length || result?.isCompletionConditionFulfilled === true;
        item.token.decision({ seq: item.seq, element: `ad hoc sub-process ${this.id}`,
            action: done ? 'completes' : `activates ${which.map(e => e.node.id).join(', ')}`,
            why: [`its job ${this.jobType} answered`, which.length ? `activateElements: ${which.map(e => e.node.id).join(', ')}` : 'no element to activate'] });
        if (done)
            return true;
        await this.activate(item, which);
        return false;
    }
    /** Camunda 8's outputElement of an activity done, added to the outputCollection (zeebe:adHoc). */
    async collectOutput(item: Item, ended: Token) {
        const { outputCollection, outputElement } = this.adHoc;
        if (!outputCollection || !outputElement)
            return;
        const last = ended.currentItem ?? item;
        const value = await item.token.execution.scriptHandler.evaluateCondition(last, outputElement, undefined, 'outputElement');
        const data = item.token.data;
        if (!Array.isArray(data[outputCollection]))
            data[outputCollection] = [];
        data[outputCollection].push(value);
    }
    /** An activity's token ended (not cancelled): complete the ad hoc sub-process when it is done. */
    async adHocTokenEnded(item: Item, ended: Token) {
        if (item.status != ITEM_STATUS.wait)
            return;
        await this.collectOutput(item, ended);
        const active = item.token.getChildrenTokens().filter(t => t.type == TOKEN_TYPE.AdHoc
            && t.status != TOKEN_STATUS.end && t.status != TOKEN_STATUS.terminated);
        // its job's elements done: the job again, which activates more or completes it
        if (this.jobType && active.length == 0 && ended.currentNode.type != BPMN_TYPE.EndEvent) {
            if (!(await this.runJob(item)))
                return;
            await this.completed(item);
            return;
        }
        const endEvent = ended.currentNode.type == BPMN_TYPE.EndEvent;
        // Sequential: the next one starts when the one before is done, and it is done when none is left
        const remaining = this.sequential && !endEvent && active.length == 0 ? await this.notStarted(item) : [];
        let done = endEvent || (active.length == 0 && remaining.length == 0);
        const condition = this.def.completionCondition?.body;
        if (!done && condition) {
            const holds = !!(await item.token.execution.scriptHandler.evaluateCondition(item, condition, this.def.completionCondition?.language, 'completionCondition'));
            // BPMN's cancelRemainingInstances (default true): false, the activities still running are left to finish, and
            // it completes when the last of them is done (active is then empty). Only for its condition: an end event
            // reached inside still ends it at once.
            const keep = holds && active.length > 0 && this.def.cancelRemainingInstances === false;
            item.token.decision({
                seq: item.seq, element: `ad hoc sub-process ${this.id}`,
                action: !holds ? 'goes on' : keep ? `completes when ${active.map(t => t.currentNode?.id).join(', ')} ${active.length == 1 ? 'is' : 'are'} done` : 'completes',
                why: ['completionCondition', [condition], `result: ${holds}`, ...(keep ? ['cancelRemainingInstances: false'] : [])],
            });
            done = holds && !keep;
            if (keep)
                item.conditionHeld = true;     // saved with the item: no new activity starts, on this server or another (startsNoMore)
        }
        if (!done) {
            if (remaining.length) {
                item.token.decision({ seq: item.seq, element: `ad hoc sub-process ${this.id}`, action: `starts ${remaining[0].id}`,
                    why: ['ordering: Sequential', `${ended.startNodeId} is done`] });
                await this.activate(item, [{ node: remaining[0] }]);
            }
            return;
        }
        for (const t of active)
            await t.terminate();
        await this.completed(item);
    }
    /**
     * Its completion condition held while activities were left to finish (cancelRemainingInstances false): no new
     * activity starts (BPMN 10.3.5). A token inside ends at the activity it finished instead of taking its next flow
     * (Token.goNext), and the ad hoc sub-process completes when the last of them is done (spec adhoc-none-after-condition).
     */
    startsNoMore(item: Item): boolean {
        return item?.conditionHeld === true && item.status == ITEM_STATUS.wait && this.def.cancelRemainingInstances === false;
    }
    /** Done: it goes on, by its start when that is still running (start returns continue), else by a signal. */
    async completed(item: Item) {
        if (item['starting']) {
            item.status = ITEM_STATUS.start;
            return;
        }
        await item.token.signal(null);
    }
    async end(item,cancel) {
        return await super.end(item,cancel);
    }
    getAdHocNodes() {
        const nodes = this.childProcess.childrenNodes;

        const adHocs=[];

        nodes.forEach(node=>{
            switch(node.type) {
                case BPMN_TYPE.EndEvent:
                case BPMN_TYPE.SequenceFlow:
                    break;
                default:
                    if (node.inbounds.length==0)
                        adHocs.push(node);
                    break;
            }
        });
        return adHocs;
    }
    async run(item):Promise<any> {
        return super.run(item);

    }
}

/**
 * 
 * <callActivity id="callCheckCreditProcess" name="Check credit" calledElement="checkCreditProcess" />
 * 
 * the called process need to call me back when done.
 * 
 *  Scenario
 *      a process 'D1' element 'E' is a 'CallActivity' calling Definition 'D2'
 * steps:
 * 
 *      1.  Item 'E': item start: start event is fired to prepare for input
 *      2.  Item 'E': item start: executing the call process passing input
 *      3.  If Process 'D2' is completed immediatly
 *              we continue, skip next steps
  *     4.  Process 'D1' goes on a wait state
 *      5.  When the process 'D2' is completed it calls 'executionEnded'
 *      6.  We continue with Item:Invoke 
 *      7.  event 'end' is fired to handle output of the process
 *      
 *      
 * 
 * */
class CallActivity extends Node {
    get calledElement() {
        return this.def.calledElement;
    };

    get requiresWait() { return true; }
    get canBeInvoked() { return false; }

    /** Its output parameters (camunda:outputParameter): what of the called process's data comes back. */
    get outputParameters() {
        const io = this.getBehaviour(Behaviour_names.CamundaIO) as any;
        return (io?.parameters ?? []).filter(p => p.isOutput());
    }

    /**
     * A called process has ended: its caller's call activity continues, with the called process's data. When it
     * ended within its own start, the call activity is still running (`start` below takes the data, and
     * continues); otherwise the caller waits, and is invoked, as the user who ended the called process.
     */
    static async executionEnded(execution: IExecution) {
        // ended within the call that started it (the call activity is still running, not saved): `start` takes it
        if (execution.operation === 'start' || execution.options?.['calledBy'] === execution.instance.parentItemId) return;
        const itemId = execution.instance.parentItemId;
        const engine = execution.server.engine;
        // it ended on an error nothing in it caught: the caller's call activity raises it (its error boundary takes it)
        const error = execution.instance['uncaughtError'];
        if (error?.code) {
            await engine.raiseError({ "items.id": itemId }, error.code, execution.userName, { calledCaseEnded: true });
            return;
        }
        await engine.invoke({ "items.id": itemId }, execution.instance.data, execution.userName);

    }

    /**
     * The called process's data, as the call's result. With output parameters, only what they say comes back
     * (`output` in them is the called process's data: `$output.decision`); without, all of it, as before.
     */
    async setInput(item: Item, input) {
        if (!this.outputParameters.length)
            return super.setInput(item, input);
        item.output = input ?? {};
    }

    async start(item): Promise<NODE_ACTION> {

        const token = item.token;

        token.log('..executing a call activity for item:' + item.id+ " calling "+this.calledElement);

        const context = item.context;
        const modelName = this.calledElement;
        const instance = token.execution.instance;
        // the called process runs as the user whose action reached here (else who started the caller: its first
        // item's user), in the caller's tenant: it has a user, and its instance is isolated as the caller's is
        const userName = token.execution.userName ?? token.execution.getItems()[0]?.userName ?? null;

        // its boundary events (a timer, a message, an escalation on the call): as any task's (Node.start); they were never
        // started, and did nothing
        await this.startBoundaryEvents(item, token);

        const response = await context.engine.start(modelName, item.input, null, userName,
            { parentItemId: item.id, calledBy: item.id, ...(instance.tenantId != null ? { tenantId: instance.tenantId } : {}), ...(instance.flags?.stubbed ? { flags: { stubbed: instance.flags.stubbed } } : {}) });

        token.log('..end of executing a call activity for item:' + item.id + " calling " + this.calledElement);

        token.log('..response :' + response.execution.status);

        // ended within its start on an error nothing in it caught: raised here, as BPMN passes it to the caller
        const error = response.instance?.['uncaughtError'];
        if (error?.code) {
            token.log('..the called case ended on the error ' + error.code + ': raised on the call activity');
            await token.processError(error.code, item);
            return NODE_ACTION.end;
        }
        if (response.execution.status == EXECUTION_STATUS.end) {
            // ended within its start: its data comes back here (it was lost)
            await this.setInput(item, response.instance.data);
            return NODE_ACTION.continue;
        }
        else
            return NODE_ACTION.wait;
    }

    /**
     * Cancelled (an interrupting boundary event on it, its scope cancelled, the case cancelled): the case it called is
     * cancelled too (engine.cancel: `terminated`), as BPMN has it; it ran on, and its end then invoked a call activity
     * that was no longer waiting.
     */
    async end(item: Item, cancel: Boolean = false) {
        if (cancel == true && item.status === ITEM_STATUS.wait && !item['ending'])
            await this.interrupted(item);
        return super.end(item, cancel);
    }
    /** Its case cut short: the case it called is cancelled (Event.terminate calls it for an interrupting boundary event). */
    async interrupted(item: Item) {
        // the called case ended (it raised the error this boundary took): nothing left to cancel, and it is mid-call
        if (item['ending'])
            return;
        const server = item.token.execution.server;
        const called = await server.dataStore.findInstances({ parentItemId: item.id, status: EXECUTION_STATUS.running }, 'summary');
        for (const instance of called ?? []) {
            item.token.log('..call activity cancelled: cancelling the case it called ' + instance.id);
            await server.engine.cancel({ id: instance.id }, item.token.execution.userName);
        }
    }
}


export {  UserTask, ScriptTask, ServiceTask, BusinessRuleTask, SendTask, ReceiveTask, SubProcess , CallActivity , AdHocSubProcess }