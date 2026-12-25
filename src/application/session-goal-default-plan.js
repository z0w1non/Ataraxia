import { validateSessionGoal } from '../domain/session-goal.js';

// Only the user's saved goal and conditions can define work. A plan is never
// evidence of completion, and constraints cannot become independent work.
export function createSessionGoalDefaultPlan({ project, session, revision, goal, signal } = {}) {
  signal?.throwIfAborted();
  if (![project, session].every(value => typeof value === 'string' && value.length > 0 && value.length <= 256)
      || !Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid session goal plan context.');
  const validated = validateSessionGoal(goal);
  const criteria = ['goal:original', ...validated.conditions.map((_, index) => 'condition:' + index)];
  return { project, session, revision, bindings: [], instructions: [], blockers: [],
    work: criteria.map(criterion_id => ({ id: 'work:' + criterion_id, criterion_id, available: true })) };
}
