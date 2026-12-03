// The owf: namespace, published where it says it is: http://omniworkflow.com/schema/owf/1.0 (PUBLISHING.md, in
// bpmn-internal). Writes into a folder of the website's repository (omniworkflow.com, next to this one):
//   owf.json     the moddle descriptor, as bpmn-js and bpmn-moddle load it (packages/bpmn-web/modeler/src/owf.json)
//   index.html   the page the namespace's address opens: what each extension is, and how to load the descriptor
//
//   node scripts/owf-schema.mjs ../omniworkflow.com/schema/owf/1.0            write them
//   node scripts/owf-schema.mjs ../omniworkflow.com/schema/owf/1.0 --check    is the published copy this one?
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const [target, flag] = process.argv.slice(2);
if (!target) { console.error('usage: node scripts/owf-schema.mjs <folder> [--check]'); process.exit(1); }
const source = path.join(root, 'packages', 'bpmn-web', 'modeler', 'src', 'owf.json');
const descriptor = JSON.parse(fs.readFileSync(source, 'utf8'));

const esc = text => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ownName = name => name.includes(':') ? name : `owf:${name}`;
const props = type => (type.properties ?? []).map(p =>
    `<code>${esc(p.isAttr ? `owf:${p.name}` : `<owf:${p.name}>`)}</code> <span class="type">${esc(p.type)}</span>`).join('<br>');
const rows = descriptor.types.map(t => `      <tr>
        <td><code>${esc(ownName(t.name))}</code>${t.isAbstract ? '' : ' <span class="type">element</span>'}</td>
        <td>${(t.extends ?? t.superClass ?? []).map(e => `<code>${esc(e)}</code>`).join(', ')}</td>
        <td>${props(t) || '&nbsp;'}</td>
        <td>${esc(t.description)}</td>
      </tr>`).join('\n');

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>owf: OmniWorkflow's BPMN extensions</title>
  <style>
    body { font: 16px/1.5 system-ui, sans-serif; max-width: 1100px; margin: 40px auto; padding: 0 20px; color: #1e293b; }
    code { font-size: 14px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
    table { border-collapse: collapse; width: 100%; font-size: 14px; }
    th, td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e2e8f0; }
    .type { color: #64748b; font-size: 12px; }
    pre { background: #f1f5f9; padding: 12px; overflow-x: auto; }
  </style>
</head>
<body>
  <h1>owf: OmniWorkflow's BPMN extensions</h1>
  <p>${esc(descriptor.description)}</p>
  <p>Namespace: <code>${esc(descriptor.uri)}</code>, prefix <code>${esc(descriptor.prefix)}</code>. A model declares it on its
    definitions: <code>xmlns:owf="${esc(descriptor.uri)}"</code>. A BPMN tool that does not know it keeps it as it is.</p>
  <h2>The descriptor</h2>
  <p><a href="owf.json">owf.json</a>: a moddle descriptor, as <a href="https://www.npmjs.com/package/camunda-bpmn-moddle">Camunda's</a>
    is. Some of its extensions extend Camunda's form fields, so load both:</p>
  <pre>import BpmnModdle from 'bpmn-moddle';
import camunda from 'camunda-bpmn-moddle/resources/camunda.json';
const owf = await (await fetch('${esc(descriptor.uri)}/owf.json')).json();
const moddle = new BpmnModdle({ camunda, owf });</pre>
  <h2>The extensions</h2>
  <table>
    <thead><tr><th>Type</th><th>On</th><th>Attributes and elements</th><th>What it is</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  <p>More: <a href="https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/owf-namespace.md">the owf: namespace</a>,
    and <a href="https://omniworkflow.com">OmniWorkflow</a>.</p>
</body>
</html>
`;

const files = { 'owf.json': JSON.stringify(descriptor, null, 2) + '\n', 'index.html': page };
const folder = path.resolve(target);
if (flag === '--check') {
    const stale = Object.entries(files).filter(([name, text]) => {
        try { return fs.readFileSync(path.join(folder, name), 'utf8') !== text; } catch { return true; }
    }).map(([name]) => name);
    if (stale.length) { console.error(`${folder}: ${stale.join(', ')} not this checkout's: run node scripts/owf-schema.mjs ${target}`); process.exit(1); }
    console.log(`${folder}: the published owf: namespace is this checkout's`);
}
else {
    fs.mkdirSync(folder, { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), text);
    console.log(`${folder}: owf.json and index.html written`);
}
