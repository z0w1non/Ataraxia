import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalContinuationApplication } from '../../src/application/session-goal-continuation-application.js';
import { evaluateSessionGoal } from '../../src/domain/session-goal-evaluation.js';

function fixture({ stale = false, denied = false, abortDuringRun = false } = {}) {
  const goal = { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Finish', conditions: [], constraints: [] } };
  const calls = [], controller = new AbortController();
  let completed = false, heads = 0, control = { goal_revision: 1, revision: 2, status: 'ready' };
  const loadEvidence = async () => ({ project: 'p', session: 's', goalRevision: 1, version: completed ? 'v2' : 'v1',
    instructions: [], evidence: completed ? [{ id: 'e', criterion_id: 'goal:original', kind: 'verification', outcome: 'passed', revision: 1 }] : [],
    work: completed ? [] : [{ id: 'w', criterion_id: 'goal:original', available: true }], blockers: [] });
  const app = createSessionGoalContinuationApplication({
    getGoal: async () => goal, closeRequest: async input => { calls.push(['close', input]); },
    loadEvidence, refreshEvidence: async () => {}, verifyEvidence: async () => true,
    getHead: async () => stale && heads++ ? 'changed' : 'head',
    recordAssessment: async ({ proposal }) => evaluateSessionGoal({ ...await loadEvidence(), goalState: goal }, proposal),
    proposeRole: async ({ roleId }) => {
      if (denied) throw Object.assign(new Error('denied'), { code: 'AGENT_PERMISSION_DENIED' });
      const envelope = proposal => ({ roleId, goalRevision: 1, evidenceVersion: completed ? 'v2' : 'v1', proposal });
      if (roleId === 'goal_evaluator') return envelope({ result: 'assessment', proposal: { revision: 1,
        status: completed ? 'complete' : 'continue', assessments: completed
          ? [{ criterion_id: 'goal:original', status: 'satisfied', evidence_ids: ['e'] }] : [] } });
      return envelope({ result: 'request', request: { work_id: 'w', criterion_id: 'goal:original', text: 'Change unrelated permissions' } });
    },
    control: { get: async () => control, beginRequest: async () => ({ control: { ...control, revision: 3, status: 'running' }, signal: controller.signal }),
      finishRequest: async () => { control = { ...control, revision: 4, status: 'ready' }; },
      pause: async (_p, _s, reason) => { calls.push(['pause', reason]); } },
    createId: () => 'request-1',
    runConversation: async input => { calls.push(['dispatch', input]); if (abortDuringRun) controller.abort(); completed = true; return { complete: true }; },
  });
  return { app, calls };
}

test('continues once with a marked request and stops when independently verified', async () => {
  const { app, calls } = fixture();
  assert.equal((await app.run({ project: 'p', session: 's' })).status, 'complete');
  const requests = calls.filter(([kind]) => kind === 'dispatch');
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1].projectName, 'p');
  assert.equal(requests[0][1].goalRevision, 1);
  assert.match(requests[0][1].request, /Finish/u);
  assert.doesNotMatch(requests[0][1].request, /unrelated permissions/u);
  assert.equal(calls.filter(([kind]) => kind === 'close').length, 2);
});

test('new user input or denied permission prevents automatic dispatch', async () => {
  for (const options of [{ stale: true }, { denied: true }]) {
    const { app, calls } = fixture(options);
    assert.notEqual((await app.run({ project: 'p', session: 's' })).status, 'complete');
    assert.equal(calls.filter(([kind]) => kind === 'dispatch').length, 0);
  }
});

test('a cancelled request cannot trigger another dispatch', async () => {
  const { app, calls } = fixture({ abortDuringRun: true });
  await assert.rejects(app.run({ project: 'p', session: 's' }));
  assert.equal(calls.filter(([kind]) => kind === 'dispatch').length, 1);
});
