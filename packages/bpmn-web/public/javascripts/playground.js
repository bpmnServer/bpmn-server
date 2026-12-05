// The Playground page (/dashboard/playground): sends the expression, the language, the kind and where (data given,
// or a case and one of its steps) to POST /dashboard/playground; shows the value, what a script would change (not
// applied), the services not called and the names it could read. Nothing is saved.
(function () {
    var $ = function (id) { return document.getElementById(id); };
    var out = $('pg-out'), changes = $('pg-changes'), names = $('pg-names');
    var instanceId = $('pg-instance-id').value;

    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function show(value) { return value === undefined ? 'undefined' : JSON.stringify(value, null, 2); }

    function run() {
        var body = {
            expression: $('pg-expression').value, language: $('pg-language').value, kind: $('pg-kind').value,
        };
        if (instanceId) {
            body.instanceId = instanceId;
            body.itemId = $('pg-item') ? $('pg-item').value : '';
        }
        else body.data = $('pg-data').value;
        out.textContent = '…';
        changes.innerHTML = '';
        fetch('/dashboard/playground', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(body),
        }).then(function (res) { return res.json(); }).then(function (r) {
            if (!r.ok) { out.textContent = 'Error: ' + (r.error || 'it could not be evaluated'); return; }
            var lines = [];
            if (r.kind === 'expression' || r.value !== undefined) lines.push('= ' + show(r.value));
            if (r.asScript) lines.push('Run as a script: it is not one expression (if, several statements).');
            if (r.kind === 'script') lines.push(r.changes.length ? 'It would change ' + r.changes.length + ' (not applied).' : 'It would change nothing.');
            lines.push('', r.ms + ' ms · ' + (r.language === 'feel' ? 'FEEL' : 'JavaScript') + ' · on ' + r.place + ' · ' + (r.place === 'data' ? 'your data is not changed' : 'the case is not changed') + ' (a copy was used)');
            if (r.servicesNotCalled.length) lines.push('Not called (the Playground calls no service): ' + r.servicesNotCalled.join(', '));
            out.textContent = lines.join('\n');
            if (r.changes.length)
                changes.innerHTML = '<table><tr><th>Name</th><th>Now</th><th>Would be</th></tr>' + r.changes.map(function (c) {
                    return '<tr><td><code>' + esc(c.name) + '</code></td><td><code>' + esc(show(c.before)) + '</code></td><td><code>' + esc(show(c.after)) + '</code></td></tr>';
                }).join('') + '</table>';
            names.innerHTML = r.names.length ? 'Names here: ' + r.names.map(function (n) { return '<code class="pg-name" title="Insert">' + esc(n) + '</code>'; }).join(' ') : '';
        }).catch(function (e) { out.textContent = 'Error: ' + e.message; });
    }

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
