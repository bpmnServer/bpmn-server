# The model catalog: models to find, read and simulate

The **Model catalog** (`/ui/#catalog`) shows the models of a site read-only. Designers see it, and so do guests on a site that lets them in (`GUEST_ACCESS=true`). Nothing runs in it: it reads the models folder, an index of it, and the logs the models' tests saved.

## What it shows

- **The list, on the left**, finds a model. It filters by:
  - a search of the name, description, keywords, category, BPMN features and policies;
  - the category;
  - a keyword;
  - a BPMN feature the model uses;
  - a part: has tests, can be simulated, has policies, has mocks.

  Each model in the list says how many of its scenarios can be simulated and how many policies it has.
- **The model, on the right**, read-only: its diagram (a click on an element shows its details), what it does, its keywords and features. Under it:
  - **Scenarios**: each scenario of its tests. With no scenario chosen, the panel shows the tests' text (`<model>.feature`), each policy the model attaches with its rules and its tests, and the files to download.
  - **Report**: the editor's report of the model.
  - **History**: the commits that changed it, when the models folder is a git repository.
- **Download**, **Install**, **Contribute**, and **Try** on a site that names a try site (`TRY_URL`).

## Simulate plays the log

When a model's tests run (the Test tab, or the Design page's Run tests), OWF saves each scenario's last run beside the models, in `test-cases/<model>/<scenario>.json` ([Test cases](environments.md#test-cases)). Simulate plays that run step by step, with its items, data and logs. It runs nothing.

Each scenario shows the state of its log:

| Shown | The log | Simulate |
|---|---|---|
| **passed** or **failed** | current: the model is as it was when the tests ran | plays it |
| **out of date** | the model changed since the tests ran | no: run its tests again |
| **no log** | its tests have not saved a run | no: run its tests |

**Open as a case's page** shows the same run as any case's page shows one. A model's [mocks](mocks.md) let its scenarios run with no delegate code, so its tests can make these logs before any real service exists.

## The index

The list reads one file, not every model: the folder's index. The server builds it from the models folder and builds it again when a file changes, parsing only the models that changed.

For a catalog kept in a repository, the same index is written as `catalog.index.json` in the models folder:

```
npx bpmn-web-catalog index processes/            writes processes/catalog.index.json when what it says changed
npx bpmn-web-catalog index processes/ --check    writes nothing; exit code 1 when it is missing or out of date
```

`--check` is for CI: it fails when a model, its tests, a policy or a log changed and the index was not built again. The command reads files only and starts no engine.

For each model, the index holds:
- its title, description, category and keywords (`owf:category`, `owf:keywords` on its process);
- the BPMN features it uses;
- its parts;
- each scenario with its log's state;
- its files with their hashes.

Its `by` tables list the models of each keyword, category, policy and feature.

Design: [docs/design/catalog.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/catalog.md).
