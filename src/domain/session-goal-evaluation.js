import { validateSessionGoalState } from './session-goal.js';

const fail = code => Object.assign(new TypeError('Invalid session goal evaluation.'), { code: 'SESSION_GOAL_EVALUATION_' + code });
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const text = (value, limit = 4096) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit
  && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/u.test(value);
function list(value) {
  if (!Array.isArray(value) || value.length > 4096) throw fail('INVALID');
  return value;
}
function index(items, check) {
  const result = new Map();
  for (const item of list(items)) {
    if (!record(item) || !id(item.id) || result.has(item.id) || !check(item)) throw fail('INVALID');
    result.set(item.id, item);
  }
  return result;
}

// Evidence, work and blockers must come from a trusted, session-scoped adapter.
// A model supplies only the proposal and cannot create evidence by asserting it.
export function evaluateSessionGoal(snapshot, proposal) {
  if (!record(snapshot) || !record(proposal)) throw fail('INVALID');
  const state = validateSessionGoalState(snapshot.goalState);
  if (!state.goal || !state.mode_enabled) throw fail('DISABLED');
  if (proposal.revision !== state.revision || snapshot.goalRevision !== state.revision) throw fail('STALE');
  if (!['complete', 'continue', 'paused'].includes(proposal.status)) throw fail('INVALID');
  const criteria = [{ id: 'goal:original', text: state.goal.original },
    ...state.goal.conditions.map((text, i) => ({ id: 'condition:' + i, text })),
    ...state.goal.constraints.map((text, i) => ({ id: 'constraint:' + i, text }))];
  const instructions = index(snapshot.instructions, item => item.source === 'user' && text(item.text, 65536));
  for (const item of instructions.values()) criteria.push({ id: 'instruction:' + item.id, text: item.text });
  const known = new Set(criteria.map(item => item.id));
  const evidence = index(snapshot.evidence, item => known.has(item.criterion_id)
    && ['artifact', 'verification'].includes(item.kind) && ['passed', 'failed', 'unknown'].includes(item.outcome)
    && Number.isSafeInteger(item.revision) && item.revision >= 0);
  const work = index(snapshot.work, item => known.has(item.criterion_id) && typeof item.available === 'boolean');
  const blockers = index(snapshot.blockers, item => known.has(item.criterion_id)
    && text(item.reason) && text(item.resume_condition));
  const assessments = new Map();
  for (const item of list(proposal.assessments)) {
    if (!record(item) || !known.has(item.criterion_id) || assessments.has(item.criterion_id)
        || !['satisfied', 'unmet', 'blocked'].includes(item.status) || !Array.isArray(item.evidence_ids)
        || item.evidence_ids.length > 4096 || item.evidence_ids.some(value => !id(value))
        || new Set(item.evidence_ids).size !== item.evidence_ids.length) throw fail('INVALID');
    assessments.set(item.criterion_id, item);
  }
  const results = criteria.map(criterion => {
    const claim = assessments.get(criterion.id);
    const relevant = [...evidence.values()].filter(item => item.criterion_id === criterion.id && item.revision === state.revision);
    const refs = claim?.evidence_ids ?? [];
    const passed = refs.length > 0 && refs.every(ref => {
      const item = evidence.get(ref);
      return item && item.criterion_id === criterion.id && item.revision === state.revision && item.outcome === 'passed';
    });
    const satisfied = claim?.status === 'satisfied' && passed && !relevant.some(item => item.outcome === 'failed');
    return { ...criterion, status: satisfied ? 'satisfied' : 'unresolved', evidence_ids: satisfied ? [...refs] : [] };
  });
  const remaining = results.filter(item => item.status !== 'satisfied').map(item => item.id);
  const unresolved = new Set(remaining);
  const available = [...work.values()].filter(item => item.available && unresolved.has(item.criterion_id));
  const impediments = [];
  for (const criterion of remaining) {
    const matching = [...blockers.values()].filter(item => item.criterion_id === criterion);
    if (matching.length) impediments.push(...matching.map(item => ({ criterion_id: criterion,
      reason: item.reason, resume_condition: item.resume_condition })));
    else if (!available.some(item => item.criterion_id === criterion)) {
      impediments.push({ criterion_id: criterion, reason: 'EVIDENCE_REQUIRED', resume_condition: 'VERIFY_CRITERION' });
    }
  }
  let status = remaining.length ? (available.length ? 'continue' : 'paused')
    : proposal.status === 'complete' ? 'complete' : 'paused';
  if (!remaining.length && status === 'paused') {
    impediments.push({ criterion_id: 'goal:original', reason: 'ASSESSMENT_INCONSISTENT', resume_condition: 'REASSESS_GOAL' });
  }
  return { revision: state.revision, status, criteria: results, remaining, work_ids: available.map(item => item.id), blockers: impediments };
}
