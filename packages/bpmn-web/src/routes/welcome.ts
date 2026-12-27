import FS from 'node:fs';
import path from 'node:path';
import { markdownHtml } from './markdown.js';

/**
 * The site's address (`/`): a page that says what this is, for everyone, signed in or not (3.9). Its text is the
 * application's own: `welcome.md` in its folder (where `ui-shell.json` is), in the pages' safe Markdown
 * (routes/markdown.ts); without one, OWF's own words. Below it, where each person goes (views/welcome.pug): Design,
 * Administration and My work as their role allows, Sign in for a visitor. Signing in still takes a person to their
 * work (roles.ts `home`), and `/home` is that address.
 */
export const DEFAULT_WELCOME = `# Welcome

This is a workflow server: **OWF**, an open-source BPMN engine with its own web pages.

- **Models** (BPMN diagrams) say how work flows: who does what, in which order, and what the server does by itself.
- **Cases** are the runs of a model. Each one keeps its data and its history.
- **Tasks** are the steps waiting for a person. They appear under My work for whoever may do them.

To learn more, read [the documentation](https://bpmnserver.github.io/bpmn-server/) or watch
[the videos](https://omniworkflow.com/videos/): one for each tutorial, and the features one at a time.

An application on OWF describes itself here: put a \`welcome.md\` in its folder.
`;

/** The application's welcome.md, or OWF's own text when it has none. Read each time: edit it and reload. */
export function welcomeText(): string {
    try { return FS.readFileSync(path.resolve('welcome.md'), 'utf8'); }
    catch { return DEFAULT_WELCOME; }
}

/** GET /: the welcome page (views/welcome.pug). */
export function welcome(req, res) {
    res.render('welcome', { title: 'Welcome', welcome: markdownHtml(welcomeText()) });
}
