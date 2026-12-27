[bpmn-server](../readme.md) / IStuckJoin

# Interface: IStuckJoin

An instance held at joins that nothing can reach any more.

## Table of contents

### Properties

- [instanceId](IStuckJoin.md#instanceid)
- [name](IStuckJoin.md#name)
- [joins](IStuckJoin.md#joins)

## Properties

### instanceId

• **instanceId**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:167](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L167)

___

### name

• **name**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:168](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L168)

___

### joins

• **joins**: \{ `elementId`: `string` ; `name?`: `string` ; `since?`: `Date`  }[]

the joins waiting: each gateway, its name, since when

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:170](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L170)
