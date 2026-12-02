import axios from 'axios';
import { ApprovalManager } from './ApprovalManager.js';

async function delay(time, result) {
    console.log("delaying ... " + time)
    return new Promise(function (resolve) {
        setTimeout(function () {
            console.log("delayed is done.");
            resolve(result);
        }, time);
    });
}

// var seq = 0;
class AppServices {
    appDelegate;
    constructor(delegate) {
        this.appDelegate = delegate;
    }

    /**
     * The sample application's policy directory. A real application would read this from its identity or work
     * management system; keeping it here makes the policy examples runnable without another dependency.
     */
    async resources() {
        return SAMPLE_PEOPLE;
    }

    /** A directory lookup used by policies when a person's manager is not present on the person row. */
    async managerOf(name: string) {
        return SAMPLE_PEOPLE.find(person => person.name.toLowerCase() === String(name).toLowerCase())?.manager ?? null;
    }

    /** A policy predicate: whether a person can approve the requested amount. */
    async creditLimit(name: string, amount: any) {
        const person = SAMPLE_PEOPLE.find(candidate => candidate.name.toLowerCase() === String(name).toLowerCase());
        return !!person && Number(person.creditLimit ?? 0) >= Number(amount);
    }
    /**
     * A case id that is never used twice: the prefix, the year and a number, e.g. `LV-2026-0007`. The number comes from the
     * data store's counter, so cases that start at once, or on several servers, never share one. A start event's script
     * (a promise it returns is waited for; a script can not `await`):
     *
     *     if (data.caseId) return;
     *     return appServices.newCaseId('LV').then(id => { data.caseId = id; });
     *
     * The number starts again each year (the counter is for the prefix and the year).
     */
    async newCaseId(prefix: string, context?) {
        const year = new Date().getUTCFullYear();
        const key = `${prefix}-${year}`;
        const n = await this.appDelegate.server.dataStore.nextSequence('caseId', key);
        return `${key}-${String(n).padStart(4, '0')}`;
    }
    /** The sample's Leave Application: HR's system records the approved leave (here, the log), or refuses it as RecordFailed. */
    async recordLeave({ requester, days }, context) {
        if (!requester || !(days > 0))
            return { bpmnError: 'RecordFailed' };
        return { recordId: `LV-${Date.now()}` };
    }
    /**
     * A message to users and groups: input { users, groups } (a user name or group name, or a list of them), subject,
     * message; answers { sent: whom it was for, at }. The model says when and why. Here it is the log; put your email or
     * chat here.
     */
    async notifyUsers({ users, groups, subject, message }, context) {
        const to = [...[].concat(users ?? []), ...[].concat(groups ?? []).map(g => `group ${g}`)];
        console.log(`notify ${to.join(', ')}: ${subject}${message ? ` (${message})` : ''}`);
        return { sent: to, at: new Date().toISOString() };
    }
    /**
     * A form field's choices (docs/design/form-lookups.md): `<owf:list source="service:departments" key="code"
     * display="title" />`. Called with the criteria ({ filter }) and who asks; answers the rows.
     */
    async departments(criteria, context) {
        return [{ code: 'HR', title: 'Human Resources' }, { code: 'IT', title: 'Technology' }, { code: 'FIN', title: 'Finance' }];
    }
    /**
     * A form field's search: `<owf:lookup source="service:employees" display="name" filter="${data.department}" />`.
     * Called with { text, filter } (the text typed, the department chosen) and who asks; answers the employees found.
     */
    async employees({ text = '', filter }: { text?: string, filter?: string } = {}, context?) {
        const all = [
            { id: 'david.kim', name: 'David Kim', department: 'HR' },
            { id: 'sarah.chen', name: 'Sarah Chen', department: 'IT' },
            { id: 'dana.scott', name: 'Dana Scott', department: 'IT' },
            { id: 'michael.brown', name: 'Michael Brown', department: 'FIN' },
        ];
        const search = text.toLowerCase();
        return all.filter(e => e.name.toLowerCase().includes(search) && (!filter || e.department === filter));
    }
    async echo(input, context) {
        console.log('service echo - input', input);
        context.item.data['echo']=input;
        return input;
    }

  async webService(
    method: 'GET' | 'POST',
    url: string,
    data?: any,
    headers?: Record<string, string>
      ): Promise<any> {
        try {
        const defaultHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            ...headers, // merge user-provided headers
        };

        const options: RequestInit = {
            method,
            headers: defaultHeaders,
        };

        if (method === 'POST' && data) {
            options.body = JSON.stringify(data);
        }

        const response = await fetch(url, options);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        return await response.json();
        } catch (error) {
        console.error('❌ Service call failed:', error);
        throw error;
        }
    }
    async service99() {
        console.log('>>>>>>>>>>appDelegate service99');
    }
    async flowCondition(input) {
        console.log('flow condition',input);
        return false;

    }
    getTimerDelay(item) {
        // item passed is that of the boundary event
        // need to find parent item
        const parentItem = item.token.parentToken.currentItem;
        const priority= parentItem.priority;
        if (priority === 'high') {  
            return 'PT5S'; // 5 Seconds ISO 8601 duration format
        } else if (priority === 'medium') {
            return 'PT10S'; // 10 Seconds ISO 8601 duration format
        } else if (priority === 'low') {
            return 'PT15S'; // 15 Seconds ISO 8601 duration format
        }
    }
    async add({v1,v2},context)
    {
        console.log('add',v1,v2);
        return Number.parseInt(v1)+Number.parseInt(v2);
    }
 
    IsApprovalDone(context) {

        if (context.itemKey==null)
            return false;

        let keys=context.itemKey.split('.');
        let stage=keys[0];

        let allItems=context.token.execution.getItems();
    
        let completed={};
        allItems.forEach(item=>{
          if (item.itemKey && item.status==='end' && item.endedAt!==null && item.type=='bpmn:UserTask' && item.itemKey.startsWith(stage+'.'))
          { 
            let team=item.itemKey.split('.')[1];
            let count=0;
            if (completed[team])
                count=completed[team];
            count++;
            completed[team]=count;
          }
        });

        console.log(completed);
        let ret=ApprovalManager.isStageApproved(stage,completed);
        console.log(ret);
        return ret;
      
    }
    async getApprovers(stage) {

        let items=[];
        let requiredTeams=ApprovalManager.getRequiredTeams(stage);
        
        for (const [team, approvers] of Object.entries(requiredTeams))
        {
            console.log(`- ${team}: ${approvers} approvers required`);
            for(let i=0;i<approvers;i++)
            {
              items.push(stage+'.'+team+'.'+(i+1))
            }
        
        }
        return items;
      
    }
    async service1(input, context) {
        console.log('appService.service1 starting...');
        let item = context.item;
        let wait=5000;
        if (input.wait)
            wait=input.wait;
        item.vars = input;
        await delay(wait, 'test');

        console.log('appDelegate service1 is now complete input:',input, 'output:','item.data',item.data);
        return {  text: 'test' };
    }
    async DummyService1(input, context) {
        console.log('appServcie.DummyService1 starting');
        context.item.data.service1Result = 'Service1Exec';
    }
}

const SAMPLE_PEOPLE = [
    { name: 'ann', groups: 'Employees', manager: 'bob', creditLimit: 2500 },
    { name: 'bob', groups: 'Managers', manager: 'carol', creditLimit: 10000 },
    { name: 'carol', groups: 'Managers', creditLimit: 25000 },
    { name: 'maya', groups: 'ClaimsAssessors', manager: 'noah', licensedIn: 'ON, QC' },
    { name: 'noah', groups: 'Senior Claims Assessors', manager: 'carol', licensedIn: 'ON, QC', creditLimit: 50000 },
    { name: 'fiona', groups: 'Finance', manager: 'carol', creditLimit: 50000 },
    { name: 'sam', groups: 'Finance', manager: 'carol', creditLimit: 5000 },
    { name: 'tom', groups: 'Technicians', knows: 'gas boiler, heat pump', licensedIn: 'TX, OK', speaks: 'English' },
    { name: 'rosa', groups: 'Technicians', knows: 'gas boiler', licensedIn: 'TX', speaks: 'English, Spanish' },
];
export {AppServices}
