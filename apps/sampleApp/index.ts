// Starts bpmn-web with this application's settings, delegate and connectors.
// npm start: the web server; npm run setup: the settings step by step (bpmn-server setup), then prepares the database and stops; npm run cli: the console.
// SERVE in .env: both (default), api (the REST APIs only) or ui (the web pages only).
import { start } from 'bpmn-web';
import { config, connectorsPath } from './settings/config.js';
import { AppDelegate } from './delegates/appDelegate.js';
import { hrRoutes, hrConnector } from './hr/routes.js';

const serve = (process.env.SERVE || 'both').toLowerCase();

// The console (npm run cli) has no web server: there is no port and no web, so the in-process HR API is served on this
// machine's PORT for the console's life only (if the web server already is, it serves it), and the connector is made before the
// console asks for anything. Then `sv recordLeave ...` reaches HR as it does from a running server.
if (process.argv.includes('--cli')) {
    const { default: express } = await import('express');
    const hr = express();
    hr.use(express.json());
    hrRoutes(hr);
    await new Promise<void>(resolve => hr.listen(Number(process.env.PORT) || 3000, '127.0.0.1', () => resolve()).on('error', () => resolve()));
}

// No sign-in by default: this sample is a demonstration on your own machine, so whoever reaches it is an administrator
// (bpmn-web's REQUIRE_AUTHENTICATION=false) and it answers this machine only. DEMO_NO_LOGIN=false in .env asks for sign-in
// again; under NODE_ENV=production sign-in stays on unless DEMO_NO_LOGIN=true. The API stays as it is: the key and tokens.
const asked = String(process.env.DEMO_NO_LOGIN ?? '').trim().toLowerCase();
const demo = asked === 'true' || (asked === '' && process.env.NODE_ENV !== 'production');
if (demo) {
    if (process.env.NODE_ENV === 'production')
        throw new Error('DEMO_NO_LOGIN is for a demonstration on your own machine: not with NODE_ENV=production');
    process.env.REQUIRE_AUTHENTICATION = 'false';
    console.warn('NO SIGN-IN: whoever reaches this server is an administrator. It answers this machine only. DEMO_NO_LOGIN=false in .env asks for sign-in.');
}
const thisMachine = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const webApp = await start({
    config: config(),
    appDelegate: AppDelegate,
    elementTemplatesPath: connectorsPath,
    // the HR application, in this process: its API at /api/hr, called by models through the connector `hr`
    routes: app => {
        // this machine only (mounted before bpmn-web's routes)
        if (demo) app.use((req, res, next) => thisMachine.has(req.socket.remoteAddress ?? '') ? next() : res.status(403).send('This demonstration answers the machine it runs on only.'));
        hrRoutes(app);
    },
    // the REST APIs: /api, /api2 (bpmn-client)
    api: serve !== 'ui',
    // the web pages: tasks, instances, the model editor, administration
    ui: serve !== 'api',
    setupOnly: process.argv.includes('--setup'),
    console: process.argv.includes('--cli'),
});
await hrConnector(webApp.bpmnServer);
