import nodemailer from 'nodemailer';

/*
 * The one way this server sends email (sign-up and account emails, the delegate's sendEmail): SMTP_HOST, SMTP_PORT and
 * SMTP_SECURE name the mail server, SMTP_USER and SMTP_PASSWORD its account. No SMTP_HOST: Gmail, as before 3.8.
 */

const yes = (value?: string) => /^(true|1|yes|on)$/i.test(String(value ?? '').trim());

/** Where mail goes: { host, port, secure }; host undefined for Gmail. */
export function mailServer(env: Record<string, string | undefined> = process.env) {
    const host = String(env.SMTP_HOST ?? '').trim() || undefined;
    if (!host) return { host: undefined, port: undefined, secure: true };
    const port = Number(env.SMTP_PORT) || 587;
    // TLS from the start: as said, else on 465 (587 and 25 upgrade with STARTTLS)
    const secure = String(env.SMTP_SECURE ?? '').trim() ? yes(env.SMTP_SECURE) : port === 465;
    return { host, port, secure };
}

/** In a few words, for the Settings page: "smtp.office365.com:587" or "Gmail". */
export function mailServerName(env: Record<string, string | undefined> = process.env): string {
    const { host, port } = mailServer(env);
    return host ? `${host}:${port}` : 'Gmail';
}

/** What is missing to send: undefined when it can. With a host of its own, an account is optional (a relay). */
export function mailMissing(env: Record<string, string | undefined> = process.env): string | undefined {
    if (mailServer(env).host) return undefined;
    return !env.SMTP_USER || !env.SMTP_PASSWORD ? 'SMTP_USER, SMTP_PASSWORD' : undefined;
}

export function mailTransport(env: Record<string, string | undefined> = process.env) {
    const auth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined;
    const { host, port, secure } = mailServer(env);
    return host ? nodemailer.createTransport({ host, port, secure, ...(auth ? { auth } : {}) })
        : nodemailer.createTransport({ service: 'gmail', auth });
}

/** Sends one email; throws when mail is not set up, or the server refuses it. */
export async function sendMail({ from, to, subject, text, html }: { from?: string; to?: string; subject?: string; text?: string; html?: string }) {
    const missing = mailMissing();
    if (missing) throw new Error(`Mail is not set up: ${missing}`);
    const info = await mailTransport().sendMail({ from: from ?? process.env.EMAIL_FROM, to, subject, text, html });
    console.log('Message sent: %s', info.messageId);
    return info;
}
