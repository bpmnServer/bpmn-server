// The guides for AI agents that the package ships in ai/ (node_modules/bpmn-web/ai/): copies of the docs' pages, with
// their relative links (../handoffs.md, chat-assistants.md#x) made the published site's, since only these three pages
// are beside them there. `npm run build:guide`, from packages/bpmn-web.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOCS = 'https://bpmnserver.github.io/bpmn-server/';
const PAGES = ['ai/building-workflows.md', 'ai/integrating-an-application.md', 'e2e.md'];

/** A page's text with its relative .md links made the site's: `page` is its path in docs/docs (ai/x.md). */
export function siteLinks(text, page) {
    const folder = path.posix.dirname(page);
    return text.replace(/\]\(([\w./-]+?)\.md(#[\w-]*)?\)/g,
        (_, target, anchor = '') => `](${DOCS}${path.posix.normalize(path.posix.join(folder, target))}/${anchor})`);
}

const docs = path.resolve('..', '..', 'docs', 'docs');
if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
    fs.mkdirSync('ai', { recursive: true });
    for (const page of PAGES)
        fs.writeFileSync(path.join('ai', path.posix.basename(page)), siteLinks(fs.readFileSync(path.join(docs, page), 'utf8'), page));
}
