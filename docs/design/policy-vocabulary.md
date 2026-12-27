# The policy vocabulary: types, terms, operations

**Status:** proposed 2026-12-06, discussed and parked; nothing built. It refines [policy-language.md](policy-language.md)
(the notation agreed 2026-12-01), it does not replace it. The one change proposed to today's code is §6.

## 1. What the executor needs

To run a policy, and to check it before it runs, only two kinds of thing matter:

- **Terms**: a name looked up in the vocabulary. The vocabulary says what the term is (its role and type) and where its
  answer comes from (OWF, the case, the directory, this policy). Where it comes from is the executor's concern; the
  author and the reader need not see it.
- **Values**: taken as written: `"VIP"`, `25000`, `25,000 USD`, `2 working days`.

Keywords and connectives (`Rule:`, `if`, `then`, `and`, `to`…) are the language's structure. Events (`on <task
created>`) are left out of this page for now.

So the marks of today's notation (`<…>`, `${…}`, `@…`, `'…'`) tell the parser which source to look in. The editor keeps
them in the stored text and hides them; the reader sees terms and values, not categories (§7).

## 2. The roles of a term

| Role | What it is | Example | Used |
|---|---|---|---|
| **input** | a typed value read | `amount`, `tier`, `areas` | in an expression |
| **concept** | a named predicate on the case or a business object | `VIP customer account`, `large order` | `if the account is a [VIP customer account]` |
| **who** | a named predicate on resources: who qualifies | `budget holder`, `HR`, `the manager of [requestor]` | the target of an action: `to a [budget holder]` |
| **action** | what happens: acts on a who, or on the case | `assign`, `notify`, `send`, `allow`, `deny`, `due`, `priority` | after `then` |
| **preference** | which one, among those who qualify | `fewest open tasks`, `previous one` | after a who |

**Who** merges the directory's resources and the policy's resource concepts: a group, a lookup (`manager of`) and a
definition (`a resource whose [areas] includes [cost centre]`) read and check alike, and a definition can move from the
policy to the directory without changing a rule. **Concepts are not who**: an action acts on a resource, never on a
"VIP customer account". Business concepts are the ones that join OKF's business objects (next release).

## 3. The vocabulary, in layers

Each layer is built only from the layers below it, and checked against them.

**Layer 0: basic types** (OWF's, fixed)

| Basic type | Literal |
|---|---|
| text | `"VIP"` |
| number | `25000`, `7.5` |
| **money** | `25,000 USD`, `$25,000` |
| **date** | `5 Jan 2027`, `today` |
| **time** | `5 Jan 2027 09:00`, `now`, `17:00` |
| **duration** | `2 working days`, `3 hours`, `1 week` |
| yes/no | `yes`, `no` |

Two modifiers on any of them: **one of** (a text limited to listed values: priority is one of low, normal, high) and
**list of** (several values: areas is a list of text).

**Layer 1: subjects and their attributes**

```json
{ "Case":     { "from": "OWF", "attributes": { "process": "text", "status": "text", "started": "date",
                                               "initiator": "Resource", "project": "Project" } },
  "Resource": { "from": "the directory (the application's contract)",
                "attributes": { "name": "text", "groups": "list of text", "manager": "Resource",
                                "areas": "list of text", "grade": "number" } },
  "Project":  { "from": "the process (its data objects)",
                "attributes": { "name": "text", "budget": "money", "client": "Client", "lead": "Resource" } },
  "Client":   { "from": "the process (its data objects)",
                "attributes": { "name": "text", "tier": "text", "account manager": "Resource" } } }
```

Case and Resource are always there; a process brings its own data objects. An attribute is a basic type or a **link**
to another subject, so a path is typed: `the [account manager] of the [client] of the [project]` is a Resource.

**Layer 2: defined terms.** A definition's first words give its type:

```
Definitions:
  [budget holder]        : a resource whose [areas] includes [cost centre]      -- who
  [team lead]            : a resource in the group "Team leads"                  -- who
  [VIP customer account] : an account whose [tier] is "VIP"                      -- concept on Account
  [large order]          : a case where [amount] > 25,000 USD                    -- concept on the case
```

| Starts with | Type |
|---|---|
| `a resource whose / in / who`, `the <link> of …` (ending in a Resource) | who |
| `a(n) <subject> whose` | concept on that subject |
| `a case where` | concept on the case |

Inside a definition, each input must be an attribute of its subject (`tier` of Account, `areas` of a resource).

**Layer 3: actions and preferences** (OWF's): each says what it acts on and what argument it takes: `assign` takes a
who; `due` a duration or a date; `priority` one of low, normal, high; `deny` nothing.

**Layer 4: rules**, using layers 0–3 only:

```
Rule: Large projects for VIP clients go to the client's lead
  if the project is a [large project] and the client is a [VIP client]
  then [assign] to the [account manager] of the [client]
         [previous one]
       [notify] a [team lead] "A large VIP project is waiting"
```

## 4. Operations, apart from operands

The grammar knows only `operand operation operand`; the operations are a list, each with its signature (operand types
in, result type out):

```ebnf
expression = operand { operation operand } ;
operand    = term | value | "(" expression ")" ;
```

| Operation | Left | Right | Result |
|---|---|---|---|
| `is`, `is not` | any | the same type | yes/no |
| `>` `<` `>=` `<=` | number · money · duration | the same (money: the same currency) | yes/no |
| `before`, `after`, `on` | date · time | date · time | yes/no |
| `between … and …` | number · money · date | two of the same | yes/no |
| `+`, `−` | number · money | the same | the same |
| | date | duration | date |
| | date | date | duration |
| `×`, `÷` | money | number | money |
| `% of` | number | money | money |
| `includes` | list of X | X | yes/no |
| `is one of` | X | list of X | yes/no |
| `and`, `or`, `not` | yes/no | yes/no | yes/no |
| `is a` | a subject | a concept on that subject | yes/no |

The check is one thing for every expression: find the operation whose signature matches its operands' types; the
result's type is the expression's. None matches: a problem in the author's words ("`>` can't compare money with text",
"`before` needs two dates"). A condition is an expression of yes/no; an action's argument is an expression of the type
it takes (`[due] today + 2 working days`). A new type, or a new operation (a currency conversion), is rows here, not
grammar.

## 5. What the checker does, bottom up

1. Layer 1 is complete: every attribute has a basic type or links to a subject.
2. Each definition resolves against layer 1; its type follows from its first words; no name is defined twice across
   sources (a case field `manager` and the directory's `manager` clash: a problem where the second is defined).
3. Each rule: every term is known; it is in its place (an action after `then`, a who as a target, a preference after a
   who, a concept after `is a`); every expression's operation matches its operands.
4. The compiled policy records what each term resolved to, so a term added later cannot change an old policy quietly.

## 6. The change proposed to today's code

Most of it exists. In `addons/policies/rules`:

| | Today | Change |
|---|---|---|
| text, number, yes/no | used, not declared: a case field's `type?` is optional, not checked | declared basic types |
| Times | parsed, apart: durations in `time.ts`; dates as constructs (`due date`); calendar times | one set of basic types: date, time, duration |
| **Money** | missing: an amount is a bare number | a basic type: `25,000 USD`, `$25,000`; compared in one currency |
| Inputs | untyped | each case field and resource property typed (the model's data, the application's contract; text if unsaid) |
| Checking | the vocabulary's words | §4: operand types matched to an operation's signature |

The rules, the marks and the runtime stay as they are.

## 7. For the editor

The author picks terms from the vocabulary, grouped by meaning (who, when, how soon, what happens), and the editor adds
the marks. The reader reads plain text: a term is a word with its meaning on hover; a value is a value. No legend of
categories, no colour per category, problems in the author's words ("OWF doesn't know *budget approved*: define it, or
ask for it as a new term"). The policy editor prototype (bpmn-internal `prototypes/policy`) still shows the categories:
to change when this is taken up.

## 8. Open

- Events (`on <task created>`): back as terms, with the same roles, when this is taken up.
- `${…}` as an expression: kept as an escape hatch, shown to a reviewer as code. JavaScript until 3.8; CEL from 3.9
  (decided 2026-12-24, as MDEX's rules), checked when the policy is read.
- Business objects: where a process declares its data objects and their attributes (with OKF, next release).
- Currency: one per amount, or converted by the application (a service the contract would name).
