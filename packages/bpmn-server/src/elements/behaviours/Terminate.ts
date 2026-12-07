import { Behaviour } from './Behaviour.js';
import { Item } from "../../engine/Item.js";
import { TOKEN_TYPE } from '../../engine/Token.js';

/*
 * A terminate end event (BPMN 10.5.3): ends everything of its own scope. In the process, the case: every token. In a
 * sub-process, that sub-process only: its other tokens are terminated, it completes, and the flow after it goes on (it
 * ended the whole case before: the steps beside the sub-process were cancelled, what came after it never ran; found in
 * the engine probe, 2026-12-07).
 */
class TerminateBehaviour extends Behaviour {
    start(item: Item) { }
    async end(item: Item) {
        const execution = item.token.execution;
        // its scope: where it is drawn. In a sub-process (its container is one, not the process), the token that runs
        // that sub-process; in the process, the case (a path after a boundary event of a sub-process is the process's)
        const container = (item.node as any).process?.def;
        const inSub = container && container.$type !== 'bpmn:Process';
        let scope = inSub ? item.token : null;
        while (scope && !((scope.type === TOKEN_TYPE.SubProcess || scope.type === TOKEN_TYPE.AdHoc) && (scope.originItem?.node as any)?.childProcess === (item.node as any).process))
            scope = scope.parentToken;
        if (!scope) {
            // each terminated before the end event's end goes on (Node.end awaits its behaviours)
            for (const tok of [...execution.tokens.values()])
                await tok.terminate();
            return;
        }
        const within = (tok) => { for (let t = tok.parentToken; t; t = t.parentToken) if (t === scope) return true; return false; };
        item.token.decision?.({ seq: item.seq, element: item.node.name ? `'${item.node.name}' (${item.node.id})` : item.node.id,
            action: 'terminates its sub-process', why: [`only what runs in it; the sub-process completes and the flow after it goes on`] });
        // the others in it; not the terminating token, nor those it comes from (they carry it)
        const mine = new Set(); for (let t = item.token; t && t !== scope; t = t.parentToken) mine.add(t);
        for (const tok of [...execution.tokens.values()])
            if (!mine.has(tok) && within(tok))
                await tok.terminate();
    }
    describe() {
        return [['', 'Terminates everything of its scope: the case, or the sub-process it is in']];
    }
}

export { TerminateBehaviour }
