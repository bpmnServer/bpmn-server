[bpmn-server](../readme.md) / IAddOnDecisionFile

# Interface: IAddOnDecisionFile

A decision file a model uses through an add-on (a policy), for the checks of what decisions read and call.

## Table of contents

### Properties

- [what](IAddOnDecisionFile.md#what)
- [file](IAddOnDecisionFile.md#file)
- [actors](IAddOnDecisionFile.md#actors)
- [calls](IAddOnDecisionFile.md#calls)

## Properties

### what

• **what**: `string`

what it is, in words: `assignment policy Approval`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:39](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L39)

___

### file

• **file**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L40)

___

### actors

• `Optional` **actors**: `boolean`

whether the actors it reads are checked against the model's (default true)

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L42)

___

### calls

• `Optional` **calls**: `boolean`

whether the functions it calls are checked against the application's contract (default true)

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:44](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L44)
