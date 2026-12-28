// A mail server for tests: speaks enough SMTP for nodemailer (no TLS, no auth), and keeps each email it is sent, so a
// test reads what a person would get. startSmtpSink() → { port, mails: [{ to, raw, text }], stop() }.
import net from 'node:net';

export async function startSmtpSink() {
    const mails = [];
    const server = net.createServer(socket => {
        let buffer = '', inData = false, to = [], data = '';
        const say = line => socket.write(line + '\r\n');
        say('220 sink ready');
        socket.on('data', chunk => {
            buffer += chunk.toString('utf8');
            let at;
            while ((at = buffer.indexOf('\r\n')) >= 0) {
                const line = buffer.slice(0, at); buffer = buffer.slice(at + 2);
                if (inData) {
                    if (line === '.') {
                        inData = false;
                        // the body as a reader sees it: quoted-printable soft breaks joined, =XX decoded
                        const body = data.split(/\r?\n\r?\n/).slice(1).join('\n\n');
                        const text = body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
                        mails.push({ to, raw: data, text });
                        to = []; data = '';
                        say('250 kept');
                    }
                    else data += (line.startsWith('..') ? line.slice(1) : line) + '\r\n';
                    continue;
                }
                const verb = line.slice(0, 4).toUpperCase();
                if (verb === 'EHLO' || verb === 'HELO') say('250 sink');
                else if (verb === 'MAIL') say('250 ok');
                else if (verb === 'RCPT') { to.push((/<([^>]+)>/.exec(line) ?? [])[1]); say('250 ok'); }
                else if (verb === 'DATA') { inData = true; say('354 go on'); }
                else if (verb === 'QUIT') { say('221 bye'); socket.end(); }
                else say('250 ok');
            }
        });
        socket.on('error', () => { /* the client went */ });
    });
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    return { port: server.address().port, mails, stop: () => new Promise(ok => server.close(ok)) };
}
