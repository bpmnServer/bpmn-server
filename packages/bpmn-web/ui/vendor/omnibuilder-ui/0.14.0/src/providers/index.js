// The cross-product providers (docs/architecture.md, 6): a domain service over another product's API, by its
// protocol only. A host puts one in its services where it has not got that service itself.
export { owfProcesses } from './owf-processes.js';
export { mdeModel } from './mde-model.js';
export { workbenchWorkspace } from './workbench-workspace.js';
export { owfCatalog } from './owf-catalog.js';
export { catalogOver, CATALOG_HREFS } from './catalog-client.js';
