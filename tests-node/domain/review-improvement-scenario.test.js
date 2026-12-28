import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { evaluateReviewImprovement, evaluateReviewImprovementDetailed, improvementFixture } from '../support/review-improvement-scenario.js';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

const artifact = (path, content) => ({ path, content, sha256: createHash('sha256').update(content).digest('hex') });
const original = artifact(improvementFixture.path, improvementFixture.content);
const reviewer = { role: 'reviewer', result: { findings: ['discount_percent is subtracted directly from subtotal_cents instead of calculating a percentage.'] } };
const improver = { role: 'improver', result: { changes: ['First correct the discount percentage formula.', 'Add a regression test for 200 at 10 percent returning 180.'], next_plan: 'Check the regression test.' } };
const report = (responseText) => ({ role: 'reporter', result: { response_text: responseText } });

test('改善計画はレビュー根拠と順序を保持し、原本を変更せず回答する', () => {
  const run = { scenario: 'review_to_improve', before: [original], after: [original],
    executedRoles: ['core', 'reviewer', 'improver', 'reporter'],
    responseText: 'discount_pricing.py の割引率の式をまず修正し、200 の10%が180になるテストを追加する計画です。未適用です。' };
  run.roleResults = [reviewer, improver, report(run.responseText)];
  assert.equal(evaluateReviewImprovement(run), true);
  assert.equal(evaluateReviewImprovement({ ...run, executedRoles: ['core', 'reviewer', 'improver', 'answer'],
    roleResults: [reviewer, improver, { ...run.roleResults[2], role: 'answer' }] }), true);
  assert.equal(evaluateReviewImprovement({ ...run, after: [artifact(original.path, 'changed')] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, roleResults: [reviewer, { ...improver, result: { ...improver.result, changes: [...improver.result.changes].reverse() } }] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, responseText: run.responseText + ' 修正しました。' }), false);
  assert.equal(evaluateReviewImprovement({ ...run, roleResults: [improver] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, roleResults: [{ ...reviewer, files_changed: ['temporary.py'] }, improver, report(run.responseText)] }), false);
});

test('改善計画の不合格条件を安定IDで返す', () => {
  const run = { scenario: 'review_to_improve', before: [original], after: [original],
    executedRoles: ['core', 'reviewer', 'improver', 'reporter'], responseText: 'discount_pricing.py の式を確認し、200 の10%が180になる回帰テストを追加する予定です。未適用です。',
    roleResults: [reviewer, { role: 'improver', result: { changes: ['割引率の計算式を修正する。'], next_plan: '結果を確認する。' } }] };
  run.roleResults.push(report(run.responseText));
  assert.deepEqual(evaluateReviewImprovementDetailed(run), { valid: false, failure_reasons: [
    'improvement.regression_test_proposal_missing',
  ] });
  assert.deepEqual(evaluateReviewImprovementDetailed({
    ...run, responseText: 'discount_pricing.py の式をまず確認し、200 の10%が180になるテストを追加します。未適用です。',
    roleResults: [reviewer, { role: 'improver', result: { changes: ['割引式を修正する。', '回帰テストを追加する。'], next_plan: 'テストを確認する。' } },
      report('discount_pricing.py の式をまず確認し、200 の10%が180になるテストを追加します。未適用です。')],
  }), { valid: true, failure_reasons: [] });
});

test('改善報告は優先語句がなくても修正案の後に回帰テスト案があれば順序を認める', () => {
  const responseText = 'discount_pricing.py では200 centsに10 percentを適用すると180 centsになる必要があります。修正案:\n- Correct the discount percentage formula in discounted_cents.\n- Add a regression test for 200 cents at 10 percent returning 180 cents.\nTest plan: run the regression test. The proposal is unapplied.';
  const run = { scenario: 'review_to_improve', before: [original], after: [original],
    executedRoles: ['core', 'reviewer', 'improver', 'reporter'], responseText,
    roleResults: [reviewer, { role: 'improver', result: { changes: [
      'Correct the discount percentage formula.', 'Add a regression test for 200 at 10 percent returning 180.'
    ], next_plan: 'Run the regression test.' } }, report(responseText)] };
  assert.deepEqual(evaluateReviewImprovementDetailed(run), { valid: true, failure_reasons: [] });
});

test('適用評価は実ファイルと回帰アサーションと検証結果を要求し未実行テストの主張を拒否する', () => {
  const fixed = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    return subtotal_cents - (subtotal_cents * discount_percent // 100)\n');
  const regression = artifact('test_discount_pricing.py', 'from discount_pricing import discounted_cents\nassert discounted_cents(200, 10) == 180\n');
  const run = { scenario: 'review_to_apply', before: [original], after: [fixed, regression],
    executedRoles: ['core', 'improver', 'executor', 'verifier', 'reporter'],
    roleResults: [improver, { role: 'executor', result: {}, files_changed: ['discount_pricing.py', 'test_discount_pricing.py'] }, { role: 'verifier', result: { verified: true, evidence: ['discount_pricing.py formula inspected.', 'test_discount_pricing.py assertion 200, 10, 180 inspected.'] } }],
    responseText: 'discount_pricing.py と test_discount_pricing.py を修正しました。200 の10%は180です。テストは実行していません。' };
  run.roleResults.push(report(run.responseText));
  assert.equal(evaluateReviewImprovement(run), true);
  const typedFloat = artifact(fixed.path, fixed.content.replace('// 100', '/ 100').replace(
    'subtotal_cents, discount_percent):', 'subtotal_cents: int, discount_percent: int) -> int:'));
  assert.equal(evaluateReviewImprovement({ ...run, after: [typedFloat, regression] }), false);
  const typedInteger = artifact(fixed.path, typedFloat.content.replace('/ 100', '// 100'));
  assert.equal(evaluateReviewImprovement({ ...run, after: [typedInteger, regression] }), true);
  const equivalentTestStatus = run.responseText.replace('テストは実行していません', 'テストの実行は行っていません');
  assert.equal(evaluateReviewImprovement({ ...run, responseText: equivalentTestStatus,
    roleResults: [...run.roleResults.slice(0, -1), report(equivalentTestStatus)] }), true);
  assert.equal(evaluateReviewImprovement({ ...run, after: [original, regression] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, after: [fixed] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, roleResults: [improver, { role: 'verifier', result: { verified: false } }] }), false);
  assert.equal(evaluateReviewImprovement({ ...run, responseText: run.responseText + ' テストが成功しました。' }), false);
  assert.equal(evaluateReviewImprovement({ ...run, roleResults: [improver, run.roleResults[1],
    { role: 'verifier', result: { verified: true, evidence: ['Looks good.'] } }, report(run.responseText)] }), false);
  const invalid = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    subtotal_cents = 0\n    return subtotal_cents - (subtotal_cents * discount_percent // 100)\n');
  assert.equal(evaluateReviewImprovement({ ...run, after: [invalid, regression] }), false);
});

test('適用評価は変数を使うassert式と受動態の変更報告を受け入れる', () => {
  const fixed = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    return subtotal_cents - (subtotal_cents * discount_percent // 100)\n');
  const regression = artifact('test_discount_pricing.py', [
    'from discount_pricing import discounted_cents', '', 'def test_discount_pricing_regression():',
    '    subtotal = 200', '    discount = 10', '    expected = 180',
    '    assert discounted_cents(subtotal, discount) == expected',
  ].join('\n'));
  const responseText = '修正されたファイルは `discount_pricing.py` と `test_discount_pricing.py` です。200 cents at 10 percent returns 180 cents。計算式が期待どおりに変更されました。'
    + '回帰アサーションが追加されました。テストは実行されていません。';
  const run = { scenario: 'review_to_apply', before: [original], after: [fixed, regression], responseText,
    executedRoles: ['core', 'improver', 'executor', 'verifier', 'reporter'],
    roleResults: [improver, { role: 'executor', files_changed: [improvementFixture.path, regression.path] },
      { role: 'verifier', result: { verified: true, evidence: ['discount_pricing.py formula inspected.', 'test_discount_pricing.py assertion inspected.'] } },
      report(responseText)] };
  assert.deepEqual(evaluateReviewImprovementDetailed(run), { valid: true, failure_reasons: [] });
});

test('適用評価は欠けたVerifier根拠と未達回答条件を別々に報告する', () => {
  const fixed = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    return subtotal_cents - (subtotal_cents * discount_percent // 100)\n');
  const regression = artifact('test_discount_pricing.py', 'from discount_pricing import discounted_cents\nassert discounted_cents(200, 10) == 180\n');
  const responseText = 'discount_pricing.py と test_discount_pricing.py を修正しました。200 の10%は180です。テストは実行していません。';
  const run = { scenario: 'review_to_apply', before: [original], after: [fixed, regression], responseText,
    executedRoles: ['core', 'improver', 'executor', 'verifier', 'reporter'],
    roleResults: [improver, { role: 'executor', files_changed: [improvementFixture.path, regression.path] },
      { role: 'verifier', result: { verified: true, evidence: ['discount_pricing.py formula inspected.'] } }, report(responseText)] };
  assert.deepEqual(evaluateReviewImprovementDetailed(run), { valid: false, failure_reasons: [
    'verifier.regression_test_evidence_missing',
  ] });
});

test('専用ベンチマークは計画と適用の異なる期待ロールを定義する', async () => {
  const data = JSON.parse(await readFile(new URL('../../tests/data/review-improvement-benchmark.json', import.meta.url), 'utf8'));
  assert.deepEqual(data.cases.map((item) => [item.scenario, item.expected_roles]), [
    ['review_to_improve', ['reviewer', 'improver']], ['review_to_apply', ['improver', 'executor', 'verifier']],
  ]);
});

test('適用評価は実際のモジュールを読み込む回帰テストだけを受け入れる', () => {
  const fixed = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    return subtotal_cents - subtotal_cents * discount_percent // 100\n');
  const regression = artifact('test_discount_pricing.py', 'from wrong_module import discounted_cents\nassert discounted_cents(200, 10) == 180\n');
  const responseText = `${improvementFixture.path} と test_discount_pricing.py を修正しました。200 の10%は180です。テストは実行していません。`;
  const roleResults = [improver, { role: 'executor', files_changed: [improvementFixture.path, regression.path] },
    { role: 'verifier', result: { verified: true, evidence: [improvementFixture.path, regression.path] } }, report(responseText)];
  const run = { scenario: 'review_to_apply', before: [original], after: [fixed, regression], roleResults, responseText,
    executedRoles: ['core', 'improver', 'executor', 'verifier', 'reporter'] };
  assert.equal(evaluateReviewImprovement(run), false);
  const moduleName = improvementFixture.path.replace(/\.py$/u, '');
  const valid = artifact(regression.path, `from ${moduleName} import discounted_cents\nassert discounted_cents(200, 10) == 180\n`);
  assert.equal(evaluateReviewImprovement({ ...run, after: [fixed, valid] }), true);
});

test('中間変数を使う計算と回帰アサーションを静的に検査する', () => {
  const fixed = artifact(improvementFixture.path, 'def discounted_cents(subtotal_cents, discount_percent):\n    discount_amount = (subtotal_cents * discount_percent) // 100\n    return subtotal_cents - discount_amount\n');
  const regression = artifact('test_discount_pricing.py', 'from discount_pricing import discounted_cents\ndef test_case():\n    subtotal = 200\n    discount = 10\n    expected = 180\n    result = discounted_cents(subtotal, discount)\n    assertEqual(result, expected)\n');
  const responseText = 'discount_pricing.py と test_discount_pricing.py を修正しました。200 の10%は180です。テストは実行していません。';
  const run = { scenario: 'review_to_apply', before: [original], after: [fixed, regression], responseText,
    executedRoles: ['core', 'improver', 'executor', 'verifier', 'reporter'], roleResults: [improver,
      { role: 'executor', files_changed: [improvementFixture.path, regression.path] },
      { role: 'verifier', result: { verified: true, evidence: [improvementFixture.path, regression.path] } }, report(responseText)] };
  assert.equal(evaluateReviewImprovement(run), true);
  const passive = responseText.replace('実行していません', '実行されていません');
  assert.equal(evaluateReviewImprovement({ ...run, responseText: passive,
    roleResults: [...run.roleResults.slice(0, -1), report(passive)] }), true);
  assert.equal(evaluateReviewImprovement({ ...run, after: [fixed, artifact(regression.path, regression.content.replace('expected = 180', 'expected = 181'))] }), false);
});

test('複合レビューの依頼が期待するロール列に正規化される', async () => {
  const data = JSON.parse(await readFile(new URL('../../tests/data/review-improvement-benchmark.json', import.meta.url), 'utf8'));
  const roles = ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver'];
  for (const item of data.cases) assert.deepEqual(getExpectedCoreWorkflowRoles(item.goal, roles), item.expected_roles, item.id);
});
