# Handoffs: sending a person to one page of OWF

An application that runs OWF beside it signs its people in and keeps their sessions. When it wants a person to work in
one of OWF's own pages (a task's form or a process's start form, drawn from the model, with its lists, lookups and rules, or a case, with its diagram and Simulate),
it **hands them off**:
its back end asks OWF for a one-visit link, and the person's browser opens it. They are not asked to sign in again, and
the link opens that page and nothing else.

Handoffs are for an application that calls OWF as a server of its own ([remote](integration/integration-guide.md#b-remote-your-application-calls-a-running-server)).
When the application runs bpmn-web inside its own server with a user manager, OWF issues no credentials of its own:
`POST /api/v3/handoffs` answers `409 TOKENS_ELSEWHERE`, and the workflow pages already know the person from the
application's session.

```
person's browser            the application (back end)                 OWF
  open this task   ----->   POST /api/v3/handoffs   (service key)  ->  a link for ann, task 7
                   <-----   302 to the link
  GET the link     ------------------------------------------------>   spent; a short session for that one task
                   <------------------------------------------------   the form, no menu
  submit the form  ------------------------------------------------>   completed as ann: the model's rules apply
                   <------------------------------------------------   302 to returnTo (the application)
```

## Asking for a handoff

`POST /api/v3/handoffs`, with the service key (`x-api-key`):

```json
{ "userName": "ann", "groups": ["Employee"], "page": { "type": "task", "id": "4d89d791-…" },
  "returnTo": "https://hr.example.com/hr/assignments", "minutes": 1 }
```

or a case (see [A case in a frame](#a-case-in-a-frame)):

```json
{ "userName": "ann", "groups": ["Employee"], "page": { "type": "instance", "id": "b1c2…" },
  "returnTo": "https://hr.example.com/hr/cases" }
```

or, for a process's start form:

```json
{ "userName": "ann", "groups": ["Employee"], "page": { "type": "start", "process": "Leave Application", "startNodeId": "Begin" },
  "returnTo": "https://hr.example.com/hr/start" }
```

Answer `201`: `{ "handoff": "bph_…", "url": "https://owf.example.com/owf/task/4d89d791-…?handoff=bph_…", "expiresAt": "…",
"userName": "ann", "page": { "type": "task", "id": "4d89d791-…" } }`. Send the person's browser to `url`.

- **Who it is for:** `userName` and `groups`, as for a [token](api-v3.md#post-tokens): the groups the application gives
  them, never `SYSTEM`, `ADMIN` or `DESIGNER`.
- **Which page:** a task (`{ "type": "task", "id" }`), a case (`{ "type": "instance", "id" }`), or a process's start form (`{ "type": "start", "process",
  "startNodeId" }`: the start event, or the first the person may use). The form must be OWF's: a task or a start event whose
  model names the application's own form (`camunda:formKey`) is the application's to open: the link answers 409. A start
  form for a process the person may not start is refused when it is opened (403), as it is in
  `GET /api/v3/processes/startable`.
- **Its look:** `stylesheet`, the application's own, as above (optional).
- **Where they go when done:** `returnTo`, an `http`/`https` address (the application's) or a path. A start form adds
  `?instance=<id>`, the case that was made. None: a page that says it is done.
- **How long:** `minutes`, default 1, at most 5. The link is **spent by its first visit**, whoever makes it.

| Refused | When |
|---|---|
| `400 BAD_USER`, `BAD_GROUPS` | no `userName`, or `groups` is not a list of names |
| `400 BAD_PAGE` | `page` is not one of the three |
| `400 BAD_RETURN`, `BAD_STYLESHEET` | `returnTo` is not an `http`/`https` address or a path; `stylesheet` is not an address on `returnTo`'s site |
| `400 BAD_MINUTES` | `minutes` is not from 1 to 5 |
| `403 GROUP_REFUSED` | `groups` has `SYSTEM`, `ADMIN` or `DESIGNER` |
| `403 SERVICE_KEY_REQUIRED` | the call is not made with the service key |
| `409 TOKENS_ELSEWHERE` | the application signs people in with a user manager (above) |

Opening the link, the page refuses (a page, not JSON): `403` when the link has been used or has expired, or the task
or case is not there or not the person's, or the person may not start the process; `409` when the task or the start
event names the application's own form (`camunda:formKey`).

With `bpmn-client`'s `BPMNClient3` (the application's side):

```ts
const service = new BPMNClient3({ url: process.env.OWF_URL, apiKey: process.env.OWF_SERVICE_KEY });
const { url } = await service.handoffs.task('ann', ['Employee'], task.id, { returnTo: 'https://hr.example.com/hr/' });
// or a case: service.handoffs.instance('ann', ['Employee'], instanceId, { returnTo })
// or a start form: service.handoffs.start('ann', ['Employee'], 'Leave Application', { startNodeId: 'Begin', returnTo })
response.redirect(url);
```

## What the link opens

`/owf/task/<id>` is a task's form and `/owf/start/<process>` a process's start form, with no menu, for that person, as the
pages draw them, with their choices (`<owf:list>`, `<owf:lookup>`). Opening the link gives the browser a short session (15
minutes) that holds the person, that one page and `returnTo`; it opens that page, its choices and its submit, and **nothing
else** of OWF: the dashboards, the editor, the API and every other page ask for a sign-in or refuse. Submitting ends the session.

The page is a clean, light page of its own: no OWF header and no menu, a label above each field, the model's instructions in a
callout above the form. A task's page names the task and **which case it is** (the case's label), and shows neither the item's
id nor the case's data.

**Its look is the application's.** Give the handoff a `stylesheet`: an `http` or `https` address on **the same site as
`returnTo`** (the application's own, so it must be given with an address, not a path). The page loads it after its own, and it styles
`body.embed` (its colours, font, buttons and fields) so the page looks like the application's:

```json
{ "userName": "ann", "groups": ["Employee"], "page": { "type": "task", "id": "4d89d791-…" },
  "returnTo": "https://hr.example.com/hr/todo", "stylesheet": "https://hr.example.com/hr/owf-theme.css" }
```

OWF's own `embed.css` (a neutral light page) is what shows without one. The body has the classes `framed embed`; the classes of
the page's parts are `owf-instructions`, `owf-case-label` and `owf-confirmation`.

A task is completed through the same operations as `POST /api/v3/tasks/{id}/complete`, and a process is started as
`POST /api/v3/processes/{name}/start`, as that person: their part in the task or their lane, the case's security policy and
the form's rules apply, and a refused form says why.

## A case in a frame

`/owf/instance/<id>` is the case's page as OWF's own instance page draws it, for the person the application signed in: the
**diagram** and **Simulate** (with its close-ups and Show details), the **Rationale** by step and the **items**. It is meant for a
frame (`<iframe src="url">`) of the application, so a person sees the case without leaving it. It is read-only, and it is an end
user's page, not the page of someone who works on the models:

| Shown to the person | Not shown |
|---|---|
| The diagram, its steps numbered, Simulate | Tokens (Show tokens) |
| The Rationale by step, the items (who has each, its status) | Logs, an item's error detail |
| Its data, as the case's security policy lets *them* read it: the case's, each item's, each step's | Actions on an item (Execute, Assign, Retry, Force) and the links to OWF's pages |
| | The model report, who may do what (Access), the notifications |

- **Its data is the policy's.** The person reads of the case's data what the policy's `data` says (all, what its forms entered, or
  named paths). The same filter is applied to each item's data and to each step of the Rationale. When they may not read all of
  it, a step also loses the values its decisions read (which flow was taken is still said). Without security policies the case is
  seen as any person sees it through `GET /api/v3/instances/{id}`.
- **A case seen as a line** (`see: summary`) is that line, and the tasks they completed in it, with no diagram. One they may not
  see at all is refused (403).
- **Simulate's close-ups** read the model (its flows, forms and conditions) to draw their cards, so the model's source is in the
  page the person's browser gets (it is not shown as a report). Do not give this page for a case whose model its people should
  not be able to read.
- **The frame.** OWF's other pages keep `X-Frame-Options` (a frame of their own site only). This one is allowed in a frame of the
  **origin of `returnTo`** (`Content-Security-Policy: frame-ancestors 'self' <origin>`), the address the service key gave with the
  handoff; with no `returnTo` it can not be framed. The browser must send OWF's session cookie from inside the frame: that
  holds when the application and OWF are on **one site** (the same host name or a parent domain, any port), not across two sites
  (`localhost` and `127.0.0.1` are two). The cookie is SameSite=Lax. A browser keeps cookies by host, not port: when the
  application and OWF run on one machine, reach them by the same host name (`localhost`) with session cookies of
  different names, as the HR demo does (`hr.sid` and OWF's own).
- **How long.** The session lasts 15 minutes. The application asks for a fresh handoff each time it draws the frame.

## Not yet

Pages other than a task's, a start form and a case: a list of a person's work and a list of their cases are not handoff pages yet, so the
application draws those two lines from API v3 and each opens one of the three pages.

The working example is `hrdemo2` (`server/owf.js`) beside `sampleApp2`, in the separate `owf-integration-demo` repository. OWF's pages are
the application's screens for a task, a start form and a case: the application does not build its own.
