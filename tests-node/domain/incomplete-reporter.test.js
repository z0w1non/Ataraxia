import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIncompleteReporter } from '../../src/domain/incomplete-reporter.js';

test('検証否定後の完了主張を成果物名と再検証案内に置き換える', () => {
  const output = { response_text: 'The work is done.', role_text: 'Done', result: 'Done' };
  const state = { history: [{ role: 'core', status: 'complete' },
    { role: 'verifier', status: 'complete', result: { verified: false, findings: ['Missing Risks heading.'] } }] };
  const task = { interpretation: { artifact: { actions: [{ path: 'brief.md', action: 'create' }] } } };
  const ja = normalizeIncompleteReporter(output, task, state, 'Japanese');
  assert.match(ja.response_text, /未完了.*「brief\.md」.*内容と明示条件.*再検証/u);
  assert.doesNotMatch(ja.response_text, /source\.txt|The work is done/u);
  assert.match(ja.role_text, /未完了/u);
  const en = normalizeIncompleteReporter(output, task, state, 'English');
  assert.match(en.response_text, /incomplete.*"brief\.md".*rerun verification/u);
  assert.equal(normalizeIncompleteReporter(output, task, { history: [...state.history,
    { role: 'verifier', status: 'complete', result: { verified: true } }] }, 'English'), output);
  assert.equal(normalizeIncompleteReporter(output, task, { history: [...state.history,
    { role: 'core', status: 'complete' }] }, 'English'), output);
  assert.equal(normalizeIncompleteReporter(output, task, { history: [
    { role: 'verifier', status: 'failed', result: { verified: false } }] }, 'English'), output);
});

test('未完了報告でも現在のセキュリティ所見と対処を保持する', () => {
  const state = { history: [{ role: 'core', status: 'complete' },
    { role: 'security_reviewer', status: 'complete', result: { risk_level: 'high',
      findings: ['The configured path is outside the root.'], required_actions: [] } },
    { role: 'verifier', status: 'complete', result: { verified: false } }] };
  const result = normalizeIncompleteReporter({ response_text: 'Done', result: 'done', role_text: 'done' },
    { interpretation: { artifact: { actions: [{ path: 'report.md', action: 'create' }] } } }, state, 'English');
  assert.match(result.response_text, /incomplete.*"report\.md"/u);
  assert.match(result.response_text, /high/u);
  assert.match(result.response_text, /configured path is outside the root/u);
});
