import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorkflowDiagnosis } from '../../src/application/workflow-diagnosis-reader.js';

test('falls back to the next legacy log when the current log has no workflow events', async () => {
  const reads = [];
  const result = await readWorkflowDiagnosis({ logPaths: ['current.jsonl', 'legacy.jsonl'], readText: async (file) => {
    reads.push(file);
    if (file === 'current.jsonl') return '{"timestamp":"2026-12-07T10:00:00Z","event":"application-bootstrap-start"}';
    return '{"timestamp_utc":"2026-12-07T09:00:00Z","process_id":42,"event":"agent_runner_started"}\n'
      + '{"timestamp_utc":"2026-12-07T09:00:01Z","process_id":42,"event":"agent_role_invocation_started","data":{"role":"researcher"}}';
  } });
  assert.deepEqual(reads, ['current.jsonl', 'legacy.jsonl']);
  assert.equal(result.logPath, 'legacy.jsonl');
  assert.deepEqual(result.diagnosis.roles_started, ['researcher']);
});

test('reports the last candidate failure when no candidate has workflow events', async () => {
  await assert.rejects(readWorkflowDiagnosis({ logPaths: ['missing.jsonl'], readText: async () => '' }),
    { code: 'WORKFLOW_DIAGNOSIS_NO_EVENTS' });
});

test('does not hide non-missing filesystem failures by switching logs', async () => {
  const denied = Object.assign(new Error('denied'), { code: 'EACCES' });
  await assert.rejects(readWorkflowDiagnosis({ logPaths: ['current.jsonl', 'legacy.jsonl'],
    readText: async () => { throw denied; } }), denied);
});
