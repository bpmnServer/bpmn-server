# Policy architecture: what OWF does, what the application does

**Status:** agreed 2026-12-01; built on the `policies` branch: lookup failures, `findResources`, the compiled JSON form ([policy-json.md](policy-json.md)). Monitoring and access-control providers and external engines are deferred.

The language is in [policy-language.md](policy-language.md). This page is about who does what when a policy runs.

The application-facing directory is called `resources()`: it returns the users or other work resources a policy may
qualify.

## 1. The parts

```
the policy's text (policies/<Name>.rules)          the only thing stored and edited
        |  compileRules()
compiled rules (RuleSet, WorkRule: plain data)     what runs; to be published as versioned JSON (§5)
        |  the runtime: events, timers, requests
the Policies add-on's parts                        assignment, notification, security: OWF's own logic
        |  the directory (Directory)
the application                                    resources(), managerOf, a term's service, findResources
```

OWF decides when a rule applies, evaluates its conditions on the case, keeps timers, chooses among those who qualify,
answers requests, and writes the Rationale. The application knows its resources: who they are, what they hold, and,
when it is large, how to find them fast.

## 2. A lookup that fails is not "no one"

A failed lookup and a lookup that found nobody are kept apart. A lookup fails when the directory's `resources()`,
`managerOf`, or a term's service throws, or the application has no such service.

| Where it fails | What happens |
|---|---|
| in a rule's conditions (`if a 'technician' exists`) | the rule is not decided: no branch acts, `else` neither; the Rationale says `not decided: the directory (resources) failed: …` |
| in an action (`then <assign> to the 'approver'`) | the action is not done; its fallback (`or to … if there is none`) is not used, since that fallback is for no one found; the Rationale says `not done: …` |
| in a request (`on <completion requested>`) | denied: `could not decide: …`. A failure never grants. |

The other rules of the event still run. A test says `Given the directory is down` or `Given the service "insuredFor"
is down` (`evaluate.ts`: `LookupFailed`).

## 3. Finding resources: `findResources`

Without it, OWF asks `resources()` for everyone and checks each against the qualifier's terms. An application with many
resources, or its own rules (a license that expires, someone off that day), adds one service:

```ts
appServices.findResources(request: FindResourcesRequest): FindResourcesAnswer

interface FindResourcesRequest {
    terms: { term: string; field?: string; service?: string; op: string; value: any }[];  // the qualifier's, values filled in
    preferences: string[];                       // fewest, preferLast, nearest: OWF applies them
    case: { id: string; process: string; data: object };
    task: { id: string; name: string } | null;
    at: string;                                  // now, ISO
}
interface FindResourcesAnswer {
    resources: (Person | string)[];              // who may qualify: with their fields, or names
    applied?: string[];                          // the terms its query applied
}
```

- The application applies what it can in its own query (`groups`, `licensedStates`) and says so in `applied`. OWF checks
  the other terms on each resource it returns (`skills`, a term's service), then ranks (`<fewest open tasks>`) and
  chooses. A term it names in `applied` that it was not asked is ignored.
- **It must not leave out a resource that qualifies.** OWF cannot see who it left out.
- The Rationale says `found by the application: 3 candidates, by groups, licensedStates`. It names who failed a term
  OWF checked (`Lee: skills does not include gas boiler`), but not those the application's query left out; it cannot
  know them.
- If it throws, the lookup failed (§2).
- A test says `Given the application finds resources by "groups", "licensedStates"`.

Conditions on the case (`if 'long leave'`) are OWF's, decided before any resource is looked for; the application
receives only the qualifier.

## 4. Hard and soft

A qualifier's terms are hard: a resource holds them or it does not. Selection (`<prefer previous handler>`, `<fewest open
tasks>`, `<nearest to>`) is soft: it orders those who qualify, never adds one who does not. An optimiser or an AI may
later take the soft part behind `findResources`. Neither overrides a hard term.

## 5. The compiled form as JSON

The compiled `RuleSet` is published versioned (`GET /model/rules-policy/:name/compiled`, `owf.policy/1`; its schema in
[policy-json.md](policy-json.md)). It lets a provider or an external engine read rules without the language. The text stays the only
thing stored and edited. A visual editor or an AI producing JSON would need JSON → text, written then.

## 6. Deferred

- **Monitoring and access-control providers.** Timers and allow/deny are OWF's own; with one implementation an
  interface adds nothing. They stay parts of the Policies add-on until an application needs to replace one.
- **External engines** (DMN, GoRules, Timefold and others). Optional, not built. An optimiser would sit behind
  `findResources` without changing the language.
- **Checking again before assigning.** Asking the application, just before an assignment is applied, whether the chosen
  resource still qualifies (availability). Cheap, and worth doing once an application keeps availability.
