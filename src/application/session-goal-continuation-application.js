import { validateSessionGoalControlOutput } from '../domain/session-goal-control-roles.js';

const fail = code => Object.assign(new Error('Goal continuation: ' + code), { code: 'GOAL_CONTINUATION_' + code });
const key = (project, session) => JSON.stringify([project, session]);
const expected = control => ({ goalRevision: control.goal_revision, controlRevision: control.revision });
const permissionFailure = error => typeof error?.code === 'string' && /PERMISSION|DENIED|BUDGET|CONFIRM/u.test(error.code);

// The model selects an existing work item. Its free-form text cannot expand the user's scope.
function requestForWork(goal, evidence, selection, assessment) {
  const item = evidence.work.find(work => work.id === selection.work_id && work.available
    && work.criterion_id === selection.criterion_id && assessment.remaining.includes(work.criterion_id));
  if (!item) throw fail('WORK_UNAVAILABLE');
  const criterion = item.criterion_id === 'goal:original' ? goal.original
    : item.criterion_id.startsWith('condition:') ? goal.conditions[Number(item.criterion_id.slice(10))]
      : item.criterion_id.startsWith('constraint:') ? goal.constraints[Number(item.criterion_id.slice(11))]
        : evidence.instructions.find(instruction => 'instruction:' + instruction.id === item.criterion_id)?.text;
  if (typeof criterion !== 'string' || !criterion) throw fail('WORK_UNAVAILABLE');
  return 'Continue the session goal within the existing permissions and constraints. Use the following user-defined scope.\n'
    + JSON.stringify({ goal: goal.original, criterion, constraints: goal.constraints });
}

// All ports are trusted composition ports. Model responses are proposals only.
export function createSessionGoalContinuationApplication({ getGoal, getHead, refreshEvidence, loadEvidence, verifyEvidence,
  recordAssessment, proposeRole, runConversation, createId, control, closeRequest = async () => {} } = {}) {
  if ([getGoal, getHead, refreshEvidence, loadEvidence, verifyEvidence, recordAssessment, proposeRole,
    runConversation, createId, closeRequest].some(port => typeof port !== 'function')
      || ['get', 'beginRequest', 'finishRequest', 'pause'].some(name => typeof control?.[name] !== 'function')) throw fail('INVALID');
  const active = new Map();
  function cancel(project, session) { active.get(key(project, session))?.controller.abort(fail('STOPPED')); }
  async function cancelAndWait(project, session) {
    const entry = active.get(key(project, session));
    if (!entry) return;
    entry.controller.abort(fail('STOPPED'));
    await entry.done;
  }
  async function pause(project, session, revision, reason) {
    const current = await control.get(project, session);
    if (current?.goal_revision === revision && current.status === 'ready') {
      await control.pause(project, session, reason, expected(current));
    }
    return { status: 'paused', reason };
  }
  async function run({ project, session, signal } = {}) {
    if (typeof project !== 'string' || !project || typeof session !== 'string' || !session
        || (signal !== undefined && !(signal instanceof AbortSignal))) throw fail('INVALID');
    const location = key(project, session);
    if (active.has(location)) throw fail('BUSY');
    const controller = new AbortController();
    let done;
    const finished = new Promise(resolve => { done = resolve; });
    active.set(location, { controller, done: finished });
    signal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    let revision;
    try {
      for (;;) {
        signal?.throwIfAborted();
        const goalState = await getGoal(project, session);
        const state = await control.get(project, session);
        revision = goalState?.revision;
        if (!goalState?.mode_enabled || !goalState.goal || !state || state.goal_revision !== revision) {
          return { status: 'paused', reason: 'not_ready' };
        }
        if (state.status !== 'ready') return { status: 'paused', reason: state.reason ?? 'not_ready' };
        const head = await getHead(project, session);
        const requestId = createId();
        if (typeof head !== 'string' || !head || typeof requestId !== 'string' || !requestId) throw fail('INVALID');
        try {
        await refreshEvidence(project, session, revision, { signal });
        const evidence = await loadEvidence(project, session, revision, signal);
        if (evidence.project !== project || evidence.session !== session || evidence.goalRevision !== revision) throw fail('STALE');
        const snapshot = { ...evidence, goalState };
        const role = async (roleId, prior = {}) => {
          const output = await proposeRole({ project, session, requestId, roleId, prior, signal });
          if (output?.roleId !== roleId || output.goalRevision !== revision || output.evidenceVersion !== evidence.version) throw fail('STALE');
          return output.proposal;
        };
        const proposal = await role('goal_evaluator');
        signal?.throwIfAborted();
        validateSessionGoalControlOutput('goal_evaluator', proposal, { snapshot });
        if (!await verifyEvidence(project, session, revision, evidence.version, signal)) {
          return pause(project, session, revision, 'evidence_required');
        }
        const assessment = await recordAssessment({ project, session, requestId, proposal: proposal.proposal, signal });
        if (assessment.status === 'complete') {
          await pause(project, session, revision, 'completed');
          return { status: 'complete', assessment };
        }
        if (assessment.status !== 'continue') return pause(project, session, revision, 'evidence_required');
        const generated = await role('request_generator', { proposal: proposal.proposal });
        signal?.throwIfAborted();
        validateSessionGoalControlOutput('request_generator', generated, { snapshot, assessment });
        if (!generated.request) return pause(project, session, revision, 'evidence_required');
        const unchanged = async () => {
          signal?.throwIfAborted();
          const [latest, latestHead] = await Promise.all([getGoal(project, session), getHead(project, session)]);
          return latest?.mode_enabled === true && latest.revision === revision && latestHead === head
            && await verifyEvidence(project, session, revision, evidence.version, signal);
        };
        if (!await unchanged()) return pause(project, session, revision, 'user_input');
        const lease = await control.beginRequest({ project, session, requestId, expected: expected(state), signal });
        const finish = async (progress, failure) => {
          const current = await control.get(project, session);
          if (current?.active_request === requestId) await control.finishRequest(project, session, requestId,
            { progress, ...(failure ? { failure } : {}) }, expected(current));
        };
        try {
          lease.signal.throwIfAborted();
          if (!await unchanged()) { await finish(false, 'user_input'); return pause(project, session, revision, 'user_input'); }
          const request = requestForWork(goalState.goal, evidence, generated.request, assessment);
          const result = await runConversation({ projectName: project, sessionId: session, request,
            requestId, goalRevision: revision, controlRevision: lease.control.revision, expectedHead: head, signal: lease.signal });
          lease.signal.throwIfAborted();
          if (result?.complete !== true) {
            await finish(false, 'workflow_incomplete');
            return pause(project, session, revision, 'user_input');
          }
          await refreshEvidence(project, session, revision, { signal: lease.signal });
          const after = await loadEvidence(project, session, revision, lease.signal);
          const passed = new Set(evidence.evidence.filter(item => item.outcome === 'passed').map(item => item.id));
          const progress = after.evidence.some(item => item.outcome === 'passed' && !passed.has(item.id));
          await finish(progress);
        } catch (error) {
          await finish(false, 'workflow_failed').catch(() => {});
          throw error;
        }
        } finally { await closeRequest({ project, session, requestId, goalRevision: revision }); }
      }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError' || error?.code === 'SESSION_GOAL_CONTROL_STOPPED') throw error;
      if (Number.isSafeInteger(revision)) return pause(project, session, revision,
        permissionFailure(error) ? 'permission_required' : 'execution_failed');
      throw error;
    } finally { active.delete(location); done(); }
  }
  return Object.freeze({ run, cancel, cancelAndWait });
}
