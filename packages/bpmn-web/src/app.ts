import { siteGuide } from './routes/siteGuide.js';
import { rateLimit } from 'express-rate-limit';
import { levelsFor, issueAiLink, aiLinkHolder, revokeAiLinks, AI_SECTIONS, visitorOf } from './routes/aiAccess.js';
import { originOf } from './routes/modelApi.js';
import { apiTrace } from './routes/middleware/apiTrace.js';
import { correlation } from './routes/middleware/correlation.js';
import { endpointsRouter } from './routes/endpoints.js';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';

import bodyParser from 'body-parser';
import compression from 'compression';
import flash from 'connect-flash';
import busboy from 'connect-busboy'; // middleware for form/file upload
import cors from 'cors';
import errorHandler from 'errorhandler';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import multer from 'multer';
import { BPMNServer, Logger, databaseName, addOnsOf } from 'bpmn-server';

import { UserManager, ownUsers, hostUserManager } from './userAccess/UserManager.js';
import type { IUserManager } from './userAccess/IUserManager.js';
import { pageSessions, pageLocals } from './userAccess/pages.js';
import { useUserStore, isMongoStore, connectMongoose } from './userAccess/userStore.js';
import { useTestsFolder } from './testing/scenarios.js';
import { engineTests } from './testing/engineTests.js';
import { adminDisabled } from './userAccess/roles.js';
import type { WorkflowApplication } from './runtime/WorkflowApplication.js';
import { Workflow } from './routes/workflow.js';
import { Docs } from './routes/docs.js';
import { Model } from './routes/model.js';
import { Dashboards } from './routes/dashboards.js';
import { Ui, classicOff } from './routes/ui.js';
import { embedRouter } from './routes/embed.js';
import { Pages } from './routes/pages.js';
import { API } from './routes/api.js';
import { API2 } from './routes/api2.js';
import { v3Router } from './routes/api/v3.js';
import { answerMessage } from './routes/common.js';
import { errorDetailsHandler } from './routes/middleware/errorDetails.js';
import { processRunErrorHandler } from './routes/runErrors.js';
import { gracefulShutdown } from './runtime/shutdown.js';
import { readOnlyGuard, readOnlyAfterSignIn } from './runtime/readOnly.js';
import { testRunsGuard } from './runtime/testRuns.js';
import { serviceNamesAtStart } from './runtime/serviceNames.js';

const __dirname = import.meta.dirname;
console.log('app.ts from ', import.meta.filename);

const upload = multer({ dest: path.join(__dirname, 'uploads') });



export class WebApp {
	app;
	/** Who signs in: the application's (WorkflowApplication.userManager), else bpmn-web's own. */
	userManager: IUserManager;
	bpmnServer;
	packageJson;
	server;

	application: WorkflowApplication;

	constructor(application: WorkflowApplication) {
		this.application = application;

		const configPath = __dirname + '/../package.json';
		if (fs.existsSync(configPath)) {
	
			this.packageJson= JSON.parse(fs.readFileSync(configPath, 'utf8'));
			var _version = this.packageJson['version'];
			console.log("bpmn-server WebApp.ts version "+ _version);
		}
	

		this.initExpress();

		this.userManager = application.userManager ?? new UserManager(this.app);
		// for whoever asks who signs people in (the API's door, the pages' client): hostUserManager(req)
		this.app.set('userManager', this.userManager);
		// the API's settings of this server (runtime/hostSettings.ts): .env's, unless the application gives its own
		if (application.hostSettings) this.app.set('hostSettings', application.hostSettings);

		// MongoDB through mongoose (on MongoDB only): bpmn-web's own users, and the test sets kept there before 3.5
		connectMongoose();
		this.userManager.init(this.app);
		pageSessions(this.app);
		// READ_ONLY again, now that who is signed in is known: its exempt group (READ_ONLY_EXCEPT_GROUP) may change it
		this.app.use(readOnlyAfterSignIn);
		const wflogger = application.logger ?? new Logger({ toConsole: true });
		// the services' names, read from the delegate's source as the server starts (runtime/serviceNames.ts)
		application.configuration.serviceNames ??= serviceNamesAtStart(application.configuration);
		this.bpmnServer = BPMNServer.launch(
			application.configuration,
			wflogger,
			// where the engine is: ENGINE_AT=http://... (with ENGINE_KEY), or none: everything but running and testing models
			{ ...application.serverOptions, calls: (server) => ({ ...engineTests(server), ...(application.serverOptions?.calls as any)?.(server) }), ...(process.env.ENGINE_AT && process.env.ENGINE_AT !== 'local' ? { engine: process.env.ENGINE_AT, engineKey: process.env.ENGINE_KEY, ...(Number(process.env.ENGINE_TIMEOUT_MS) > 0 ? { engineTimeout: Number(process.env.ENGINE_TIMEOUT_MS) } : {}) } : {}) },
		);
		// users and sessions: on the engine's store (MongoDB, SQLite, memory). On MongoDB, in the database mongoose kept
		// them in before 3.7: the one MONGO_DB_URL names (else test), whatever MONGO_DB_NAME says
		const store = this.bpmnServer.documentStore ?? this.bpmnServer.dataStore?.db;
		const mongo = (application.configuration.database as any)?.MongoDB;
		useUserStore(store, isMongoStore(store) ? databaseName({ db_url: mongo?.db_url }) : databaseName(mongo));
		application.initialize?.(this.bpmnServer);
		// the Test tabs' tests are files beside the models
		useTestsFolder(() => this.bpmnServer.configuration.definitionsPath);

		this.setupExpress();
	
	}
		/**
	 * Create Express server.
	 */
	initExpress() {

		const app = express();
		/**
		 * Express configuration.
		 */
		app.set('host', '0.0.0.0');
		app.set('port', process.env.PORT || 3000);
		app.set('views', path.join(__dirname, '../src/views'));
		app.set('view engine', 'pug');
		// the editors' bundles are cached for a year (public/): their URLs carry their build time, so a new build is
		// a new URL and a browser never keeps running an old one
		app.locals.asset = (file: string) => {
			try {
				return `${file}?v=${Math.round(fs.statSync(path.join(__dirname, '../public', file)).mtimeMs)}`;
			}
			catch {
				return file;
			}
		};
		// whether an add-on is on (engine/AddOns.ts), as the server started: a page offers an add-on's parts only then
		// (worked out when first asked: the server is launched after the app is set up)
		let addOnsOn: Set<string>;
		// `policies`, one add-on before 3.7.5: any of the three it became (an application's own pages may ask for it)
		app.locals.addOnOn = (name: string) => {
			addOnsOn ??= new Set(addOnsOf(this.bpmnServer).map(a => a.name));
			// assignment, notification, security, rules: parts of the Policies add-on since 3.8 (a page may still ask by them)
			return ['assignment', 'notification', 'security', 'rules'].includes(name) ? addOnsOn.has('policies') || addOnsOn.has(name) : addOnsOn.has(name);
		};
		// first: every request has a correlation id, for what it logs and calls (routes/middleware/correlation.ts)
		app.use(correlation());
		app.use(compression());
		// Security headers. CSP is disabled because the modeler/UI loads inline scripts
		// and a CDN; HSTS only takes effect over HTTPS (harmless over HTTP).
		app.use(helmet({ contentSecurityPolicy: false }));
		// Trust the TLS-terminating proxy (or our own HTTPS listener) so `secure`
		// cookies and req.ip work. Enabled only when serving over TLS.
		if (process.env.HTTPS === 'true' || process.env.SECURE_COOKIES === 'true') {
			app.set('trust proxy', 1);
		}
        // a browser on another origin may call only when ITSM_HOST names it; unset, none may (no CORS headers: the
        // browser keeps to this site). It allowed any origin (cors with no origin answers *).
        if (process.env.ITSM_HOST?.trim())
            app.use(cors({
                origin: process.env.ITSM_HOST.trim(),
            }));
		// an AI link's key is a credential: not in the request log
		morgan.token('url', (req: any) => String(req.originalUrl || req.url).replace(/\/ai\/bpt_[\w-]+/g, '/ai/bpt_***'));
		// a route that is asked all the time (a page polling) sets res.locals.quiet: not in the request log
		app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', { skip: (req, res: any) => res.locals?.quiet === true }));
		const bodyLimit = process.env.BODY_LIMIT || '50mb';
		app.use(bodyParser.json({ limit: bodyLimit }));
		app.use(bodyParser.urlencoded({ limit: bodyLimit, extended: true }));

		app.use(busboy());

		// READ_ONLY=true: the processes and the server's setup can't be changed, through a page or an API (runtime/readOnly.ts);
		// before every route, the sign-in's account pages too
		app.use(readOnlyGuard);
		// APP_ENV=production: no tests run, so its database holds no test cases (runtime/testRuns.ts)
		app.use(testRunsGuard);

		// Unauthenticated health/readiness probe for load balancers (before auth).
		app.get('/healthz', (req, res) => {
			// on MongoDB, mongoose's readyState: 0=disconnected 1=connected 2=connecting 3=disconnecting; another
			// store (SQLite, memory) is a file or this process's memory, there when the server is
			const onMongo = !process.env.DATABASE?.startsWith('sqlite:');
			const mongoState = onMongo ? mongoose.connection?.readyState ?? 0 : undefined;
			const ok = !onMongo || mongoState === 1;
			res.status(ok ? 200 : 503).json({
				status: ok ? 'ok' : 'degraded',
				uptime: process.uptime(),
				...(onMongo ? { mongo: mongoState } : { database: 'sqlite' }),
			});
		});

		this.app = app;
	}
	setupExpress() {
		const app = this.app;

		pageLocals(app);
		this.userManager.setup(app);

		this.setupRoutes();

		/**
		 * Error Handler.
		 */
		// a process that fails while running: what went wrong and what the model's checks find
		app.use(processRunErrorHandler);
		if (process.env.NODE_ENV === 'development') {
			// only use in development
			app.use(errorHandler());
		} else {
			app.use(errorDetailsHandler);
		}

	}

	/**
	 * Start the HTTP listener after the application and routes have been composed.
	 * Keeping this separate from construction allows applications and tests to use
	 * the Express app without opening a network port.
	 */
	start() {
		const app = this.app;
		const port = app.get('port');
		const useHttps =
			process.env.HTTPS === 'true' && !!process.env.SSL_KEY_PATH && !!process.env.SSL_CERT_PATH;

		let server;
		if (useHttps) {
			server = https.createServer(
				{ key: fs.readFileSync(process.env.SSL_KEY_PATH), cert: fs.readFileSync(process.env.SSL_CERT_PATH) },
				app,
			);
		} else {
			server = http.createServer(app);
		}

		server.listen(port, () => {
			const proto = useHttps ? 'https' : 'http';
			console.log('App is running at %s://localhost:%s in %s mode', proto, port, app.get('env'));
			console.log('  Press CTRL-C to stop\n');
		});

		this.server = server;
		this.installShutdownHandlers(server);

		return app;
	}

	/**
	 * Process-level resilience: log unhandled errors, and on SIGTERM/SIGINT stop
	 * accepting connections, stop the engine (timers off, running executions given
	 * ENGINE_SHUTDOWN_TIMEOUT_MS to finish and release their locks), close Mongo, then
	 * exit (force-exit after a timeout so a stuck connection can't block restart).
	 */
	installShutdownHandlers(server) {
		let stopping = false;
		const shutdown = (signal) => {
			if (stopping) return;
			stopping = true;
			console.log(`${signal} received — shutting down gracefully...`);
			const engineTimeoutMs = this.bpmnServer?.configuration?.shutdownTimeout ?? 10_000;
			const graceMs = 5_000;
			// the backstop: every stage below is bounded, this only catches what is not
			setTimeout(() => process.exit(1), engineTimeoutMs + 3 * graceMs).unref();
			gracefulShutdown({
				server,
				bpmnServer: this.bpmnServer,
				closeDatabase: () => mongoose.connection.close(false),
				engineTimeoutMs,
				graceMs,
			}).then(result => process.exit(result.clean ? 0 : 1), () => process.exit(1));
		};
		process.on('SIGTERM', () => shutdown('SIGTERM'));
		process.on('SIGINT', () => shutdown('SIGINT'));
		process.on('unhandledRejection', (reason) => console.error('Unhandled Rejection:', reason));
		process.on('uncaughtException', (err) => {
			console.error('Uncaught Exception:', err);
			process.exit(1);
		});
	}

	setupRoutes() {
		const { api = true, ui = true } = this.application;
		// the application's routes first, then the API routers: the UI router at '/' requires a session
		// for every path it sees, which would send API-key callers to /login.
		// for what has the request but not the server (signing out revokes the pages' token: routes/api/pageClient.ts)
		this.app.set('bpmnServer', this.bpmnServer);
		this.application.routes?.(this.app, this);
		// where an AI agent given this site's address starts; no sign-in
		this.app.get('/llms.txt', (req, res, next) => siteGuide(this, req).then(text => res.type('text/markdown').send(text), next));
		// the AI Agents add-on's (docs/design/add-ons.md): off, its pages are not there
		this.app.use('/ai', (req, res, next) => this.app.locals.addOnOn?.('ai') === false
			? answerMessage(req, res, 404, 'Links for AI agents are off on this site (the AI Agents add-on).') : next());
		// a link for a person's AI agent: an API token that acts as them, at the level they choose (routes/aiAccess.ts)
		this.app.get('/ai/key', async (req, res, next) => {
			try {
				// with the application's user manager too: its sign-in says who, and the link acts as them (docs/design/host-users.md);
				// without sign-in (REQUIRE_AUTHENTICATION=false), a visitor of their own (aiAccess.ts, visitorOf)
				const person = req.user ?? visitorOf(req.session);
				if (!person) {
					req.session.returnTo = req.originalUrl;
					return res.redirect('/login');
				}
				const levels = levelsFor(person);
				const revoked = req.query.revoked !== undefined ? Number(req.query.revoked) : undefined;
				if (!levels.length)
					return res.render('aiKey', { title: 'AI Agent', levels, level: null, revoked, sections: [] });
				// what the agent helps with (help, work, design, integrate, install), each at its level; a section whose level is
				// not theirs is not offered, but integrate and install, whose prompts need no link, for whoever designs (with a link
				// only when the administer level is theirs)
				const sections = AI_SECTIONS.filter(s => levels.includes(s.level) || (['integrate', 'install'].includes(s.id) && levels.includes('design')));
				const askedFor = String(req.query.for ?? '');
				const fromLevel = { work: 'work', design: 'design', administer: 'integrate' }[String(req.query.level ?? '')];
				const section = sections.find(s => s.id === askedFor) ?? sections.find(s => s.id === fromLevel)
					?? sections.find(s => s.id === 'design') ?? sections[0];
				const level = levels.includes(section.level) ? section.level : null;
				const issued = level ? await issueAiLink(this.bpmnServer, person, level) : undefined;
				const url = issued ? `${originOf(req)}/ai/${issued.key}` : undefined;
				if (req.query.format === 'json')
					return res.json({ url, level, levels, for: section.id, expiresAt: issued?.expiresAt, minutes: issued?.minutes, userName: person.userName, groups: issued?.groups });
				// integrate: the prompts made from the application's contract (routes/integration.ts, agentPrompt)
				let integrate;
				if (section.id === 'integrate') {
					const { agentPrompt } = await import('./routes/integration.js');
					let contract = null;
					try { contract = this.bpmnServer.appDelegate?.describe?.() ?? null; } catch { contract = null; }
					if (contract) {
						const folder = process.cwd();
						const models = (Array.isArray(contract.models) ? contract.models : []).filter(m => typeof m?.name === 'string').map(m => ({ name: m.name, selected: true }));
						const args = { name: contract.name, folder, models } as any;
						integrate = { name: contract.name, startFolder: path.dirname(folder), models: models.length,
							services: agentPrompt(args, 1), screens: agentPrompt(args, 2), both: agentPrompt(args, 3) };
					}
				}
				res.render('aiKey', { title: 'AI Agent', url, level, levels, sections, section: section.id, origin: originOf(req), integrate,
					userName: person.userName, groups: issued?.groups ?? [], expiresAt: issued?.expiresAt, minutes: issued?.minutes, revoked });
			}
			catch (error) { next(error); }
		});
		this.app.post('/ai/revoke', async (req, res, next) => {
			const person = req.user ?? visitorOf(req.session);
			if (!person) return res.redirect('/login');
			try { res.redirect(`/ai/key?revoked=${await revokeAiLinks(this.bpmnServer, person.userName)}`); }
			catch (error) { next(error); }
		});
		// what the agent reads first: whom it acts as, at which level, until when, and where to start
		this.app.get('/ai/:key', async (req, res, next) => {
			try {
				const holder = await aiLinkHolder(this.bpmnServer, req.params.key);
				res.type('text/markdown');
				if (!holder)
					return res.status(401).send('# This link no longer works\n\nIt expired, was revoked, or is not a link of this site. '
						+ 'Ask the person who gave it to you for a new one: they get it, signed in, at /ai/key.\n');
				const origin = originOf(req), api = `${origin}/api/v3`;
				const may = {
					work: 'start processes, work on the tasks you have a part in, read the instances you may see and why they went their way (the Rationale)',
					design: 'as work, and read, check, save and test models (their .feature)',
					administer: 'as work, and read the settings (secrets show as ***) and run their checks, to advise the administrator: you change nothing, and never ask for or show a secret; the administrator enters secrets and makes changes themselves, through the setup',
				};
				res.send([
					'# Access to this BPMN Server',
					'',
					`You act as **${holder.userName}**${holder.groups.length ? ` (groups: ${holder.groups.join(', ')})` : ''}, `
						+ `at the **${holder.scope}** level, until ${new Date(holder.expiresAt).toISOString()}: with their rights, and no more than this level.`,
					'',
					`At this level you may ${may[holder.scope]}. Anything else answers 403.`,
					'',
					'## Rules',
					'',
					'1. Use curl only (or your own HTTP calls): never a browser, browser tool or computer use. The site\'s pages need a '
						+ 'sign-in you do not have; you would only see a login page.',
					`2. Use the API, ${api}, only.`,
					`3. Send the header \`Authorization: Bearer ${req.params.key}\` on every call.`,
					'',
					'## Start',
					'',
					`- Read ${origin}/llms.txt (no key needed): this site, and how to build workflows on it.`,
					`- The operations: ${api}/openapi.json (no key needed).`,
					'',
					'For example, who you are and what you may do:',
					'',
					'```',
					`curl -H "Authorization: Bearer ${req.params.key}" ${api}/me`,
					'```',
					'',
				].join('\n'));
			}
			catch (error) { next(error); }
		});
		if (api) {
			// API_RATE_LIMIT: calls a minute from one address, on every API (/api, /api2, /api/v3, /admin/...); unset, no
			// limit, as before. A client over it is answered 429 with Retry-After (the Fable Review, M6)
			const perMinute = Number(process.env.API_RATE_LIMIT);
			if (perMinute > 0)
				this.app.use(['/api', '/api2', '/admin/api', '/admin/api2'], rateLimit({
					windowMs: 60_000, limit: perMinute, standardHeaders: true, legacyHeaders: false,
					message: { error: { code: 'RATE_LIMITED', message: `More than ${perMinute} calls a minute: wait and try again` } },
				}));
			// API_TRACE: every API call and its answer, to replay what a client did (v3's too)
			this.app.use(['/api', '/api2'], apiTrace());
			// v3 before v1: /api would take /api/v3 for one of its own paths
			this.app.use('/api/v3', v3Router(this.bpmnServer, { users: ownUsers(this.userManager) }));
			this.app.use('/api', (new API(this)).config());
			this.app.use('/api2', (new API2(this)).config());
			if (!adminDisabled()) {
				this.app.use('/admin/api', (new API(this)).adminConfig());
				this.app.use('/admin/api2', (new API2(this)).adminConfig());
			}
			else
				this.app.use(['/admin/api', '/admin/api2'], (req, res) =>
					res.status(404).json({ errors: 'Administration is turned off on this server' }));
		}
		if (ui)
			this.setupUiRoutes();
	}

	setupUiRoutes() {
		var router = express.Router();
		var root=path.join(__dirname,'../');
		// a package's folder: in our node_modules, else in a parent's (npm workspaces install them at the root)
		const pkg = (name: string) => {
			for (let dir = root; ; dir = path.dirname(dir)) {
				const candidate = path.join(dir, 'node_modules', name);
				if (fs.existsSync(candidate) || dir === path.dirname(dir)) return candidate;
			}
		};

		router.use('/vendor/gsap', express.static(path.join(pkg('gsap'), 'dist'), { maxAge: 31557600000 }));
		// the design tokens every page loads, signed in or not (the sign-in page too): the UI framework's copy, by
		// version (ui/vendor/omnibuilder-ui/<version>/, so cached a year), and OWF's aliases of them (ui/theme)
		router.use('/ui/vendor', express.static(path.join(root, 'ui/vendor'), { maxAge: 31557600000 }));
		router.use('/ui/theme', express.static(path.join(root, 'ui/theme'), { maxAge: 0 }));
		router.use('/', express.static(path.join(root, 'public'), { maxAge: 31557600000 }));
		router.use('/js/lib', express.static(path.join(pkg('chart.js'), 'dist'), { maxAge: 31557600000 }));
		router.use('/js/lib', express.static(path.join(pkg('popper.js'), 'dist/umd'), { maxAge: 31557600000 }));
		router.use('/js/lib', express.static(path.join(pkg('bootstrap'), 'dist/js'), { maxAge: 31557600000 }));
		router.use('/js/lib', express.static(path.join(pkg('jquery'), 'dist'), { maxAge: 31557600000 }));
		router.use('/webfonts', express.static(path.join(pkg('@fortawesome/fontawesome-free'), 'webfonts'), { maxAge: 31557600000 }));
		this.app.use('/', router);

		// the pages an application hands a person to, by a handoff: their own session, not the pages' sign-in (routes/embed.ts)
		this.app.use('/owf', embedRouter());
		// interaction endpoints (the endpoints add-on): a secret address that does one operation, no session (routes/endpoints.ts)
		this.app.use('/e', endpointsRouter());
		this.app.use('/dashboard', (new Dashboards(this)).config());
		// the 3.9 product UI: one shell, its pages drawn from JSON (routes/ui.ts, packages/bpmn-web/ui)
		// pages as JSON, built by one builder in the browser (routes/pages.ts, ui/page): before /ui, whose static files they are not
		this.app.use('/ui/page', (new Pages(this)).config());
		this.app.use('/ui', (new Ui(this)).config());
		// a catalog site's catalog.json at its address, where another server's CATALOG_URL reads it (routes/ui.ts)
		this.app.get('/catalog.json', (req, res) => res.redirect(307, '/ui/catalog.json'));
		// /user was a second copy of the workflow pages (routes/endUser.ts, gone in 3.7: the Fable Review, M2): its
		// addresses go to the one set; a form posted there is sent on as it was (307)
		this.app.use('/user', (req, res) => {
			const to = req.path === '/' || req.path.startsWith('/select/') ? '/' : req.path;
			const query = to === '/' ? '' : req.originalUrl.slice(req.originalUrl.indexOf('?') >= 0 ? req.originalUrl.indexOf('?') : req.originalUrl.length);
			res.redirect(['GET', 'HEAD'].includes(req.method) ? 302 : 307, to + query);
		});
		// a site of the new pages only (ui-shell.json: classic false): its address opens the shell, or the page UI_HOME
		// names on this site (/ui/app/: the host app); /?owf, today's page
		const uiHome = () => /^\/(?!\/)[^\s]*$/.test(process.env.UI_HOME ?? '') ? process.env.UI_HOME : '/ui/';
		this.app.get('/', (req, res, next) => classicOff() && !('owf' in (req.query ?? {})) ? res.redirect(uiHome()) : next());
		this.app.use('/', (new Workflow(this)).config());
		this.app.use('/docs', (new Docs(this)).config());
		this.app.use('/model', (new Model(this)).config());
		// no such page: with the menu, as any other
		this.app.use((req, res) => answerMessage(req, res, 404, `There is no page ${req.path}`));

	}

}
