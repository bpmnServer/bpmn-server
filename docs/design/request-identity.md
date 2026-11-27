# Who a request is for: identity on every request, both ways

Status: **design, not built** (2026-11-27). Written to be coded in one pass. Related: [app-contract.md](app-contract.md),
[host-users.md](host-users.md), [api-v3.md](api-v3.md), [security-policies.md](security-policies.md),
[multi-app-tenants.md](multi-app-tenants.md), [roadmap-3.8.md](roadmap-3.8.md).

## 1. The rule

Every request between the application and OWF says **who it is for**, and it is one request at a time: a case makes many
requests, and each names its own user. That is the user the case's own log records for that step; nothing new is kept
beyond the request. The two sides trust what the request says because of the **service key**, and they still **check that the
intended user may do what is asked**: the key says who is calling, the user's privileges say what may be done.

Test and production are two environments of the same code; only `.env` differs (the keys, the database, the provider
addresses). Nothing in this design is different in test.

## 2. What a request says about the user (the profile)

| Field | Meaning | Today |
|---|---|---|
| `userName` | the person, unique | carried everywhere |
| `userId` | the application's own id for the person | not carried |
| `userGroups` | the person's roles/groups, by name (a lane or a candidate group is one of these) | carried (names) |
| `roleIds`, `groupIds` | the application's ids for those roles and groups, beside the names | not carried |
| `tenantId` | the tenant the person belongs to | carried inside OWF, but a token's user gets the **service account's** tenant, never the caller's |
| `modelsOwner` | whose models the person sees, when models are not shared | the same: the service account's |
| `email`, `name`, any other claim | what the application knows of the person | not carried |

OWF can only relay what the application told it. A field the application never gave is absent, not invented.

## 3. The application calls OWF

**Today (read from the code, not run).**

- **API v3:** the application's back end asks for a token for the person (`POST /api/v3/tokens`, the service key,
  `{ userName, groups, minutes }`). `SYSTEM`, `ADMIN`, `DESIGNER` are refused. Every call with the token acts as that person
  (`SecureUser` of `userName` and `userGroups`, security enforced). The token stores `userName`, `groups` and who issued it.
- **The task API's acting key:** `x-acting-user` and `x-acting-groups` headers with `API_ACTING_USER_KEY`, the same refused
  groups, the tenant the service account's.
- **API 2 (`/api2`, `bpmn-client`'s older client):** the client sends `x-api-key` and a `userName` in the body, and the server
  **ignores the name**: the call is the service account's. It cannot carry identity; applications use API v3.
- **Service key alone:** the service account, that is the system.

**Target.**

- The token request carries the **profile** (section 2): `{ userName, userId?, groups, roleIds?, groupIds?, tenantId?, email?, name?,
  claims? }`. OWF stores it with the token (the token's hash only is stored; the profile is kept for the token's life) and builds
  the user from it on every call: `SecureUser` gains `userId`, `roleIds`, `groupIds` and the profile, and its `tenantId` is the token's.
- A person's action always uses the person's token. The key alone is for what no person started.
- The handoff link (a one-visit link to an OWF page) carries the same profile as the token it stands for.
- `X-Request-Id`: an id the caller may send (section 6).

## 4. OWF calls the application

**Today (committed).** A connector call carries the connector's key and `X-OWF-On-Behalf-Of: <userName>` (`SYSTEM` when no person
started it: a timer, the engine). A connector's `actingHeader` renames the header, `false` sends none.

**Target.** A connector call carries, besides the key:

| Header | Value |
|---|---|
| `X-OWF-On-Behalf-Of` | the user name, or `SYSTEM` (unchanged) |
| `X-OWF-User` | the whole profile as JSON, base64url (so any value travels in a header): `userName`, `userId`, `userGroups`, `roleIds`, `groupIds`, `tenantId`, `modelsOwner`, `email`, `name`, claims. `{"userName":"SYSTEM"}` when no person |
| `X-OWF-Request-Id` | a unique id for this request (section 6) |

`actingHeader: false` switches the identity headers off; the request id is **always** sent, since it is for logging.
The profile comes from the user the case runs as: the person who started the case or completed the step before the call (their
token's profile), `SYSTEM` for a timer. It is JSON of at most 8 KB; a larger one is refused with a clear error, not cut.

## 5. Trust, and what is still checked

1. **The key authenticates the caller.** Application to OWF: the service key (the API v3 token request). OWF to application: the
   connector's key. A request without a valid key is refused, and a request without it is never given an identity. OWF never
   reads `X-OWF-User` or `x-acting-*` from a browser or from a request without its key.
2. **The profile is trusted as the caller's statement.** OWF does not look the person up in the application's directory (it has
   none); the application vouches for the people it names. Signing the identity per request (a short-lived JWT) stays a later option
   (roadmap-3.8, decision 3).
3. **The intended user's privileges are still checked, by the side that receives the request:**
   - **OWF** applies its rules to the user as the profile gives them: the models' lanes and candidate groups, the user's tenant
     (`SecureUser` narrows every query and item by `tenantId`), whose models they see (`modelsOwner`), the case's security
     policy (`CaseAccess`), assignment, and the refused groups. The key does **not** grant these.
   - **The application** applies its own access rules to the user named in `X-OWF-User` (for example, a manager sees their own
     reports): it must not treat a valid key as permission to do anything for anyone. This is a rule for the application's code and
     is stated in the guide; OWF cannot enforce it.
4. **What the profile may not claim.** OWF refuses `SYSTEM`, `ADMIN`, `DESIGNER` in a person's groups (as today). Proposed:
   a group not among the contract's `roles` is refused (or dropped with a warning; open decision 3), so an application cannot
   invent a role the models never knew. A tenant other than the one the service key is allowed is refused (open decision 2).

## 6. The request id

- **A unique id for every request, in both directions**, a UUID (v4).
- **OWF to the application:** made for each connector call, sent in `X-OWF-Request-Id` (the same across a call's retries: one
  logical request), written to the case's log line for the call, returned in the call's result, and put on the error when the call
  fails. The application logs it, so the two logs match.
- **The application to OWF:** `X-Request-Id` is accepted when the caller sends one of 8 to 100 characters of letters, digits and
  `._:-`; otherwise OWF makes one. It is answered in the `X-Request-Id` response header, added to every error body
  (`requestId`) and written in OWF's request log.
- **Correlation (proposed, optional):** `X-OWF-Instance-Id` and `X-OWF-Item-Id` on connector calls, so an application's log line names
  the case and the step; and `X-OWF-Parent-Request-Id`, the id of the API request that started the execution. Not needed to code
  the rest.

## 7. Logging

- The case's log keeps, per step, the user name (as today) and now the request id of each connector call.
- OWF's request log (morgan) prints `rid=<id>` on every line.
- The profile is **not** logged beyond the user name and tenant: email and claims are personal data, kept out of logs. The
  headers carrying the profile are removed wherever OWF logs headers.

## 8. Open decisions

1. **Role id and group id.** In OWF a lane is a role and a role is a group name (`userGroups`). The application may also have ids
   for them. Proposal: keep names as the key everywhere in models and rules, and carry `roleIds` and `groupIds` beside them,
   untouched, for the application's own use. Confirm that is what "the role id, the group id" means.
2. **Tenant.** Today every token's user has the service account's tenant. Taking the tenant from the token means a key could claim
   any tenant. Proposal: the profile's `tenantId` is accepted only if it is the service key's tenant or one listed for the key (this
   binds with the multi-tenant work in [multi-app-tenants.md](multi-app-tenants.md), held after 3.8); until then it must equal the
   service account's.
3. **A group outside the contract's roles:** refuse, drop with a warning, or accept? Proposal: refuse when `app-contract.json` lists
   roles, accept otherwise.
4. **Extra claims:** a free `claims` object (any JSON, kept and relayed untouched) or a fixed list? Proposal: a free object, within the
   8 KB, never used by OWF's rules.
5. **Correlation headers** (section 6): include in this pass or later?

## 9. Impact on the code

All additive and backward compatible: a token without a profile still works, `X-OWF-On-Behalf-Of` stays, an application that ignores
the new headers is unaffected, and no stored data needs a migration (the token record gains optional fields).

| Part | Change | Size |
|---|---|---|
| `bpmn-server` `interfaces/User.ts`, `API/SecureUser.ts` | `IUserInfo` and `SecureUser` gain `userId`, `roleIds`, `groupIds`, `email`, `name`, `claims`; `tenantId` and `modelsOwner` from the profile; a plain-object `profileOf(user)` | S |
| `bpmn-server` `connectors/Connectors.ts` | `ActingAs` (name or profile); headers `X-OWF-User` and `X-OWF-Request-Id`; the id made per call, in the log line, the result and the error; the size limit | M |
| `bpmn-server` `elements/Tasks.ts`, `engine/Context.ts` | pass the execution's whole user to the connector; the context's user carries the profile | S |
| `bpmn-server` `server/EngineService.ts`, `LaunchedServer.ts` | `callService(name, input, as)` takes a profile | S |
| `bpmn-web` `routes/api/tokens.ts` and the token stores (MongoDB and SQLite) | accept and validate the profile at issue, keep it with the token; refuse a bad group or tenant | M |
| `bpmn-web` `routes/api/door.ts`, `routes/api/handoffs.ts` | build `SecureUser` from the token's profile; the handoff carries it; the acting-key headers accept the profile | M |
| `bpmn-web` `app.ts`, `routes/api/*` | request-id middleware, `X-Request-Id` response header, `requestId` in error bodies, `rid` in the request log | M |
| `bpmn-web` `console.ts` | `sv` takes a user or a profile | S |
| `bpmn-client` `BPMNClient3` | `as(user, profile)`; sends and relays `X-Request-Id` | S |
| API v3 OpenAPI (`routes/api/openapi-v3.ts`) and its copies in the demos | the token request's profile, `X-Request-Id`, the error's `requestId` | S |
| Demos `hrdemo2`, `hrdemo`, `sampleApp`, `sampleApp2` | the proxy sends the profile when asking for a token; the services pass `context.user`; HR reads `X-OWF-User`, logs `X-OWF-Request-Id`, and checks its own access rules for the user | M |
| Contract card and `app-contract.json` | show whether an API's operations are given the identity (informational); the contract's `roles` is the check in decision 3 | S |
| Tests | tokens with a profile (both stores); the door builds the user; tenant and group refusals; connector headers and request id (a local server); request id in and out; `sv` as a profile; the demos' HR logging; an end-to-end case (start as one user, complete as another, a timer) checking each request's user and id in HR's log | M |
| Docs | `connectors.md`, `api-v3.md`, `handoffs.md`, the guide's rule 8 and a Part 1 step, `app-contract.md`, `features.yaml` (one feature), both changelogs, this page | S |

**Risks.** (1) Headers carrying a profile can be large: the 8 KB limit, and some proxies cut headers earlier. (2) Personal data in
headers and logs: section 7. (3) A key that may claim any tenant or group is the main exposure: open decisions 2 and 3. (4) The
application ignoring `X-OWF-User` and trusting the key alone: a rule in the guide, not something OWF can enforce.

**Order of work (one pass).** The user model and profile first, then connector headers and the request id, then token, door and
handoff, then the client and the demos, then the end-to-end test and the docs. About a dozen files change in the packages and about as
many in the demos.
