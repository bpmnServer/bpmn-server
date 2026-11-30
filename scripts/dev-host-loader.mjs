import path from 'node:path';
import { pathToFileURL } from 'node:url';
const packages = path.resolve(import.meta.dirname, '..', 'packages');
const own = new Set(['bpmn-server', 'bpmn-web', 'bpmn-client', 'bpmn-mcp']);
export async function resolve(specifier, context, next) {
    const name = specifier.startsWith('bpmn-') ? specifier.split('/')[0] : null;
    if (name && own.has(name) && !context.parentURL?.includes('/packages/')) {
        const rest = specifier.slice(name.length);
        const target = pathToFileURL(path.join(packages, name)).href + '/';
        // the package's own entry or subpath, as its package.json exports say: resolve it from the checkout's folder
        return next(specifier, { ...context, parentURL: target + 'package.json' });
    }
    return next(specifier, context);
}
