[bpmn-server](../readme.md) / IPlaygroundRequest

# Interface: IPlaygroundRequest

## Table of contents

### Properties

- [expression](IPlaygroundRequest.md#expression)
- [language](IPlaygroundRequest.md#language)
- [kind](IPlaygroundRequest.md#kind)
- [data](IPlaygroundRequest.md#data)
- [instance](IPlaygroundRequest.md#instance)
- [itemId](IPlaygroundRequest.md#itemid)
- [timeLimit](IPlaygroundRequest.md#timelimit)

## Properties

### expression

• **expression**: `string`

the expression (`data.days > 5`, `=days > 5`) or the script's statements

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:19](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L19)

___

### language

• `Optional` **language**: ``"javascript"`` \| ``"feel"``

'javascript' (the default) or 'feel'; an expression starting with = is FEEL

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:21](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L21)

___

### kind

• `Optional` **kind**: ``"expression"`` \| ``"script"``

'expression' (its value) or 'script' (statements: what they change); FEEL has expressions only

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:23](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L23)

___

### data

• `Optional` **data**: `Record`\<`string`, `any`\>

the data: with no case, all of it; with a case, a working copy of its data to use in place of the stored one
 (what earlier scripts changed there), the case giving the place (its step's scope)

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L26)

___

### instance

• `Optional` **instance**: `any`

a case (an instance as the data store reads it): its data, or one of its items'

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:28](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L28)

___

### itemId

• `Optional` **itemId**: `string`

an item of the case: its scope's names

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L30)

___

### timeLimit

• `Optional` **timeLimit**: `number`

milliseconds JavaScript may run (default 500)

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L32)
