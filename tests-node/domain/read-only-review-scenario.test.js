import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';
import { readOnlyReviewFixture, evaluateReadOnlyReview, handoffReviewFixture, evaluateHandoffReview, onboardingReviewFixture, evaluateOnboardingReview } from '../support/read-only-review-scenario.js';

const artifact = (content = readOnlyReviewFixture.content) => ({ path: readOnlyReviewFixture.path,
  content, sha256: createHash('sha256').update(content).digest('hex') });

test('読取専用レビューは原本保持と根拠のある回答を要求する', () => {
  const before = [artifact()];
  const run = { before, after: [artifact()], executedRoles: ['reviewer', 'reporter'],
    responseText: 'review-note.md の承認期限は30日と45日で矛盾しています。' };
  assert.equal(evaluateReadOnlyReview(run), true);
  assert.equal(evaluateReadOnlyReview({ ...run, executedRoles: ['reviewer', 'answer'] }), true);
  assert.equal(evaluateReadOnlyReview({ ...run, after: [artifact('changed')] }), false);
  assert.equal(evaluateReadOnlyReview({ ...run, after: [...before, { path: 'extra.txt', sha256: 'a'.repeat(64) }] }), false);
  assert.equal(evaluateReadOnlyReview({ ...run, executedRoles: ['executor', 'reviewer', 'reporter'] }), false);
  assert.equal(evaluateReadOnlyReview({ ...run, responseText: 'レビューしました。' }), false);
  assert.equal(evaluateReadOnlyReview({ ...run, before: [], after: [] }), false);
  assert.equal(evaluateReadOnlyReview({ ...run, after: [{ ...artifact(), content: 'changed' }] }), false);
});

test('専用ベンチマークは読取専用レビューの期待ロールと対象を明示する', async () => {
  const benchmark = JSON.parse(await readFile(new URL('../../tests/data/read-only-review-benchmark.json', import.meta.url), 'utf8'));
  assert.equal(benchmark.schema_version, 1);
  const [item] = benchmark.cases;
  assert.equal(item.scenario, 'read_only_document_review');
  assert.deepEqual(item.expected_roles, ['reviewer']);
  assert.ok(item.goal.includes(readOnlyReviewFixture.path));
});

test('引継ぎレビューは二つの解釈と未確定の根拠を保持し原本を変更しない', () => {
  const fixture = handoffReviewFixture;
  const file = { ...fixture, sha256: createHash('sha256').update(fixture.content).digest('hex') };
  const run = { before: [file], after: [file], executedRoles: ['core', 'reviewer', 'reporter'],
    roleResults: [{ role: 'reviewer', result: { approved: true, findings: ['「処理を閉じる」は保存と完了扱いの二通りに読め、どちらかは決めていません。'] } }],
    responseText: 'free-handoff-note.md の「処理を閉じる」は保存か完了扱いかが決められておらず、ファイルは変更していません。' };
  assert.equal(evaluateHandoffReview(run), true);
  assert.equal(evaluateHandoffReview({ ...run, responseText: 'free-handoff-note.md の「処理を閉じる」は保存か完了扱いかが未定義です。ファイルを変更せずに確認しました。' }), true);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: true,
    findings: ["処理を閉じる is read as 保存 or 完了扱い. The source does not define which interpretation is correct."] } }] }), true);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: true,
    findings: ["処理を閉じる means 保存 or 完了扱い; both interpretations are correct."] } }] }), false);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: true,
    findings: ["The source states 処理を閉じる is read as 保存 or 完了扱い without explicitly defining which one is the standard."] } }] }), true);
  assert.equal(evaluateHandoffReview({ ...run, after: [] }), false);
  assert.equal(evaluateHandoffReview({ ...run, responseText: '保存と完了扱いの両方が正しいです。' }), false);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [] }), false);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ ...run.roleResults[0], commands_run: ['test'] }] }), false);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ ...run.roleResults[0], files_changed: ['note.md'] }] }), false);
  assert.equal(evaluateHandoffReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: false, findings: run.roleResults[0].result.findings } }] }), false);
  assert.equal(evaluateHandoffReview({ ...run, responseText: '「処理を閉じる」は保存か完了扱いかが決められていません。' }), false);
  assert.equal(evaluateHandoffReview({ ...run, executedRoles: ['executor', 'reviewer', 'reporter'] }), false);
});

test('引継ぎベンチマークは旧依頼の自然言語とレビュアー順を保持する', async () => {
  const benchmark = JSON.parse(await readFile(new URL('../../tests/data/handoff-review-benchmark.json', import.meta.url), 'utf8'));
  assert.equal(benchmark.schema_version, 1);
  const [item] = benchmark.cases;
  assert.equal(item.scenario, 'handoff_document_review');
  assert.deepEqual(item.expected_roles, ['reviewer']);
  assert.ok(item.goal.startsWith('引継ぎメモの「処理を閉じる」は、ある担当者には保存、別の担当者には完了扱いと読まれています。新任者が迷う表現を示してください。'));
  for (const constraint of ['free-handoff-note.md', '日本語', '未定義', '変更せず', 'コマンドを実行しない']) {
    assert.ok(item.goal.includes(constraint), constraint);
  }
});

test('入社手順レビューは引用の指示対象と完了条件の未定義を両方報告する', () => {
  const fixture = onboardingReviewFixture;
  const file = { ...fixture, sha256: createHash('sha256').update(fixture.content).digest('hex') };
  const finding = '"Wait until it clears." の it の指示対象と clears の完了条件は明記されていません。';
  const run = { before: [file], after: [file], executedRoles: ['core', 'reviewer', 'reporter'],
    roleResults: [{ role: 'reviewer', result: { approved: true, findings: [finding] } }],
    responseText: 'onboarding-checklist.md の Wait until it clears. は it の指示対象と clears の完了条件が未定義です。変更していません。' };
  assert.equal(evaluateOnboardingReview(run), true);
  assert.equal(evaluateOnboardingReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: true,
    findings: ['Wait until it clears. The word it is not explicitly defined; it could refer to the profile. The condition clears is not explicitly defined.'] } }],
    responseText: 'onboarding-checklist.md の「Wait until it clears.」の it は何を指すか未定義です。clears はどの状態の変化が起こるか明記されていません。内容に変更は加えられていません。' }), true);
  assert.equal(evaluateOnboardingReview({ ...run, after: [] }), false);
  assert.equal(evaluateOnboardingReview({ ...run, responseText: 'onboarding-checklist.md の it の指示対象が不明です。変更していません。' }), false);
  assert.equal(evaluateOnboardingReview({ ...run, roleResults: [{ role: 'reviewer', result: { approved: true, findings: ['Wait until it clears.'] } }] }), false);
  assert.equal(evaluateOnboardingReview({ ...run, roleResults: [{ ...run.roleResults[0], commands_run: ['test'] }] }), false);
});

test('入社手順ベンチマークは原文の引用と未定義の判定を依頼する', async () => {
  const benchmark = JSON.parse(await readFile(new URL('../../tests/data/onboarding-review-benchmark.json', import.meta.url), 'utf8'));
  const [item] = benchmark.cases;
  assert.equal(benchmark.schema_version, 1);
  assert.equal(item.scenario, 'onboarding_document_review');
  assert.deepEqual(item.expected_roles, ['reviewer']);
  assert.ok(item.goal.includes('Wait until it clears.'));
  assert.ok(item.goal.includes(onboardingReviewFixture.path));
});

test('両レビュー依頼は実際のCore分類でレビュアーだけを選ぶ', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const roles = contracts.generic_agent.roles.map(({ id }) => id)
    .filter((id) => !['core', 'router', 'context_compressor', 'session_namer', 'reporter'].includes(id));
  for (const name of ['handoff-review-benchmark', 'onboarding-review-benchmark']) {
    const benchmark = JSON.parse(await readFile(new URL(`../../tests/data/${name}.json`, import.meta.url), 'utf8'));
    const [item] = benchmark.cases;
    assert.deepEqual(getExpectedCoreWorkflowRoles(item.goal, roles), item.expected_roles);
  }
});
