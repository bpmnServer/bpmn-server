import { adminDisabled, designDisabled, isAdminGroups, isDesignerGroups } from '../userAccess/roles.js';
import { rememberPage } from '../userAccess/pages.js';

/**
 * An answer that is only a message (refused, not found): a page with the menu when a browser opens it, the plain text
 * for anything else, as the pages' scripts read it.
 */
export function answerMessage(req, res, status: number, message: string) {
    if (req.method === 'GET' && req.headers?.accept?.includes('text/html'))
        return res.status(status).render('message', { title: message, message });
    return res.status(status).send(message);
}

/**
 * A visitor not signed in, on a site that lets guests in. GUEST_ACCESS=true (a catalog site): the model catalog only.
 * GUEST_ACCESS=designer: a designer, who makes, changes and runs models; administration and settings ask them to sign in.
 * GUEST_ACCESS=viewer (a try site with Google sign-in): sees what a designer sees and runs models (VIEWER_RUNS), saves
 * nothing: anything else but looking (GET, HEAD) asks them to sign in, and signing up (or with Google) makes them a designer (SIGNUP_GROUPS).
 */
export const GUEST = Object.freeze({ userName: 'guest', name: 'Guest', userGroups: ['GUEST'], guest: true });
export const GUEST_DESIGNER = Object.freeze({ userName: 'guest', name: 'Guest', userGroups: ['GUEST', 'DESIGNER'], guest: true });
export const GUEST_VIEWER = Object.freeze({ userName: 'guest', name: 'Guest', userGroups: ['GUEST', 'DESIGNER'], guest: true, viewer: true });
export const guestKind = (): 'catalog' | 'designer' | 'viewer' | null => {
    const kind = process.env.GUEST_ACCESS;
    return kind === 'true' ? 'catalog' : kind === 'designer' || kind === 'viewer' ? kind : null;
};
/**
 * What a viewer guest may still send besides looking: running, which saves no model. A catalog's simulation (nothing
 * kept), a model's scenarios and their recording and debugger (test instances only), a policy's or a decision's tests.
 * Saving, importing, deleting a model and starting a case ask them to sign in.
 */
export const VIEWER_RUNS = /^\/(ui\/data\/catalog\/simulate|ui\/app\/host\/catalog\/simulate|model\/test\/(run|feature|start|invoke|check|data|restart)|model\/[a-z]+-policy\/[^/]+\/tests\/run|model\/(policy|decision)\/[^/]+\/tests\/run|model\/rules-policy\/[^/]+\/test)$/;
/** What a viewer guest is told when they try to change something. */
export const SIGN_IN_TO_CHANGE = 'Sign in to save models or start cases: visitors may look and run models';
/** Where a guest may go: a designer guest, anywhere a designer may; a catalog guest, the shell, who they are, the catalog. */
export function guestMay(req): boolean {
    const kind = guestKind();
    if (!kind) return false;
    if (kind === 'designer' || kind === 'viewer') return true;
    const url = String(req.originalUrl ?? req.url ?? '').split('?')[0];
    if (!(url === '/ui' || url.startsWith('/ui/'))) return false;
    if (url.startsWith('/ui/tasks/')) return false;
    // the host app: its page and files, and of its API what a catalog's visitor reads (the person, the flavor, the
    // plugins, their settings, the catalog); not the others (processes, storage, events…)
    if (url.startsWith('/ui/app/host/')) return /^\/ui\/app\/host\/(session|flavor|services|me|plugins\/.+|settings\/[^/]+|catalog(\/.*)?)$/.test(url);
    if (url.startsWith('/ui/data/')) return url === '/ui/data/me' || url === '/ui/data/catalog' || url.startsWith('/ui/data/catalog/');
    return true;
}

export class Common {
    webApp;
    constructor(webApp) {
        this.webApp = webApp;
    }

    /**
     * Session-auth gate for the UI routers. Apply router-wide
     * (`router.use(this.isAuthenticated)`) for deny-by-default.
     *
     * `REQUIRE_AUTHENTICATION=false` keeps the historical dev bypass so the
     * demo can be explored without setting up users.
     */
    isAuthenticated(req, res, next) {
        if (process.env.REQUIRE_AUTHENTICATION === 'false') return next();
        if (typeof req.isAuthenticated !== 'function' || req.isAuthenticated() !== true || !req.user) {
            // a guest (GUEST_ACCESS=true): a visitor not signed in reaches the shell and its model catalog, nothing else
            // (no case, no model page, no run, no playground); the rest asks them to sign in, as an administrator does
            if (guestMay(req)) {
                const kind = guestKind();
                // a viewer looks: anything else asks them to sign in, back on the page they were on
                if (kind === 'viewer' && !/^(GET|HEAD|OPTIONS)$/i.test(req.method) && !VIEWER_RUNS.test(String(req.originalUrl ?? req.url ?? '').split('?')[0])) {
                    if (req.accepts?.('html') && !req.xhr && !req.is?.('application/json') && !req.get?.('x-requested-with')) {
                        if (req.session && req.get?.('referer')) {
                            try { const back = new URL(req.get('referer')); if (back.host === req.get('host')) req.session.returnTo = back.pathname + back.search; } catch { /* none */ }
                        }
                        return res.redirect(303, '/login');
                    }
                    return res.status(401).json({ error: { code: 'SIGN_IN', message: SIGN_IN_TO_CHANGE }, errors: SIGN_IN_TO_CHANGE });
                }
                req.user = kind === 'designer' ? GUEST_DESIGNER : kind === 'viewer' ? GUEST_VIEWER : GUEST;
                req.isAdmin = false;
                req.isDesigner = kind !== 'catalog';
                return next();
            }
            // back here after signing in
            rememberPage(req);
            return res.redirect('/login');
        }
        req.isAdmin = isAdminGroups(req.user.userGroups);
        req.isDesigner = isDesignerGroups(req.user.userGroups);
        return next();
    }

    /** Administration turned off (DISABLE_ADMIN=true): answers as if the page did not exist. */
    adminEnabled(req, res, next) {
        if (adminDisabled()) return answerMessage(req, res, 404, 'Administration is turned off on this server');
        return next();
    }

    isAdmin(req, res, next) {
        if (adminDisabled()) return answerMessage(req, res, 404, 'Administration is turned off on this server');
        if (process.env.REQUIRE_AUTHENTICATION === 'false' || req.isAdmin === true) return next();
        return answerMessage(req, res, 403, 'Administrator permission required');
    }

    /** Model design (the model routes): designers and administrators. */
    isDesigner(req, res, next) {
        if (designDisabled()) return answerMessage(req, res, 404, 'Model design is turned off on this server');
        if (process.env.REQUIRE_AUTHENTICATION === 'false' || req.isDesigner === true) return next();
        return answerMessage(req, res, 403, 'Designer permission required');
    }
}
