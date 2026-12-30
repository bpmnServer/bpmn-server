# Changelog: @omnibuilder/ui

## 0.2.0 (2026-12-30)

**The design tokens.** `src/tokens/tokens.css`: every token a custom property `--ui-<group>-<name>`, with our names and
IBM Carbon's values (light: Gray 10; dark: Gray 100): 38 colours (surfaces, text, borders, the accent, focus, and
success, warning, error and info with their backgrounds and edges), type, space, radius, shadow, motion and layers.
Dark follows the system unless `[data-theme="light"]`; `[data-theme="dark"|"light"]` on the root or any element
forces one. Made from `tokens.json` (`scripts/build-tokens.mjs`, checked by `npm run check`); a test holds the text
readable in both themes (4.5:1, 3:1 for marks). `src/tokens/base.css`: the page on the tokens. `src/tools/raw-colors.js`:
the raw colours of a style sheet, for each product's check. `docs/tokens.html` shows them all, light and dark.
Licence: MIT.

## 0.1.0 (2026-12-30)

The repository, its checks and the release copy (`scripts/vendor.mjs`); the version only.
