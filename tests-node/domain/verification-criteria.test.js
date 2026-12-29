import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerificationCriteria, checkVerificationEvidence, getRequestedEvaluationItems, hasEvaluationText, requiresFailureHandling } from '../../src/domain/verification-criteria.js';
import { createVerifierOutputSchema, normalizeVerifierCriterionEvidence } from '../../src/domain/verifier-output-schema.js';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

test('評価項目の追加要件は文字列の意味を推測せず構造化された指定に従う', () => {
  const interpretation = { failure_handling_items: ['入力の検査', 'Contrôle des entrées'] };
  assert.equal(requiresFailureHandling('入力の検査', interpretation), true);
  assert.equal(requiresFailureHandling('Contrôle des entrées', interpretation), true);
  assert.equal(requiresFailureHandling('error handling', interpretation), false);
  assert.equal(hasEvaluationText('任意の項目', '任意の評価内容を記述する'), true);
  assert.equal(hasEvaluationText('任意の項目', '  '), false);
});

test('日本語の感嘆符と疑問符の後も独立した依頼条件として検証する', () => {
  const criteria = getVerificationCriteria([], { goal: '原因は何ですか？修正してください！検証してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["原因は何ですか？","修正してください！","検証してください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} });
  assert.deepEqual(criteria.map(({ description }) => description), [
    '原因は何ですか？', '修正してください！', '検証してください。',
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] 原因を確認した']),
    ['request-criterion-2', 'request-criterion-3']);
});

test('英語の複数文と箇条書きの制約を独立した検証条件にしパスと引用を保持する', () => {
  const task = { goal: 'Write report.md. Include sources! Use "A. B" as the title.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Write report.md.","Include sources!","Use \"A. B\" as the title.","Requirements:","Keep 3.14 unchanged.","Do not run commands."],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"report.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Requirements:\n- Keep 3.14 unchanged.\n- Do not run commands.'] };
  assert.deepEqual(getVerificationCriteria([], task).map(({ description }) => description), [
    'Write report.md.', 'Include sources!', 'Use "A. B" as the title.',
    'Requirements:', 'Keep 3.14 unchanged.', 'Do not run commands.',
  ]);
});

test('依頼文をコードで分割せずモデルが示した条件を保持する', () => {
  const goal = 'Ask Dr. Smith to check https://example.test/a.md. Keep `a. B` intact.';
  assert.deepEqual(getVerificationCriteria([], { goal }), [{ id: 'request-criterion-1', description: goal }]);
  assert.deepEqual(getVerificationCriteria([], { goal, interpretation: { criteria: [goal] } }),
    [{ id: 'request-criterion-1', description: goal }]);
});

test('Verifierの構造化応答は各基準の根拠を一度ずつ要求し既存の証拠形式に変換する', () => {
  const base = { type: 'object', required: ['evidence'], properties: {
    evidence: { type: 'array', items: { type: 'string' } },
  }, additionalProperties: false };
  const criteria = [{ id: 'plan-criterion-1', description: '計画' }, { id: 'request-criterion-1', description: '依頼' }];
  const schema = createVerifierOutputSchema(base, criteria);
  const response = { evidence: { 'plan-criterion-1': '計画を確認', 'request-criterion-1': '成果物を確認' } };
  assert.doesNotThrow(() => assertJsonSchema(response, schema));
  assert.throws(() => assertJsonSchema({ evidence: { 'plan-criterion-1': '計画を確認' } }, schema));
  const normalized = normalizeVerifierCriterionEvidence(response);
  assert.doesNotThrow(() => assertJsonSchema(normalized, base));
  assert.deepEqual(checkVerificationEvidence(criteria, normalized.evidence), []);
  assert.throws(() => createVerifierOutputSchema(base, [criteria[0], criteria[0]]));
  assert.equal(createVerifierOutputSchema(base, []), base);
});

test('構造化証拠に同じIDが付いていても重複させず、別IDは拒否する', () => {
  assert.deepEqual(normalizeVerifierCriterionEvidence({ evidence: {
    'request-criterion-1': '[request-criterion-1] inspected file',
  } }).evidence, ['[request-criterion-1] inspected file']);
  assert.throws(() => normalizeVerifierCriterionEvidence({ evidence: {
    'request-criterion-1': '[request-criterion-2] inspected another file',
  } }), /criterion ID/u);
});

test('複数文の依頼は各文を独立した検証条件として保持する', () => {
  const task = { goal: '計画書 brief.md を作成してください。互換性と運用影響を評価してください。実装資料がないことを明記してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["計画書 brief.md を作成してください。","互換性と運用影響を評価してください。","実装資料がないことを明記してください。","外部コマンドは禁止。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[{"path":"brief.md","action":"create"}],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['外部コマンドは禁止。'] };
  const criteria = getVerificationCriteria([{ role: 'core', status: 'complete' }], task);
  assert.deepEqual(criteria.map((entry) => entry.description), [
    '計画書 brief.md を作成してください。', '互換性と運用影響を評価してください。',
    '実装資料がないことを明記してください。', '外部コマンドは禁止。',
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] brief.md exists']),
    ['request-criterion-2', 'request-criterion-3', 'request-criterion-4']);
});

test('明示された列挙対象を個別の評価条件として保持する', () => {
  const criteria = getVerificationCriteria([], {
    goal: '実装前に互換性、既存データ、依存関係、利用者への影響、運用影響を評価してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["実装前に互換性を評価してください。","実装前に既存データを評価してください。","実装前に依存関係を評価してください。","実装前に利用者への影響を評価してください。","実装前に運用影響を評価してください。","外部コマンドは禁止。"],"evaluation_items":["互換性","既存データ","依存関係","利用者への影響","運用影響"],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['外部コマンドは禁止。'],
  });
  assert.deepEqual(criteria.map(({ description }) => description), [
    '実装前に互換性を評価してください。', '実装前に既存データを評価してください。',
    '実装前に依存関係を評価してください。', '実装前に利用者への影響を評価してください。',
    '実装前に運用影響を評価してください。', '外部コマンドは禁止。',
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] 互換性を確認']), [
    'request-criterion-2', 'request-criterion-3', 'request-criterion-4', 'request-criterion-5', 'request-criterion-6',
  ]);
  assert.deepEqual(getVerificationCriteria([], { goal: '「甲、乙、丙を評価」を引用してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["「甲、乙、丙を評価」を引用してください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} })
    .map(({ description }) => description), ['「甲、乙、丙を評価」を引用してください。']);
});

test('成果物の評価引用には明示された単純な評価対象だけを使う', () => {
  assert.deepEqual(getRequestedEvaluationItems({ goal: '実装前に互換性、既存データ、依存関係を評価してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["実装前に互換性を評価してください。","実装前に既存データを評価してください。","実装前に依存関係を評価してください。","「甲、乙、丙を評価」を引用してください。"],"evaluation_items":["互換性","既存データ","依存関係"],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['「甲、乙、丙を評価」を引用してください。'] }), ['互換性', '既存データ', '依存関係']);
  assert.deepEqual(getRequestedEvaluationItems({ goal: '互換性と運用影響を考慮してください。', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["互換性と運用影響を考慮してください。"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }), []);
});

test('モデルが分けた評価対象を原表記で保持する', () => {
  const interpretation = { evaluation_items: ['空行の検証', '不正行の検証'], criteria: ['空行を検証する。', '不正行を検証する。'] };
  assert.deepEqual(getRequestedEvaluationItems({ goal: '空行・不正行の検証', interpretation }), interpretation.evaluation_items);
  assert.deepEqual(getVerificationCriteria([], { interpretation }).map(x => x.description), interpretation.criteria);
});

test('引用を含む条件はモデルが返した文字列のまま扱う', () => {
  const goal = '「変更する。確認する。」を引用してください。`a。b` を保持してください。';
  assert.deepEqual(getVerificationCriteria([], { interpretation: { criteria: [goal] } }).map(x => x.description), [goal]);
});

test('uses the latest completed planner in the current request and assigns stable criterion IDs', () => {
  const history = [
    { role: 'planner', status: 'complete', result: { success_criteria: ['old'] } },
    { role: 'core', status: 'complete' },
    { role: 'planner', status: 'complete', result: { success_criteria: ['File exists', 'Tests pass'] } },
    { role: 'planner', status: 'failed', result: { success_criteria: ['failed'] } },
  ];
  assert.deepEqual(getVerificationCriteria(history), [
    { id: 'plan-criterion-1', description: 'File exists' },
    { id: 'plan-criterion-2', description: 'Tests pass' },
  ]);
  assert.deepEqual(getVerificationCriteria([...history, { role: 'core', status: 'complete' }]), []);
});

test('requires one nonempty evidence entry per criterion and rejects duplicate or unknown IDs', () => {
  const criteria = [{ id: 'plan-criterion-1', description: 'Exists' }, { id: 'plan-criterion-2', description: 'Passes' }];
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', '[plan-criterion-2] test exit 0']), []);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] exists', '[plan-criterion-1] duplicate',
    '[plan-criterion-2]  ', '[plan-criterion-3] unknown']), ['plan-criterion-1', 'plan-criterion-2', 'plan-criterion-3']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] exists', '[plan-criterion-1] ',
    '[plan-criterion-2] passes']), ['plan-criterion-1']);
});

test('基準IDのない証拠や文字列以外の証拠が混在する場合も拒否する', () => {
  const criteria = [{ id: 'plan-criterion-1', description: 'Exists' }];
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', 'all checks passed']),
    ['invalid-evidence']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] a.md exists', null]),
    ['invalid-evidence']);
});

test('未確認を明示する証拠だけでは成功条件を満たさない', () => {
  const criteria = [{ id: 'request-criterion-1', description: 'Verify the result' }];
  for (const placeholder of ['not checked', 'Not verified.', '未確認', '未検証。', 'N/A']) {
    assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] ' + placeholder]),
      ['request-criterion-1']);
  }
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] test output: 12 passed']), []);
});

test('requires evidence for the request and explicit constraints when the current workflow has no planner', () => {
  const task = { goal: 'Write a report', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Write a report","Include sources","Use Japanese"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}}, constraints: ['Include sources', 'Use Japanese'] };
  const criteria = getVerificationCriteria([{ role: 'core', status: 'complete' }], task);
  assert.deepEqual(criteria, [
    { id: 'request-criterion-1', description: 'Write a report' },
    { id: 'request-criterion-2', description: 'Include sources' },
    { id: 'request-criterion-3', description: 'Use Japanese' },
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] report.md exists']),
    ['request-criterion-2', 'request-criterion-3']);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] report.md exists',
    '[request-criterion-2] source section present', '[request-criterion-3] Japanese text']), []);
});

test('Plannerが条件を省略しても依頼と明示制約を検証対象に残す', () => {
  const history = [{ role: 'core', status: 'complete' },
    { role: 'planner', status: 'complete', result: { success_criteria: ['Report exists'] } }];
  const criteria = getVerificationCriteria(history, { goal: 'Write a report', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Write a report","Include sources","Use Japanese"],"evaluation_items":[],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}}, constraints: ['Include sources', 'Use Japanese'] });
  assert.deepEqual(criteria, [
    { id: 'plan-criterion-1', description: 'Report exists' },
    { id: 'request-criterion-1', description: 'Write a report' },
    { id: 'request-criterion-2', description: 'Include sources' },
    { id: 'request-criterion-3', description: 'Use Japanese' },
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[plan-criterion-1] report exists']),
    ['request-criterion-1', 'request-criterion-2', 'request-criterion-3']);
});

test('英語の明示的な評価対象は個別の証拠を要求し、引用や選択条件は分解しない', () => {
  const criteria = getVerificationCriteria([], {
    goal: 'Evaluate compatibility, existing data, and dependencies before implementation.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Evaluate compatibility before implementation.","Evaluate existing data before implementation.","Evaluate dependencies before implementation.","Evaluate \"alpha, beta, and gamma\".","Evaluate A, B, or C."],"evaluation_items":["compatibility","existing data","dependencies"],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Evaluate "alpha, beta, and gamma".', 'Evaluate A, B, or C.'],
  });
  assert.deepEqual(criteria.map(({ description }) => description), [
    'Evaluate compatibility before implementation.', 'Evaluate existing data before implementation.',
    'Evaluate dependencies before implementation.', 'Evaluate "alpha, beta, and gamma".', 'Evaluate A, B, or C.',
  ]);
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] checked']),
    ['request-criterion-2', 'request-criterion-3', 'request-criterion-4', 'request-criterion-5']);
});

test('英語の成果物評価対象も列挙から抽出し、曖昧な列挙は扱わない', () => {
  assert.deepEqual(getRequestedEvaluationItems({ goal: 'Evaluate compatibility, existing data, and dependencies before implementation.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Evaluate compatibility before implementation.","Evaluate existing data before implementation.","Evaluate dependencies before implementation.","Check \"alpha, beta, and gamma\".","Evaluate A, B, or C."],"evaluation_items":["compatibility","existing data","dependencies"],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}},
    constraints: ['Check "alpha, beta, and gamma".', 'Evaluate A, B, or C.'] }),
  ['compatibility', 'existing data', 'dependencies']);
  assert.deepEqual(getRequestedEvaluationItems({ goal: 'Inspect security, validation error handling, and operations.', interpretation: {"modes":["work"],"purposes":[],"generation_style":"precise","criteria":["Inspect security.","Inspect validation error handling.","Inspect operations."],"evaluation_items":["security","validation error handling","operations"],"quote_evidence":false,"artifact":{"headings":[],"require_order":false,"max_lines":0,"bullet_labels":[],"bullet_count":0,"bullets_per_heading":0,"actions":[],"unknowns_heading":"","forbidden_paths":[]}} }),
    ['security', 'validation error handling', 'operations']);
});

test('未検証の理由だけを続けた証拠は成功に数えない', () => {
  const criteria = [{ id: 'request-criterion-1', description: 'Check output' }];
  for (const detail of ['Not verified: file unavailable', '未確認：ファイルが存在しない', 'Not checked because access was denied']) {
    assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] ' + detail]), ['request-criterion-1']);
  }
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] not checked items were 0']), []);
});

test('明示的な基準不合格を成功証拠として受け入れない', () => {
  const criteria = [{ id: 'request-criterion-1', description: 'Check output' }];
  for (const detail of ['Failed: missing output', 'Not satisfied: output absent', '不合格：成果物なし', '未達：確認方法なし']) {
    assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] ' + detail]), ['request-criterion-1']);
  }
  assert.deepEqual(checkVerificationEvidence(criteria, ['[request-criterion-1] Failure handling was tested']), []);
});
