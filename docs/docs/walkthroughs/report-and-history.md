# Review a model with Report and History

Open **Leave Application** in the sample application (`npx bpmn-server init owf-app --sample`), or model **Start → Review (user task) → End** in a local one.

## The report

1. Open the **Report** tab. Find the user task under its process, with its settings and its outgoing flow. In
   **Leave Application**, the reminder timer is listed under the task it is attached to.
2. Click the task's id in the report: it is selected on the diagram. **Print** saves the report as a PDF.
3. Start a case, and open **Model report** on the case's page: the model as that case runs it. To keep each case on
   the model it started with through later edits, set `SAVE_SOURCE=true` before starting it.

## A change and a move, compared

1. Save the model. Rename the user task **Check request**, keeping its id, and save again.
2. In the **History** tab, tick the two versions and click **Compare**. The report's lines show the old and the new
   name under the same element, and the newer diagram marks the task **M**, in amber (changed).
3. Move the same task on the diagram, changing nothing else. Tick the latest version and **Current** (the editor's
   model, unsaved changes included) and compare again: the move is listed apart, under **moved or resized**, and the
   task is marked **M** in grey. A move changes nothing in the report's text.

See [Report](../modeler.md#report), [History](../modeler.md#history), and
[Revise a model with running cases](revise-running-model.md).
