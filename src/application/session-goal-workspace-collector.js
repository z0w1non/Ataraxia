import { validateSessionGoalState } from '../domain/session-goal.js';
import { evaluateSessionGoal } from '../domain/session-goal-evaluation.js';

const fail = code => Object.assign(new Error('Goal workspace evidence could not be verified.'), { code: 'GOAL_WORKSPACE_EVIDENCE_' + code });
const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/u.test(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const path = value => typeof value === 'string' && value.length > 0 && value.length <= 512
  && !/[\\:\u0000-\u001f\u007f<>"|?*]/u.test(value) && value.split('/').every(part => part && part !== '.' && part !== '..'
    && !/[. ]$/u.test(part) && !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/iu.test(part));
const bounded = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !/[\u0000-\u001f\u007f]/u.test(value);

// bindings は利用者が承認した基準と検証対象の対応を返す信頼済みポート。
// モデルの申告、verifier の文章、ファイル名の類似だけでは対応を作らない。
export function createSessionGoalWorkspaceCollector({ getGoal, getExecutionData, loadBindings, resolveWorkspace,
  workspaceChanges, agentPermissions, hashText, createRequestId } = {}) {
  if (![getGoal, getExecutionData, loadBindings, resolveWorkspace, hashText, createRequestId].every(port => typeof port === 'function')
      || typeof workspaceChanges?.readExplicitWorkspaceAttachments !== 'function' || typeof agentPermissions?.runAll !== 'function') throw fail('INVALID');
  function digest(value) {
    const result = hashText(JSON.stringify(value));
    if (!hash(result)) throw fail('INVALID');
    return result;
  }
  async function collect({ project, session, goalState, signal } = {}) {
    const requestId = createRequestId();
    if (!bounded(project) || !bounded(session) || !bounded(requestId)
        || (signal !== undefined && !(signal instanceof AbortSignal))) throw fail('INVALID');
    const goal = validateSessionGoalState(goalState);
    if (!goal.mode_enabled || !goal.goal) throw fail('STALE');
    const request = (operation, target) => ({ project, session, requestId, operation, target });
    const base = [request('session.read', { id: session }), request('agent.autonomous', { id: session })];
    return agentPermissions.runAll(base, async authorized => {
      const check = () => { signal?.throwIfAborted(); authorized?.throwIfAborted(); };
      const checkGoal = async () => {
        check();
        const latest = validateSessionGoalState(await getGoal(project, session));
        check();
        if (!latest.mode_enabled || latest.revision !== goal.revision || digest(latest.goal) !== digest(goal.goal)) throw fail('STALE');
      };
      await checkGoal();
      const bindingSet = await loadBindings({ project, session, revision: goal.revision, goal: structuredClone(goal.goal), signal: authorized });
      check();
      if (!bindingSet || bindingSet.project !== project || bindingSet.session !== session || bindingSet.revision !== goal.revision
          || !Array.isArray(bindingSet.bindings) || bindingSet.bindings.length > 100) throw fail('INVALID');
      const bindings = structuredClone(bindingSet.bindings), used = new Set(), covered = new Set();
      const plan = Object.fromEntries(['instructions', 'work', 'blockers'].map(name =>
        [name, structuredClone(bindingSet[name] ?? [])]));
      // Validate trusted plan metadata with the same criterion rules as the evaluator.
      evaluateSessionGoal({ goalState: goal, goalRevision: goal.revision, ...plan, evidence: [] },
        { revision: goal.revision, status: 'paused', assessments: [] });
      const criteria = new Set(['goal:original', ...goal.goal.conditions.map((_, i) => 'condition:' + i),
        ...goal.goal.constraints.map((_, i) => 'constraint:' + i), ...plan.instructions.map(item => 'instruction:' + item.id)]);
      for (const item of bindings) {
        // 複数の必要条件の一部だけを選んで満足としないよう、現契約では基準ごとに一つの証明を要求する。
        if (!item || !id(item.id) || used.has(item.id) || !criteria.has(item.criterionId) || covered.has(item.criterionId)) throw fail('INVALID');
        used.add(item.id);
        covered.add(item.criterionId);
        if (item.kind === 'artifact') {
          if (!path(item.path) || !hash(item.sha256) || !/\.(?:md|markdown|txt|rst|csv|json|jsonl|xml|html|htm|yml|yaml|toml)$/iu.test(item.path)) throw fail('INVALID');
        } else if (item.kind === 'verification') {
          if (item.scope !== 'recorded-command' || !Number.isSafeInteger(item.historyIndex) || item.historyIndex < 0
              || !bounded(item.timestamp) || !bounded(item.phase) || !Number.isSafeInteger(item.cycle) || item.cycle < 0
              || !id(item.commandId) || !bounded(item.command)) throw fail('INVALID');
        } else throw fail('INVALID');
      }
      const files = bindings.filter(item => item.kind === 'artifact');
      const readRequests = files.map(item => request('file.read', { path: item.path }));
      async function observe(fileSignal) {
        const guard = () => { check(); fileSignal?.throwIfAborted(); };
        guard();
        const execution = await getExecutionData(project, session);
        guard();
        const observations = [];
        const workspace = files.length ? await resolveWorkspace({ projectName: project, sessionId: session, task: structuredClone(execution.task) }) : null;
        guard();
        for (const item of bindings) {
          let outcome = 'unknown';
          if (item.kind === 'artifact') {
            try {
              const records = await workspaceChanges.readExplicitWorkspaceAttachments(workspace, { paths: [item.path],
                expectedSourceHashes: { [item.path]: item.sha256 } });
              if (records?.length === 1 && records[0].path === item.path && records[0].source_sha256 === item.sha256) outcome = 'passed';
            } catch { guard(); /* 読取失敗や変更は成功証拠にしない。 */ }
          } else {
            const entry = execution.state?.history?.[item.historyIndex];
            const commands = Array.isArray(entry?.commands_run) ? entry.commands_run.filter(command => command?.command_id === item.commandId) : [];
            if (entry?.role === 'executor' && entry.status === 'complete' && entry.effect_state === 'committed'
                && entry.timestamp === item.timestamp && entry.phase === item.phase && entry.cycle === item.cycle
                && commands.length === 1 && commands[0].command === item.command && typeof commands[0].timed_out === 'boolean'
                && Number.isSafeInteger(commands[0].exit_code)) {
              outcome = !commands[0].timed_out && commands[0].exit_code === 0 ? 'passed' : 'failed';
            }
          }
          guard();
          observations.push({ id: 'e:' + digest({ project, session, revision: goal.revision, binding: item }),
            criterion_id: item.criterionId, kind: item.kind, outcome, revision: goal.revision });
        }
        return { observations, executionVersion: digest(execution) };
      }
      const observations = await (readRequests.length ? agentPermissions.runAll(readRequests, observe, { signal: authorized }) : observe(authorized));
      await checkGoal();
      // 再読込で観測中の履歴・成果物変更を拒否する。利用時にも verifyCurrent を呼ぶ。
      const repeated = await (readRequests.length ? agentPermissions.runAll(readRequests, observe, { signal: authorized }) : observe(authorized));
      await checkGoal();
      const latestBindings = await loadBindings({ project, session, revision: goal.revision, goal: structuredClone(goal.goal), signal: authorized });
      check();
      if (digest(bindingSet) !== digest(latestBindings) || digest(observations) !== digest(repeated)) throw fail('STALE');
      await checkGoal();
      return { project, session, goalRevision: goal.revision, sourceVersion: digest({ project, session, revision: goal.revision,
        bindings, observations, plan }), ...plan, evidence: observations.observations };
    }, { signal });
  }
  return Object.freeze({ collect, async verifyCurrent(receipt, context) {
    const latest = await collect(context);
    return receipt?.project === latest.project && receipt.session === latest.session && receipt.goalRevision === latest.goalRevision
      && receipt.sourceVersion === latest.sourceVersion;
  } });
}
