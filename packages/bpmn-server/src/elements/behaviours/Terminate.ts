import { TimerBehaviour } from './Timer.js';
import { Node } from '../Node.js';
import { Behaviour } from './Behaviour.js';
import { Item } from "../../engine/Item.js";

/*
 * will terminate all active nodes as a result of terminate end event
 * 
 */
class TerminateBehaviour extends Behaviour {
    start(item: Item) { }
    async end(item: Item) {
        // each terminated before the end event's end goes on (Node.end awaits its behaviours)
        for (const tok of [...item.token.execution.tokens.values()])
            await tok.terminate();
    }
    describe() {
        return [['','Terminates all active nodes']];
    }
}

export { TerminateBehaviour }