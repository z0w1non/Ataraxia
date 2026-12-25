import { validateSessionGoal } from '../domain/session-goal.js';
import { validateGoalInstructions } from '../domain/session-goal-instructions.js';

// Only the user's saved goal and conditions can define work. A plan is never
// evidence of completion, and constraints cannot become independent work.
export function createSessionGoalDefaultPlan({ project, session, revision, goal, instructions = [], signal } = {}) {
  signal?.throwIfAborted();
  if (![project, session].every(value => typeof value === 'string' && value.length > 0 && value.length <= 256)
      || !Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid session goal plan context.');
  const validated = validateSessionGoal(goal);
  const userInstructions = validateGoalInstructions(instructions);
  const criteria = ['goal:original', ...validated.conditions.map((_, index) => 'condition:' + index),
    ...userInstructions.map(item => 'instruction:' + item.id)];
  return { project, session, revision, bindings: [], instructions: userInstructions, blockers: [],
    work: criteria.map(criterion_id => ({ id: 'work:' + criterion_id, criterion_id, available: true })) };
}
