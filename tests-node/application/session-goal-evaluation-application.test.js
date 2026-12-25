import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalEvaluationApplication } from '../../src/application/session-goal-evaluation-application.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

const state = { schema_version: 1, revision: 1, goal: { original: 'Report', conditions: [], constraints: [] },
  mode_enabled: true, progress: null };
const proposal = { revision: 1, status: 'complete',
  assessments: [{ criterion_id: 'goal:original', status: 'satisfied', evidence_ids: ['e1'] }] };
function fixture({ denied = false, enabled = true } = {}) {
  let reads = 0, commits = 0;
  const operations = [];
  const app = createSessionGoalEvaluationApplication({
    getGoal: async () => ({ ...state, mode_enabled: enabled }),
    loadEvidence: async () => { reads++; return { project: 'p', session: 's', goalRevision: 1, version: 'v1', instructions: [], work: [], blockers: [],
      evidence: [{ id: 'e1', criterion_id: 'goal:original', kind: 'artifact', outcome: 'passed', revision: 1 }] }; },
    agentPermissions: { async runAll(requests, execute) {
      operations.push(...requests.map(request => request.operation));
      if (denied) throw Object.assign(new Error('Denied'), { code: 'AGENT_PERMISSION_DENIED' });
      return execute(new AbortController().signal);
    } },
    commitAssessment: async () => { commits++; },
  });
  return { app, operations, reads: () => reads, commits: () => commits };
}
const input = { project: 'p', session: 's', requestId: 'r', proposal };
test('assessment checks permissions and records only verified results without sending requests', async () => {
  const f = fixture();
  const result = await f.app.assess(input);
  assert.equal(result.status, 'complete');
  assert.deepEqual(f.operations, ['session.read', 'agent.autonomous']);
  assert.equal(f.commits(), 0);
  await f.app.record(input);
  assert.equal(f.commits(), 1);
});
test('denied, disabled or cancelled assessment never commits or reads evidence', async () => {
  for (const options of [{ denied: true }, { enabled: false }]) {
    const f = fixture(options);
    await assert.rejects(f.app.record(input));
    assert.equal(f.reads(), 0);
    assert.equal(f.commits(), 0);
  }
  const f = fixture();
  const controller = new AbortController(); controller.abort();
  await assert.rejects(f.app.record({ ...input, signal: controller.signal }));
  assert.equal(f.reads(), 0);
  assert.equal(f.commits(), 0);
});

test('revocation while loading evidence prevents a progress commit', async () => {
  const permissions = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [
      { operation: 'session.read', decision: 'allow' }, { operation: 'agent.autonomous', decision: 'allow' },
    ] }],
    now: () => 100, createId: () => 'id',
    hashText: text => createHash('sha256').update(text).digest('hex'), audit: async () => {},
  });
  let started, release, commits = 0;
  const ready = new Promise(resolve => { started = resolve; });
  const waiting = new Promise(resolve => { release = resolve; });
  const app = createSessionGoalEvaluationApplication({
    getGoal: async () => state, agentPermissions: permissions,
    loadEvidence: async () => { started(); await waiting; return { project: 'p', session: 's', goalRevision: 1,
      version: 'v1', instructions: [], work: [], blockers: [],
      evidence: [{ id: 'e1', criterion_id: 'goal:original', kind: 'artifact', outcome: 'passed', revision: 1 }] }; },
    commitAssessment: async () => { commits++; },
  });
  const pending = app.record(input);
  await ready;
  permissions.invalidate();
  release();
  await assert.rejects(pending, { code: 'AGENT_PERMISSION_REVOKED' });
  assert.equal(commits, 0);
});
