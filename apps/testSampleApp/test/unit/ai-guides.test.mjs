// @features: ai-remote-development
// The guides bpmn-web ships for AI agents (node_modules/bpmn-web/ai/): their links lead to the published docs, since
// only three pages are beside them in the package (packages/bpmn-web/scripts/copy-ai-guides.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { siteLinks, DOCS } from '../../../../packages/bpmn-web/scripts/copy-ai-guides.mjs';

test('a shipped guide links the published pages: from its own folder, with the anchor kept', () => {
    const text = 'See [handoffs](../handoffs.md), [who](../connectors.md#who-each-request-is-for), '
        + '[chat](chat-assistants.md) and [the site](https://example.com/x.md).';
    assert.equal(siteLinks(text, 'ai/integrating-an-application.md'),
        `See [handoffs](${DOCS}handoffs/), [who](${DOCS}connectors/#who-each-request-is-for), `
        + `[chat](${DOCS}ai/chat-assistants/) and [the site](https://example.com/x.md).`);
    assert.equal(siteLinks('[the API](api-v3.md)', 'e2e.md'), `[the API](${DOCS}api-v3/)`, 'a page at the top: no folder');
});
