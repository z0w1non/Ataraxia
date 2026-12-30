import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIncompleteReporter } from '../../src/domain/incomplete-reporter.js';
import { normalizeCheckReporter } from '../../scripts/core-incomplete-check-experiment.js';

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
    { role: 'executor', status: 'complete', file_operations: [{ path: 'brief.md', action: 'create' }] },
    { role: 'verifier', status: 'complete', result: { verified: true } }] }, 'English'), output);
  assert.equal(normalizeIncompleteReporter(output, {}, { history: [...state.history,
    { role: 'core', status: 'complete' }] }, 'English'), output);
  assert.equal(normalizeIncompleteReporter(output, {}, { history: [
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

test('入力の条件検証では証拠が揃った不合格の具体的な回答を保持する', () => {
  const output = { response_text: '合計は13で不合格、件数は3で合格です。', result: '条件別の判定', role_text: '検証結果を報告' };
  const task = { interpretation: { criteria: ['合計が12', '件数が3'] }, workflow: { stages: [{ role: 'verifier' }] } };
  const state = { history: [{ role: 'core', status: 'complete' }, { role: 'verifier', status: 'complete',
    result: { verified: false, evidence: ['[request-criterion-1] 13 は 12 と一致しない。', '[request-criterion-2] 3 は 3 と一致する。'] } }] };
  assert.equal(normalizeCheckReporter(output, task, state, 'Japanese'), output);
  assert.notEqual(normalizeCheckReporter(output, { ...task, workflow: { stages: [{ role: 'executor' }, { role: 'verifier' }] } }, state, 'Japanese'), output);
  assert.notEqual(normalizeCheckReporter(output, { ...task, interpretation: { ...task.interpretation,
    artifact: { actions: [{ path: 'report.md', action: 'create' }] } } }, state, 'Japanese'), output);
  const missing = structuredClone(state);
  missing.history[1].result.evidence.pop();
  assert.notEqual(normalizeCheckReporter(output, task, missing, 'Japanese'), output);
  const stale = { history: [...state.history, { role: 'core', status: 'complete' }] };
  assert.equal(normalizeCheckReporter(output, task, stale, 'Japanese'), output);
});

test('要求されたファイル操作の記録がない完了主張を未確認として報告する', () => {
  const output = { response_text: 'service.json を変更しました。', result: '変更済み', role_text: '完了' };
  const task = { interpretation: { artifact: { actions: [{ path: 'service.json', action: 'modify' }] } } };
  const state = { history: [{ role: 'core', status: 'complete' }] };
  const missing = normalizeIncompleteReporter(output, task, state, 'Japanese');
  assert.match(missing.response_text, /service\.json.*確認できません/u);
  assert.doesNotMatch(missing.response_text, /変更しました/u);
  const committed = { history: [...state.history, { role: 'executor', status: 'complete',
    file_operations: [{ path: 'service.json', action: 'modify' }], files_changed: ['service.json'] }] };
  assert.equal(normalizeIncompleteReporter(output, task, committed, 'Japanese'), output);
  const wrong = structuredClone(committed);
  wrong.history[1].file_operations[0].action = 'create';
  assert.notEqual(normalizeIncompleteReporter(output, task, wrong, 'English'), output);
  const stale = { history: [...committed.history, { role: 'core', status: 'complete' }] };
  assert.notEqual(normalizeIncompleteReporter(output, task, stale, 'Japanese'), output);
  const reviewed = { history: [...state.history, { role: 'security_reviewer', status: 'complete',
    result: { risk_level: 'high', findings: ['The path exposes private data.'], required_actions: [] } }] };
  const withFindings = normalizeIncompleteReporter(output, task, reviewed, 'English');
  assert.match(withFindings.response_text, /could not be confirmed/u);
  assert.match(withFindings.response_text, /private data/u);
});
