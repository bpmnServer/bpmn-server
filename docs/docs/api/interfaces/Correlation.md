[bpmn-server](../readme.md) / Correlation

# Interface: Correlation

## Table of contents

### Properties

- [id](Correlation.md#id)
- [traceId](Correlation.md#traceid)
- [spanId](Correlation.md#spanid)
- [parentSpanId](Correlation.md#parentspanid)
- [from](Correlation.md#from)

## Properties

### id

• **id**: `string`

What is shown and logged: the trace id, or the caller's `X-Correlation-Id`.

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:16](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L16)

___

### traceId

• **traceId**: `string`

32 hex characters: the trace id sent on as `traceparent`.

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L18)

___

### spanId

• **spanId**: `string`

This hop's own span.

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L20)

___

### parentSpanId

• `Optional` **parentSpanId**: `string`

The caller's span, when it sent a `traceparent`.

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:22](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L22)

___

### from

• **from**: ``"traceparent"`` \| ``"header"`` \| ``"generated"``

Where it came from: the caller's `traceparent`, its `X-Correlation-Id`, or made here.

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L24)
