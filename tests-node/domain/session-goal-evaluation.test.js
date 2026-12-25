import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSessionGoal } from '../../src/domain/session-goal-evaluation.js';

const snapshot = () => ({
  goalRevision: 3,
  goalState: { schema_version: 1, revision: 3, goal: { original: 'Produce report',
    conditions: ['Report exists'], constraints: ['No upload'] }, mode_enabled: true, progress: null },
  instructions: [{ id: 'u1', source: 'user', text: 'Include citations' }],
  evidence: ['goal:original', 'condition:0', 'constraint:0', 'instruction:u1'].map((criterion_id, index) => ({
    id: 'e' + index, criterion_id, kind: 'verification', outcome: 'passed', revision: 3,
  })),
  work: [], blockers: [],
});
const proposal = () => ({ revision: 3, status: 'complete',
  assessments: snapshot().evidence.map(item => ({ criterion_id: item.criterion_id, status: 'satisfied', evidence_ids: [item.id] })) });

test('completion requires verified evidence for the original goal, clauses and user instructions', () => {
  assert.equal(evaluateSessionGoal(snapshot(), proposal()).status, 'complete');
  const incomplete = snapshot();
  incomplete.evidence.pop();
  const result = evaluateSessionGoal(incomplete, proposal());
  assert.equal(result.status, 'paused');
  assert.deepEqual(result.remaining, ['instruction:u1']);
  assert.ok(result.blockers[0].resume_condition);
});

test('independent available work takes priority over blockers, without trusting model claims', () => {
  const input = snapshot();
  input.evidence = input.evidence.filter(item => !['condition:0', 'instruction:u1'].includes(item.criterion_id));
  input.work = [{ id: 'w1', criterion_id: 'condition:0', available: true }];
  input.blockers = [{ id: 'b1', criterion_id: 'instruction:u1', reason: 'Access denied', resume_condition: 'Grant access' }];
  const result = evaluateSessionGoal(input, proposal());
  assert.equal(result.status, 'continue');
  assert.deepEqual(result.work_ids, ['w1']);
  assert.equal(result.blockers[0].resume_condition, 'Grant access');
});

test('stale, conflicting, fabricated or request-only evidence cannot establish completion', () => {
  for (const mutate of [
    input => { input.evidence[0].revision = 2; },
    input => { input.evidence.push({ ...input.evidence[0], id: 'failure', outcome: 'failed' }); },
    input => { input.evidence.shift(); },
  ]) {
    const input = snapshot(); mutate(input);
    assert.notEqual(evaluateSessionGoal(input, proposal()).status, 'complete');
  }
  assert.throws(() => evaluateSessionGoal(snapshot(), { ...proposal(), revision: 2 }), { code: 'SESSION_GOAL_EVALUATION_STALE' });
  const requestOnly = snapshot(); requestOnly.evidence[0].kind = 'request';
  assert.throws(() => evaluateSessionGoal(requestOnly, proposal()), { code: 'SESSION_GOAL_EVALUATION_INVALID' });
});
