// The `model` service over an MDE application's API (mde packages/runtime/src/http/routes.ts: GET /model, /api/<Entity>,
// POST /api/<Entity>/<operation>), for a host that is not that application: OWF's, the Workbench's. Speaks the
// protocol only; imports nothing of MDE.
//   model: mdeModel('https://app.example.org/')
import { jsonClient, q, e } from './http.js';

export function mdeModel(base, options = {}) {
  const api = jsonClient(base, options);
  let model;
  const entities = async () => (model ??= await api.get('model')).entities ?? {};
  return {
    entities: async () => Object.values(await entities()).map((x) => ({ name: x.name, title: x.title ?? x.name })),
    entity: async (name) => (await entities())[name] ?? null,
    /** { where: { attr: value }, limit, offset, sort, text } → { records, total }. */
    query: async (entity, { where = {}, limit = 50, offset = 0, sort, text } = {}) => {
      if (!Object.keys(where).length) {
        const { data, headers } = await api.raw('GET', `api/${e(entity)}${q({ q: text, sort, offset, limit })}`);
        const total = Number(headers.get?.('x-total-count'));
        return { records: data, total: Number.isFinite(total) ? total : data.length };
      }
      // the API filters by equal attributes, or pages: filtered here, paged here
      const all = await api.get(`api/${e(entity)}${q(where)}`);
      return { records: all.slice(offset, offset + limit), total: all.length };
    },
    get: async (entity, id) => { try { return await api.get(`api/${e(entity)}/${e(id)}`); } catch (err) { if (err.status === 404) return null; throw err; } },
    operation: (entity, name, input = {}) => api.post(`api/${e(entity)}/${e(name)}`, input),
  };
}
