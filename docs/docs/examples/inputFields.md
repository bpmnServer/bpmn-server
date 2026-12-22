# Form fields on a user task

A user task can carry a form: the fields the person fills in to complete it. The fields are part of the model, so the
Workbench, the application's own screens and the API all see the same form.

![Form fields in the editor](../images/bb-form.PNG){align=left}

<div style="clear:both"></div>

```xml
<bpmn:userTask id="task_Buy" name="Buy" camunda:assignee="$(this.userId)">
  <bpmn:extensionElements>
    <camunda:formData>
      <camunda:formField id="needsRepairs" label="Repairs Required?" type="enum" defaultValue="No">
        <camunda:value id="Yes" name="Yes" />
        <camunda:value id="No" name="No" />
      </camunda:formField>
      <camunda:formField id="needsCleaning" label="Cleaning Required?" type="enum" defaultValue="No">
        <camunda:value id="Yes" name="Yes" />
        <camunda:value id="No" name="No" />
      </camunda:formField>
    </camunda:formData>
  </bpmn:extensionElements>
</bpmn:userTask>
```

Each field has an `id`, which is the name it is stored under in the case's data, a `label` shown to the person, and a
`type`: `string`, `long`, `boolean`, `date`, `enum`. An `enum` lists its choices (`camunda:value`), and `defaultValue`
is what the form shows first.

## What the fields are for

- **The Workbench draws the form** from them, and writes what the person enters into the case's data.
- **The model's gateways and scripts read those values**: a field `needsCleaning` is `data.needsCleaning`
  afterwards.
- **An application's own screens** get the fields from the API (`GET /api/v3/tasks/{id}` answers the task with its
  `form`), so it can draw its own form and still send back what the model expects.

## Rules on a field

A field can be required, have a range, or be held to a list of choices. The server checks what is submitted against
those rules, so a form cannot be bypassed by calling the API directly: see [Form rules](../form-rules.md).

A field's choices can also come from a source rather than being written into the model: a drop-down or a search over
the application's own data. See [Lists and lookups in forms](../form-lookups.md).

## An application drawing its own form

An application that has its own screens reads the task's fields from the API and draws the form itself, sending back
the values under the same ids. The model stays the one place the fields are defined.

Or the model names the application's own page instead of fields (`camunda:formKey="/forms/assignment"`, a path on the
same host or a full URL): OWF sends the person there, with identifiers only (`?instance=&item=` for a task), and the
page reads and completes the task through API v3, as the person. A task list's `GET /api/v3/tasks` gives each task
its `form.formKey`. See [Your own forms](../integration/integration-guide.md#a9-your-own-forms-optional).

## Models to look at

`apps/testSampleApp/processes/Buy Used Car.bpmn` has the form above on its Buy task (it asks whether the car needs
repairs or cleaning), and
[Example: Buy Used Car](buy-used-car.md) fills it in three different ways.
