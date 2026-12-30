# Omnibuilder UI (`@omnibuilder/ui`)

The one UI foundation under three independent products: the MDE runtime's UI, the MDE Workbench and
OWF's web UI. None of them depends on another; each depends on this framework only. Plugins are written against this
framework and run in any of the three.

- [docs/architecture.md](docs/architecture.md): the rules, the layers, the plugin contract, the host services, and
  where each product's UI goes.
- [docs/plan.md](docs/plan.md): the phases, what each delivers, and the points to discuss first.
- [schemas/plugin-manifest.schema.json](schemas/plugin-manifest.schema.json): a plugin's `plugin.json`.

- [docs/versions.md](docs/versions.md): how a product takes a version (a copy, checking itself).

Status: phase 0 (2026-12-30): the repository, its checks (`npm run check`, `npm test`), the release copy
(`scripts/vendor.mjs`). Release 0.1.0 carries the version only.
