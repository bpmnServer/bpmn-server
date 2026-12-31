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
| `sync.ts` | Copies the catalog into `.served/processes/`, the one folder the engine reads: each process's files flat, `policies/` beside them. `npm run sync` copies once. Keeps the models' history (the History tab's): a version of each model a copy changed, by `catalog <release>`, in `.served/processes/.history/`. `npm test` tests it. |
| `index.ts` | The catalog site's settings (each with a default, `.env` wins), the copy, then bpmn-web: the web pages only. |
| `ui-flavor.json` | The host app (`/ui/app/`, where the site's address opens: `UI_HOME`): OWF's catalog plugin as the home page, the welcome plugin with the site's words at a first visit, no menu. `npm test` checks it. |
| `ui-shell.json` | The shell (`/ui/`): the catalog as the home page, no menu for a visitor. |
| `.served/` | Generated, not committed: the copied models and their history, the database (`catalog.db`), the session secret. Keep it between deploys: the history is there. |
| `.env` | Settings for this machine (`.env.example`). Not committed. |

`.served/processes/` is a copy: a change made there, in the model editor for one, is gone at the next copy. Change a
model in the catalog repository, by pull request.
