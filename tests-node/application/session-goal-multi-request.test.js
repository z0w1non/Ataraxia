import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalContinuationApplication } from '../../src/application/session-goal-continuation-application.js';
import { evaluateSessionGoal } from '../../src/domain/session-goal-evaluation.js';

test('explicit resume after stopping a request allows subsequent verified work', async () => {
  const goal = { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Write report', conditions: ['Review report'], constraints: [] } };
  let state = { goal_revision: 1, revision: 1, status: 'ready', reason: null, active_request: null };
  let step = 0, attempts = 0, sequence = 0, running;
  const evidence = () => ({ project: 'p', session: 's', goalRevision: 1, version: `v${step}`,
    instructions: [], blockers: [], evidence: ['goal:original', 'condition:0'].slice(0, step).map((criterion_id, i) =>
      ({ id: `e${i}`, criterion_id, kind: 'verification', outcome: 'passed', revision: 1 })),
    work: ['goal:original', 'condition:0'].slice(step).map(criterion_id => ({ id: criterion_id, criterion_id, available: true })) });
  const control = {
    get: async () => ({ ...state }),
    beginRequest: async ({ requestId, signal }) => {
      state = { ...state, revision: state.revision + 1, status: 'running', active_request: requestId };
      return { control: { ...state }, signal };
    },
    finishRequest: async () => { state = { ...state, revision: state.revision + 1,
      status: state.status === 'stopped' ? 'stopped' : 'ready', active_request: null }; },
    pause: async (_p, _s, reason) => { state = { ...state, status: 'paused', reason }; },
  };
  let dispatched;
  const started = new Promise(resolve => { dispatched = resolve; });
  const app = createSessionGoalContinuationApplication({ getGoal: async () => goal, getHead: async () => 'head',
    refreshEvidence: async () => {}, loadEvidence: async () => evidence(), verifyEvidence: async () => true,
    recordAssessment: async ({ proposal }) => evaluateSessionGoal({ ...evidence(), goalState: goal }, proposal),
    createId: () => `r${++sequence}`, control,
    proposeRole: async ({ roleId }) => {
      const bundle = evidence();
      const proposal = roleId === 'goal_evaluator' ? { result: 'assessment', proposal: { revision: 1,
        status: step === 2 ? 'complete' : 'continue', assessments: bundle.evidence.map(item =>
          ({ criterion_id: item.criterion_id, status: 'satisfied', evidence_ids: [item.id] })) } }
        : { result: 'request', request: { work_id: bundle.work[0].id, criterion_id: bundle.work[0].criterion_id, text: 'work' } };
      return { roleId, goalRevision: 1, evidenceVersion: bundle.version, proposal };
    },
    runConversation: async ({ signal }) => {
      attempts++;
      if (attempts === 1) {
        dispatched();
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      }
      step++;
      return { complete: true };
    },
  });
  running = app.run({ project: 'p', session: 's' });
  const early = await Promise.race([started, running.then(result => result)]);
  assert.equal(early, undefined);
  state = { ...state, status: 'stopped', reason: 'manual_stop', revision: state.revision + 1 };
  app.cancel('p', 's');
  await assert.rejects(running);
  assert.equal((await app.run({ project: 'p', session: 's' })).reason, 'manual_stop');
  assert.equal(attempts, 1);
  state = { ...state, status: 'ready', reason: null, revision: state.revision + 1 };
  assert.equal((await app.run({ project: 'p', session: 's' })).status, 'complete');
  assert.equal(attempts, 3);
  assert.equal(step, 2);
  assert.equal(state.reason, 'completed');
});
