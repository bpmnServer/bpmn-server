// @features: page-json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayOpenWorkflow } from './workflowAccess.js';

const employee = { design: false, administer: false };
const designer = { design: true, administer: false };
const admin = { design: false, administer: true };

test('Settings is for administrators and designers only, as in BPMN Server\'s own menu', () => {
  for (const path of ['/workflow/dashboard/settings', '/workflow/dashboard/settings/assignment', '/workflow/dashboard/integration']) {
    assert.equal(mayOpenWorkflow(path, employee), false, path);
    assert.equal(mayOpenWorkflow(path, designer), true, path);
    assert.equal(mayOpenWorkflow(path, admin), true, path);
  }
});

test("AI Agent is everyone's while the AI Agents add-on is on (/api/v3/me: may.aiLink)", () => {
  assert.equal(mayOpenWorkflow('/workflow/ai/key', { ...employee, aiLink: true }), true);
  assert.equal(mayOpenWorkflow('/workflow/ai/key', employee), false, 'add-on off');
});

test('My Work and Notifications are everyone\'s; Administration the administrators\'; Design the designers\'', () => {
  assert.equal(mayOpenWorkflow('/workflow/dashboard', employee), true);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/notifications', employee), true);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/admin', designer), false);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/admin', admin), true);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/design', employee), false);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/design', designer), true);
  // the Playground (3.9), as Design
  assert.equal(mayOpenWorkflow('/workflow/dashboard/playground', employee), false);
  assert.equal(mayOpenWorkflow('/workflow/dashboard/playground?instance=1', designer), true);
  assert.equal(mayOpenWorkflow('/workflow', employee), false);
});

test('the pages built from JSON: a case and the cases everyone\'s, the catalog and the editor the designers\'', () => {
  assert.equal(mayOpenWorkflow('/workflow/ui/page/case-viewer?case=1', employee), true);
  assert.equal(mayOpenWorkflow('/workflow/ui/page/cases', employee), true);
  assert.equal(mayOpenWorkflow('/workflow/ui/page/catalog', employee), false);
  assert.equal(mayOpenWorkflow('/workflow/ui/page/catalog?model=x', designer), true);
  assert.equal(mayOpenWorkflow('/workflow/ui/page/editor', employee), false);
  assert.equal(mayOpenWorkflow('/workflow/ui/page/editor', designer), true);
});
