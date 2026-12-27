# catalog

The process catalog's site: [bpmn-web](../../packages/bpmn-web)'s catalog page serving the models of the
[catalog repository](https://github.com/omniWorkflow/catalog), to anyone, signed in or not.

The catalog repository holds the content only: the processes (`processes/<industry>/<name>/`: the model, its tests,
its diagram, its page), the policies (`policies/`), the canonical model and its docs. This app serves it.

## Run

```sh
npm start            # http://localhost:3110 (PORT in .env)
```

It reads the catalog checkout beside bpmn-server (`../catalog` from bpmn-server's folder), or the one `CATALOG_PATH`
names. A pull there shows up by itself: the app copies the catalog again when the checkout changes. The first start
takes a little longer: it reads every model in.

A visitor reads the catalog: each model, its diagram, its scenarios (run in place, nothing kept), its report and its
package. Everything else asks for a sign-in.

## What is where

| | |
|---|---|
| `sync.ts` | Copies the catalog into `.served/processes/`, the one folder the engine reads: each process's files flat, `policies/` beside them. `npm run sync` copies once. |
| `index.ts` | The catalog site's settings (each with a default, `.env` wins), the copy, then bpmn-web: the web pages only. |
| `ui-shell.json` | The shell: the catalog as the home page, no menu for a visitor. |
| `.served/` | Generated, not committed: the copied models, the database (`catalog.db`), the session secret. |
| `.env` | Settings for this machine (`.env.example`). Not committed. |

`.served/processes/` is a copy: a change made there, in the model editor for one, is gone at the next copy. Change a
model in the catalog repository, by pull request.

## Not yet

- The catalog page shows no category or keywords: it reads them from the model's `owf:category`/`owf:keywords`, and
  the catalog keeps them in each process's Markdown front matter (`<name>.md`).
- The History tab shows no commits: it reads git in the models folder, and `.served/processes/` is a copy.
