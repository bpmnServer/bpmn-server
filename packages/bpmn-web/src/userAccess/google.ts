/**
 * Sign in with Google (GOOGLE_CLIENT_ID, docs/docs/settings.md): offered only on a server that names a client id, such as
 * try.omniworkflow.com. The page shows Google's button (Google Identity Services); Google gives the browser an ID token,
 * which comes here (POST /auth/google) and is checked against Google's keys, never trusted as the browser says it.
 *
 * Who it signs in: the account linked to that Google account, else the account with its email address (Google has
 * verified it), which is then linked; else, when self-registration is on (DISABLE_SIGNUP), a new account with the
 * groups SIGNUP_GROUPS gives (DESIGNER on a try site). An account made this way has no password.
 */
import { createPublicKey, createVerify } from 'crypto';
import User from './models/User.js';
import { UserService, userNameProblem } from './UserService.js';
import { home, signupDisabled, signupGroups } from './roles.js';

export type GoogleIdentity = { subject: string, email: string, name: string };
export interface GoogleVerifier { verify(credential: unknown): Promise<GoogleIdentity> }

/** The OAuth client id Google sign-in uses: none, no Google sign-in. */
export const googleClientId = (): string | null => (process.env.GOOGLE_CLIENT_ID ?? '').trim() || null;

class GoogleRefused extends Error { constructor(message: string, readonly status = 401) { super(message); } }

const GOOGLE_KEYS = 'https://www.googleapis.com/oauth2/v3/certs';

/** Checks a Google ID token: Google's signature (RS256, its published keys), issuer, audience (our client id), expiry, a verified email. */
export class GoogleIdTokenVerifier implements GoogleVerifier {
    private keys: { at: number, list: any[] } | null = null;
    constructor(private readonly clientId: string, private readonly fetchKeys: typeof fetch = fetch, private readonly now = () => Math.floor(Date.now() / 1000)) { }

    async verify(credential: unknown): Promise<GoogleIdentity> {
        if (typeof credential !== 'string' || !credential) throw new GoogleRefused('The Google sign-in sent nothing.');
        const [head, body, signature, extra] = credential.split('.');
        if (!head || !body || !signature || extra !== undefined) throw new GoogleRefused('The Google sign-in is not valid.');
        let header: any, claims: any;
        try {
            header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
            claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        } catch { throw new GoogleRefused('The Google sign-in is not valid.'); }
        if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new GoogleRefused('The Google sign-in is signed in a way not accepted.');
        const jwk = (await this.publicKeys(header.kid)).find(key => key.kid === header.kid && key.kty === 'RSA');
        if (!jwk) throw new GoogleRefused('The Google sign-in is signed with a key Google does not list.');
        const check = createVerify('RSA-SHA256');
        check.update(`${head}.${body}`);
        check.end();
        if (!check.verify(createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url')))
            throw new GoogleRefused('The Google sign-in signature is wrong.');
        const now = this.now();
        const issuer = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
        const audience = claims.aud === this.clientId || (Array.isArray(claims.aud) && claims.aud.includes(this.clientId));
        if (!issuer || !audience || typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string'
            || claims.email_verified !== true || typeof claims.exp !== 'number' || claims.exp <= now
            || (typeof claims.iat === 'number' && claims.iat > now + 300))
            throw new GoogleRefused('The Google sign-in is for another site, has expired, or its email is not verified.');
        return { subject: claims.sub, email: claims.email.trim().toLowerCase(), name: typeof claims.name === 'string' && claims.name ? claims.name : claims.email };
    }

    /** Google's keys, kept an hour; read again at once when a token names a key not among them (Google turned its keys). */
    private async publicKeys(kid: string): Promise<any[]> {
        const fresh = this.keys && Date.now() - this.keys.at < 60 * 60 * 1000;
        if (fresh && this.keys!.list.some(key => key.kid === kid)) return this.keys!.list;
        let answer: Response;
        try { answer = await this.fetchKeys(GOOGLE_KEYS, { headers: { accept: 'application/json' } }); }
        catch { throw new GoogleRefused('Google could not be reached to check the sign-in: try again.', 503); }
        const list = answer.ok ? (await answer.json().catch(() => ({})))?.keys : null;
        if (!Array.isArray(list)) throw new GoogleRefused('Google could not be reached to check the sign-in: try again.', 503);
        this.keys = { at: Date.now(), list };
        return list;
    }
}

let verifier: GoogleVerifier | null = null;
let verifierFor: string | null = null;
let substitute: GoogleVerifier | null = null;
/** A test's stand-in for Google's check (null: Google's own again). */
export function useGoogleVerifier(stand: GoogleVerifier | null) { substitute = stand; }
function googleVerifier(clientId: string): GoogleVerifier {
    if (substitute) return substitute;
    if (!verifier || verifierFor !== clientId) { verifier = new GoogleIdTokenVerifier(clientId); verifierFor = clientId; }
    return verifier;
}

/** A user name for a new account, from its email: its part before @, kept to the rule, made unique (ann, ann2, ...). */
async function freeUserName(email: string): Promise<string> {
    let base = email.split('@')[0].replace(/[^A-Za-z0-9._-]/g, '').slice(0, 56);
    if (userNameProblem(base)) base = 'user';
    const users = new UserService();
    for (let n = 1; ; n++) {
        const name = n === 1 ? base : `${base}${n}`;
        if (!await users.userNamed(name)) return name;
    }
}

/** The account a Google identity signs in: linked, or found by its email and linked, or made; null when none may be made. */
export async function accountFor(identity: GoogleIdentity): Promise<any | null> {
    let user: any = await User.findOne({ googleId: identity.subject });
    if (!user) {
        user = await User.findOne({ email: identity.email }).collation({ locale: 'en', strength: 2 });
        if (user) {
            user.googleId = identity.subject;
            user.emailVerified = true;
            await user.save();
        }
    }
    if (user) return user;
    if (signupDisabled()) return null;
    user = new User({
        userName: await freeUserName(identity.email),
        email: identity.email,
        googleId: identity.subject,
        emailVerified: true,
        userGroups: signupGroups(),
        profile: { name: identity.name },
    });
    await user.save();
    return user;
}

/**
 * POST /auth/google { credential }: the ID token Google's button gave the page. Signs its account in and answers where to
 * go ({ redirect }), as the sign-in form would; or { error }.
 */
export async function postGoogleSignIn(req, res) {
    const clientId = googleClientId();
    if (!clientId) return res.status(404).json({ error: 'Sign in with Google is not offered on this server.' });
    try {
        const identity = await googleVerifier(clientId).verify(req.body?.credential);
        const user = await accountFor(identity);
        if (!user) return res.status(403).json({ error: `There is no account for ${identity.email} here; an administrator adds accounts.` });
        // the page it was on its way to, read now: signing in starts a new session, without it
        const back = req.session?.returnTo;
        req.logIn(user, (err) => {
            if (err) return res.status(500).json({ error: 'Signing in failed: ' + err.message });
            res.json({ redirect: back && back !== '/' ? back : home(user) });
        });
    }
    catch (error) {
        // refused (GoogleRefused, or a stand-in's error with a status): said as it is; anything else, logged
        const status = Number.isInteger(error?.status) ? error.status : 500;
        if (status === 500) console.error('Google sign-in:', error);
        res.status(status).json({ error: status === 500 ? 'Signing in with Google failed.' : error.message });
    }
}

/**
 * Google's button opens a window of Google's that answers this page: the default Cross-Origin-Opener-Policy (helmet's
 * same-origin) would cut it off. The sign-in and sign-up pages, only, allow it when Google sign-in is offered.
 */
export function googleLocals(req, res, next) {
    const clientId = googleClientId();
    res.locals.googleClientId = clientId;
    if (clientId) res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
}
