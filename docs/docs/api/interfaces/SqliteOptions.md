[bpmn-server](../readme.md) / SqliteOptions

# Interface: SqliteOptions

## Table of contents

### Properties

- [busyTimeout](SqliteOptions.md#busytimeout)

## Properties

### busyTimeout

• `Optional` **busyTimeout**: `number`

How long a write waits for another connection's (another server's) write to end, in ms; default 5000.

#### Defined in

[packages/bpmn-server/src/datastore/SqliteDocumentStore.ts:9](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/SqliteDocumentStore.ts#L9)
