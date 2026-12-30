// @omnibuilder/ui: the framework's entry. A release is plain ES modules, served as they are (no build); a product takes
// a version as a copy (scripts/vendor.mjs, docs/versions.md). The release's parts are their own modules and sheets:
// src/tokens/tokens.css (and base.css), src/tools/raw-colors.js; the plugin contract and the host app follow (docs/plan.md).

/** This release's version, the same as package.json's (a test holds them together). */
export const VERSION = '0.12.0';

/** The framework's name, as a product or a plugin names it. */
export const NAME = '@omnibuilder/ui';
