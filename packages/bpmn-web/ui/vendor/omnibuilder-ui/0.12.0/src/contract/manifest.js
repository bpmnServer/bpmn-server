// A plugin's manifest (plugin.json) read as a host reads it: the problems that keep it from loading, each said.
// schemas/plugin-manifest.schema.json is the full definition; this checks what loading depends on, with no dependency.
import { KINDS, PRIVILEGES } from './kinds.js';
import { SERVICE_NAMES } from './services.js';
import { parse, validRange } from './semver.js';

const FIELDS = ['id', 'version', 'title', 'description', 'framework', 'entry', 'contributes', 'services', 'settings', 'privileges'];

/** The problems of a manifest; none when a host may load it. */
export function manifestProblems(m) {
  const out = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['not a JSON object'];
  for (const k of Object.keys(m)) if (!FIELDS.includes(k)) out.push(`${k}: not a field of a manifest`);
  if (typeof m.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(m.id)) out.push('id: lowercase letters, digits and -, up to 63');
  if (!parse(m.version)) out.push('version: a version, like 1.0.0');
  if (typeof m.title !== 'string' || !m.title) out.push('title: required');
  if (!validRange(m.framework)) out.push('framework: a version range, like ^1.0.0');
  if (m.entry !== undefined && (typeof m.entry !== 'string' || m.entry.startsWith('/') || m.entry.split('/').includes('..'))) out.push('entry: a module inside the plugin\'s folder');
  const seen = new Set();
  for (const [i, c] of (Array.isArray(m.contributes) ? m.contributes : m.contributes === undefined ? [] : [null]).entries()) {
    if (!c || typeof c !== 'object') { out.push(`contributes: a list of { kind, id }`); break; }
    if (!KINDS.includes(c.kind)) out.push(`contributes[${i}]: no kind ${JSON.stringify(c.kind)}`);
    if (typeof c.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(c.id)) out.push(`contributes[${i}]: an id`);
    if (c.privilege !== undefined && !PRIVILEGES.includes(c.privilege)) out.push(`contributes[${i}]: no privilege ${JSON.stringify(c.privilege)}`);
    const key = `${c.kind}:${c.id}`;
    if (seen.has(key)) out.push(`contributes: ${key} twice`);
    seen.add(key);
  }
  for (const part of ['requires', 'optional']) {
    const s = m.services?.[part];
    if (s === undefined) continue;
    for (const [name, range] of Object.entries(s || {})) {
      if (!SERVICE_NAMES.includes(name)) out.push(`services.${part}: no service ${name}`);
      else if (!validRange(range)) out.push(`services.${part}.${name}: a version range`);
    }
  }
  return out;
}
