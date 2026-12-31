// The `processes` service over OmniWorkflow's API v3 (bpmn-server packages/bpmn-web/src/routes/api/v3.ts), for a host
// that is not OWF: the MDE runtime's, the Workbench's. Speaks the protocol only; imports nothing of OWF.
//   processes: owfProcesses('https://owf.example.org/api/v3/', { headers: { 'x-api-key': key } })
import { jsonClient, q, e } from './http.js';

const items = (r) => (Array.isArray(r) ? r : r?.items ?? []);

export function owfProcesses(base, options = {}) {
  const api = jsonClient(base, options);
  const caseOf = (i) => (i ? { ...i, id: i.id, model: i.name ?? i.model, status: i.status, data: i.data ?? {} } : null);
  const taskOf = (t) => (t ? { ...t, id: t.id, caseId: t.instanceId ?? t.caseId, name: t.name ?? t.elementName ?? t.elementId, status: t.status } : null);
  return {
    /** The processes this person may start: [{ name, title }]. */
    models: async () => items(await api.get('processes/startable')).map((m) => ({ ...m, name: m.name ?? m.processName, title: m.title ?? m.label ?? m.name })),
    /** One model: its definition (the designer's view: GET models/<name>). */
    model: (name) => api.get(`models/${e(name)}`),
    /** Cases (OWF's instances): { status, model } as OWF's filters. */
    cases: async ({ status, model, limit } = {}) => items(await api.get(`instances${q({ status, name: model, limit })}`)).map(caseOf),
    case: async (id) => caseOf(await api.get(`instances/${e(id)}`)),
    start: async (name, data = {}) => { const r = await api.post(`processes/${e(name)}/start`, { data }); return { ...caseOf(r.instance), task: taskOf(r.task) }; },
    /** The waiting tasks this person has a part in; { status: 'completed' } for the ones they did. */
    tasks: async ({ status, model, limit } = {}) => items(await api.get(`tasks${q({ status, model, limit })}`)).map(taskOf),
    complete: async (id, data = {}) => taskOf((await api.post(`tasks/${e(id)}/complete`, { data })).task),
  };
}
