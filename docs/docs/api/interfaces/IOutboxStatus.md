[bpmn-server](../readme.md) / IOutboxStatus

# Interface: IOutboxStatus

## Table of contents

### Properties

- [key](IOutboxStatus.md#key)
- [instanceId](IOutboxStatus.md#instanceid)
- [kind](IOutboxStatus.md#kind)
- [status](IOutboxStatus.md#status)
- [attempts](IOutboxStatus.md#attempts)
- [nextAt](IOutboxStatus.md#nextat)
- [lastError](IOutboxStatus.md#lasterror)
- [sentAt](IOutboxStatus.md#sentat)
- [updatedAt](IOutboxStatus.md#updatedat)
- [correlationId](IOutboxStatus.md#correlationid)

## Properties

### key

• **key**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L20)

___

### instanceId

• **instanceId**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:21](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L21)

___

### kind

• **kind**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:22](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L22)

___

### status

• **status**: [`OutboxStatus`](../readme.md#outboxstatus)

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:23](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L23)

___

### attempts

• **attempts**: `number`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L24)

___

### nextAt

• **nextAt**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:25](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L25)

___

### lastError

• `Optional` **lastError**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L26)

___

### sentAt

• `Optional` **sentAt**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:27](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L27)

___

### updatedAt

• **updatedAt**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:28](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L28)

___

### correlationId

• `Optional` **correlationId**: `string`

the request the entry was made in (its correlation id): to find it in the logs

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L30)
