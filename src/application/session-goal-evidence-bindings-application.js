import { validateSessionGoalState } from '../domain/session-goal.js';
import { readGoalInstructions } from '../domain/session-goal-instructions.js';
import { createSessionGoalDefaultPlan } from './session-goal-default-plan.js';

const fail = code => Object.assign(new Error('Goal evidence bindings could not be updated.'), { code: 'GOAL_BINDINGS_' + code });
const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/u.test(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const path = value => typeof value === 'string' && value.length <= 512
  && !/[\\:\u0000-\u001f\u007f<>"|?*]/u.test(value) && value.split('/').every(part => part && part !== '.' && part !== '..'
    && !/[. ]$/u.test(part) && !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/iu.test(part))
  && /\.(?:md|markdown|txt|rst|csv|json|jsonl|xml|html|htm|yml|yaml|toml)$/iu.test(value);
const bounded = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !/[\u0000-\u001f\u007f]/u.test(value);
function validate(bindings, goal, instructions) {
  if (!Array.isArray(bindings) || bindings.length > 100) throw fail('INVALID');
  const criteria = new Set(['goal:original', ...goal.conditions.map((_, i) => 'condition:' + i),
    ...goal.constraints.map((_, i) => 'constraint:' + i), ...instructions.map(item => 'instruction:' + item.id)]);
  const ids = new Set(), covered = new Set();
  for (const item of bindings) {
    if (!item || !id(item.id) || ids.has(item.id) || !criteria.has(item.criterionId) || covered.has(item.criterionId)) throw fail('INVALID');
    ids.add(item.id); covered.add(item.criterionId);
    const fields = item.kind === 'artifact' ? ['id', 'criterionId', 'kind', 'path', 'sha256']
      : item.kind === 'verification' ? ['id', 'criterionId', 'kind', 'scope', 'historyIndex', 'timestamp', 'phase', 'cycle', 'commandId', 'command'] : [];
    if (!fields.length || Object.keys(item).some(key => !fields.includes(key))) throw fail('INVALID');
    if (item.kind === 'artifact' ? !path(item.path) || !hash(item.sha256)
      : item.scope !== 'recorded-command' || !Number.isSafeInteger(item.historyIndex) || item.historyIndex < 0
        || !bounded(item.timestamp) || !bounded(item.phase) || !Number.isSafeInteger(item.cycle) || item.cycle < 0
        || !id(item.commandId) || !bounded(item.command)) throw fail('INVALID');
  }
  return structuredClone(bindings);
}

// Only the trusted user interface may save bindings. Model output cannot create them.
export function createSessionGoalEvidenceBindingsApplication({ getGoal, mutateSessionGoal, hashText, beforeChange = async () => {} } = {}) {
  if (![getGoal, mutateSessionGoal, hashText, beforeChange].every(port => typeof port === 'function')) throw fail('INVALID');
  function current(raw) {
    const state = validateSessionGoalState(raw);
    if (!state.goal) throw fail('REQUIRED');
    return state;
  }
  function entry(state, project, session) {
    const saved = state.progress?.user_goal_bindings;
    // Mode changes advance the goal revision without changing its content. Goal edits clear progress.
    if (saved && (!Number.isSafeInteger(saved.revision) || saved.revision > state.revision)) throw fail('STALE');
    const bindings = validate(saved?.bindings ?? [], state.goal, readGoalInstructions(state));
    const version = hashText(JSON.stringify({ project, session, revision: state.revision, bindings }));
    if (!hash(version)) throw fail('INVALID');
    return { revision: state.revision, version, bindings };
  }
  async function get(project, session) { return entry(current(await getGoal(project, session)), project, session); }
  return Object.freeze({ get,
    async save(project, session, input) {
      if (!input || !Number.isSafeInteger(input.revision) || !hash(input.version)
          || Object.keys(input).some(key => !['revision', 'version', 'bindings'].includes(key))) throw fail('INVALID');
      const previous = await get(project, session);
      const state = current(await getGoal(project, session));
      if (previous.revision !== input.revision || previous.version !== input.version || state.revision !== input.revision) throw fail('STALE');
      const bindings = validate(input.bindings, state.goal, readGoalInstructions(state));
      await beforeChange(project, session);
      const updated = await mutateSessionGoal(project, session, raw => {
        const latest = current(raw);
        if (entry(latest, project, session).version !== input.version || latest.revision !== input.revision) throw fail('STALE');
        return { state: validateSessionGoalState({ ...latest, progress: { ...latest.progress,
          user_goal_bindings: { revision: latest.revision, bindings } } }) };
      });
      return entry(updated, project, session);
    },
    async loadBindings({ project, session, revision, goal, signal }) {
      signal?.throwIfAborted();
      const state = current(await getGoal(project, session));
      if (!state.mode_enabled || state.revision !== revision || JSON.stringify(state.goal) !== JSON.stringify(goal)) throw fail('STALE');
      const saved = entry(state, project, session);
      signal?.throwIfAborted();
      return { ...createSessionGoalDefaultPlan({ project, session, revision, goal, instructions: readGoalInstructions(state) }), bindings: saved.bindings };
    },
  });
}
