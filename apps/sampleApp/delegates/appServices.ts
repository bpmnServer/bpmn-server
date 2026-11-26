/**
 * The application's services: what a service task calls by name (`camunda:delegateExpression="greet"`, or `appServices.add(...)`
 * in a script or an expression). Each takes the task's input (its input parameters, as one object) and the context, and answers
 * what is stored as the task's result. Replace these with the calls your own models make; the connectors folder's element
 * templates (Echo, Add two numbers) offer two of them in the model editor.
 *
 * A call that fails the way a model expects answers `{ bpmnError: '<code>' }`: the task raises that BPMN error, which a boundary
 * error event can catch (see recordLeave).
 */
class AppServices {
    appDelegate;
    constructor(delegate) {
        this.appDelegate = delegate;
    }

    /** Hello.bpmn's Greet task: input { name }, the result stored as data.greeting. */
    async greet({ name }, context) {
        return `Hello ${name || 'there'}, from ${context.instance?.name ?? context.item?.token?.execution?.name}`;
    }

    /**
     * Leave Application's Record the leave: HR's system keeps the approved leave and answers its id. Here it is the
     * log; put your HR system's call here. A request it refuses is the BPMN error RecordFailed, which the model catches.
     */
    async recordLeave({ requester, LeaveType, StartDate, EndDate, days }, context) {
        if (!requester || !(days > 0))
            return { bpmnError: 'RecordFailed' };
        const recordId = `LV-${Date.now()}`;
        console.log(`leave recorded: ${recordId} ${requester} ${LeaveType} ${StartDate} to ${EndDate} (${days} days)`);
        return { recordId };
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

    /** The Echo element template: copies its input to data.echo, a quick way to see a service run. */
    async echo(input, context) {
        console.log('service echo - input', input);
        context.item.data['echo'] = input;
        return input;
    }

    /** The "Add two numbers" element template: input { v1, v2 }, the sum is the result. */
    async add({ v1, v2 }, context) {
        console.log('add', v1, v2);
        return Number.parseInt(v1) + Number.parseInt(v2);
    }
}
export { AppServices }
