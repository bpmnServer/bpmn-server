import vm from 'node:vm';
import { TimerBehaviour } from './Timer.js';
import { Node } from '../Node.js';
import { Behaviour } from './Behaviour.js';
import type { Item } from "../../engine/Item.js";
import { ScriptHandler } from "../../engine/ScriptHandler.js";
import { evaluateText, feelValue } from "../../engine/Expressions.js";

/*
 * will prepare input at start
 * will prepare output at end
 *
 */

const AsyncFunction = Object.getPrototypeOf(async function () { }).constructor;
/** The script parses as a function body (only parsed here, never run). */
function parses(body: string): boolean {
    try { new AsyncFunction(body); return true; } catch { return false; }
}
/** The script is a program by itself (no `return` of its own, no `await`): only compiled here, never run. */
function isProgram(script: string): boolean {
    try { new vm.Script(script); return true; } catch { return false; }
}
/**
 * A camunda:script parameter's value, as Camunda gives it: the script's result. One expression (`data.a * 2`) is
 * evaluated; statements (`var y = data.a; y * 3`) give the value of the last one, as Camunda's script engines do
 * (a direct eval, in the step's scope; the script follows it, never run, so the names it reads are handed to it);
 * statements with a `return` (or an `await`) of their own run as a script, its value what it returns. Before 3.9.3 only one
 * expression worked: statements threw a SyntaxError.
 */
async function scriptValue(item, script: string, label: string) {
    const handler = item.context.scriptHandler;
    const text = String(script ?? '');
    if (!text.trim()) return undefined;
    if (parses(`return (${text}\n);`)) return handler.evaluateExpression(item, text, label);
    if (isProgram(text)) return handler.executeScript(item, `return eval(${JSON.stringify(text)});\n${text}`, label);
    return handler.executeScript(item, text, label);
}

class IOParameter {
    type;
    name;
    subType;
    value;
    isInput() { return (this.type == 'camunda:inputParameter' || this.type == 'zeebe:input'); }
    isOutput() { return (this.type == 'camunda:outputParameter' || this.type == 'zeebe:output'); }
    constructor(ioObject) {
        
        this.type = ioObject['$type'];
        this.name = ioObject['name'];
        // Camunda 8's zeebe:input and zeebe:output: a target (the name) and a source (FEEL: =amount * 2)
        if (this.type == 'zeebe:input' || this.type == 'zeebe:output') {
            this.name = ioObject['target'] ?? ioObject.$attrs?.['target'];
            this.value = ioObject['source'] ?? ioObject.$attrs?.['source'];
            return;
        }
        if (ioObject['$body'])
            this.value = ioObject['$body'];
        else if (ioObject['$children']) {
            let details = ioObject['$children'];
            details.forEach(detail => {
                this.subType = detail['$type'];
                if (this.subType == 'camunda:list') {
                    if (detail['$children']) {
                        this.value = [];
                        detail['$children'].forEach(entry => {
                            this.value.push(entry['$body']);
                        });
                    }
                }
                else if (this.subType == 'camunda:map') {
                    if (detail['$children']) {
                        const map = new Map();
                        detail['$children'].forEach(entry => {
                            map.set(entry['key'], entry['$body']);
                        });
                        this.value = map;
                    }
                }
                else if (this.subType == 'camunda:script') {
                  this.value=detail['$body'];
                }
                else
                    this.value = detail['$children'];
            });
        }
    }
    /**
     * 
     * 
     * A parameter's value, by its kind:
     * - plain (an input's): text, unless marked: `${data.count}` or `$item.data.count` is evaluated, `hello` is the text
     *   (an output's is evaluated as it stands)
     * - camunda:text: the text as written
     * - camunda:list: each entry evaluated as an expression (`'str1'`, `item.data.x`)
     * - camunda:map: each value evaluated as an expression, by its key
     * - camunda:script: its script's value (the last statement's, or what it returns)
     * docs/docs/scripting.md#inputoutput; specs io-input-text, io-script-parameter.

     * 
     * @param item 
     *  
     * @returns 
     */
    async evaluate(item) {
        /**
         * scenario for call
         * */
        var val;
        var evalValue;
        if (this.subType == 'camunda:text') {
            val = this.value;
        }
        else if (this.subType == 'camunda:list') {
            val = [];
            for(const entry of this.value) {
                //val.push(item.token.execution.appDelegate.scopeEval(item, entry));
                
                evalValue = await item.context.scriptHandler.evaluateExpression(item, entry);

                val.push(evalValue);
            }
        }
        else if (this.subType == 'camunda:map') {
            val = new Map();
            for (const [key,value] of this.value) {
//            (this.value).forEach(async (value, key) => {
                //const newVal = item.token.execution.appDelegate.scopeEval(item, value);
                evalValue = await item.context.scriptHandler.evaluateExpression(item, value);

                val.set(key, evalValue)
            }
        }
        else if (this.subType == 'camunda:script') {
            val = await scriptValue(item, this.value, this.isOutput() ? 'output' : 'input');
        }        
        else { // just text: an expression ($js, ${js}) evaluated, ${...} parts filled in, else as written
            val = await evaluateText(item.context.scriptHandler, item, this.value);
        }

        return val;
    }

    describe() {
        /**
         * scenario for call
         * */
        var val;
        var evalValue;
        if (this.subType == 'camunda:text') {
            val = 'text:'+this.value;
        }
        else if (this.subType == 'camunda:list') {
            val = [];
            this.value.forEach(entry => {
                val.push(entry);
            });
            val='list:'+JSON.stringify(val);
        }
        else if (this.subType == 'camunda:map') {
            val = new Map();
            (this.value).forEach((value, key) => {
                val.set(key, value)
            });
            val='map:'+Array.from(val.entries());
        }
        else if (this.subType == 'camunda:script') {
            val = 'script:'+this.value;
        }        
        else { // just text
                val='text:'+this.value;
        }

        return val;
    }

    

}
class IOBehaviour extends Behaviour {
    declare parameters: IOParameter[];

    init() {
        this.parameters = [];
        var ios = this.definition['$children'] ?? [];     // <camunda:inputOutput /> has none
        for (var i = 0; i < ios.length; i++) {
            var io = ios[i];
            this.parameters.push(new IOParameter(io));//['$type'], io['name'], io['$body']));
        }
    }
    /*
     * process input parameters here 
     * 
     * generate item.input
     * 
     */
    async enter(item: Item) {

        if (!item.input)
            item.input = {};
        var hasInput = false;
        for (const param of this.parameters) {
//        this.parameters.forEach(async param => {
            if (param.isInput()) {
                /**
                 * scenario for call
                 * */
                hasInput = true;
                var val;
                val = await param.evaluate(item);
                item.input[param.name] = val;
                item.log('...set at enter data input : input.' + param.name + ' = ' + val);
            }
        }
        // a throw event's output parameters are what it throws, made here. Not a task's: its output parameters map its
        // result at exit (a call activity's when the called process ends, Tasks.ts). Made here, a task's `${output}`
        // would be its own output, set inside itself: a circle no store can save (a connector with outputs only)
        if (hasInput == false && /Event$/.test(item.node.type ?? '')) {
            /**
             * scenario for throw
             * */
            for (const param of this.parameters) {
//            this.parameters.forEach(async param => {
                if (param.isOutput()) {
                    var val = param.subType == 'camunda:script' ? await param.evaluate(item)
                        : await item.context.scriptHandler.evaluateExpression(item, param.value);
                    item.output[param.name] = val;
                    item.log('...set at enter data output : output.' + param.name + ' = ' + val);
                }
            }
        }
    }
    process(item: Item) {

    }
    /*
     * process output parameters here 
     * 
     * value is an expression need to be evaluated
     *  
     *      moving output into data
     * 
     */
    async exit(item: Item) {
        for (const param of this.parameters) {
            if (param.isOutput()) {
                /**
                 * scenario for call results
                 * */

                if (param.subType == 'camunda:script') {
                    const val = await param.evaluate(item);
                    item.log('...set at exit data output : data.' + param.name + ' = ' + val);
                    item.token.data[param.name] = val;
                }
                else if (feelValue(param.value) !== null) {
                    // Camunda 8's output source reads the job's result by name (=documentId): FEEL over the data with
                    // the task's output on top
                    const result = item.output && typeof item.output == 'object' && !Array.isArray(item.output) ? item.output : {};
                    const scope = Object.create(item, { data: { value: { ...item.token.data, ...result } } });
                    const val = await (item.context.scriptHandler as any).evaluateCondition(scope, param.value, undefined, 'output');
                    item.log('...set at exit data output : data.' + param.name + ' = ' + val);
                    item.token.data[param.name] = val;
                }
                else if (typeof param.value !== 'undefined' && param.value !== '') {
                    var val = await item.context.scriptHandler.evaluateExpression(item, param.value);
                    item.log('...set at exit data output : data.' + param.name + ' = ' + val);
                    item.token.data[param.name] = val;
                }
                else
                {
                    item.token.data[param.name] = item.output;
                    item.log('...set at exit data output : data.' + param.name + ' = ' + item.output);
                }
            }
        }

    }
    describe() {
        var input = '';
        var output = '';
        this.parameters.forEach(param => {
            if (param.isOutput()) {
                    output +='\n' + param.name +'='+param.value;
            }
            else
                input+='<br />'+ param.name + '=' + param.describe();

        });

        return [['Input', input],['output',output]];
    }
}

export { IOBehaviour }