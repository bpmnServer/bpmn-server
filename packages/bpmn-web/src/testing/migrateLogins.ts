/*
 * Scenarios written before 2027-01-02 acted as no one and gave the engine any data. A model's tests now act as a person,
 * through the API, with the form's data (actions.ts): this writes in who does each person's step. Each scenario is run
 * once the old way (the engine's calls) and, where a person's step has no one acting, `user:<name> @login` is put
 * before it: the task's assignee, else a user it is offered to, else `tester` with the role of a group it is offered to,
 * else `tester`. What no form of the step has (the data a person could not give) is reported, not changed: the model or
 * the scenario is to be changed by someone who knows which.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runFeature } from './gherkin.js';
import type { Actor, Recorded } from './actions.js';

export interface LoginMigration { file: string; added: number; refused: { line: number; message: string }[]; conflicts: number[] }

const loginOf = (who: Actor) => `user:${who.userName} @login${who.role ? ` with role of ${JSON.stringify(who.role)}` : ''}`;

/**
 * The logins a feature needs, from its notes: at a line whose step needs someone other than who acts by then (in that
 * scenario), the login. Lines a scenario outline shares keep the first; another need there is a conflict.
 */
function insertions(notes: { line: number; what: Recorded; scenario: number }[]) {
    const at = new Map<number, string>();
    const conflicts = new Set<number>();
    const acting = new Map<number, string>();
    for (const { line, what, scenario } of notes) {
        if (!what.who) continue;
        const login = loginOf(what.who);
        if (acting.get(scenario) === login) continue;
        acting.set(scenario, login);
        const had = at.get(line);
        if (had && had !== login) { conflicts.add(line); continue; }
        at.set(line, login);
    }
    return { at, conflicts: [...conflicts] };
}

/** Every model's feature in a folder (not the engine's own, .engine.feature): rewritten in place. */
export async function migrateFolder(server, folder: string, { write = true, only = [] as string[] } = {}): Promise<LoginMigration[]> {
    const files = fs.readdirSync(folder)
        .filter(f => f.endsWith('.feature') && !/\.(engine|dmn|rules)\.feature$/.test(f))
        .filter(f => !only.length || only.includes(f.replace(/\.feature$/, '')));
    const out: LoginMigration[] = [];
    for (const file of files) {
        const full = path.join(folder, file);
        const source = fs.readFileSync(full, 'utf8');
        const notes: { line: number; what: Recorded; scenario: number }[] = [];
        await runFeature(server, source, file, { record: (line, what, scenario) => notes.push({ line, what, scenario }) }).catch(error => { out.push({ file, added: 0, refused: [{ line: 0, message: `not run: ${error.message}` }], conflicts: [] }); });
        const { at, conflicts } = insertions(notes);
        const refused = [...new Map(notes.filter(n => n.what.refused).map(n => [n.line, { line: n.line, message: n.what.refused! }])).values()];
        if (write && at.size) {
            const lines = source.split('\n');
            for (const line of [...at.keys()].sort((a, b) => b - a)) {
                const target = lines[line - 1] ?? '';
                const indent = /^\s*/.exec(target)![0];
                const before = lines.slice(0, line - 1).reverse().find(l => l.trim() && !l.trim().startsWith('#') && !l.trim().startsWith('@')) ?? '';
                const keyword = /^\s*(Scenario|Scenario Outline|Example|Background|Rule):/.test(before) ? 'Given' : 'And';
                lines.splice(line - 1, 0, `${indent}${keyword} ${at.get(line)}`);
            }
            fs.writeFileSync(full, lines.join('\n'));
        }
        if (!out.some(o => o.file === file)) out.push({ file, added: at.size, refused, conflicts });
    }
    return out;
}
