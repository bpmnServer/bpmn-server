# Documentation, instructions and confirmation

A model's documentation says three things to the people who work with it:

| Part | For | Used by |
|---|---|---|
| the documentation | what the process or the task *is*, and detailed help | the [process guide](process-guide.md), the API |
| **Instructions** | what to do *before*: what the person is about to do | the API, for an application to show above the form |
| **Confirmation** | what happened *after*, and what comes next | the API, in the answer of a successful start or completion |

Documentation explains. Instructions guide. Confirmation acknowledges. [Labels](labels.md) identify.

There is nothing new in the model: it is the one `bpmn:documentation` element every element already has, written in
Markdown. Two reserved headings, `## Instructions` and `## Confirmation`, start the last two parts. Everything before
the first of them is the documentation. All three parts are optional, and documentation written without the
headings is read exactly as it always was.

```xml
<bpmn:userTask id="ApproveVacation" name="Manager Approval"
    owf:label="Vacation: ${data.employeeName}" owf:endLabel="Reviewed by ${completedBy}">
  <bpmn:documentation><![CDATA[
Review vacation requests according to the company vacation policy.
## Instructions
Review the vacation request submitted by **${data.employeeName}**.
Verify the available vacation balance before approving or rejecting the request.
## Confirmation
Your decision has been recorded as **${data.decision}**.
The employee will be notified of your decision.
  ]]></bpmn:documentation>
</bpmn:userTask>
```

## Where they apply

| Element | Documentation | Instructions | Confirmation |
|---|:-:|:-:|:-:|
| Process | yes | | |
| Start event | yes | yes | yes |
| User task | yes | yes | yes |
| Any other element | yes | | |

On any other element the headings are just text of the documentation (the model check says so). The section a heading
starts runs to the next reserved heading; other headings, and a reserved heading inside a code fence, stay where they are.

## Placeholders

Instructions and confirmation may hold `${path}` placeholders, read with the same safe data paths as a label (own
fields only, never anything internal):

| Placeholder | Is |
|---|---|
| `${data.employeeName}` | a value of the case's data (`data.customer.name` for a nested one) |
| `${assignee}` | who the task is given to |
| `${completedBy}` | who completed it (the person who started it, in a start event's confirmation) |

- **Instructions** are filled in before the person acts, from the case's data as they may read it. A start event's have
  no case yet: only the person is known.
- **Confirmation** is filled in after the action succeeded, from the data the action resulted in, again as the person may
  read it. It is never made when the action fails.
- A value that is not there is left out, never `undefined` and never the placeholder; the Markdown around it stays as it is.
- Placeholders are data paths, not scripts: nothing is evaluated.
- With [security policies](security.md), only the data the person may read is used: a field they may not read is left out.
- The general documentation is shown as written: it is not filled in.

A confirmation describes what the person did and what comes next. It is written in the model, so keep it to what the
model always does; it is not computed from what the case did afterwards.

## Checking a model

`verifyModel` checks the placeholders of Instructions and Confirmation: each must be a data path starting with `data`,
`assignee` or `completedBy` (`documentation-placeholder`, an error); a reserved heading written twice is read as one
(`documentation-section-twice`), and one on an element that has no instructions is documentation
(`documentation-section-ignored`), both warnings. This is the engine's own check, and does not depend on the Labels add-on.

## In OWF's own pages

The pages bpmn-web draws show them, so an application that uses them has them with nothing to build:

- the **Instructions** above the start form (the start page, the page an application hands a person to) and above a task's form;
- the **Confirmation** once, at the top of the page the person lands on after the start or the completion.

Both are Markdown made into HTML by bpmn-web (`routes/markdown.ts`). What the case holds can't add a tag: every
character is escaped first, and only paragraphs, headings, lists, **bold**, *italic*, `code` and links (web and mail
addresses only) are turned back into markup. An application that draws its own pages gets the same texts from API v3,
below, as Markdown to show as it likes.

## In API v3

The same content is available to the application, as Markdown, to present as it likes:

| Call | Gives |
|---|---|
| `GET /processes/startable` | each start event's `documentation` and its `instructions` |
| `GET /tasks/{id}` | the task's `documentation` and its `instructions`, filled in from the case |
| `POST /processes/{name}/start` | the start event's `confirmation`, in the answer |
| `POST /tasks/{id}/complete` | the task's `confirmation`, in the answer |
| `GET /models/{name}/elements/{id}` | `documentation`, `instructions` and `confirmation` as written, placeholders not filled in |

A part the model did not write is absent. The answer to a failed call has no confirmation. The completion label
(`owf:endLabel`) stays what identifies the finished item in the case history.

Values are put in as text: a host that shows the Markdown as HTML escapes it as it does any text it did not write.

`documentationOf`, `fillDocumentation`, `parseDocumentation` and `documentationProblems` (bpmn-server's
`engine/Documentation.ts`) are what the API, the model check and, later, the editor and the UI components use.
