// The `catalog` service over an OmniWorkflow site's catalog (bpmn-server packages/bpmn-web/src/routes/ui.ts,
// /ui/data/catalog/…), for a host that has no catalog of its own:
//   catalog: owfCatalog('https://catalog.omniworkflow.com/ui/data/')
// The addresses are the host API's (catalog-client.js); a diagram comes as SVG text.
import { jsonClient } from './http.js';
import { catalogOver } from './catalog-client.js';

export function owfCatalog(base, options = {}) {
  const c = jsonClient(base, options);
  const api = { url: c.url, post: c.post, get: async (p) => { const { data } = await c.raw('GET', p, undefined, { accept: 'application/json, image/svg+xml' }); return data; } };
  return catalogOver(api);
}
