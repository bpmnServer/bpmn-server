# Change Log

Released with bpmn-server, bpmn-web and bpmn-client, with the same version.

## [Unreleased]

## Release 3.9.2 (2026-12-17)
3.9.2 includes 3.8.2 (2026-12-17, released from its own branch), below.

## Release 3.8.2 (2026-12-17)
With bpmn-server 3.8.2 (an upgraded instance takes its model's diagram, #312); no change of its own.

## Release 3.9.1 (2026-12-16)
3.9.1 includes 3.8.1 (2026-12-16, released from its own branch), below.

## Release 3.8.1 (2026-12-16)
With bpmn-server 3.8.1 (the model check reads every diagram page, #311); no change of its own.

## Release 3.8.0 (2026-12-11)
3.8.0 includes 3.7.6 (2026-12-09, released from its own branch), below.
### Changed
- Moves with the others to 3.8.0: it depends on bpmn-server and bpmn-client of its own version. No changes of its own.

## Release 3.7.6 (2026-12-09)
### Changed
- Moves with the others to 3.7.6: it depends on bpmn-server and bpmn-client of its own version. No changes of its own.

## Release 3.7.5 (2026-11-25)
### Changed
- Moves with the others to 3.7.5: it depends on bpmn-server and bpmn-client of its own version. No changes of its own.

## Release 3.6.0 (2026-11-10)
### Added
- **bpmn-mcp**: a running server's API as MCP tools over stdio, for AI clients: models, processes, tasks, signals and messages, instances, and the engine's status. What it may do is what the keys in `.env` allow.
- Published to npm, and installed with every application `npx bpmn-server init` creates, registered for AI clients in its `.mcp.json`.
- zod 4, for its fix of a memory exhaustion advisory.

### Fixed
- **It depends on bpmn-client and bpmn-server of its own version.** 3.5.6, published ahead of the others, pinned
  them at 3.5.2.
