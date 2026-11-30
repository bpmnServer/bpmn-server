// Resolves the OWF packages to this checkout, so a host runs the code as it is being edited: no pack, no install, no links.
// Used by scripts/dev-host.mjs (node --import).
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('./dev-host-loader.mjs', pathToFileURL(import.meta.filename));
