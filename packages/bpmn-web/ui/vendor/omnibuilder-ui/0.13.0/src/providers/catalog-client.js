// The `catalog` service over a JSON client: the same addresses wherever a catalog is answered, the host API's
// (`<P>/host/catalog/…`, docs/host-api.md) and OmniWorkflow's own (`/ui/data/catalog/…`, which a catalog site such as
// catalog.omniworkflow.com answers). `api`: { get(path), post(path, body), url(path) }.
const e = encodeURIComponent;

/** The pages and files a catalog links to, by kind: their address (a link or a frame's), never read here. */
export const CATALOG_HREFS = Object.freeze({
  file: (name) => `catalog/file/${e(name)}`,                                   // one of a model's or a policy's files
  report: (name) => `catalog/report/${e(name)}`,                               // a model's report (a page)
  take: (name, part, { yours = false } = {}) => `catalog/take/${e(name)}?part=${e(part)}${yours ? '&yours' : ''}`,
  run: (runId) => `catalog/run/${e(runId)}?simulate`,                          // a simulated run as a case's page shows it
  version: (name, version) => `catalog/history/${e(name)}/${e(version)}`,      // a model as it was
  policyVersion: (name, version) => `catalog/policy-history/${e(name)}/${e(version)}`,
});

export function catalogOver(api) {
  return {
    list: async () => { const d = (await api.get('catalog')) ?? {}; return { models: d.models ?? [], policies: d.policies ?? [], tryUrl: d.tryUrl ?? null }; },
    diagram: async (name) => { const d = await api.get(`catalog/diagram/${e(name)}`); return typeof d === 'string' ? d : null; },
    simulate: (name, scenario, { live = false } = {}) => api.post('catalog/simulate', { name, scenario, ...(live ? { live: true } : {}) }),
    run: (runId) => api.get(`catalog/run/${e(runId)}?format=json`),
    history: (name) => api.get(`catalog/history/${e(name)}`),
    policy: (name) => api.get(`catalog/policy/${e(name)}`),
    policyHistory: (name) => api.get(`catalog/policy-history/${e(name)}`),
    href: (kind, ...args) => { const at = CATALOG_HREFS[kind]; if (!at) throw new Error(`${kind}: not a kind of catalog address`); return api.url(at(...args)); },
  };
}
