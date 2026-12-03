// @features: integration-page
// The server's one mailer (bpmn-web runtime/mailer.ts): SMTP_HOST names a mail server; without it, Gmail as before 3.8.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mailServer, mailServerName, mailMissing } from '../../../../packages/bpmn-web/dist/runtime/mailer.js';

test('no SMTP_HOST: Gmail, which needs an account', () => {
  assert.equal(mailServerName({}), 'Gmail');
  assert.equal(mailMissing({}), 'SMTP_USER, SMTP_PASSWORD');
  assert.equal(mailMissing({ SMTP_USER: 'a', SMTP_PASSWORD: 'b' }), undefined);
});

test('a mail server of its own: its port (587 by default), TLS on 465 unless said, an account optional (a relay)', () => {
  assert.deepEqual(mailServer({ SMTP_HOST: 'smtp.example' }), { host: 'smtp.example', port: 587, secure: false });
  assert.deepEqual(mailServer({ SMTP_HOST: 'smtp.example', SMTP_PORT: '465' }), { host: 'smtp.example', port: 465, secure: true });
  assert.deepEqual(mailServer({ SMTP_HOST: 'smtp.example', SMTP_PORT: '465', SMTP_SECURE: 'false' }).secure, false);
  assert.deepEqual(mailServer({ SMTP_HOST: 'smtp.example', SMTP_SECURE: 'true' }).secure, true);
  assert.equal(mailServerName({ SMTP_HOST: 'smtp.example', SMTP_PORT: '25' }), 'smtp.example:25');
  assert.equal(mailMissing({ SMTP_HOST: 'smtp.example' }), undefined);
});
