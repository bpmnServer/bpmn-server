# HRDemo's pages

OWF's pages are JSON (`packages/bpmn-web/ui/page/pages/<name>.page.json`, docs/design/pages.md). A file here of the same
name changes the product's page for HRDemo, merged by panel (`false`: without it; an object: its options); other keys
replace the product's. `case-viewer.page.json`: HR's case page is "HR case", without the Playground (HR's people go on
with a case in their tasks, not in the editor), its items with HR's columns.

The pages are in HRDemo's menu (ui-shell.json, section Pages) and its own screens open a case by
`/hr/workflow/ui/page/case-viewer?case=<id>` (TaskPanel, Workload).
