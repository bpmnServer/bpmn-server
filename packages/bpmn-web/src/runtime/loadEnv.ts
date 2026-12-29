import dotenv from 'dotenv';
import { applySiteSettings } from './siteSettings.js';

// The application's .env (the current folder), read before any module that reads the environment;
// variables already set win.
dotenv.config({ quiet: true } as any);
// then what the site's settings give (its profile, old names, what follows from others: runtime/siteSettings.ts);
// start() does it again, after the application's own defaults, and says what it could not use
applySiteSettings();
