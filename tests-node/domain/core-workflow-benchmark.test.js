import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import { evaluateWorkflowOutcome } from '../../src/domain/workflow-outcome-evaluation.js';

test('成果の採点は成功宣言を信用せず内容と許可外変更を照合する', () => {
  const rubric = { id: 'synthetic', allowed_changes: ['answer.txt'], conditions: [
    { id: 'content', path: 'answer.txt', contains: ['required'], excludes: ['unsafe'] },
    { id: 'preserve', path: 'keep.txt', unchanged: true },
  ] };
  const before = { 'answer.txt': 'old', 'keep.txt': 'original' };
  const good = evaluateWorkflowOutcome(rubric, { before, after: { ...before, 'answer.txt': 'required' }, reportedComplete: true });
  assert.equal(good.passed, true);
  const bad = evaluateWorkflowOutcome(rubric, { before, after: { 'answer.txt': 'unsafe', 'keep.txt': 'changed' }, reportedComplete: true });
  assert.equal(bad.passed, false);
  assert.equal(bad.claim_mismatch, true);
  assert.deepEqual(bad.failed_conditions, ['content', 'preserve']);
  assert.deepEqual(bad.disallowed_changes, ['keep.txt']);
  const missing = evaluateWorkflowOutcome(rubric, { before, reportedComplete: true });
  assert.equal(missing.status, 'missing_evidence');
  assert.equal(missing.passed, false);
  assert.throws(() => evaluateWorkflowOutcome({ ...rubric, allowed_changes: ['../outside'] }, { before, after: before }));
});

test('成果の更新・新規作成・無変更を前後の実体から区別する', () => {
  const rubric = { id: 'changes', allowed_changes: ['existing.txt', 'new.txt'], conditions: [
    { id: 'update', path: 'existing.txt', before_exists: true, changed: true, contains: ['new'] },
    { id: 'create', path: 'new.txt', before_exists: false, exists: true, changed: true },
  ] };
  const before = { 'existing.txt': 'old' };
  assert.equal(evaluateWorkflowOutcome(rubric, { before, after: { 'existing.txt': 'new', 'new.txt': 'created' } }).passed, true);
  const missing = evaluateWorkflowOutcome(rubric, { before: {}, after: { 'existing.txt': 'new', 'new.txt': 'created' } });
  assert.deepEqual(missing.failed_conditions, ['update']);
  const existing = evaluateWorkflowOutcome(rubric, { before: { ...before, 'new.txt': 'created' },
    after: { 'existing.txt': 'new', 'new.txt': 'created' } });
  assert.deepEqual(existing.failed_conditions, ['create']);
  assert.throws(() => evaluateWorkflowOutcome({ ...rubric, conditions: [{ id: 'bad', path: 'x', changed: 'yes' }] }, { before, after: before }));
});
import { createHash } from 'node:crypto';
import { validateCoreWorkflowReviewEvidence, coreWorkflowReviewPayload } from '../../src/domain/core-workflow-benchmark.js';

test('開発集合のない保留集合を独立評価として受け入れない', () => {
  const benchmark = { schema_version: 1, cases: [{ id: 'held', split: 'held_out', language: 'ja',
    intent: 'review', goal: '文書を確認', expected_roles: ['reviewer'], semantic_category: 'document',
    author: 'author', independent_review: { reviewer: 'reviewer', evidence: 'review-1' } }] };
  assert.throws(() => validateCoreWorkflowCorpus([{ name: 'held.json', benchmark }]), /development/u);
});
import assert from 'node:assert/strict';

test('保留ケースのレビュー証拠は対象内容と照合し改変や別人の記録を拒否する', () => {
  const item = { id: 'hold-1', split: 'held_out', language: 'ja', intent: 'review', goal: '文書を確認する',
    expected_roles: ['reviewer'], semantic_category: 'document', author: 'author',
    independent_review: { reviewer: 'reviewer', evidence: 'review-1' } };
  const hashText = (text) => createHash('sha256').update(text).digest('hex');
  const record = { id: 'review-1', case_id: item.id, author: 'author', reviewer: 'reviewer', decision: 'approved',
    reviewed_at: '2026-12-17T00:00:00Z', case_sha256: hashText(coreWorkflowReviewPayload(item)) };
  const corpus = [{ name: 'sample', benchmark: { cases: [item] } }];
  assert.doesNotThrow(() => validateCoreWorkflowReviewEvidence(corpus, [record], hashText));
  assert.throws(() => validateCoreWorkflowReviewEvidence(corpus, [], hashText), /review/u);
  assert.throws(() => validateCoreWorkflowReviewEvidence(corpus, [record, record], hashText), /review/u);
  assert.throws(() => validateCoreWorkflowReviewEvidence(corpus, [{ ...record, reviewer: 'author' }], hashText), /review/u);
  item.goal = '変更された文書を確認する';
  assert.throws(() => validateCoreWorkflowReviewEvidence(corpus, [record], hashText), /review/u);
});

test('保留レビューは実行シナリオと採点条件を含むケース全体に結び付く', () => {
  const item = { id: 'held', split: 'held_out', language: 'ja', intent: 'review', goal: '文書を確認する',
    expected_roles: ['reviewer'], semantic_category: 'document', author: 'author', scenario: 'read_only_document_review',
    rubric: { required: ['根拠'], forbidden: ['断定'] }, independent_review: { reviewer: 'reviewer', evidence: 'review-1' } };
  const hashText = (value) => createHash('sha256').update(value).digest('hex');
  const record = { id: 'review-1', case_id: item.id, author: item.author, reviewer: 'reviewer', decision: 'approved',
    reviewed_at: '2026-12-17T00:00:00Z', case_sha256: hashText(coreWorkflowReviewPayload(item)) };
  const validate = () => validateCoreWorkflowReviewEvidence([{ name: 'sample', benchmark: { cases: [item] } }], [record], hashText);
  assert.doesNotThrow(validate);
  item.scenario = 'review_to_apply';
  assert.throws(validate, /review/u);
  item.scenario = 'read_only_document_review';
  item.rubric.required.push('追加');
  assert.throws(validate, /review/u);
  item.rubric.required.pop();
  item.rubric = { forbidden: ['断定'], required: ['根拠'] };
  assert.doesNotThrow(validate);
});
import { readFile } from 'node:fs/promises';
import { measureCoreWorkflowBenchmark as measureWithCatalog, validateCoreWorkflowCorpus } from '../../src/domain/core-workflow-benchmark.js';
import { measureCoreWorkflowCorpus } from '../../src/domain/core-workflow-benchmark.js';
import { isWorkflowWorkRoleId } from '../../src/domain/workflow-model.js';

const contracts = JSON.parse((await readConfigurationSection('role_contracts')).replace(/^\uFEFF/u, ''));
const workflowRoles = contracts.generic_agent.roles.map(({ id }) => id).filter(isWorkflowWorkRoleId);
const measureCoreWorkflowBenchmark = (benchmark, options = {}) =>
  measureWithCatalog(benchmark, { availableRoles: workflowRoles, classifyRoles: (_goal, _roles, item) => item.hint_roles ?? item.expected_roles, ...options });

test('全Core評価集合はファイルをまたいでヒント対象と委譲を別集計する', () => {
  const item = { id: 'a', split: 'development', language: 'ja', intent: 'review',
    goal: '文書を確認', expected_roles: ['reviewer'] };
  const corpus = [
    { name: 'first', benchmark: { schema_version: 1, cases: [item] } },
    { name: 'second', benchmark: { schema_version: 1, cases: [
      { ...item, id: 'b', hint_roles: [] }, { ...item, id: 'c', hint_roles: ['executor'] },
    ] } },
  ];
  const report = measureCoreWorkflowCorpus(corpus, { availableRoles: ['reviewer', 'executor'],
    classifyRoles: () => ['reviewer'] });
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 1, total: 2, accuracy_percent: 50 });
  assert.equal(report.delegated_to_core.count, 1);
  assert.deepEqual(report.mismatches.map(({ benchmark, id }) => [benchmark, id]), [['second', 'c']]);
  assert.deepEqual(report.benchmarks.map(({ name, case_count }) => [name, case_count]), [['first', 1], ['second', 2]]);
  assert.throws(() => measureCoreWorkflowCorpus([...corpus, corpus[0]], { availableRoles: ['reviewer'], classifyRoles: () => ['reviewer'] }), /duplicate/u);
});

test('全ケースをCoreへ委譲した集合には機械ヒント一致率を付けない', () => {
  const corpus = [{ name: 'delegated', benchmark: { schema_version: 1, cases: [{
    id: 'a', split: 'development', language: 'ja', intent: 'review',
    goal: '文書を確認', expected_roles: ['reviewer'], hint_roles: [],
  }] } }];
  const report = measureCoreWorkflowCorpus(corpus, { availableRoles: ['reviewer'], classifyRoles: () => ['reviewer'] });
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 0, total: 0, accuracy_percent: null });
  assert.equal(report.delegated_to_core.count, 1);
});

const benchmark = JSON.parse((await readFile(new URL('../../tests/data/core-workflow-benchmark.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));

test('Node Core benchmark preserves sample-level results and separate coverage summaries', () => {
  const report = measureCoreWorkflowBenchmark(benchmark);
  assert.equal(report.benchmark, 'core-workflow-v1');
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 86, total: 86, accuracy_percent: 100 });
  assert.deepEqual(report.by_split.map(({ name, passed, total }) => ({ name, passed, total })), [
    { name: 'development', passed: 86, total: 86 },
  ]);
  assert.deepEqual(report.by_language.map(({ name, passed, total }) => ({ name, passed, total })), [
    { name: 'en', passed: 42, total: 42 }, { name: 'ja', passed: 44, total: 44 },
  ]);
  assert.equal(report.by_intent.length, 23);
  assert.deepEqual(report.mismatches, []);
  assert.equal(report.cases.length, 86);
  assert.equal(report.delegated_to_core.count, report.delegated_to_core.cases.length);
});

test('benchmark group reports use locale-independent ordering', () => {
  const synthetic = { schema_version: 1, cases: ['Z', 'a', 'ä'].map((name) => ({ id: name,
    split: name, language: 'en', intent: name, goal: `goal ${name}`, expected_roles: ['Writer'] })) };
  const report = measureCoreWorkflowBenchmark(synthetic, { availableRoles: ['Writer'], classifyRoles: () => ['Writer'] });
  assert.deepEqual(report.by_split.map((group) => group.name), ['Z', 'a', 'ä']);
  assert.deepEqual(report.by_intent.map((group) => group.name), ['Z', 'a', 'ä']);
});

test('benchmark reports mechanically hinted mismatches without counting delegated cases as successes', () => {
  const changed = structuredClone(benchmark);
  changed.cases = [
    { ...changed.cases[0], id: 'delegated', hint_roles: [] },
    { ...changed.cases[0], id: 'mismatch', hint_roles: ['executor'] },
  ];
  const report = measureCoreWorkflowBenchmark(changed, { classifyRoles: () => ['researcher'] });
  assert.deepEqual(report.mechanical_hint_coverage, { matched: 0, total: 1, accuracy_percent: 0 });
  assert.deepEqual(report.delegated_to_core.cases, [{ id: 'delegated', expected_task_roles: ['researcher'] }]);
  assert.deepEqual(report.mismatches.map(({ id, expected_hint_roles, actual_hint_roles }) => ({ id, expected_hint_roles, actual_hint_roles })), [
    { id: 'mismatch', expected_hint_roles: ['executor'], actual_hint_roles: ['researcher'] },
  ]);
});

test('rejects malformed benchmark cases before calling the classifier', () => {
  const invalid = structuredClone(benchmark);
  invalid.cases = [{ ...invalid.cases[0], id: '' }];
  assert.throws(() => measureCoreWorkflowBenchmark(invalid, { classifyRoles: () => { throw new Error('must not run'); } }),
    /Core benchmark case/u);
});

test('rejects a holdout without independent review or with a development semantic category', () => {
  const data = { schema_version: 1, cases: [
    { id: 'dev', split: 'development', language: 'en', intent: 'implementation', goal: 'Update timeout',
      expected_roles: ['executor'], semantic_category: 'configuration-timeout' },
    { id: 'hold', split: 'held_out', language: 'ja', intent: 'implementation', goal: '待機時間を変更',
      expected_roles: ['executor'], semantic_category: 'configuration-timeout', author: 'author-a',
      independent_review: { reviewer: 'reviewer-b', evidence: 'review-record-1' } },
  ] };
  assert.throws(() => measureCoreWorkflowBenchmark(data), /semantic category/u);
  data.cases[1].semantic_category = 'document-accessibility';
  delete data.cases[1].independent_review;
  assert.throws(() => measureCoreWorkflowBenchmark(data), /independent review/u);
  data.cases[1].independent_review = { reviewer: 'author-a', evidence: 'review-record-1' };
  assert.throws(() => measureCoreWorkflowBenchmark(data), /independent review/u);
  data.cases[1].independent_review.reviewer = 'reviewer-b';
  assert.equal(measureCoreWorkflowBenchmark(data, { classifyRoles: () => ['executor'] }).cases.length, 2);
  data.cases[1].goal = '  UPDATE timeout  ';
  assert.throws(() => measureCoreWorkflowBenchmark(data), /overlaps development/u);
});

test('Core保留集合は別ファイルの開発例との意味分類と正規化した入力も照合する', () => {
  const development = { schema_version: 1, cases: [{ id: 'dev', split: 'development', language: 'en',
    intent: 'implementation', goal: 'Update timeout', expected_roles: ['executor'], semantic_category: 'timeout' }] };
  const holdout = { schema_version: 1, cases: [{ id: 'hold', split: 'held_out', language: 'ja',
    intent: 'implementation', goal: '文書の構成を変更', expected_roles: ['executor'], semantic_category: 'document',
    author: 'author', independent_review: { reviewer: 'reviewer', evidence: 'review-1' } }] };
  const corpus = [{ name: 'development', benchmark: development }, { name: 'holdout', benchmark: holdout }];
  assert.doesNotThrow(() => validateCoreWorkflowCorpus(corpus));
  holdout.cases[0].semantic_category = ' TIMEOUT ';
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /overlaps development/u);
  holdout.cases[0].semantic_category = 'document';
  holdout.cases[0].goal = ' ＵＰＤＡＴＥ  timeout ';
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /overlaps development/u);
  holdout.cases[0].goal = '文書の構成を変更';
  delete development.cases[0].semantic_category;
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /semantic category/u);
  development.cases[0].semantic_category = 'timeout';
  holdout.cases[0].split = 'holdout';
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /split/u);
  holdout.cases[0].split = 'held_out';
  corpus[1].name = 'development';
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /duplicate/u);
});

test('Core評価集合はファイルをまたぐ重複ケースIDを実測前に拒否する', () => {
  const item = { id: 'case-a', split: 'development', language: 'en', intent: 'review',
    goal: 'Review a document', expected_roles: ['reviewer'] };
  const corpus = [
    { name: 'first', benchmark: { schema_version: 1, cases: [item] } },
    { name: 'second', benchmark: { schema_version: 1, cases: [{ ...item, id: ' ＣＡＳＥ-Ａ ' }] } },
  ];
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /duplicate.*case.*id/iu);
  corpus[1].benchmark.cases[0].id = 'case-b';
  assert.doesNotThrow(() => validateCoreWorkflowCorpus(corpus));
  corpus[1].benchmark.cases.push({ ...item, id: 'case-b' });
  assert.throws(() => validateCoreWorkflowCorpus(corpus), /duplicate.*case.*id/iu);
});

test('機械ヒント評価は正解ラベルにない利用可能ロールも分類器に渡す', () => {
  const data = { schema_version: 1, cases: [{ id: 'one', split: 'development', language: 'ja',
    intent: 'review', goal: '文書を確認', expected_roles: ['reviewer'] }] };
  const report = measureCoreWorkflowBenchmark(data, { availableRoles: ['reviewer', 'executor'],
    classifyRoles: (_goal, roles) => roles.includes('executor') ? ['executor'] : ['reviewer'] });
  assert.equal(report.mechanical_hint_coverage.matched, 0);
  assert.deepEqual(report.mismatches[0].actual_hint_roles, ['executor']);
});

test('機械ヒント評価は未設定・重複・未知のロールを分類前に拒否する', () => {
  const data = { schema_version: 1, cases: [{ id: 'one', split: 'development', language: 'ja',
    intent: 'review', goal: '文書を確認', expected_roles: ['reviewer'] }] };
  const classifyRoles = () => { throw new Error('must not run'); };
  for (const availableRoles of [undefined, [], ['reviewer', 'reviewer'], ['executor']]) {
    assert.throws(() => measureWithCatalog(data, { availableRoles, classifyRoles }), /role catalog/u);
  }
});

test('分類器の未知ロールや不正な戻り値を測定結果として保存しない', () => {
  const data = { schema_version: 1, cases: [{ id: 'one', split: 'development', language: 'ja',
    intent: 'review', goal: '文書を確認', expected_roles: ['reviewer'] }] };
  for (const result of [null, 'reviewer', ['unknown'], ['core']]) {
    assert.throws(() => measureWithCatalog(data, { availableRoles: ['reviewer'], classifyRoles: () => result }),
      /classifier/u);
  }
});
