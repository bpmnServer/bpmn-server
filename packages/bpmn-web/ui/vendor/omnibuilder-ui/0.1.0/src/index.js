// @omnibuilder/ui: the framework's entry. A release is plain ES modules, served as they are (no build); a product takes
// a version as a copy (scripts/vendor.mjs, docs/versions.md). Phase 0 ships the version only: the tokens, the plugin
// contract and the host app come in the phases after it (docs/plan.md).

/** This release's version, the same as package.json's (a test holds them together). */
export const VERSION = '0.1.0';

/** The framework's name, as a product or a plugin names it. */
export const NAME = '@omnibuilder/ui';
