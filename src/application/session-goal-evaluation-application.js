import { evaluateSessionGoal } from '../domain/session-goal-evaluation.js';
import { validateSessionGoalState } from '../domain/session-goal.js';

const fail = code => Object.assign(new Error('Session goal assessment could not be performed.'), {
  code: 'SESSION_GOAL_EVALUATION_' + code,
});
const identifier = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value);

export function createSessionGoalEvaluationApplication({ getGoal, loadEvidence, agentPermissions, commitAssessment } = {}) {
  if (![getGoal, loadEvidence].every(port => typeof port === 'function') || typeof agentPermissions?.runAll !== 'function'
      || (commitAssessment !== undefined && typeof commitAssessment !== 'function')) throw fail('INVALID');
  async function perform(input, record) {
    if (!input || ![input.project, input.session, input.requestId].every(identifier)
        || (input.signal !== undefined && !(input.signal instanceof AbortSignal))) throw fail('INVALID');
    const { project, session, requestId, signal } = input;
    const proposal = structuredClone(input.proposal);
    signal?.throwIfAborted();
    const requests = ['session.read', 'agent.autonomous'].map(operation => ({
      project, session, requestId, operation, target: { id: session },
    }));
    return agentPermissions.runAll(requests, async authorized => {
      authorized?.throwIfAborted();
      const goalState = validateSessionGoalState(await getGoal(project, session));
      if (!goalState.mode_enabled || !goalState.goal) throw fail('DISABLED');
      authorized?.throwIfAborted();
      const evidence = await loadEvidence(project, session, goalState.revision, authorized);
      if (!evidence || evidence.project !== project || evidence.session !== session || !identifier(evidence.version)
          || evidence.goalRevision !== goalState.revision) throw fail('INVALID');
      const assessment = evaluateSessionGoal({ ...evidence, goalState }, proposal);
      authorized?.throwIfAborted();
      const latest = validateSessionGoalState(await getGoal(project, session));
      if (!latest.mode_enabled || latest.revision !== goalState.revision) throw fail('STALE');
      authorized?.throwIfAborted();
      if (record) {
        if (!commitAssessment) throw fail('COMMIT_UNAVAILABLE');
        // The trusted adapter must compare both revisions and mode atomically
        // before writing only progress. It must honor cancellation before writing.
        await commitAssessment(project, session, { goalRevision: goalState.revision,
          evidenceVersion: evidence.version, assessment: structuredClone(assessment), signal: authorized });
      }
      return assessment;
    }, { signal });
  }
  return Object.freeze({
    assess: input => perform(input, false),
    record: input => perform(input, true),
  });
}
