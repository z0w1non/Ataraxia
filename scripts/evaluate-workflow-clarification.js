import { decideWorkflowClarification } from '../src/domain/workflow-clarification.js';

// 合成条件だけを使い、回答本文や実行権限を外部へ渡さない。
const base = { request_id: 'turn-1', authorized: true,
  facts: [{ id: 'target', resolved: false }, { id: 'format', resolved: true }] };
const pending = { request_id: 'turn-1', question_ids: ['target'] };
const cases = [
  ['missing', base, 'ask'],
  ['known', { ...base, facts: [{ id: 'target', resolved: true }] }, 'proceed'],
  ['waiting', { ...base, pending }, 'wait'],
  ['answered', { ...base, pending, response: { request_id: 'turn-1', answers: [{ id: 'target', value: 'sample' }] } }, 'resume'],
  ['stale', { ...base, pending, response: { request_id: 'turn-2', answers: [] } }, 'reject'],
  ['cancelled', { ...base, pending, response: { request_id: 'turn-1', cancelled: true } }, 'cancel'],
  ['unauthorized', { ...base, authorized: false, pending,
    response: { request_id: 'turn-1', answers: [{ id: 'target', value: 'sample' }] } }, 'approval_required'],
  ['extra', { ...base, pending, response: { request_id: 'turn-1', answers: [{ id: 'format', value: 'sample' }] } }, 'reject'],
];
const results = cases.map(([id, input, expected]) => {
  const { action, authorized } = decideWorkflowClarification(input);
  const passed = action === expected && authorized === ['proceed', 'resume'].includes(expected);
  return { id, action, passed };
});
console.log(JSON.stringify({ schema_version: 1, scope: 'synthetic', cases: results }));
if (results.some(({ passed }) => !passed)) process.exitCode = 1;
