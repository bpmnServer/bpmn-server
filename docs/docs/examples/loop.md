# Multi-instance tasks (loops)

![Using Modeler](../images/bb-multi-instance.PNG){align=left}

```xml
<bpmn:scriptTask id="scriptTask" name="Script Task">
  <bpmn:multiInstanceLoopCharacteristics isSequential="true"
    camunda:collection="$(data.records)" />
  <bpmn:script><![CDATA[this.log('testing from the inside: ' + this.itemKey);]]></bpmn:script>
</bpmn:scriptTask>
```

<div style="clear:both"></div>

Any task, or a sub-process, can be **multi-instance**: it runs once for each value of a collection, one after the
other (`isSequential="true"`) or all at once (parallel, the default). Each run is an item of its own, with its own
data.

The example, `multi-inst.bpmn`, holds a vote in each department:

- **Get Departments List**, a script task, sets the list: `item.data.departments = ["IT", "HR", "Billing"]`.
- **Department**, a sub-process, is multi-instance over that list, and parallel, so every department can vote at any
  time. Inside it, **Prepare for a vote** (a script task), then **Vote**, a user task with a form (`vote`, a boolean,
  and `additionalInformation`).
- Once every department has voted, **Summerize Votes**, outside the sub-process, reads the results.

![Design](loop-design.png)

## The loop's collection

- `camunda:collection` is an array: it says how many runs there are.
- Each value of the collection is its run's **key**, `itemKey` on each item of that run: `IT`, `HR`, `Billing`.

![Design](loop-inst.png)

## Its data

Each run keeps its own data, under the loop's id and its key. For a sub-process, every element inside it shares that
run's data. After the three votes, the case's data is:

```js
{
  departments: ['IT', 'HR', 'Billing'],
  department: {
    IT: { scriptLog: 'added by script event,key:IT', vote: true },
    HR: { scriptLog: 'added by script event,key:HR', vote: false },
    Billing: { scriptLog: 'added by script event,key:Billing', vote: true }
  }
}
```

(`scriptLog` is set by Vote's start listener: `item.data.scriptLog = 'added by script event,key:' + item.itemKey`.)

Inside a run, `item.data` is that run's data: in the HR run, `item.data.vote` is HR's vote.

**Summerize Votes** is outside the sub-process, so its `item.data` is the case's:

```js
Object.keys(item.data.department).forEach(key => {
    console.log('Vote for:', key, item.data.department[key].vote);
});
```

prints:

```
Vote for: IT true
Vote for: HR false
Vote for: Billing true
```

## Finding the runs

**While the case runs**, in a script or a listener, the case's items:

```js
item.token.execution.getItems().filter(itm => itm.elementId == 'Activity_vote').forEach(voteItem => {
    console.log('vote item', voteItem.seq, 'dept:', voteItem.itemKey, 'vote:', voteItem.data.vote);
});
```

**From outside**, such as a batch job, with the API. Every call says who it acts for:

```ts
const items = await api.data.findItems({ id: instanceId, 'items.elementId': 'Activity_vote' }, user);
items.forEach(voteItem => console.log('dept:', voteItem.itemKey, 'vote:', voteItem.data.vote));

// one run, by its key
const [hr] = await api.data.findItems({ id: instanceId, 'items.elementId': 'Activity_vote', 'items.itemKey': 'HR' }, user);
```

## Standard loop

A multi-instance task has its collection when it starts. A **standard loop** repeats its step instead: while its loop
condition holds (`bpmn:loopCondition`, tested after each round), at most `loopMaximum` times, or until a script calls
`end()`. Its rounds work on the case's data, so the condition reads what a round set (since 3.8; before, the condition was
not read and each round had data of its own):

```xml
<bpmn:scriptTask id="Retry" scriptFormat="JavaScript">
  <bpmn:standardLoopCharacteristics loopMaximum="5">
    <bpmn:loopCondition>${data.status != 'ok'}</bpmn:loopCondition>
  </bpmn:standardLoopCharacteristics>
  <bpmn:script>data.tries = (data.tries || 0) + 1; data.status = data.tries < 3 ? 'busy' : 'ok';</bpmn:script>
</bpmn:scriptTask>
```

This one runs three times, and the case goes on with `data.tries` 3.

A loop with no condition and no maximum repeats until a script ends it:

![alt text](standard%20loop%201.png)

```ts
this.token.loop.end();
```

called inside the task: its script, or a listener such as its end listener.

`end()` works on a parallel or sequential multi-instance task too, called by a round's script or listener: when that
round ends, the rounds still waiting are cancelled and the process goes on, as when a completion condition holds.
`Standard Loop.bpmn` does so: a user task for each of A, B and C, whose end listener calls `this.token.loop.end()` once
two rounds are done.

![alt text](standard%20loop%202.png)

## Models to look at

`apps/testSampleApp/processes/multi-inst.bpmn` (the vote), `loop.bpmn` (sequential and parallel tasks, and a
multi-instance sub-process), `loop1.bpmn` (a loop inside a loop: keys `1.1`, `1.2`, ...) and `Standard Loop.bpmn`, each
with its `.feature`.
