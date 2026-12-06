// @features: catalog
// A model's summary for a catalog, from its source text: its process's name, its own documentation, owf:category and
// owf:keywords (the catalog page's search and filters).
import test from 'node:test';
import assert from 'node:assert/strict';
import { modelSummary } from '../dist/index.js';

const model = (processAttrs, inside = '') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="D" targetNamespace="t">
  <bpmn:process id="Claim" ${processAttrs} isExecutable="true">${inside}
    <bpmn:startEvent id="S"><bpmn:documentation>Not the process's</bpmn:documentation></bpmn:startEvent>
  </bpmn:process></bpmn:definitions>`;

test("a process's name, its own documentation, its category and keywords", () => {
  const s = modelSummary(model('name="Expense Claim" owf:category="Finance" owf:keywords="expenses, receipts , payroll,,expenses"',
    '<bpmn:documentation>Claims &amp; receipts: repaid with payroll.</bpmn:documentation>'));
  assert.deepEqual(s, { processName: 'Expense Claim', description: 'Claims & receipts: repaid with payroll.', category: 'Finance', keywords: ['expenses', 'receipts', 'payroll'] });
});

test('none of them: no name (an id only), no description (an element\'s documentation is not the process\'s), no category, no keywords', () => {
  assert.deepEqual(modelSummary(model('')), { processName: null, description: '', category: null, keywords: [] });
});

test('a model without the bpmn: prefix', () => {
  const s = modelSummary(`<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0"><process id="P" name="Plain" owf:keywords="a, b"><documentation><![CDATA[Text <b>as is</b>]]></documentation></process></definitions>`);
  assert.deepEqual(s, { processName: 'Plain', description: 'Text <b>as is</b>', category: null, keywords: ['a', 'b'] });
});
