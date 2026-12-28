// @features: users, modeler
// A try site (GUEST_ACCESS=viewer, SIGNUP_VERIFY_EMAIL): a visitor changes a model without an account; Save asks them to
// sign in, keeping the change in the browser; they sign up, type the code sent by email, and are back at the editor with
// their change, which they now save.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startWebApp, PASSWORD, exitIfAlone } from '../support/webApp.mjs';
import { startSmtpSink } from '../support/smtpSink.mjs';

let web, browser, sink;
test.before(async () => {
  sink = await startSmtpSink();
  web = await startWebApp({ isolated: true, env: { GUEST_ACCESS: 'viewer', SIGNUP_VERIFY_EMAIL: 'true', SIGNUP_GROUPS: 'DESIGNER',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(sink.port), SMTP_SECURE: 'false', EMAIL_FROM: 'try@site.example' } });
  browser = await chromium.launch();
});
test.after(async () => {
  await browser?.close();
  await web?.stop();
  await sink?.stop();
  exitIfAlone();
});

test('changed without an account: Save asks to sign in, the change kept; signed up and verified, back with it, saved', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  const editor = web.base + '/model/edit/leave-request';
  const rename = async name => page.evaluate(n => {
    const m = window.bpmnModeler, process = m.get('elementRegistry').filter(e => e.type === 'bpmn:Participant' || e.type === 'bpmn:Process')[0]
      ?? m.get('canvas').getRootElement();
    m.get('modeling').updateProperties(process, { name: n });
  }, name);
  const nameNow = () => page.evaluate(() => { const m = window.bpmnModeler; const p = m.get('elementRegistry').filter(e => e.type === 'bpmn:Participant' || e.type === 'bpmn:Process')[0] ?? m.get('canvas').getRootElement(); return p.businessObject.name; });

  await page.goto(editor);
  await page.waitForSelector('#js-canvas .djs-shape');
  await rename('Leave, as a visitor changed it');
  page.on('dialog', d => d.accept());
  await page.click('#js-save');
  const ask = page.locator('#owf-sign-in');
  await ask.waitFor();
  assert.match(await ask.innerText(), /Sign in to save your model/);
  assert.match(await ask.innerText(), /kept in this browser/);

  // gone and back: the change is there, unsaved
  await page.goto(editor);
  await page.waitForSelector('#js-canvas .djs-shape');
  assert.equal(await nameNow(), 'Leave, as a visitor changed it');
  assert.match(await page.locator('#js-save-status').innerText(), /unsaved changes are back/i);
  await page.click('#js-save');
  await ask.waitFor();

  // Create an account: the code by email, typed in; back at the editor, with the change
  await Promise.all([page.waitForURL(/\/signup/), ask.locator('a', { hasText: 'Create an account' }).click()]);
  await page.fill('#userName', 'visitor');
  await page.fill('#email', 'visitor@gmail.com');
  await page.fill('#password', PASSWORD);
  await page.fill('#confirmPassword', PASSWORD);
  await Promise.all([page.waitForURL(/\/account\/verify-code/), page.click('form button[type=submit]')]);
  const code = (/\b(\d{6})\b/.exec(sink.mails.at(-1).text) ?? [])[1];
  await page.fill('#code', code);
  await Promise.all([page.waitForURL(url => url.pathname === '/model/edit/leave-request'), page.click('form[action="/account/verify-code"] button[type=submit]')]);
  await page.waitForSelector('#js-canvas .djs-shape');
  assert.equal(await nameNow(), 'Leave, as a visitor changed it');

  const saved = page.waitForResponse(r => r.url() === editor && r.request().method() === 'POST');
  await page.click('#js-save');
  assert.equal((await saved).status(), 200);
  assert.match(fs.readFileSync(path.join(web.definitionsPath, 'leave-request.bpmn'), 'utf8'), /Leave, as a visitor changed it/);
  assert.equal(await page.evaluate(() => localStorage.getItem('owf.unsaved:/model/edit/leave-request')), null, 'kept no longer');
  assert.deepEqual(problems, []);
  await context.close();
});
