import { validateSessionGoalState } from '../domain/session-goal.js';
import { makeGoalInstructions, readGoalInstructions } from '../domain/session-goal-instructions.js';

const fail = code => Object.assign(new Error('Goal instructions could not be updated.'), { code: 'GOAL_INSTRUCTIONS_' + code });

// This application is exposed only through an explicit user action, never a model or conversation parser.
export function createSessionGoalInstructionsApplication({ getGoal, mutateSessionGoal, hashText, beforeChange } = {}) {
  if (![getGoal, mutateSessionGoal, hashText, beforeChange].every(port => typeof port === 'function')) throw fail('INVALID');
  function current(raw) {
    const state = validateSessionGoalState(raw);
    if (!state.goal) throw fail('REQUIRED');
    return state;
  }
  function entry(state, project, session) {
    const items = readGoalInstructions(state);
    const version = hashText(JSON.stringify({ project, session, revision: state.revision, items }));
    if (!/^[a-f0-9]{64}$/u.test(version)) throw fail('INVALID');
    return { revision: state.revision, version, instructions: items.map(item => item.text) };
  }
  return Object.freeze({
    async get(project, session) { return entry(current(await getGoal(project, session)), project, session); },
    async save(project, session, input) {
      if (!input || Object.keys(input).some(key => !['revision', 'version', 'instructions'].includes(key))
          || !Number.isSafeInteger(input.revision) || !/^[a-f0-9]{64}$/u.test(input.version)) throw fail('INVALID');
      const items = makeGoalInstructions(input.instructions, hashText);
      const state = current(await getGoal(project, session));
      const previous = entry(state, project, session);
      if (previous.revision !== input.revision || previous.version !== input.version) throw fail('STALE');
      if (JSON.stringify(readGoalInstructions(state)) === JSON.stringify(items)) return previous;
      await beforeChange(project, session);
      const updated = await mutateSessionGoal(project, session, raw => {
        const latest = current(raw);
        if (entry(latest, project, session).version !== input.version || latest.revision !== input.revision) throw fail('STALE');
        if (latest.revision === Number.MAX_SAFE_INTEGER) throw fail('INVALID');
        const revision = latest.revision + 1;
        const progress = {};
        // Control state retains usage and detects the changed revision. Old evidence and assessments are discarded.
        if (latest.progress?.goal_control) progress.goal_control = latest.progress.goal_control;
        if (latest.progress?.user_goal_bindings) {
          const saved = latest.progress.user_goal_bindings;
          const valid = new Set(items.map(item => 'instruction:' + item.id));
          const bindings = saved.bindings.filter(item => !item.criterionId.startsWith('instruction:') || valid.has(item.criterionId));
          progress.user_goal_bindings = { revision, bindings };
        }
        progress.user_goal_instructions = { schema_version: 1, revision, items };
        return { state: validateSessionGoalState({ ...latest, revision, progress }) };
      });
      return entry(updated, project, session);
    },
  });
}
