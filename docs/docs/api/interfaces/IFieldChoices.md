[bpmn-server](../readme.md) / IFieldChoices

# Interface: IFieldChoices

A form field's choices, asked as the form is filled (a list, a lookup): an add-on's; null when the field has none it knows.

## Table of contents

### Properties

- [name](IFieldChoices.md#name)

### Methods

- [choices](IFieldChoices.md#choices)

## Properties

### name

• **name**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:142](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L142)

## Methods

### choices

▸ **choices**(`server`, `field`, `criteria`, `context`): `any`[] \| `Promise`\<`any`[]\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `field` | `any` |
| `criteria` | `Record`\<`string`, `any`\> |
| `context` | `Record`\<`string`, `any`\> |

#### Returns

`any`[] \| `Promise`\<`any`[]\>

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:143](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L143)
