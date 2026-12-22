# Load a client through a data object

A data object connected to an element is loaded by the application when the element runs, and kept in the case's
data. Use a local application (`npx bpmn-server init`). Add this method to the delegate's class in
`src/appDelegate.ts` (`delegates/appDelegate.ts` in an application made with `--sample`); the two fields stand for a client record a real application would look up by its id:

```ts
async loadDataObject(name: string, item: Item) {
    if (name === 'client' && item.data.clientId === 'C-1')
        return { id: 'C-1', tier: 'gold' };
    return null;
}
```

1. Model **Start → Price order (script task) → Review (user task) → End**.
2. Draw a data object, name it `client`, and connect **Start** to it with a data association. Select the data
   object: its properties show **In the instance data** `data.client`, and **Start** under **Loaded when these run**.
3. In **Price order**, write `data.discount = data.client?.tier === 'gold' ? 10 : 0;`.
4. Start the model with `{"clientId":"C-1"}`. At **Review**, look at the case's data: `client: { id: 'C-1', tier: 'gold' }`
   and `discount: 10`. Complete **Review**: both are still there.

The association says when bpmn-server asks the delegate. What it loads is a copy kept with the case; the
application keeps the record itself. A delegate with no `loadDataObject` is reported by the model check
(`no-data-object-loader`).

See [Data objects](../data-objects.md), and the engine's test of loading and saving them,
[data-objects.test.mjs](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/test/data-objects.test.mjs).
