# Revise a model with running cases

With `SAVE_SOURCE=true` (in the application's `.env`, before it starts), each case keeps the model it started with,
so a corrected model does not reach the cases already running. `engine.upgradeRunning` moves them onto the model as
it is saved now, and leaves alone those it cannot.

1. Save a model **Plan**: **Start → Review (user task) → Record (script task) → End**, the script `data.version = 1;`.
2. Start **Plan** twice. Leave one case at **Review** and complete the other: its data has `version: 1`.
3. Change the script to `data.version = 2;` and save, keeping **Review** and its id. The **History** tab's
   **Compare** shows the script's change.
4. From your application, preview the move:

    ```ts
    const report = await server.engine.upgradeRunning(['Plan'], { dryRun: true });
    console.dir(report, { depth: null });
    ```

    The waiting case is `would-upgrade`. Had the new model removed **Review**, where it waits, it would be `stranded`
    (left on its model, with the steps it is on); put the element back before you go on. The ended case is `ended`.

5. Move them: `await server.engine.upgradeRunning(['Plan'])` reports `upgraded`. Complete **Review** on the waiting
   case: its script now sets `version: 2`. The case that ended still has `version: 1`.

The other outcomes: `current` (already on the saved model), `busy` (locked by a server working on it) and `failed`,
each with its `detail`; a model with no saved source, or with errors, is `refused` as a whole.

See [Where models, tests and history are kept](../modeler.md#where-models-tests-and-history-are-kept), and the
engine's cases, [upgrade-running.test.mjs](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/test/upgrade-running.test.mjs).
