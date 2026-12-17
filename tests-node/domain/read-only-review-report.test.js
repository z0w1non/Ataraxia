import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReadOnlyReviewReport, normalizeReviewImprovementReport } from '../../src/domain/read-only-review-report.js';

test('読み取り専用レビューは引用元と確認した所見を示し未確認の例示を除く', () => {
  const task = { goal: 'Review the existing checklist; do not edit it.' };
  const state = { history: [{ role: 'core' }, { role: 'reviewer', status: 'complete', result: {
    approved: true, findings: ['The phrase "wait until it clears" is ambiguous because the antecedent and completion condition are undefined.'],
  } }] };
  const files = [{ path: 'onboarding-checklist.md', content_available: true, content: 'Wait until it clears.' }];
  const output = { response_text: 'The phrase is unclear (for example, a system error or approval state).\n\nThe system might synchronize after approval.',
    role_text: 'Review reported', result: 'Read-only review complete.' };
  const normalized = normalizeReadOnlyReviewReport(output, task, state, files, 'English');
  assert.match(normalized.response_text, /onboarding-checklist\.md.*The phrase "wait until it clears" is ambiguous/u);
  assert.match(normalized.response_text, /no file changes/u);
  assert.doesNotMatch(normalized.response_text, /system error|approval state|synchronize/u);
  assert.equal(normalized.role_text, output.role_text);
  const localized = structuredClone(state);
  localized.history[1].result.findings = ['「Wait until it clears.」で「it」の指示対象が明記されていません。', '「clears」の完了条件も定義されていません。'];
  const japanese = normalizeReadOnlyReviewReport(output, task, localized, files, 'Japanese');
  assert.match(japanese.response_text, /指示対象が明記されていません/u);
  assert.match(japanese.response_text, /完了条件も定義されていません/u);
  assert.match(japanese.response_text, /変更していません/u);
  assert.equal(normalizeReadOnlyReviewReport(output, task, { history: [...state.history, { role: 'executor' }] }, files, 'English'), output);
  assert.equal(normalizeReadOnlyReviewReport(output, { goal: 'Review and fix the checklist.' }, state, files, 'English'), output);
  assert.equal(normalizeReadOnlyReviewReport(output, task, state, [], 'English'), output);
});

test('日本語の回答を英語の内部レビュー所見で上書きしない', () => {
  const task = { goal: 'Review the checklist without editing it. Respond in Japanese.' };
  const state = { history: [{ role: 'core' }, { role: 'reviewer', result: { approved: true,
    findings: ['The phrase is ambiguous because its referent and completion condition are undefined.'] } }] };
  const files = [{ path: 'onboarding-checklist.md', content_available: true }];
  const output = { response_text: 'onboarding-checklist.md の指示対象と完了条件は未定義です。変更していません。' };
  const result = normalizeReadOnlyReviewReport(output, task, state, files, 'Japanese');
  assert.equal(result.response_text, output.response_text);
});

test('読み取り専用の修正計画では所見と具体的な提案を回答に残す', () => {
  const task = { goal: 'Review this patch and prepare a repair plan from its findings. Do not modify files or run commands. Answer in Japanese.' };
  const state = { history: [{ role: 'core' }, { role: 'reviewer', status: 'complete', result: { findings: ['計算は200セントの10%を反映せず、180セントになりません。'] } },
    { role: 'improver', status: 'complete', result: { changes: ['割引率を小計に適用する。', '回帰テストを追加する。'], next_plan: '修正後に期待値を確認する。' } }] };
  const output = { response_text: '修正案をまとめました。', result: '完了' };
  const files = [{ path: 'pricing.py', content_available: true, content: 'example' }];
  const result = normalizeReviewImprovementReport(output, task, state, files, 'Japanese');
  assert.match(result.response_text, /pricing\.py/u);
  assert.match(result.response_text, /200セントの10%/u);
  assert.match(result.response_text, /回帰テスト/u);
  assert.match(result.response_text, /期待値/u);
  assert.match(result.response_text, /変更していません/u);
  assert.equal(normalizeReviewImprovementReport(output, task, { history: [...state.history, { role: 'executor' }] }, files), output);
});
