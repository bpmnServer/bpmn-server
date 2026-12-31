// The `workspace` service over the MDE Workbench's API (mde packages/workbench: api/workspaces, and its review and
// annotations plugins' routes, w/<workspace>/api/review/…, api/annotations/…), for a host that is not the Workbench.
// Speaks the protocol only; imports nothing of the Workbench.
//   workspace: workbenchWorkspace('https://wb.example.org/', 'my-project')
import { jsonClient, q, e } from './http.js';

export function workbenchWorkspace(base, workspaceId, options = {}) {
  const api = jsonClient(base, options);
  const ws = (p) => `w/${e(workspaceId)}/${p}`;
  const or = (fallback) => (err) => { if (err.status === 404) return fallback; throw err; };
  return {
    info: async () => { const all = await api.get('api/workspaces'); const w = (all.workspaces ?? []).find((x) => x.id === workspaceId); return w ? { id: w.id, title: w.name ?? w.id, ...w } : null; },
    reviews: () => api.get(ws('api/review/reviews')).then((r) => (Array.isArray(r) ? r : r?.reviews ?? [])).catch(or([])),
    annotations: (path) => api.get(ws(`api/annotations/notes${q({ target: path })}`)).catch(or([])),
    history: (path) => api.get(ws(`api/review/history${q({ path })}`)).then((r) => r?.commits ?? []).catch(or([])),
  };
}
