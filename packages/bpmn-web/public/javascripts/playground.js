// The Playground page (/dashboard/playground): sends what is written, its language, the working copy of the data and
// where (a case and one of its steps) to POST /dashboard/playground; shows its value, what it changes (the copy then
// showing it), the services not called and the names it could read. The case is never changed.
(function () {
    var $ = function (id) { return document.getElementById(id); };
    var out = $('pg-out'), changes = $('pg-changes'), names = $('pg-names');
    var instanceId = $('pg-instance-id').value;

    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function show(value) { return value === undefined ? 'undefined' : JSON.stringify(value, null, 2); }

    // the data on the left is a working copy: what runs changes it, never the case; Back to its data starts again
    var start = null;
    function run() {
        if (start === null) start = $('pg-data').value;
        var body = { expression: $('pg-expression').value, language: $('pg-language').value, data: $('pg-data').value };
        if (instanceId) {
            body.instanceId = instanceId;
            body.itemId = $('pg-item') ? $('pg-item').value : '';
        }
        out.textContent = '…';
        changes.innerHTML = '';
        fetch('/dashboard/playground', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(body),
        }).then(function (res) { return res.json(); }).then(function (r) {
            if (!r.ok) { out.textContent = 'Error: ' + (r.error || 'it could not be run'); return; }
            var lines = [];
            if (r.value !== undefined) lines.push('= ' + show(r.value));
            lines.push(r.changes.length ? 'It changes ' + r.changes.length + ': the copy on the left shows them.' : 'It changes nothing.');
            lines.push('', r.ms + ' ms · ' + (r.language === 'feel' ? 'FEEL' : 'JavaScript') + ' · on ' + r.place + ' · ' + (instanceId ? 'the case is not changed' : 'nothing is saved'));
            if (r.servicesNotCalled.length) lines.push('Not called (the Playground calls no service): ' + r.servicesNotCalled.join(', '));
            // what it said: console.log, log, alert, debug, in order
            if (r.logs && r.logs.length) { lines.push('', 'Output:'); r.logs.forEach(function (line) { lines.push('  ' + line); }); }
            out.textContent = lines.join('\n');
            if (r.changes.length) {
                changes.innerHTML = '<table><tr><th>Name</th><th>Was</th><th>Is now, on the copy</th></tr>' + r.changes.map(function (c) {
                    return '<tr><td><code>' + esc(c.name) + '</code></td><td><code>' + esc(show(c.before)) + '</code></td><td><code>' + esc(show(c.after)) + '</code></td></tr>';
                }).join('') + '</table>';
                if (r.data) { $('pg-data').value = show(r.data); $('pg-back').hidden = false; }
            }
            names.innerHTML = r.names.length ? 'Names here: ' + r.names.map(function (n) { return '<code class="pg-name" title="Insert">' + esc(n) + '</code>'; }).join(' ') : '';
        }).catch(function (e) { out.textContent = 'Error: ' + e.message; });
    }
    $('pg-back').addEventListener('click', function () { if (start !== null) $('pg-data').value = start; start = null; $('pg-back').hidden = true; changes.innerHTML = ''; });

    $('pg-run').addEventListener('click', run);
    $('pg-expression').addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
    // a name clicked goes into the expression, as JavaScript or FEEL writes it
    names.addEventListener('click', function (e) {
        var n = e.target.closest('.pg-name'); if (!n) return;
        var box = $('pg-expression'), text = $('pg-language').value === 'feel' ? n.textContent : 'data.' + n.textContent;
        var at = box.selectionStart || box.value.length;
        box.value = box.value.slice(0, at) + text + box.value.slice(box.selectionEnd || at);
        box.focus();
    });
    // the case's radio: its id box; the data's: back to data
    document.querySelectorAll('input[name=where]').forEach(function (r) {
        r.addEventListener('change', function () {
            if (r.value === 'data' && r.checked && instanceId) window.location = '/dashboard/playground';
            if (r.value === 'case' && r.checked) $('pg-instance').focus();
        });
    });
})();
