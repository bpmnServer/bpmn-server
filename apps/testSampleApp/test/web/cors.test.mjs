// @features: web-security
// Calls from a browser on another site (CORS, packages/bpmn-web/src/app.ts): only the origin ITSM_HOST names; none when
// it is unset (it allowed any).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, WebClient, why, exitIfAlone } from '../support/webApp.mjs';

test.after(() => exitIfAlone());

const fromOrigin = (web, origin) => new WebClient(web.base).request('GET', '/llms.txt', { headers: { Origin: origin } });

test('ITSM_HOST unset: no other site may call from a browser (no CORS header, not *)', async () => {
    const web = await startWebApp({ env: { ITSM_HOST: '' } });
    try {
        const res = await fromOrigin(web, 'https://elsewhere.example');
        assert.equal(res.status, 200, why(res));
        assert.equal(res.headers.get('access-control-allow-origin'), null);
    }
    finally { await web.stop(); }
});

test('ITSM_HOST set: that origin may', async () => {
    const web = await startWebApp({ env: { ITSM_HOST: 'https://itsm.example' } });
    try {
        const res = await fromOrigin(web, 'https://itsm.example');
        assert.equal(res.headers.get('access-control-allow-origin'), 'https://itsm.example', why(res));
    }
    finally { await web.stop(); }
});
