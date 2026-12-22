[bpmn-server](../readme.md) / IInstanceFlags

# Interface: IInstanceFlags

An instance's own settings, given to engine.start (options.flags) and saved with it; unset, the data store's apply.

## Table of contents

### Properties

- [stubbed](IInstanceFlags.md#stubbed)
- [savePoints](IInstanceFlags.md#savepoints)
- [saveLogs](IInstanceFlags.md#savelogs)
- [only](IInstanceFlags.md#only)

## Properties

### stubbed

• `Optional` **stubbed**: `string`[]

Services a test stubbed for this instance: they stay uncalled if it outlives the test.

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:87](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L87)

___

### savePoints

• `Optional` **savePoints**: `boolean`

a save point at each save, so engine.restart can go back to any of its items (dataStore.enableSavePoints)

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:89](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L89)

___

### saveLogs

• `Optional` **saveLogs**: `boolean`

its log lines kept and saved (dataStore.saveLogs)

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:91](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L91)

___

### only

• `Optional` **only**: `string`

the one element it runs: started at it (engine.start's startNodeId), it ends when that element is done

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:93](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L93)
