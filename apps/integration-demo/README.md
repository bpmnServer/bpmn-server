# Integration demo: an application beside OWF

Two servers, side by side ([the 3.8 plan](../../docs/design/roadmap-3.8.md)):

- [`hrdemo2`](hrdemo2): the HR business application on its own.
- [`sampleApp2`](sampleApp2): OWF (bpmn-web) with the workflow models and a connector to the application.

They talk both ways: OWF calls the application through a connector made from its OpenAPI document; the application asks OWF for
a token for the person signed in and calls API v3 as that person, and sends them to OWF's own forms by a
[handoff](../../docs/docs/handoffs.md).

## Giving this to an AI agent

Open an agent in this folder. [`AGENTS.md`](AGENTS.md) tells it to look at both folders and integrate them, by
[the guide](../../docs/docs/ai/integrating-an-application.md). A prompt to start it:

> Look at both folders, `hrdemo2` (the application) and `sampleApp2` (the OWF host), read the integration guide, and integrate
> them. Say what you changed, what a person must set in `.env`, and what you ran to check it.
