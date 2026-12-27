# Showing a field only when it has something to show

A form shows the fields its task needs. Some of them are only there to be read: what the employee asked for, shown to
the manager who decides. Say a field is **read-only** with the rule that already exists (`readonly`), and say **when it
is there** with `owf:showIf`. This page is the reference for `owf:showIf`, a field shown on a condition:

```xml
<camunda:formField id="reason" label="Reason given" type="string" owf:showIf="data.reason">
  <camunda:validation><camunda:constraint name="readonly" /></camunda:validation>
</camunda:formField>
```

The field shows the case's value, can't be changed (the value may be sent back), and **when the case has no reason
the field is not there at all**: no label, no empty box, no mention of it in the form the API gives. See
[Form rules](form-rules.md) for `readonly` and the other rules.

## The condition

`owf:showIf` is read from the case's data, the values the person may read. The field is there when it is true.

| Written | The field is there when |
|---|---|
| `data.reason` | the case has a value: not missing, `null`, empty text or an empty list (`0` and `false` are values) |
| `data.kind == 'sick'`, `!=` | the value is (or is not) that text, number, `true`, `false` or `null` |
| `data.days > 5`, `<`, `<=`, `>=` | the number compares so (text from a drawn form counts as a number) |
| `data.a && data.b`, `data.a \|\| data.b`, `!data.a`, `( … )` | the parts join so |

Paths start with `data` (the case) or `assignee` (who the task is given to). Nothing is run: it is read as written, no
script.

- A field that is not there is **not required**: its `required` rule is not asked, and a value sent for it is not
  checked. A form can send the value that makes it there (`kind=other` and `note` together).
- A start form has no case yet, so a condition on `data` is read against nothing: use it on user tasks.
- `GET /models/{name}/elements/{id}` describes the model: every field, with its `showIf`. A task or a startable
  process shows only the fields that are there, with their `showIf` too, for a client that shows them as the person fills
  the form in.
- A condition that does not parse is a model's mistake: `verifyModel` reports `field-showif`; at run time the field is shown,
  as if it had no condition.

Nothing new is stored. The model editor reads and keeps `owf:showIf` on a form field.
