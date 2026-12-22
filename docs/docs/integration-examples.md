# Calling it from your application: C#, Python, curl

Any application that can make HTTP calls can run workflows: C#, Java, Python, Go, PHP, Ruby, or Node.js. This page
shows the same four calls in several languages, with the parts that are easy to get wrong spelled out.

```mermaid
flowchart LR
  User["Your user"] --> App["Your application<br/>(C#, Java, Python, Node.js...)"]
  App -->|"API v3: a token per user"| OWF["OmniWorkflow"]
  OWF -->|"connectors: your REST API"| App
  OWF --> Store[("Cases, tasks, history")]
```

Your application calls OmniWorkflow to start cases and work on tasks. OmniWorkflow calls your application back when a
process needs something only it knows: both directions are covered below.

The API describes itself, so you never have to guess a route:

```
GET https://your-server/api/v3/openapi.json
```

Point an OpenAPI generator at that document and you get a typed client in your own language, or read it in Postman
or Swagger UI.

The examples run the sample application's **Leave Application** (`npx bpmn-server init owf-app --sample`; the HR demo
has one too). Its name has a space, so its address is `/api/v3/processes/Leave%20Application/start`. Starting it
takes no data; its first task, **Request**, goes to the employee who started it, with the fields `LeaveType`
(`Vacation`, `Sick`, `Study`, `Parental`), `StartDate`, `EndDate` and `RequestReason`. Then **Approve** is offered to
the `Manager` group, with `approval` (`A`, `Reject`, `InformationRequired`) and `comment`.

## The two credentials

This is the part to understand before writing any code.

| | What it is | Use it for |
|---|---|---|
| **The service key** (`x-api-key`) | One key for the whole application, from its `.env` | System work: issuing tokens, delivering messages and signals |
| **A user's token** (`Authorization: Bearer ...`) | Issued per person, for `minutes` (15 by default, at most 1440, a day) | Everything a person does: starting processes, listing and completing their tasks |

**Keep the service key on your server.** It can act for any user, so it must never reach a browser or a mobile app.

```mermaid
sequenceDiagram
    autonumber
    participant P as Person
    participant App as Your application<br/>(server side)
    participant OWF as OmniWorkflow

    P->>App: signs in, your own way
    Note over App: your users, your passwords,<br/>your sessions
    App->>OWF: POST /api/v3/tokens<br/>x-api-key: the service key<br/>{ userName, groups, minutes }
    OWF-->>App: { token, expiresAt }
    Note over App: keep the token for this person,<br/>renew it before it expires
    App->>OWF: POST /api/v3/processes/Leave%20Application/start<br/>Authorization: Bearer the token
    OWF-->>App: { instance, task }
    App-->>P: your own page
```

The person never talks to OmniWorkflow, and never sees a token. Your application decides who they are; OmniWorkflow
decides what that person may do, from the models' own rules.

The usual shape: your application authenticates its own user however it already does, then asks OmniWorkflow for a
token for that person, and makes the rest of the calls with it. The models' own rules then apply: a person is only
offered the tasks they may do, and a task they may not complete is refused.

## The four calls

| | |
|---|---|
| `POST /api/v3/tokens` | A token for one of your users (service key) |
| `POST /api/v3/processes/{name}/start` | Start a process as that person |
| `GET /api/v3/tasks` | The tasks waiting for them |
| `POST /api/v3/tasks/{id}/complete` | Complete one, with its form's data |

## C# (.NET)

A small service you can drop into an ASP.NET application. It issues a token per user and set of groups, keeps it
until shortly before it expires, and makes the calls with it. The tokens are kept in a cache of their own, registered
once for the application, so they live between requests and are safe to share between them.

```csharp
using System.Collections.Concurrent;
using System.Linq;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

/// The tokens issued, by user and groups: one for the whole application (a singleton).
public sealed class OmniWorkflowTokens
{
    public ConcurrentDictionary<string, (string Token, DateTimeOffset Expires)> Kept { get; } = new();
}

public sealed class OmniWorkflow(HttpClient http, OmniWorkflowTokens tokens, string baseUrl, string serviceKey)
{
    /// A token for this user and these groups, issued when there is none and renewed a minute before it expires.
    private async Task<string> TokenFor(string userName, string[] groups)
    {
        var key = userName + "|" + string.Join(",", groups.OrderBy(g => g, StringComparer.Ordinal));
        if (tokens.Kept.TryGetValue(key, out var kept) && kept.Expires > DateTimeOffset.UtcNow.AddMinutes(1))
            return kept.Token;

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/api/v3/tokens");
        request.Headers.Add("x-api-key", serviceKey);          // the service key issues tokens
        request.Content = JsonContent.Create(new { userName, groups, minutes = 30 });

        var answer = await Send(request);
        var token = answer.GetProperty("token").GetString()!;
        tokens.Kept[key] = (token, answer.GetProperty("expiresAt").GetDateTimeOffset());
        return token;
    }

    /// A call made as this user: every call carries their token, so the models' rules apply to them.
    private async Task<JsonElement> AsUser(string userName, string[] groups, HttpMethod method, string path, object? body = null)
    {
        using var request = new HttpRequestMessage(method, $"{baseUrl}/api/v3{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await TokenFor(userName, groups));
        if (body is not null) request.Content = JsonContent.Create(body);
        return await Send(request);
    }

    private async Task<JsonElement> Send(HttpRequestMessage request)
    {
        using var response = await http.SendAsync(request);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        if (response.IsSuccessStatusCode) return json;

        // a refusal names what was wrong: { error: { code, message } }
        var error = json.GetProperty("error");
        throw new OmniWorkflowException(
            (int)response.StatusCode,
            error.GetProperty("code").GetString() ?? "ERROR",
            error.GetProperty("message").GetString() ?? "");
    }

    public Task<JsonElement> Start(string userName, string[] groups, string process, object data) =>
        AsUser(userName, groups, HttpMethod.Post, $"/processes/{Uri.EscapeDataString(process)}/start", new { data });

    public Task<JsonElement> MyTasks(string userName, string[] groups) =>
        AsUser(userName, groups, HttpMethod.Get, "/tasks?limit=50");

    public Task<JsonElement> Complete(string userName, string[] groups, string taskId, object data) =>
        AsUser(userName, groups, HttpMethod.Post, $"/tasks/{Uri.EscapeDataString(taskId)}/complete", new { data });

    /// Signing out, or a user who has left: their tokens stop working at once.
    public async Task SignOut(string userName)
    {
        foreach (var key in tokens.Kept.Keys.Where(k => k.StartsWith(userName + "|", StringComparison.Ordinal)))
            tokens.Kept.TryRemove(key, out _);
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"{baseUrl}/api/v3/tokens?userName={Uri.EscapeDataString(userName)}");
        request.Headers.Add("x-api-key", serviceKey);
        await Send(request);
    }
}

public sealed class OmniWorkflowException(int status, string code, string message)
    : Exception($"{status} {code}: {message}")
{
    public int Status { get; } = status;
    public string Code { get; } = code;
}
```

Using it from a controller:

```csharp
// an employee asks for leave: the case is started as them, and its first task, Request, comes back
var me = User.Identity!.Name!;
var started = await workflow.Start(me, ["Employee"], "Leave Application", new { });

var instanceId = started.GetProperty("instance").GetProperty("id").GetString();
var task = started.GetProperty("task");          // JSON null when the case waits for someone else

// the employee fills in Request
await workflow.Complete(me, ["Employee"], task.GetProperty("id").GetString()!,
    new { LeaveType = "Vacation", StartDate = "2026-12-01", EndDate = "2026-12-05", RequestReason = "Holiday" });

// a manager's task list, for your inbox page: Approve is there (managerName and approveTaskId are your own)
var tasks = await workflow.MyTasks(managerName, ["Manager"]);
foreach (var t in tasks.GetProperty("items").EnumerateArray())
    Console.WriteLine($"{t.GetProperty("name")} in {t.GetProperty("processName")}");

// the manager completes it, with what the form collected
await workflow.Complete(managerName, ["Manager"], approveTaskId, new { approval = "A", comment = "Enjoy" });
```

A person's groups are part of the token: the same person with other groups gets a token of its own.

Register it once:

```csharp
builder.Services.AddSingleton<OmniWorkflowTokens>();
builder.Services.AddHttpClient<OmniWorkflow>((http, services) =>
    new OmniWorkflow(http, services.GetRequiredService<OmniWorkflowTokens>(),
        builder.Configuration["Workflow:Url"]!, builder.Configuration["Workflow:ServiceKey"]!));
```

`AddHttpClient<TClient>` with a factory `(HttpClient, IServiceProvider) => TClient` makes the typed client with the
`HttpClient` the factory manages; the token cache is the singleton, so it outlives each `OmniWorkflow`.

## Python

```python
import httpx
from urllib.parse import quote

class OmniWorkflow:
    def __init__(self, base_url: str, service_key: str):
        self.base, self.key, self.client = base_url.rstrip('/'), service_key, httpx.Client()

    def token_for(self, user_name: str, groups: list[str]) -> str:
        answer = self.client.post(f'{self.base}/api/v3/tokens',
                                  headers={'x-api-key': self.key},
                                  json={'userName': user_name, 'groups': groups, 'minutes': 30})
        answer.raise_for_status()
        return answer.json()['token']

    def start(self, user_name: str, groups: list[str], process: str, data: dict) -> dict:
        answer = self.client.post(f'{self.base}/api/v3/processes/{quote(process, safe="")}/start',
                                  headers={'authorization': f'Bearer {self.token_for(user_name, groups)}'},
                                  json={'data': data})
        answer.raise_for_status()
        return answer.json()
```

This one issues a token on every call, to stay short. In an application, keep each person's token until shortly
before its `expiresAt`, as the C# example does. `start(user, ['Employee'], 'Leave Application', {})` quotes the name for
the address (`Leave%20Application`).

## curl

Useful for trying the API by hand, and for a shell script:

```sh
# a token for one of your users
TOKEN=$(curl -s -X POST https://your-server/api/v3/tokens \
  -H "x-api-key: $API_KEY" -H 'content-type: application/json' \
  -d '{"userName":"sam","groups":["Employee"],"minutes":30}' | jq -r .token)

# start a process as them: the answer's task is their Request
curl -s -X POST "https://your-server/api/v3/processes/Leave%20Application/start" \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"data":{}}'

# their waiting tasks
curl -s "https://your-server/api/v3/tasks?limit=50" -H "authorization: Bearer $TOKEN"

# complete one: Request, with its form's fields
curl -s -X POST "https://your-server/api/v3/tasks/$TASK_ID/complete" \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"data":{"LeaveType":"Vacation","StartDate":"2026-12-01","EndDate":"2026-12-05","RequestReason":"Holiday"}}'
```

## Node.js

Plain `fetch` works the same way. For an application acting for many users,
[bpmn-client](bpmn-client.md) handles the tokens (issuing, renewing, revoking) and paging for you:

```ts
import { BPMNClient3 } from 'bpmn-client';

const service = new BPMNClient3({ url: 'https://your-server', apiKey: process.env.API_KEY });
const sam = service.as('sam', ['Employee']);      // its token is issued and renewed as needed

const { instance, task } = await sam.processes.start('Leave Application', {});   // the client encodes the name
await sam.tasks.complete(task.id, { LeaveType: 'Vacation', StartDate: '2026-12-01', EndDate: '2026-12-05', RequestReason: 'Holiday' });
```

## A case from start to finish

What actually happens when an employee asks for leave and a manager approves it:

```mermaid
sequenceDiagram
    autonumber
    participant E as Employee
    participant App as Your application
    participant OWF as OmniWorkflow
    participant M as Manager

    E->>App: "I want leave on these dates"
    App->>OWF: start Leave Application, as the employee
    OWF->>OWF: runs the model until it needs someone
    OWF-->>App: the case started; their Request comes back
    App->>OWF: POST /tasks/{id}/complete, the dates and the reason
    OWF-->>App: the case waits at "Approve"
    Note over OWF: the model's Manager lane<br/>gives that task to the Manager group

    M->>App: opens their inbox
    App->>OWF: GET /tasks, as the manager
    OWF-->>App: only the tasks this manager may do
    App-->>M: your own inbox page

    M->>App: approves, on your own form
    App->>OWF: POST /tasks/{id}/complete { approval: "A" }
    OWF->>OWF: carries on: the gateway, the next steps
    OWF-->>App: the task and the case, now ended
    App-->>E: "your leave was approved"
```

Two things to notice. The **model** decides that the manager gets the approval, not your code: change the diagram and
the routing changes with it. And OmniWorkflow only ever answers with what **that person** may see, so your inbox page
does no filtering of its own.

## When OmniWorkflow calls you

The other direction: a process needs something only your application has, so a service task calls your REST API
through a [connector](connectors.md). No code goes in the model.

```mermaid
sequenceDiagram
    autonumber
    participant OWF as OmniWorkflow
    participant Api as Your REST API
    participant Db as Your database

    Note over OWF: the case reaches a service task,<br/>"Read the employee"
    OWF->>Api: GET /api/hr/employees/{id}<br/>x-hr-key: the connector's key
    Api->>Db: your own query
    Db-->>Api: the employee
    Api-->>OWF: { firstName, lastName, jobTitle }
    Note over OWF: the answer is written into<br/>the case's data, and it carries on
```

Set it up once by giving OmniWorkflow your OpenAPI document and a key; the key is kept encrypted by the engine, and
never written into the model. The HR demo does exactly this: its models call `hr/getEmployee` and
`hr/createAssignment`. See [Connectors](connectors.md).

## Things worth knowing

**Groups are your roles.** The groups you give a token are what the models mean by a lane, a candidate group or a
role. `SYSTEM`, `ADMIN` and `DESIGNER` are refused: a token cannot make someone an administrator.

**A task the user may not do is not there.** Listing tasks returns only the ones they have a part in, and completing
someone else's is refused with 404 or 403. You do not have to filter the list yourself.

**Revoke on sign-out.** `DELETE /api/v3/tokens?userName=sam` stops every token that person has.

**Errors name themselves.** A refusal answers `{ "error": { "code": "...", "message": "..." } }`, with codes such as
`TASK_NOT_FOUND`, `POLICY_DENIED` and `TOKEN_INVALID`, so your application can act on the code rather than the text:
[every code, and which are worth trying again](client-api.md#api-v3-error-codes).

**Starting a case is not the same as a person having a task.** `start` answers the instance and the first task *if
that person has it*; when the first step belongs to someone else, `task` is null and it appears in their list.

## Next

- Every route, its parameters and its answers: [API v3](api-v3.md).
- The whole integration, with users and events: [Integrate an existing application](integrate.md), and
  [Tutorial 10](tutorial/tutorial-integrate.md).
- Having OmniWorkflow call **your** application, instead of the other way round:
  [Connectors](connectors.md).
