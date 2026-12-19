
import { BpmnModdle } from 'bpmn-moddle';

//import { moddleOptions} from './js-bpmn-moddle.js';

//const moddleOptions = require('./js-bpmn-moddle.json');

import { Flow, MessageFlow } from './Flow.js';
import { NodeLoader } from './NodeLoader.js';
import { Process } from './Process.js';
import { Behaviour_names } from './behaviours/BehaviourLoader.js'; 
import { BPMN_TYPE } from './NodeLoader.js';
import { IDefinition } from '../interfaces/elements.js';
import type { IBPMNServer } from '../interfaces/server.js';
import { EXECUTION_EVENT } from '../interfaces/Enums.js';
import { SubProcess, AdHocSubProcess } from './Tasks.js';
import { Transaction } from './Transaction.js';

//DEBUG(moddleOptions);
function DEBUG(...args) {
//    console.log('Definition.ts',...args);
}

class Definition implements IDefinition{
    /** One BpmnModdle per extension set: building one registers every BPMN type (about 190 KB and the bulk of a load's time), and parsing does not change it. */
    private static moddles = new Map<object, BpmnModdle>();
    static moddleFor(moddleOptions): BpmnModdle {
        const key = moddleOptions ?? Definition;
        let moddle = Definition.moddles.get(key);
        if (!moddle) {
            moddle = new BpmnModdle({ moddleOptions });
            Definition.moddles.set(key, moddle);
        }
        return moddle;
    }
    name;
    processes = new Map();
    rootElements;
    nodes = new Map();
    flows = [];
    source;
    logger;
    server;
    moddle;
    accessRules = [];
    constructor(name:string,source:string,server:IBPMNServer) {
        this.server = server;
        this.name = name;
        this.source = source;
        this.logger = server.logger;

        const moddleOptions = this.server.appDelegate.moddleOptions;

        this.moddle = Definition.moddleFor(moddleOptions);
    }
    loadProcess(definition, processElement ,parentProcess) {

        const children = [];
        const process=new Process(processElement,parentProcess);
        // a sub-process's listeners are its node's (run on its item); only a process has listeners of its own
        if (processElement.$type == 'bpmn:Process' && processElement.extensionElements && processElement.extensionElements.values) {
            processElement.extensionElements.values.forEach(ext=>{
                let scripts = [];
                var scrs = ext['$children'];
                if (scrs) {
                    for (var i = 0; i < scrs.length; i++) {
                        var scr = scrs[i];
                        scripts.push(scr.$body);
                    }
                    process.scripts.set(ext.event, scripts);
                }
           });
        }
        
        const eventSubProcesses = [];
        // process flowElements i.e. nodes 
        // BPMN moddle omits this optional collection for an empty process or subprocess.
        (processElement.flowElements ?? []).forEach(child => {
            //
            let el = definition.elementsById[child.id];
            let node;
            if (el.$type == 'bpmn:SubProcess') { // subprocess
                node = new SubProcess(el.id, process, el.$type, el);

                node.childProcess = this.loadProcess(definition, el,process);
                if (el.triggeredByEvent)
                    eventSubProcesses.push(node.childProcess);
            }
            else if (el.$type == BPMN_TYPE.AdHocSubProcess) { // subprocess
                node = new AdHocSubProcess(el.id, process, el.$type, el);

                node.childProcess = this.loadProcess(definition, el,process);
                if (el.triggeredByEvent)
                    eventSubProcesses.push(node.childProcess);
            }
            else if (el.$type == 'bpmn:Transaction') { // subprocess
                  node = new Transaction(el.id, process, el.$type, el);
                  //node = new SubProcess(el.id, process, el.$type, el);

                node.childProcess = this.loadProcess(definition, el, process);
                if (el.triggeredByEvent)
                    eventSubProcesses.push(node.childProcess);
            }
       
            else {
                node = NodeLoader.loadNode(el, process);

             }
            this.nodes.set(el.id, node);
            children.push(node);
        });
        // handle compensate association
        // associationDirection="One" 
        if (processElement.artifacts) {
            processElement.artifacts.forEach(art => {
                if (art.associationDirection == "One") {
                    let from = art.sourceRef;
                    let to = art.targetRef;
                    if (from && to) {
                        let src = definition.elementsById[from.id];
                        let target = definition.elementsById[to.id];

                        const fromNode = this.getNodeById(from.id);
                        const toNode = this.getNodeById(to.id);
                        const flow = new Flow(art.id, art.type, fromNode, toNode, definition.elementsById[art.id]);
                        this.flows.push(flow);
                        // by its id as a sequence flow is: a compensation that went along it is an item, which a restore looks up
                        this.nodes.set(art.id, flow);
                        DEBUG("assoc: ", from.id, to.id, fromNode.id, toNode.id);
                        fromNode.outbounds.push(flow);
                        toNode.inbounds.push(flow)
                    }
                }
            });
        }

        process.init(children, eventSubProcesses)
        if (processElement.laneSets)
        {

        processElement.laneSets.forEach(ls=>{
            ls.lanes.forEach(lane=>{
                if (lane.flowNodeRef) {
                    lane.flowNodeRef.forEach(fnr=>{
                        let target = this.getNodeById(fnr.id);
                        target.lane=lane.name;
                    });
                }

                });
            });
        }

        return process;
    }
    /**
     * 
     * */
    async load() {
        let definition;
        try 
        {
            if (this.source=='')
                return null;
            definition = await this.getDefinition(this.source, this.logger);
            // console.log("************************************")
            // console.log(definition)
            // console.log("************************************")
        }
        catch(exc)
        {
            console.log(' Error in loading definition for'+this.name);
            throw exc;
            return null;
        }

        // two elements sharing an id (the definitions and a process): the parser warns and gives no processes; said as
        // such, not a TypeError below (spec duplicate-id-said; the model check says it too: duplicate-id)
        const duplicate = (definition?.warnings ?? []).map(w => String(w?.message ?? w)).find(m => /duplicate ID/i.test(m));
        if (duplicate || !definition?.rootElement?.rootElements) {
            const id = /duplicate ID <([^>]*)>/i.exec(duplicate ?? '')?.[1];
            throw new Error(duplicate
                ? `The model '${this.name}' cannot be loaded: two elements share the id '${id ?? '?'}'; each id must be unique`
                : `The model '${this.name}' cannot be loaded: it has no processes`);
        }

        // loading again starts over: the lists are filled below, flows appended, so a second load listed each flow twice
        this.processes = new Map();
        this.nodes = new Map();
        this.flows = [];

        definition.rootElement.rootElements.forEach(e => {
            switch (e.$type) {
                case 'bpmn:Process':    
                    {
                        const proc = this.loadProcess(definition, e, null);
                        proc.name = this.name;
                        this.processes.set(e.id, proc);
                    }
                    break;
            }
        });

        let refs = new Map();
        /*
references:         
    element                                 part 1
		    $type : "bpmn:SequenceFlow"
		    id : "flow_start_user"
	    property : "bpmn:sourceRef"
	    id : "event_start"
    element                                 part 2
		    $type : "bpmn:SequenceFlow"
		    id : "flow_start_user"
	    property : "bpmn:targetRef"
	    id : "user_task"

         */
        definition.references.forEach(ref => {
            if (ref.element.$type == 'bpmn:SequenceFlow') {
                //                this.log(`-ref  <${ref.element.id}> <${ref.element.$type}> <${ref.property}> ref to: <${ref.id}>`);
                let id, type, from, to;
                id = ref.element.id;
                type = ref.element.type;
                let flow = refs.get(id);
                if (!flow) {
                    flow = { id, type, from, to };
                    refs.set(id, flow);
                }
                flow.type = ref.element.$type;
                if (ref.property == 'bpmn:sourceRef') {
                    flow.from = ref.id;
                }
                else
                    flow.to = ref.id;
            }
            // 
            // get boundary events
            /*
    reference
        element
            $type : "bpmn:BoundaryEvent"
            id : "BoundaryEvent_0qdlc8p"
        property : "bpmn:attachedToRef"
        id : "user_task"
    
    
    element
    $type : "bpmn:MessageEventDefinition"
    property : "bpmn:messageRef"
    id : "newInvoice"
    
    
    element
    $type : "bpmn:SignalEventDefinition"
    id : "signalEventDef1"
    property : "bpmn:signalRef"
    id : "cancelAll"
    
             */
            if (ref.element.$type == "bpmn:BoundaryEvent") {
                const event = this.getNodeById(ref.element.id);
                const owner = this.getNodeById(ref.id);
                if (owner.type !== 'bpmn:SequenceFlow') {
                    event.attachedTo = owner;
                    owner.attachments.push(event);
                }
            }
            else if ((ref.element.$type == "bpmn:MessageEventDefinition")
                || (ref.element.$type == "bpmn:SignalEventDefinition")
                || (ref.element.$type == "bpmn:EscalationEventDefinition")
                || (ref.element.$type == "bpmn:CancelEventDefinition")
                || (ref.element.$type == "bpmn:CompensateEventDefinition")
                || (ref.element.$type == "bpmn:ErrorEventDefinition")) {
                var eventDef;
                if (ref.element.id) {
                    eventDef = definition.elementsById[ref.element.id];
                    let refDef=definition.elementsById[ref.id];
                    eventDef[ref.property] = refDef;
                }
                else
                    eventDef = definition.elementsById[ref.id];
            }
        });
        refs.forEach(ref => {
            const fromNode = this.getNodeById(ref.from);
            const toNode = this.getNodeById(ref.to);
            const flow = new Flow(ref.id, ref.type, fromNode, toNode, definition.elementsById[ref.id]);
            this.flows.push(flow);
            fromNode.outbounds.push(flow);
            toNode.inbounds.push(flow)
        });
        this.linkEvents();
        // last step get messageFlows:
        //  root
        definition.rootElement.rootElements.forEach(e => {
            if (e.$type == 'bpmn:Collaboration') {
                if (e.messageFlows) {
                    e.messageFlows.forEach(mf => {
                        const fromNode=this.getNodeById(mf.sourceRef.id);
                        const toNode= this.getNodeById(mf.targetRef.id);
                        const flow = new MessageFlow(mf.id, mf.$type, fromNode,toNode,mf);
                        fromNode.outbounds.push(flow);
                        toNode.inbounds.push(flow)
                    });

                }

            }
        });

        const event = EXECUTION_EVENT.process_loaded;
        await this.server.listener.emit(event, { event, context: this } );

        return definition;
    }


    /**
     * Link events (BPMN 10.4.5, spec link-event): a link throw event goes on at its catch, as by a sequence flow. Each
     * throw gets a flow of its own to the catch, made here: the one its link names as target, or the catch event of the
     * same name in the same process or sub-process (a link does not cross a sub-process's boundary). The flow is a
     * sequence flow like any other, so a join's walk follows it, and it is kept among the nodes by its id, so an item
     * that went along it is found again when the case is read back. A throw with no such catch has no way on (the model
     * check says so: link-unmatched).
     */
    private linkEvents() {
        const linkOf = (node) => node?.def?.eventDefinitions?.find(d => d.$type === 'bpmn:LinkEventDefinition');
        const nodes = [...this.nodes.values()];
        const catches = nodes.filter(n => n.type === BPMN_TYPE.IntermediateCatchEvent && linkOf(n));
        for (const thrower of nodes.filter(n => n.type === BPMN_TYPE.IntermediateThrowEvent && linkOf(n))) {
            const link = linkOf(thrower);
            const scope = thrower.def.$parent;
            const target = link.target;
            const catcher = (target ? catches.find(c => linkOf(c) === target || (target.id && linkOf(c)?.id === target.id)) : null)
                ?? catches.find(c => c.def.$parent === scope && linkOf(c).name && linkOf(c).name === link.name);
            if (!catcher || catcher.def.$parent !== scope) continue;
            const id = `${thrower.id}--link--${catcher.id}`;
            const flow = new Flow(id, 'bpmn:SequenceFlow', thrower, catcher, { id, name: link.name, $type: 'bpmn:SequenceFlow', link: true });
            this.nodes.set(id, flow);
            thrower.outbounds.push(flow);
            catcher.inbounds.push(flow);
        }
    }

    getJson() {
        const elements = [];
        
        const flows = [];
        const processes = [];
        this.processes.forEach(process => {
            processes.push({
                id: process.id, name: process.name, isExecutable: process.isExecutable,
                description: process.describe() , docs: process.def.documentation
            });
        });
        this.nodes.forEach(node => {
            if (node.type != 'bpmn:SequenceFlow') {
                let behaviours = [];
                node.behaviours.forEach(behav => {
                    behaviours.push(behav.describe());
                });
                elements.push({ id: node.id, name: node.name, type: node.type, process: node.processId, def: node.def, description: node.describe(), behaviours ,docs:node.def.documentation });
            }
        });

        this.flows.forEach(flow=> {
            flows.push({ id: flow.id, name: flow.name, from: flow.from.id, to: flow.to.id, type: flow.type, description: flow.describe() });
        });

        return JSON.stringify({ root: this.rootElements, processes , elements, flows });
    }

    async getDefinition(source, logger) {

        try {
            const result = await this.moddle.fromXML(source);
            return result;
            }
   		catch (exc) {
            console.log('getDefinition:error',exc);
            throw new Error('Error Reading XML');
			//return this.logger.error(exc);
            }

    }
    async getFields(elementId) {

        let node = this.getNodeById(elementId);
        let extName = Behaviour_names.CamundaFormData;
        let ext = node.getBehaviour(extName);
        if (ext) {
            return ext.fields;
        }
        else
            return null;
    }
    public getStartNodes(userInvokable=false) {
        let starts =[];
        this.processes.forEach(proc => {
            var node;
            proc.getStartNodes(userInvokable).forEach(node => {
                starts.push(node);
            });
        });
        return starts;
    }

    /** Where a start with no start event named begins: one a user can start (not a message, signal, timer or error start), else the first. */
    public getStartNode() {
        return this.getStartNodes(true)[0] ?? this.getStartNodes()[0];
    }
    public getNodeById(id) {
            return this.nodes.get(id);
    }
    public getNodeInfo(elementId) {

        let node =this.getNodeById(elementId);
        let extName = Behaviour_names.CamundaFormData;
        let ext;
        if (node)
            ext = node.getBehaviour(extName);
        let fields;
        if (ext)
            fields = ext.fields;
        // an element the model no longer has (it changed since the item was made): no form key, not an error
        return { node, fields ,formKey: node?.def?.formKey };
    }

}



export { Definition }
