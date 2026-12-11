# Keep a waiting case in SQLite

A SQLite file needs no database server: cases, models, locks, users and sessions are kept in it. Node.js 22.13 or
later (22.5 to 22.12 with `--experimental-sqlite`).

1. In a local application (`npx bpmn-server init`), set in `.env`, or choose it in `npx bpmn-server setup`:

    ```
    DATABASE=sqlite:./data/bpmn.sqlite
    ```

    A new file, or a new application, makes the run easy to follow.

2. `npm start`. In the model editor, save **Start → Review (user task) → End**, start it, and note the case's id
   when it waits at **Review**.
3. Stop the server, and `npm start` again. Open the case with the same id, complete **Review**: it reaches **End**.

Keep the SQLite file and the models folder between runs; models, their tests and their history are files of their
own ([where they are kept](../modeler.md#where-models-tests-and-history-are-kept)). See
[Storage](../persistence.md#storage) and, for the settings, [Setup](../setup.md).
