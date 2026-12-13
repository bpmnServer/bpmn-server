import { Behaviour } from './Behaviour.js';
import type { Item } from '../../engine/Item.js';
import { NODE_SUBTYPE, NODE_ACTION } from '../../interfaces/Enums.js';
import { label, valuesRead } from '../Flow.js';

/**
 * A conditional event (bpmn:ConditionalEventDefinition, docs/design/conditional-events.md): it waits until its
 * condition becomes true. Nothing polls: the execution checks the waiting ones at the end of each operation that
 * changed the case, before it is saved (Execution.checkConditions), and fires those whose condition went from false to
 * true. What it remembers between checks is `item.conditionHeld`.
 *
 * - An intermediate catch event and an interrupting boundary start with `conditionHeld` false: already true, the check
 *   at the end of the same operation fires it.
 * - A non-interrupting boundary starts with what its condition is now: it fires on a change to true, not because it
 *   was true when its task started; after it fires, a new one waits (as a repeating timer's), holding true until the
 *   condition has been false again.
 * - A start event in an event sub-process waits as the sub-process's other starts do.
 *
 * The condition is evaluated as a flow's is (scriptHandler.evaluateCondition: JavaScript or FEEL, in the sandbox when it
 * is on), on the token's data. One that throws does not fire: the Rationale says why, and the case goes on.
 * `camunda:variableName` narrows the check: the condition is evaluated again only when that field of the data changed
 * since its last check (Execution.checkConditions). `camunda:variableEvents` is read and not used.
 */
class ConditionalEventBehaviour extends Behaviour {
    init() {
        this.node.subType = NODE_SUBTYPE.conditional ?? this.node.subType;
        (this.node as any).conditionalEvent = this;
    }
    get expression(): string {
        const c = this.definition?.condition;
        return typeof c === 'string' ? c : c?.body ?? '';
    }
    get language(): string | undefined { return this.definition?.condition?.language; }
    get variableName(): string | undefined { return this.definition?.variableName ?? this.definition?.$attrs?.['camunda:variableName']; }
    /** A boundary that does not interrupt its task: it may fire again, after its condition has been false. */
    get repeats(): boolean { return this.node.type === 'bpmn:BoundaryEvent' && (this.node as any).isCancelling === false; }

    async start(item: Item) {
        // a process's own start event is started from outside (engine.start): its condition is phase 2's
        if (this.node.type === 'bpmn:StartEvent' && !(this.node as any).subProcess && !this.isEventSubProcessStart()) return;
        item.conditionHeld = false;
        if (this.repeats) {
            const now = await this.holds(item).catch(() => false);
            item.conditionHeld = now;
            item.token.decision({
                seq: item.seq, element: label(this.node), action: 'waits for its condition to become true',
                why: ['condition', [this.expression], `now: ${now}${now ? ': it fires when it has been false, then true again' : ''}`],
            });
        }
        else item.token.decision({ seq: item.seq, element: label(this.node), action: 'waits for its condition', why: ['condition', [this.expression]] });
        // a start event waits as a timer start does (a catch or boundary event waits by itself)
        if (this.node.type === 'bpmn:StartEvent') return NODE_ACTION.wait;
    }
    isEventSubProcessStart(): boolean {
        const sub = (this.node as any).subProcess ?? (this.node as any).process;
        return !!(sub?.isEventSubProcess ?? sub?.def?.triggeredByEvent);
    }
    /** The condition, now, on the item's data. */
    async holds(item: Item): Promise<boolean> {
        if (!this.expression) throw new Error('a conditional event without a condition');
        const handler: any = item.context.scriptHandler;
        const result = handler.evaluateCondition
            ? await handler.evaluateCondition(item, this.expression, this.language)
            : await handler.evaluateExpression(item, this.expression, 'condition');
        return result === true;
    }
    /** For the Rationale: what the condition read. */
    explain(item: Item, result: boolean): string { return `result: ${result}${valuesRead(this.expression, item.token.data)}`; }
    describe() {
        return [['Condition', `waits until ${this.expression || '(no condition)'} becomes true${this.variableName ? ` (when ${this.variableName} changes)` : ''}`]];
    }
}
export { ConditionalEventBehaviour };
