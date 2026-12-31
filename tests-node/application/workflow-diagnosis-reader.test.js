import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorkflowDiagnosis } from '../../src/application/workflow-diagnosis-reader.js';



test('reports the last candidate failure when no candidate has workflow events', async () => {
  await assert.rejects(readWorkflowDiagnosis({ logPaths: ['missing.jsonl'], readText: async () => '' }),
    { code: 'WORKFLOW_DIAGNOSIS_NO_EVENTS' });
});

test('does not hide non-missing filesystem failures by switching logs', async () => {
  const denied = Object.assign(new Error('denied'), { code: 'EACCES' });
  await assert.rejects(readWorkflowDiagnosis({ logPaths: ['current.jsonl', 'legacy.jsonl'],
    readText: async () => { throw denied; } }), denied);
});
