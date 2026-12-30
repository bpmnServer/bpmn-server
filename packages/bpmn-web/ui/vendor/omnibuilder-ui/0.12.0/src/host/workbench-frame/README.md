# The Workbench's frame

The MDE Workbench's browser app: its places (the top bar, the navigator, the document tabs, the side panel), its
router, its event stream and its plugin loader (`registry.js`, the `workbench` object its plugins get). It moved
here from the mde repository (`packages/workbench/client`) with its history (plan, D8); the Workbench takes it back as
a copy of a release, as every product takes the framework (docs/versions.md), and serves it at `frame/`, with the
framework's `src/` at `ui/`.

It still speaks the Workbench's API (`api/workspaces`, `w/<id>/api/…`). What comes next (plan, phase 3): the
contract's plugins in it (today through `src/host/adapters/workbench.js`), the workspace's parts as plugins, and the
host API in place of the Workbench's own.
