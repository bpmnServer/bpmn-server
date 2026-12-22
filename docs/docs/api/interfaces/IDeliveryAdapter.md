[bpmn-server](../readme.md) / IDeliveryAdapter

# Interface: IDeliveryAdapter

How an entry is delivered, by its adapter's name (`connector`, `webhook`, `email`, a queue's): an add-on's, or a package that adds one.

## Table of contents

### Properties

- [name](IDeliveryAdapter.md#name)

### Methods

- [deliver](IDeliveryAdapter.md#deliver)

## Properties

### name

• **name**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:189](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L189)

## Methods

### deliver

▸ **deliver**(`entry`, `context`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `entry` | `Object` |
| `entry.id` | `string` |
| `entry.key?` | `string` |
| `entry.kind` | `string` |
| `entry.target` | `string` |
| `entry.payload` | `any` |
| `entry.headers?` | `Record`\<`string`, `string`\> |
| `context` | `Object` |
| `context.server` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:190](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L190)
