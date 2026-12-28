import { answerMessage, Common} from "../../routes/common.js";

import express from 'express';


/**
 * Controllers (route handlers).
 */
import { UserController as userController } from '../controllers/user.js';
import { signupDisabled } from '../roles.js';
import { googleLocals, postGoogleSignIn } from '../google.js';

/** DISABLE_SIGNUP=true: the sign-up pages answer as if they did not exist. */
export function signupEnabled(req, res, next) {
	if (signupDisabled()) return answerMessage(req, res, 404, 'Sign-up is turned off on this server: ask an administrator for an account');
	return next();
}

export class Account extends Common{
	passport;
	constructor(userManager) {
		super(userManager.app);
		this.passport = userManager.passport;
    }
	config() {
		var router = express.Router();
		const passport = this.passport;

		// with sign-in off nobody is signed in: there is no account to show or change
		router.use('/account', (req: any, res, next) => {
			if (process.env.REQUIRE_AUTHENTICATION === 'false' && !req.user)
				return answerMessage(req, res, 404, 'Sign-in is off on this server, so there is no account.');
			return next();
		});

		/**
		 * Primary app routes.
		 */
		router.get('/admin', this.adminEnabled, userController.admin);
		// sign-in off: nothing to sign in to; an old bookmark of the sign-in page opens the Workbench
		router.get('/login', (req, res, next) => process.env.REQUIRE_AUTHENTICATION === 'false' ? res.redirect('/') : next(), googleLocals, userController.getLogin);
		router.post('/login', userController.postLogin);
		// GOOGLE_CLIENT_ID: sign in with Google (google.ts); the button is on the sign-in and sign-up pages
		router.post('/auth/google', postGoogleSignIn);
		router.get('/logout', userController.logout);
		router.get('/forgot', userController.getForgot);
		router.post('/forgot', userController.postForgot);
		router.get('/reset/:token', userController.getReset);
		router.post('/reset/:token', userController.postReset);
		router.get('/signup', signupEnabled, googleLocals, userController.getSignup);
		router.post('/signup', signupEnabled, userController.postSignup);
		router.get('/account/edit/:id', this.isAuthenticated, this.isAdmin, userController.getEdit);
		router.post('/account/edit', this.isAuthenticated, this.isAdmin, userController.postEdit);
		router.get('/account/verify-code', this.isAuthenticated, userController.getVerifyCode);
		router.post('/account/verify-code', this.isAuthenticated, userController.postVerifyCode);
		router.post('/account/verify-code/send', this.isAuthenticated, userController.postSendCode);
		router.get('/account/verify', this.isAuthenticated, userController.getVerifyEmail);
		router.get('/account/verify/:token', this.isAuthenticated, userController.getVerifyEmailToken);
		router.get('/account', this.isAuthenticated, userController.getAccount);
		router.post('/account/profile', this.isAuthenticated, userController.postUpdateProfile);
		router.post('/account/password', this.isAuthenticated, userController.postUpdatePassword);
		router.post('/account/delete', this.isAuthenticated, userController.postDeleteAccount);
		router.get('/account/unlink/:provider', this.isAuthenticated, userController.getOauthUnlink);

		// The OAuth routes of the hackathon-starter template were removed (their passport strategies were never
		// registered). Sign-in is by user name and password, and by Google when GOOGLE_CLIENT_ID is set (google.ts).

		return router;

    }
}
