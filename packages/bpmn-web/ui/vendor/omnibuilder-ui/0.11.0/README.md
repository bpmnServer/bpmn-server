# Omnibuilder UI (`@omnibuilder/ui`)

The one UI foundation under three independent products: the MDE runtime's UI, the MDE Workbench and
OWF's web UI. None of them depends on another; each depends on this framework only. Plugins are written against this
framework and run in any of the three.

- [docs/architecture.md](docs/architecture.md): the rules, the layers, the plugin contract, the host services, and
  where each product's UI goes.
- [docs/plan.md](docs/plan.md): the phases, what each delivers, and the points to discuss first.
- [schemas/plugin-manifest.schema.json](schemas/plugin-manifest.schema.json): a plugin's `plugin.json`.

- [docs/contract.md](docs/contract.md): the plugin contract, for a plugin's author and a host's.
- [docs/host-api.md](docs/host-api.md): what a product's server answers for the host app.
- [docs/layout.md](docs/layout.md): the page model.
- [docs/widgets.md](docs/widgets.md) and [docs/widgets.html](docs/widgets.html): the widgets.
- [docs/tokens.html](docs/tokens.html): the design tokens, light and dark.
- [docs/versions.md](docs/versions.md): how a product takes a version (a copy, checking itself).

Status (2026-12-30): release 0.8.0, the framework's side of phases 0–6 (tokens, the plugin contract and its
conformance kit, the host app with its `app` layout, the page model, widgets, providers over the other products); what
is left is in [docs/plan.md](docs/plan.md). See [CHANGELOG.md](CHANGELOG.md).