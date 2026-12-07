# Stop and continue: pausing a case or a branch

Status: **proposed, for a full discussion** (2026-12-07). Nothing built. Raised by probing round 6: coverage showed
`Execution.stop` and `Token.stop` doing nothing; the product owner chose to finish the feature they began, not remove
them.

## What is there today

- `Execution.stop()`: documented as "causes the execution to stop from running any further"; it calls `stop()` on each
  token, which is empty. Nothing calls it. It is on the public interface (`IExecution`), as `Token.stop()` is (`IToken`).
- `Token.continue()`: ends the token's current step and goes on (`goNext`). Nothing calls it.
- `Token.resume()` / `Execution.resume()`: a different thing: after a case is read back, wakes its steps' timers. Its
  name is taken.
- `engine.terminate`: ends a case for good (`terminated`). Stop is not that: a stopped case goes on when continued.

## The proposal: stop is a pause

A token stopped is paused where it is: not ended, not cancelled. Its step keeps its status and is marked stopped.
Continue takes it on from exactly there.

| Rule | Proposed |
|---|---|
| Scope | one token (a branch, by a step of it), or the whole case (every token); the other branches go on |
| A waiting task | cannot be completed while stopped: invoking it is refused ("stopped") |
| A running automatic step (script, service) | not cut off in its work: the stop takes effect at its next step boundary |
| Timers | do not fire while stopped; one that came due fires on continue, once |
| Messages and signals | do not reach a stopped token: dropped, or held for continue (to decide) |
| Joins | wait for a stopped branch, as for any branch on its way |
| Read back, restart | stopped stays stopped: saved with the case, kept by a new server |
| Continue | the token goes on from where it stopped: a task waits again, a step goes on, due timers fire once |
| Terminate | still ends a stopped case |
| The case's status | `stopped` while every token is; `running` while a branch runs |

Where it shows: `engine.stop(query)` and `engine.continue(query)` (a case, or a step for its branch); API v3 with its
permissions; Administration and the case page (Stop, Continue); the case's log (who, when, why).

## For the discussion

1. **The name.** Stop / continue (the code's), pause / resume (`resume` is taken), suspend / activate (Camunda 7).
   "Stop" may be read as terminate.
2. **What it is for.** An administrator holding a case under investigation; an application holding a case while
   something outside is settled (a dispute, a legal hold); a business pause (a supplier on hold: all its cases); a
   developer stepping through a case (the Playground's Step and Continue). Each may want different rules.
3. **Scope.** A branch, a case, every case of a process (no new starts either), every case of a model version (before
   an upgrade, `upgrade-running`). Does stopping a case stop the cases it called (call activities), and a called case
   stopped hold its caller?
4. **Messages and signals while stopped.** BPMN keeps no message for a case not waiting; a stopped case *is* waiting.
   Dropped (the thrower told "not delivered"), held and delivered on continue (in order), or refused to the thrower.
5. **Time.** Timers due while stopped: fire on continue, once, or skipped (a reminder no longer useful). Due dates,
   escalation and monitoring policies: does the clock stop (a task's due date moved by the time stopped), or run?
6. **Work already handed out.** The outbox's entries of a stopped case: still delivered (the work happened) or held. A
   noWait worker running when the stop comes. Connectors waiting on a reply (a callback arriving while stopped).
7. **Conditional events.** `updateData` on a stopped case: allowed, the conditions checked on continue?
8. **Multi-instance and loops.** Stop one round, or the whole activity.
9. **Who.** Permissions (administrators, the application's service key, the case's owner?), the reason required, the
   log; the tasklist showing a stopped task (greyed, "on hold since … by …").
10. **Continue elsewhere.** Continue at another step (as rewind does), or only where it stopped.
11. **Specs.** Each rule above becomes a spec (`stop-*`) with its probe, written before the code (`docs/specs.yaml`).

Other engines, for comparison: Camunda 7 suspends a process instance or a whole definition (jobs not executed, tasks
not completable, messages not correlated; `activate` reverses it); Camunda 8 has no suspension (incidents stop a
branch until resolved); Flowable follows Camunda 7.

## Next

The discussion settles the questions above; then the specs, the probes, the engine (`Token.stop`, `Token.continue`,
`Execution.stop`, an `Execution.continue`), the API, the UI.
